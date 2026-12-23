import { NextResponse } from 'next/server'
import { GoogleGenerativeAI, type Content, type Part } from '@google/generative-ai'
import { exigirUsuarioAtivo } from '@/lib/apiAuth'
import { gerarComFallback, transitorio } from '@/lib/gemini'
import { createServiceClient } from '@/lib/supabase/service'
import { ehUuid } from '@/lib/operacao/servidor'
import { INSTRUCOES, MAX_FOTOS, MAX_TEXTO, lerResposta, relatorioPlanta, tituloDe, type Mensagem } from '@/lib/operacao/diagnostico'
import type { Equip, Ronda } from '@/lib/operacao/regras'

// Diagnóstico de falhas da operação. São dois passos: a mensagem é gravada (enviar) e só
// depois a IA é chamada (responder). Se a IA falhar, nada do que a pessoa escreveu se perde.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const erro = (status: number, error: string) => NextResponse.json({ error }, { status })
const falhou = (onde: string, e: unknown) => { console.error(`[diagnostico ${onde}]`, e); return erro(500, 'Não foi possível concluir. Tente de novo.') }
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' }
const TIPO: Record<string, string> = Object.fromEntries(Object.entries(EXT).map(([t, e]) => [e, t]))
const FOTOS_PARA_IA = 8, MENSAGENS_PARA_IA = 40

export async function POST(req: Request) {
  const auth = await exigirUsuarioAtivo()
  if (!auth.ok) return auth.resposta
  const quem = auth.profile.nome || auth.profile.email || ''
  try {
    if (req.headers.get('content-type')?.includes('multipart/form-data')) return await enviar(await req.formData(), quem)
    const b = await req.json().catch(() => ({}))
    if (!ehUuid(b.caso)) return erro(400, 'Diagnóstico não informado.')
    if (b.acao === 'responder') return await responder(b.caso)
    if (b.acao === 'editar') return await editar(b, quem)
    if (b.acao === 'excluir') return auth.profile.role === 'admin' ? await excluir(b.caso) : erro(403, 'Apenas administradores podem excluir.')
    return erro(400, 'Ação desconhecida.')
  } catch (e) { return falhou('POST', e) }
}

async function enviar(f: FormData, quem: string) {
  const planta = f.get('planta'), caso = f.get('caso'), id = f.get('mensagem'), novo = f.get('novo') === '1'
  const texto = String(f.get('texto') ?? '').trim(), fotos = f.getAll('fotos').filter((x): x is File => x instanceof File && x.size > 0)
  if (!ehUuid(planta) || !ehUuid(caso) || !ehUuid(id)) return erro(400, 'Recarregue a página e tente de novo.')
  if (!texto && !fotos.length) return erro(400, 'Conte o que está acontecendo ou envie uma foto.')
  if (texto.length > MAX_TEXTO) return erro(400, `O texto passou de ${MAX_TEXTO} letras. Resuma um pouco.`)
  if (fotos.length > MAX_FOTOS) return erro(400, `Envie até ${MAX_FOTOS} fotos por vez.`)
  if (fotos.some(x => !EXT[x.type])) return erro(400, 'Envie as fotos em JPG ou PNG.')

  const sb = createServiceClient()
  if (novo) {
    const { error } = await sb.from('operacao_diagnosticos').insert({ id: caso, planta_id: planta, titulo: tituloDe(texto), autor_nome: quem })
    if (error && error.code !== '23505') return falhou('novo', error) // 23505 = reenvio do mesmo caso
  }
  const { data: c, error: e1 } = await sb.from('operacao_diagnosticos').select('id').eq('id', caso).eq('planta_id', planta).maybeSingle()
  if (e1) return falhou('caso', e1)
  if (!c) return erro(404, 'Este diagnóstico não existe mais.')

  const caminhos: string[] = []
  for (let i = 0; i < fotos.length; i++) {
    const foto = fotos[i]
    const caminho = `diagnosticos/${caso}/${id}-${i}.${EXT[foto.type]}`
    const { error } = await sb.storage.from('operacao').upload(caminho, Buffer.from(await foto.arrayBuffer()), { contentType: foto.type, upsert: true })
    if (error) return falhou('foto', error)
    caminhos.push(caminho)
  }
  const { error } = await sb.from('operacao_diagnostico_mensagens').insert({ id, diagnostico_id: caso, de: 'pessoa', autor_nome: quem, texto, fotos: caminhos })
  if (error && error.code !== '23505') return falhou('mensagem', error)
  return NextResponse.json({ ok: true })
}

