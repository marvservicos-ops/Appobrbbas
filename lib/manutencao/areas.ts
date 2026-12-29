// Áreas de um contrato de manutenção (grupos de equipamentos) com desenho 3D.
import type { SupabaseClient } from '@supabase/supabase-js'

export interface MaquinaArquivo { chave: string; nome: string; tipo: string; marca: string | null; modelo: string | null; capacidade: number | null; serie: string | null; local: string | null; controle: boolean }
export interface ArquivoArea { chave: string; nome: string; maquinas: MaquinaArquivo[]; desenho: string }

const BUCKET = 'operacao'
const INVALIDO = 'Este arquivo não é de uma área preparada para o app. Ele termina em .area.json.'

export function lerArquivoArea(texto: string): ArquivoArea {
  let d: any
  try { d = JSON.parse(texto) } catch { throw new Error(INVALIDO) }
  const t = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : null
  const chave = t(d?.chave), desenho = t(d?.desenho)
  if (d?.formato !== 'marv-area-3d' || d.versao !== 1 || !chave || !desenho || !Array.isArray(d.maquinas) || !d.maquinas.length) throw new Error(INVALIDO)
  const vistas = new Set<string>()
  const maquinas = d.maquinas.map((m: any): MaquinaArquivo => {
    const c = t(m?.chave), nome = t(m?.nome)
    if (!c || !/^\w{1,40}$/.test(c) || !nome || vistas.has(c)) throw new Error('O arquivo tem uma máquina sem identificação válida.')
    vistas.add(c)
    return { chave: c, nome, tipo: t(m.tipo) ?? 'Outro', marca: t(m.marca), modelo: t(m.modelo), capacidade: typeof m.capacidade === 'number' && m.capacidade > 0 ? m.capacidade : null, serie: t(m.serie), local: t(m.local), controle: m.controle !== false }
  })
  return { chave, nome: t(d.nome) ?? 'Área', maquinas, desenho }
}

const igual = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Carrega (ou atualiza) uma área. Máquina já cadastrada no contrato é ligada ao 3D pelo nº de série
 * ou pelo nome, sem duplicar, e só recebe o que estava em branco. Se falhar no meio, carregar de novo continua de onde parou.
 */
export async function carregarArea(sb: SupabaseClient, contratoId: string, a: ArquivoArea): Promise<{ grupoId: string; novas: number; ligadas: number }> {
  const [gs, es] = await Promise.all([
    sb.from('grupos_equipamentos').select('*').eq('contrato_id', contratoId),
    sb.from('equipamentos').select('*').eq('contrato_id', contratoId),
  ])
  if (gs.error) throw gs.error
  if (es.error) throw es.error
  let grupo = gs.data.find(g => g.chave_3d === a.chave) ?? gs.data.find(g => !g.chave_3d && igual(g.nome, a.nome))
  if (!grupo) {
    const r = await sb.from('grupos_equipamentos').insert({ contrato_id: contratoId, nome: a.nome, ordem: gs.data.length, chave_3d: a.chave }).select('*').single()
    if (r.error) throw r.error
    grupo = r.data
  }
  const livres = es.data.filter(e => !e.chave_3d), novas: object[] = []
  let ligadas = 0
  for (const m of a.maquinas) {
    if (es.data.some(e => e.chave_3d === m.chave && e.grupo_id === grupo.id)) continue
    let i = livres.findIndex(e => igual(e.numero_serie, m.serie))
    if (i < 0) i = livres.findIndex(e => igual(e.nome, m.nome) && !(e.numero_serie && m.serie))
    if (i < 0) {
      novas.push({ contrato_id: contratoId, grupo_id: grupo.id, chave_3d: m.chave, nome: m.nome, tipo: m.tipo, marca: m.marca, modelo: m.modelo, capacidade_btu: m.capacidade, capacidade_unidade: m.capacidade ? 'BTU' : null, numero_serie: m.serie, localizacao: m.local, controle_mensal: m.controle, ativo: true })
      continue
    }
    const [e] = livres.splice(i, 1)
    const r = await sb.from('equipamentos').update({
      chave_3d: m.chave, grupo_id: grupo.id, marca: e.marca || m.marca, modelo: e.modelo || m.modelo, numero_serie: e.numero_serie || m.serie, localizacao: e.localizacao || m.local,
      ...(e.capacidade_btu == null && m.capacidade ? { capacidade_btu: m.capacidade, capacidade_unidade: 'BTU' } : {}),
    }).eq('id', e.id)
    if (r.error) throw r.error
    ligadas++
  }
  if (novas.length) { const r = await sb.from('equipamentos').insert(novas); if (r.error) throw r.error }

  const path = `areas/${grupo.id}/${crypto.randomUUID()}.html`
  const up = await sb.storage.from(BUCKET).upload(path, new Blob([a.desenho], { type: 'text/html' }), { contentType: 'text/html' })
  if (up.error) throw up.error
  const r = await sb.from('grupos_equipamentos').update({ desenho_path: path, chave_3d: a.chave }).eq('id', grupo.id)
  if (r.error) { await sb.storage.from(BUCKET).remove([path]); throw r.error }
  if (grupo.desenho_path) await sb.storage.from(BUCKET).remove([grupo.desenho_path])
  return { grupoId: grupo.id, novas: novas.length, ligadas }
}
