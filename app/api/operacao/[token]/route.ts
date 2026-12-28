import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { createServiceClient } from '@/lib/supabase/service'
import { COOKIE_OPERACAO, ehUuid, plantaDoLink, tecnicoDaSessao } from '@/lib/operacao/servidor'
import { conferirRonda, type Equip } from '@/lib/operacao/regras'

// Link da operação: sem login no app. Cada chamada confere link + sessão (PIN) e só
// devolve a planta daquele link. O telefone pode ser um só para a equipe: o PIN libera o
// aparelho, e cada leitura diz quem a fez.
export const dynamic = 'force-dynamic'

const SESSAO_DIAS = 60
const EDITA_HORAS = 24
const erro = (status: number, error: string) => NextResponse.json({ error }, { status })
const CAMPOS_RONDA = 'id, planta_id, feita_em, leituras, observacao, tecnico_id, autor_nome, editada_em, editada_por'

// Mesmo limite do portal do cliente: 5 PINs errados seguram o link por 15 min
// (contador por instância do servidor; ver app/api/portal/[token]/verify).
const gravarCookie = (res: NextResponse, sessao: string) => res.cookies.set(COOKIE_OPERACAO, sessao, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/api/operacao', maxAge: SESSAO_DIAS * 86400 })
const falhas = new Map<string, { qtd: number; desde: number }>()
const JANELA_MS = 15 * 60 * 1000

export async function GET(_: Request, { params }: { params: { token: string } }) {
  const t = await tecnicoDaSessao(params.token)
  if (!t) return erro(401, 'Digite seu PIN para entrar.')
  const sb = createServiceClient()
  const [p, e, r, g] = await Promise.all([
    sb.from('operacao_plantas').select('id, nome, intervalo_min, hora_inicio, hora_fim').eq('id', t.planta_id).single(),
    sb.from('operacao_equipamentos').select('*').eq('planta_id', t.planta_id).eq('ativo', true).order('ordem'),
    sb.from('operacao_rondas').select(CAMPOS_RONDA).eq('planta_id', t.planta_id).order('feita_em', { ascending: false }).limit(24),
    sb.from('operacao_tecnicos').select('id, nome').eq('planta_id', t.planta_id).eq('ativo', true).order('nome'),
  ])
  if (p.error || e.error || r.error || g.error) {
    console.error('[operacao GET]', p.error ?? e.error ?? r.error ?? g.error)
    return erro(500, 'Não foi possível carregar a planta. Tente de novo.')
  }
  const res = NextResponse.json({ tecnico: { id: t.id, nome: t.nome }, tecnicos: g.data, planta: p.data, equipamentos: e.data, rondas: r.data })
  // Telefone em uso não pede PIN de novo: passou da metade do prazo, renova
  if (new Date(t.expira).getTime() - Date.now() < SESSAO_DIAS / 2 * 86400000) {
    const { error } = await sb.from('operacao_sessoes').update({ expires_at: new Date(Date.now() + SESSAO_DIAS * 86400000).toISOString() }).eq('id', t.sessao)
    if (error) console.error('[operacao renovar]', error)
    else gravarCookie(res, t.sessao)
  }
  return res
}

// Entrar com o PIN
export async function POST(req: Request, { params }: { params: { token: string } }) {
  const { pin } = await req.json().catch(() => ({}))
  if (!/^\d{6}$/.test(String(pin ?? ''))) return erro(400, 'O PIN tem 6 números.')
  const f = falhas.get(params.token)
  if (f && Date.now() - f.desde > JANELA_MS) falhas.delete(params.token)
  else if (f && f.qtd >= 5) return erro(429, 'Muitas tentativas erradas. Aguarde 15 minutos e tente de novo.')

  const sb = createServiceClient(), planta = await plantaDoLink(params.token)
  const { data: tecnicos } = planta
    ? await sb.from('operacao_tecnicos').select('id, pin_hash').eq('planta_id', planta).eq('ativo', true)
    : { data: [] }
  let achado: string | null = null
  for (const t of tecnicos ?? []) if (await bcrypt.compare(String(pin), t.pin_hash)) { achado = t.id; break }
  if (!achado) {
    const g = falhas.get(params.token)
    if (g) g.qtd++
    else falhas.set(params.token, { qtd: 1, desde: Date.now() })
    await new Promise(r => setTimeout(r, 1000))
    return erro(401, 'PIN não reconhecido. Confira com o responsável.')
  }
  falhas.delete(params.token)
  const { data: s, error } = await sb.from('operacao_sessoes')
    .insert({ tecnico_id: achado, expires_at: new Date(Date.now() + SESSAO_DIAS * 86400000).toISOString() }).select('id').single()
  if (error || !s) { console.error('[operacao entrar]', error); return erro(500, 'Não foi possível entrar agora. Tente de novo.') }
  const res = NextResponse.json({ ok: true })
  gravarCookie(res, s.id)
  return res
}

// Lançar ou corrigir leitura. O id vem do celular: reenviar depois de cair a internet não duplica.
export async function PUT(req: Request, { params }: { params: { token: string } }) {
  const t = await tecnicoDaSessao(params.token)
  if (!t) return erro(401, 'Sua entrada expirou. Digite o PIN de novo.')
  const corpo = await req.json().catch(() => null)
  if (!ehUuid(corpo?.id)) return erro(400, 'Leitura sem identificação. Recarregue a página.')
  const sb = createServiceClient()
  // Quem fez a leitura é quem tocou no nome; sem isso (tela antiga ainda aberta), é quem entrou com o PIN
  let quem = { id: t.id, nome: t.nome }
  if (corpo.tecnico != null) {
    if (!ehUuid(corpo.tecnico)) return erro(400, 'Toque no nome de quem está fazendo a leitura.')
    const { data, error } = await sb.from('operacao_tecnicos').select('id, nome').eq('id', corpo.tecnico).eq('planta_id', t.planta_id).eq('ativo', true).maybeSingle()
    if (error) { console.error('[operacao PUT]', error); return erro(500, 'Não foi possível salvar. Tente de novo.') }
    if (!data) return erro(400, 'Essa pessoa não está mais na equipe desta planta. Escolha outro nome.')
    quem = data
  }
  const { data: equips, error: e1 } = await sb.from('operacao_equipamentos').select('*').eq('planta_id', t.planta_id).eq('ativo', true)
  const { data: antes, error: e2 } = await sb.from('operacao_rondas').select('id, planta_id, tecnico_id, created_at').eq('id', corpo.id).maybeSingle()
  if (e1 || e2) { console.error('[operacao PUT]', e1 ?? e2); return erro(500, 'Não foi possível salvar. Tente de novo.') }
  const c = conferirRonda((equips ?? []) as Equip[], corpo)
  if (!c.ok) return erro(400, c.erro)
  const dados = { feita_em: c.feita_em, leituras: c.leituras, observacao: c.observacao }

  let q
  if (antes) {
    if (antes.planta_id !== t.planta_id || !antes.tecnico_id) return erro(403, 'Esta leitura foi lançada pelo escritório. Peça a correção a eles.')
    if (Date.now() - new Date(antes.created_at).getTime() > EDITA_HORAS * 3600000) return erro(403, 'Esta leitura tem mais de 24 horas. Peça a correção ao escritório.')
    q = sb.from('operacao_rondas').update({ ...dados, editada_por: quem.nome }).eq('id', antes.id)
  } else q = sb.from('operacao_rondas').insert({ id: corpo.id, planta_id: t.planta_id, tecnico_id: quem.id, autor_nome: quem.nome, ...dados })
  const { data, error } = await q.select(CAMPOS_RONDA).single()
  if (error) { console.error('[operacao PUT]', error); return erro(500, 'Não foi possível salvar. Tente de novo.') }
  return NextResponse.json({ ronda: data })
}

// Sair
export async function DELETE(req: Request) {
  const id = req.headers.get('cookie')?.match(new RegExp(`${COOKIE_OPERACAO}=([^;]+)`))?.[1]
  if (ehUuid(id)) await createServiceClient().from('operacao_sessoes').delete().eq('id', id)
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE_OPERACAO, '', { path: '/api/operacao', maxAge: 0 })
  return res
}
