// Áreas de um contrato de manutenção (grupos de equipamentos) com desenho 3D.
import type { SupabaseClient } from '@supabase/supabase-js'
import { mensagemErro } from '@/lib/erros'

export interface MaquinaArquivo { chave: string; nome: string; tipo: string; marca: string | null; modelo: string | null; capacidade: number | null; serie: string | null; local: string | null; controle: boolean; /** chave da área a que pertence; só no arquivo do site inteiro */ area: string | null; /** o que uma versão anterior do arquivo gravou, para corrigir sem mexer no que foi editado à mão */ antes: { tipo: string | null; area: string | null }; /** da plaqueta, para os Dados Técnicos da ficha */ dados: { nome: string; valor: string }[]; /** chaves das fotos dentro do desenho */ fotos: string[] }
export interface ArquivoArea { chave: string; nome: string; maquinas: MaquinaArquivo[]; desenho: string; /** outras áreas que aparecem no mesmo desenho (arquivo do site inteiro) */ areas: { chave: string; nome: string }[] }

export const BUCKET_3D = 'operacao' // privado: só abre com login
const PASTA_FOTOS = 'areas/fotos/'
/** Foto que veio do 3D: mostra a área do cliente por dentro, então não tem endereço público. */
export const fotoPrivada = (path: string | null | undefined) => !!path?.startsWith(PASTA_FOTOS)
// O desenho do site inteiro mostra as máquinas de todas as áreas do contrato. O nome do arquivo diz isso, para não depender de coluna nova.
const MARCA_SITE = '/site-'
export const ehSite = (path: string | null | undefined) => !!path?.includes(MARCA_SITE)
const INVALIDO = 'Este arquivo não é de uma área preparada para o app. Ele termina em .area.json.'

export function lerArquivoArea(texto: string): ArquivoArea {
  let d: any
  try { d = JSON.parse(texto) } catch { throw new Error(INVALIDO) }
  const t = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : null
  const chave = t(d?.chave), desenho = t(d?.desenho)
  if (d?.formato !== 'marv-area-3d' || (d.versao !== 1 && d.versao !== 2) || !chave || !desenho || !Array.isArray(d.maquinas) || !d.maquinas.length) throw new Error(INVALIDO)
  const vistas = new Set<string>()
  const areas: ArquivoArea['areas'] = (d.versao === 2 && Array.isArray(d.areas) ? d.areas : []).map((a: any) => ({ chave: t(a?.chave), nome: t(a?.nome) }))
  if (areas.some(a => !a.chave || !a.nome)) throw new Error(INVALIDO)
  const maquinas = d.maquinas.map((m: any): MaquinaArquivo => {
    const c = t(m?.chave), nome = t(m?.nome)
    if (!c || !/^\w{1,40}$/.test(c) || !nome || vistas.has(c)) throw new Error('O arquivo tem uma máquina sem identificação válida.')
    vistas.add(c)
    const area = t(m.area)
    if (area && area !== chave && !areas.some(a => a.chave === area)) throw new Error('O arquivo tem uma máquina de uma área que não existe nele.')
    return { chave: c, nome, tipo: t(m.tipo) ?? 'Outro', marca: t(m.marca), modelo: t(m.modelo), capacidade: typeof m.capacidade === 'number' && m.capacidade > 0 ? m.capacidade : null, serie: t(m.serie), local: t(m.local), controle: m.controle !== false, area, antes: { tipo: t(m.antes?.tipo), area: t(m.antes?.area) },
      dados: (Array.isArray(m.dados) ? m.dados : []).flatMap((d: any) => t(d?.nome) && t(d?.valor) ? [{ nome: t(d.nome)!, valor: t(d.valor)! }] : []),
      fotos: (Array.isArray(m.fotos) ? m.fotos : []).filter((f: unknown) => typeof f === 'string' && /^[\w-]{1,60}$/.test(f)) }
  })
  return { chave, nome: t(d.nome) ?? 'Área', maquinas, desenho, areas }
}

// Diz em que passo parou e o motivo técnico: só o administrador carrega áreas, e sem isso não há como corrigir
function falha(e: { message?: string; code?: string }, passo: string): Error {
  return new Error(`${mensagemErro(e, `Não foi possível ${passo}`)} Motivo: ${[e.code, e.message].filter(Boolean).join(', ') || 'não informado'}`)
}

const igual = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Carrega (ou atualiza) uma área. Máquina já cadastrada no contrato é ligada ao 3D pelo nº de série
 * ou pelo nome, sem duplicar, e só recebe o que estava em branco. Se falhar no meio, carregar de novo continua de onde parou.
 */
