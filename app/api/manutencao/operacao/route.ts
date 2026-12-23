import { NextResponse } from 'next/server'
import crypto from 'crypto'
import bcrypt from 'bcryptjs'
import { exigirUsuarioAtivo } from '@/lib/apiAuth'
import { createServiceClient } from '@/lib/supabase/service'
import { ehUuid } from '@/lib/operacao/servidor'

// Link e técnicos da operação (só admin). O PIN aparece uma única vez, ao ser criado.
export const dynamic = 'force-dynamic'
const erro = (status: number, error: string) => NextResponse.json({ error }, { status })
const falhou = (onde: string, e: unknown) => { console.error(`[manutencao/operacao ${onde}]`, e); return erro(500, 'Não foi possível concluir. Tente de novo.') }

type SB = ReturnType<typeof createServiceClient>
// O PIN identifica quem está lançando, então não pode repetir na mesma planta
async function pinNovo(sb: SB, planta: string) {
  const { data, error } = await sb.from('operacao_tecnicos').select('pin_hash').eq('planta_id', planta)
  if (error) throw error
  for (;;) {
    const pin = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
    const usados = await Promise.all((data ?? []).map(t => bcrypt.compare(pin, t.pin_hash)))
    if (!usados.some(Boolean)) return { pin, pin_hash: await bcrypt.hash(pin, 10) }
  }
}

export async function GET(req: Request) {
  const auth = await exigirUsuarioAtivo({ admin: true })
  if (!auth.ok) return auth.resposta
  const planta = new URL(req.url).searchParams.get('planta')
  if (!ehUuid(planta)) return erro(400, 'Planta não informada.')
  const sb = createServiceClient()
  const [l, t] = await Promise.all([
    sb.from('operacao_links').select('token').eq('planta_id', planta).maybeSingle(),
    sb.from('operacao_tecnicos').select('id, nome, ativo').eq('planta_id', planta).order('created_at'),
  ])
  if (l.error || t.error) return falhou('GET', l.error ?? t.error)
  return NextResponse.json({ token: l.data?.token ?? null, tecnicos: t.data })
}

export async function POST(req: Request) {
  const auth = await exigirUsuarioAtivo({ admin: true })
  if (!auth.ok) return auth.resposta
  const b = await req.json().catch(() => ({}))
  if (!ehUuid(b.planta)) return erro(400, 'Planta não informada.')
  const sb = createServiceClient(), nome = typeof b.nome === 'string' ? b.nome.trim().slice(0, 80) : ''
  try {
    if (b.acao === 'link') {
      const { error } = await sb.from('operacao_links').upsert({ planta_id: b.planta, token: crypto.randomBytes(24).toString('hex') }, { onConflict: 'planta_id' })
      if (error) return falhou('link', error)
      return NextResponse.json({ ok: true })
    }
    if (b.acao === 'novo') {
      if (!nome) return erro(400, 'Informe o nome do técnico.')
      const { pin, pin_hash } = await pinNovo(sb, b.planta)
      const { error } = await sb.from('operacao_tecnicos').insert({ planta_id: b.planta, nome, pin_hash })
      if (error) return falhou('novo', error)
      return NextResponse.json({ pin })
    }
    if (!ehUuid(b.tecnico)) return erro(400, 'Técnico não informado.')
    if (b.acao === 'pin') {
      const { pin, pin_hash } = await pinNovo(sb, b.planta)
      const { error } = await sb.from('operacao_tecnicos').update({ pin_hash }).eq('id', b.tecnico).eq('planta_id', b.planta)
      if (error) return falhou('pin', error)
      // PIN novo derruba quem estava dentro com o antigo
      const { error: e2 } = await sb.from('operacao_sessoes').delete().eq('tecnico_id', b.tecnico)
      if (e2) return falhou('pin sessoes', e2)
      return NextResponse.json({ pin })
    }
    if (b.acao === 'editar') {
      if (b.nome !== undefined && !nome) return erro(400, 'Informe o nome do técnico.')
      const muda = { ...(b.nome !== undefined ? { nome } : {}), ...(typeof b.ativo === 'boolean' ? { ativo: b.ativo } : {}) }
      if (!Object.keys(muda).length) return erro(400, 'Nada para mudar.')
      const { error } = await sb.from('operacao_tecnicos').update(muda).eq('id', b.tecnico).eq('planta_id', b.planta)
      if (error) return falhou('editar', error)
      return NextResponse.json({ ok: true })
    }
    return erro(400, 'Ação desconhecida.')
  } catch (e) { return falhou('POST', e) }
}