async function responder(caso: string) {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) { console.error('[diagnostico] GEMINI_API_KEY não configurada'); return erro(503, 'A IA não está disponível no momento. Sua mensagem ficou guardada.') }
  const sb = createServiceClient()
  const { data: c, error: e1 } = await sb.from('operacao_diagnosticos').select('id, planta_id').eq('id', caso).maybeSingle()
  if (e1) return falhou('caso', e1)
  if (!c) return erro(404, 'Este diagnóstico não existe mais.')
  const lerConversa = () => sb.from('operacao_diagnostico_mensagens').select('*').eq('diagnostico_id', caso).order('created_at', { ascending: false }).limit(MENSAGENS_PARA_IA)
  const desde = new Date(Date.now() - 30 * 86400000).toISOString()
  const [m, p, e, r, h] = await Promise.all([
    lerConversa(),
    sb.from('operacao_plantas').select('nome, intervalo_min, hora_inicio, hora_fim').eq('id', c.planta_id).single(),
    sb.from('operacao_equipamentos').select('*').eq('planta_id', c.planta_id).order('ordem'),
    sb.from('operacao_rondas').select('*').eq('planta_id', c.planta_id).gte('feita_em', desde).order('feita_em', { ascending: false }).limit(1000),
    sb.from('operacao_diagnosticos').select('titulo, solucao, resolvido_em').eq('planta_id', c.planta_id).eq('situacao', 'resolvido').neq('id', caso).order('resolvido_em', { ascending: false }).limit(20),
  ])
  const falha = m.error ?? p.error ?? e.error ?? r.error ?? h.error
  if (falha) return falhou('dados', falha)
  const conversa = (m.data as Mensagem[]).reverse(), ultima = conversa[conversa.length - 1], equips = e.data as Equip[]
  if (!ultima) return erro(400, 'Este diagnóstico ainda não tem mensagem.')
  if (ultima.de === 'ia') return NextResponse.json({ ok: true }) // já respondida (dois cliques, duas telas)

  // As fotos mais recentes vão inteiras; as antigas viram só uma menção
  const recentes = conversa.flatMap(x => x.fotos).slice(-FOTOS_PARA_IA), baixadas = new Map<string, Part>()
  await Promise.all(recentes.map(async caminho => {
    const { data, error } = await sb.storage.from('operacao').download(caminho)
    if (error || !data) { console.error('[diagnostico foto]', caminho, error); return }
    baixadas.set(caminho, { inlineData: { mimeType: TIPO[caminho.split('.').pop()!] ?? 'image/jpeg', data: Buffer.from(await data.arrayBuffer()).toString('base64') } })
  }))
  const contents: Content[] = [{ role: 'user', parts: [{ text: relatorioPlanta(p.data!, equips, r.data as Ronda[], h.data!) + '\n\nCONVERSA' }] }]
  for (const x of conversa) {
    const parts: Part[] = x.texto ? [{ text: x.texto }] : []
    for (const f of x.fotos) parts.push(baixadas.get(f) ?? { text: '[foto enviada antes, não anexada agora]' })
    const role = x.de === 'ia' ? 'model' : 'user', ant = contents[contents.length - 1]
    if (ant.role === role) ant.parts.push(...parts); else contents.push({ role, parts })
  }

  let lida: ReturnType<typeof lerResposta>
  try {
    const res = await gerarComFallback(new GoogleGenerativeAI(apiKey), apiKey, { contents, systemInstruction: INSTRUCOES })
    lida = lerResposta(res.response.text(), equips)
    if (!lida.texto) throw new Error('resposta vazia')
  } catch (x) {
    console.error('[diagnostico IA]', x)
    return erro(502, `${transitorio(String(x)) ? 'A IA está sobrecarregada agora.' : 'A IA não conseguiu responder.'} Sua mensagem ficou guardada; peça a análise de novo.`)
  }
  // Enquanto a IA pensava, outra tela pode ter respondido ou mandado mais uma mensagem
  const { data: agora, error: e3 } = await lerConversa().limit(1)
  if (e3) return falhou('conferir', e3)
  if (agora?.[0]?.id !== ultima.id) return NextResponse.json({ ok: true })
  const { error: e2 } = await sb.from('operacao_diagnostico_mensagens').insert({ diagnostico_id: caso, de: 'ia', texto: lida.texto, equipamentos: lida.equipamentos })
  if (e2) return falhou('resposta', e2)
  return NextResponse.json({ ok: true })
}

async function editar(b: any, quem: string) {
  const muda: Record<string, unknown> = {}
  if (b.titulo !== undefined) {
    const t = typeof b.titulo === 'string' ? b.titulo.trim().slice(0, 120) : ''
    if (!t) return erro(400, 'Informe o título.')
    muda.titulo = t
  }
  if (b.solucao !== undefined || b.situacao === 'resolvido') {
    muda.solucao = typeof b.solucao === 'string' ? b.solucao.trim().slice(0, 2000) : ''
    if (!muda.solucao) return erro(400, 'Conte o que era e como resolveu.')
  }
  if (b.situacao === 'resolvido') {
    Object.assign(muda, { situacao: 'resolvido', resolvido_em: new Date().toISOString(), resolvido_por: quem })
  }
  if (b.situacao === 'aberto') Object.assign(muda, { situacao: 'aberto', resolvido_em: null, resolvido_por: null })
  if (!Object.keys(muda).length) return erro(400, 'Nada para mudar.')
  const { error } = await createServiceClient().from('operacao_diagnosticos').update(muda).eq('id', b.caso)
  return error ? falhou('editar', error) : NextResponse.json({ ok: true })
}

async function excluir(caso: string) {
  const sb = createServiceClient()
  const { data, error } = await sb.from('operacao_diagnostico_mensagens').select('fotos').eq('diagnostico_id', caso)
  if (error) return falhou('excluir', error)
  const fotos = (data ?? []).flatMap(x => x.fotos as string[])
  if (fotos.length) { const { error: e } = await sb.storage.from('operacao').remove(fotos); if (e) return falhou('excluir fotos', e) }
  const { error: e2 } = await sb.from('operacao_diagnosticos').delete().eq('id', caso)
  return e2 ? falhou('excluir', e2) : NextResponse.json({ ok: true })
}