export async function carregarArea(sb: SupabaseClient, contratoId: string, a: ArquivoArea): Promise<{ grupoId: string; novas: number; ligadas: number; atualizadas: number }> {
  const [gs, es] = await Promise.all([
    sb.from('grupos_equipamentos').select('*').eq('contrato_id', contratoId),
    sb.from('equipamentos').select('*').eq('contrato_id', contratoId),
  ])
  if (gs.error) throw falha(gs.error, 'ler as áreas')
  if (es.error) throw falha(es.error, 'ler as máquinas')
  const site = a.areas.length > 0
  const grupos = [...gs.data]
  const acharArea = async (chave: string, nome: string) => {
    const achado = grupos.find(g => g.chave_3d === chave)
    if (achado) return achado
    const mesmoNome = grupos.find(g => !g.chave_3d && igual(g.nome, nome))
    const r = mesmoNome
      ? await sb.from('grupos_equipamentos').update({ chave_3d: chave }).eq('id', mesmoNome.id).select('*').single()
      : await sb.from('grupos_equipamentos').insert({ contrato_id: contratoId, nome, ordem: grupos.length, chave_3d: chave }).select('*').single()
    if (r.error) throw falha(r.error, `criar a área ${nome}`)
    if (mesmoNome) grupos[grupos.indexOf(mesmoNome)] = r.data; else grupos.push(r.data)
    return r.data
  }
  const grupo = await acharArea(a.chave, a.nome), idDaArea = new Map<string, string>([[a.chave, grupo.id]])
  for (const x of a.areas) idDaArea.set(x.chave, (await acharArea(x.chave, x.nome)).id)
  // A unidade não é gravada: o app já lê capacidade sem unidade como BTU, e a coluna depende de outra migração
  const livres = es.data.filter(e => !e.chave_3d), novas: object[] = []
  const mudaram = new Set<string>()
  let ligadas = 0
  for (const m of a.maquinas) {
    const grupoId = idDaArea.get(m.area ?? a.chave) ?? grupo.id
    // No site a chave vale para o contrato todo: máquina que já entrou por outra área não duplica e mantém as marcações
    const jaTem = es.data.find(e => e.chave_3d === m.chave && (site || e.grupo_id === grupoId))
    if (jaTem) {
      // Completa o que está em branco e corrige categoria e área que ainda estão como a carga anterior deixou
      const c: Record<string, string | number> = {}
      for (const [coluna, valor] of [['marca', m.marca], ['modelo', m.modelo], ['numero_serie', m.serie], ['localizacao', m.local], ['capacidade_btu', m.capacidade]] as const) if (valor && (jaTem[coluna] == null || jaTem[coluna] === '')) c[coluna] = valor
      if (m.antes.tipo && jaTem.tipo === m.antes.tipo && m.tipo !== m.antes.tipo) c.tipo = m.tipo
      if (m.antes.area && jaTem.grupo_id === idDaArea.get(m.antes.area) && jaTem.grupo_id !== grupoId) c.grupo_id = grupoId
      if (Object.keys(c).length) {
        const r = await sb.from('equipamentos').update(c).eq('id', jaTem.id)
        if (r.error) throw falha(r.error, `atualizar ${jaTem.nome}`)
        mudaram.add(jaTem.id)
      }
      continue
    }
    let i = livres.findIndex(e => igual(e.numero_serie, m.serie))
    if (i < 0) i = livres.findIndex(e => igual(e.nome, m.nome) && !(e.numero_serie && m.serie))
    if (i < 0) {
      novas.push({ contrato_id: contratoId, grupo_id: grupoId, chave_3d: m.chave, nome: m.nome, tipo: m.tipo, marca: m.marca, modelo: m.modelo, capacidade_btu: m.capacidade, numero_serie: m.serie, localizacao: m.local, controle_mensal: m.controle, ativo: true })
      continue
    }
    const [e] = livres.splice(i, 1)
    const r = await sb.from('equipamentos').update({
      chave_3d: m.chave, grupo_id: grupoId, marca: e.marca || m.marca, modelo: e.modelo || m.modelo, numero_serie: e.numero_serie || m.serie, localizacao: e.localizacao || m.local,
      ...(e.capacidade_btu == null && m.capacidade ? { capacidade_btu: m.capacidade } : {}),
    }).eq('id', e.id)
    if (r.error) throw falha(r.error, `ligar ${e.nome} ao 3D`)
    ligadas++
  }
  if (novas.length) { const r = await sb.from('equipamentos').insert(novas); if (r.error) throw falha(r.error, 'cadastrar as máquinas') }

  const path = `areas/${grupo.id}${site ? MARCA_SITE : '/'}${crypto.randomUUID()}.html`
  const up = await sb.storage.from(BUCKET_3D).upload(path, new Blob([a.desenho], { type: 'text/html' }), { contentType: 'text/html' })
  if (up.error) throw falha(up.error, 'enviar o desenho')
  const r = await sb.from('grupos_equipamentos').update({ desenho_path: path, chave_3d: a.chave }).eq('id', grupo.id)
  if (r.error) { await sb.storage.from(BUCKET_3D).remove([path]); throw falha(r.error, 'guardar o desenho') }
  if (grupo.desenho_path) await sb.storage.from(BUCKET_3D).remove([grupo.desenho_path])

  // Ficha de cada máquina: dados da plaqueta e fotos
  const todas = await sb.from('equipamentos').select('id, nome, chave_3d').eq('contrato_id', contratoId)
  if (todas.error) throw falha(todas.error, 'ler as máquinas')
  const jaEstavam = new Set(es.data.filter(e => e.chave_3d).map(e => e.id))
  const fichas = a.maquinas.flatMap(m => { const e = todas.data.find(x => x.chave_3d === m.chave); return e ? [{ id: e.id as string, m }] : [] })
  for (const id of [...await preencherDados(sb, fichas), ...await guardarFotos(sb, fichas, a.desenho)]) if (jaEstavam.has(id)) mudaram.add(id)
  return { grupoId: grupo.id, novas: novas.length, ligadas, atualizadas: mudaram.size }
}

type Ficha = { id: string; m: MaquinaArquivo }
const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

/** Dados Técnicos que faltam na ficha. Valor já preenchido não muda. Devolve as máquinas alteradas. */
async function preencherDados(sb: SupabaseClient, fichas: Ficha[]): Promise<string[]> {
  const nomes = Array.from(new Set(fichas.flatMap(f => f.m.dados.map(d => d.nome))))
  if (!nomes.length) return []
  const [cs, ds] = await Promise.all([
    sb.from('campos_tecnicos').select('*'),
    sb.from('equipamento_dados').select('*').in('equipamento_id', fichas.map(f => f.id)),
  ])
  if (cs.error) throw falha(cs.error, 'ler os campos técnicos')
  if (ds.error) throw falha(ds.error, 'ler os dados técnicos')
  const campos = [...cs.data]
  for (const nome of nomes) if (!campos.some(c => simples(c.nome) === simples(nome))) {
    const r = await sb.from('campos_tecnicos').insert({ nome, ordem: campos.length }).select('*').single()
    if (r.error) throw falha(r.error, `criar o campo ${nome}`)
    campos.push(r.data)
  }
  const novos: { equipamento_id: string; campo_id: string; valor: string }[] = [], mudaram: string[] = []
  for (const { id, m } of fichas) for (const d of m.dados) {
    const campo = campos.find(c => simples(c.nome) === simples(d.nome)), un = campo.unidade as string | null
    const valor = un && d.valor.endsWith(` ${un}`) ? d.valor.slice(0, -un.length - 1) : d.valor
    const tem = ds.data.find(x => x.equipamento_id === id && x.campo_id === campo.id)
    if (tem?.valor) continue
    mudaram.push(id)
    if (!tem) { novos.push({ equipamento_id: id, campo_id: campo.id, valor }); continue }
    const r = await sb.from('equipamento_dados').update({ valor }).eq('id', tem.id)
    if (r.error) throw falha(r.error, `preencher a ficha de ${m.nome}`)
  }
  if (novos.length) { const r = await sb.from('equipamento_dados').insert(novos); if (r.error) throw falha(r.error, 'preencher as fichas') }
  return mudaram
}

/** Copia para a galeria de cada ficha as fotos que já estão no desenho e ainda não foram copiadas. */
async function guardarFotos(sb: SupabaseClient, fichas: Ficha[], desenho: string): Promise<string[]> {
  if (!fichas.some(f => f.m.fotos.length)) return []
  const fs = await sb.from('equipamento_fotos').select('*').in('equipamento_id', fichas.map(f => f.id))
  if (fs.error) throw falha(fs.error, 'ler as fotos')
  const fila = fichas.flatMap(({ id, m }) => {
    const minhas = fs.data.filter(f => f.equipamento_id === id), base = minhas.reduce((n, f) => Math.max(n, f.ordem + 1), 0)
    return m.fotos.map((foto, n) => ({ id, nome: m.nome, foto, path: `${PASTA_FOTOS}${id}/${foto}.jpg`, ordem: base + n })).filter(x => !minhas.some(f => f.path === x.path))
  })
  const mudaram: string[] = []
  const envia = async () => {
    for (let x = fila.shift(); x; x = fila.shift()) {
      const marca = `"${x.foto}":"data:image/jpeg;base64,`, i = desenho.indexOf(marca)
      if (i < 0) continue
      const b = atob(desenho.slice(i + marca.length, desenho.indexOf('"', i + marca.length)))
      const up = await sb.storage.from(BUCKET_3D).upload(x.path, new Blob([Uint8Array.from(b, c => c.charCodeAt(0))], { type: 'image/jpeg' }), { contentType: 'image/jpeg' })
      // Já existe = uma carga anterior parou entre enviar a foto e registrar na ficha
      if (up.error && !/exist/i.test(up.error.message)) throw falha(up.error, `enviar a foto de ${x.nome}`)
      const r = await sb.from('equipamento_fotos').insert({ equipamento_id: x.id, url: '', path: x.path, ordem: x.ordem })
      if (r.error) throw falha(r.error, `guardar a foto de ${x.nome}`)
      mudaram.push(x.id)
    }
  }
  await Promise.all(Array.from({ length: 6 }, envia))
  return mudaram
}
