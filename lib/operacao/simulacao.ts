// Simulação de operação: contas de capacidade, consumo e o que acontece se uma máquina parar.
// Sem banco e sem tela. É uma estimativa por dados de placa, não um modelo térmico da planta.
import { acimaDoAjuste, avisos, rendimento, type Aviso, type Equip, type Estado, type Leituras, type Ronda } from './regras'

export type Cenario = Record<string, Estado>
export interface Premissas { carga: number; volume: number | null }
export interface MaquinaSim { equip: Equip; tr: number; carga: number; uso: number; queda: number | null; motivo: string | null }
export interface Resultado {
  chillers: MaquinaSim[]          // só os que estão ligados
  capacidade: number; folga: number
  kw: number; estimados: Equip[]; semConsumo: Equip[]
  aquece: number | null           // °C por hora quando falta capacidade
  avisos: Aviso[]
}

/** kW por TR de chiller a ar, quando não há consumo de placa. */
export const KW_POR_TR = 1.2
const RENDIMENTO_MOTOR = 0.88
/** 1 TR = 3.024 kcal/h, ou seja, 3,024 °C por hora em 1 m³ de água. */
const TR_KCAL = 3.024
const MIN_USO = 0.25

const lerNumero = (t: string | null, un: string) => {
  const m = t?.match(new RegExp(`(\\d+(?:\\.\\d{3})*(?:,\\d+)?|\\d+(?:\\.\\d+)?)\\s*(?:${un})\\b`, 'i'))
  if (!m) return null
  const n = Number(/,/.test(m[1]) || /^\d{1,3}(\.\d{3})+$/.test(m[1]) ? m[1].replace(/\./g, '').replace(',', '.') : m[1])
  return n > 0 ? n : null
}
export const capacidadeTR = (e: Equip) => e.grupo === 'chiller' ? lerNumero(e.capacidade, 'TRs?') : null
export function consumoCheio(e: Equip): { kw: number; estimado: boolean } | null {
  if (e.consumo) return { kw: Number(e.consumo), estimado: false }
  const tr = capacidadeTR(e)
  if (tr) return { kw: tr * KW_POR_TR, estimado: true }
  if (e.grupo === 'primaria' || e.grupo === 'secundaria') {
    const cv = lerNumero(e.capacidade, 'cv|hp')
    if (cv) return { kw: cv * 0.7355 / RENDIMENTO_MOTOR, estimado: true }
  }
  return null
}

const ligado = (c: Cenario, k: string) => c[k] === 'ligado'
const bombas = (equips: Equip[], grupo: 'primaria' | 'secundaria', chave: string) => equips.filter(b => b.grupo === grupo && b.liga.includes(chave))
export const comoLeituras = (c: Cenario): Leituras => Object.fromEntries(Object.entries(c).map(([k, estado]) => [k, { estado, valores: {} }]))
export const cenarioDe = (equips: Equip[], ls: Leituras | null): Cenario => Object.fromEntries(equips.map(e => [e.chave, ls?.[e.chave]?.estado ?? 'desligado']))

export interface CargaMedida {
  tr: number
  fora: Equip[]        // ligados que não entraram na conta: falta vazão ou temperatura
  acima: Equip[]       // água saindo acima do ajuste: o prédio pode pedir mais do que isto
  semAjuste: Equip[]   // sem ajuste cadastrado, não dá para saber
  suspeita: boolean    // deu bem mais que a placa: temperatura digitada errada ou vazão diferente
}
const PASSA_DA_PLACA = 1.25
/** Carga que os chillers venciam na leitura, pela vazão de projeto e pela queda de temperatura. */
export function cargaMedida(equips: Equip[], ls: Leituras | null): CargaMedida | null {
  const m: CargaMedida = { tr: 0, fora: [], acima: [], semAjuste: [], suspeita: false }
  let n = 0
  for (const e of equips) if (e.grupo === 'chiller' && ls?.[e.chave]?.estado === 'ligado') {
    const r = rendimento(e, ls[e.chave]), cap = capacidadeTR(e), acima = acimaDoAjuste(e, ls[e.chave])
    if (acima) m.acima.push(e)
    if (r?.tr == null) { m.fora.push(e); continue }
    m.tr += r.tr; n++
    if (acima == null) m.semAjuste.push(e)
    if (cap && r.tr > cap * PASSA_DA_PLACA) m.suspeita = true
  }
  return n ? m : null
}

export type RondaCurta = Pick<Ronda, 'feita_em' | 'leituras'>
/** Maior carga já medida. Leitura que passa da placa não vale: um dedo escorregado viraria o recorde. */
export function maiorCarga(equips: Equip[], rondas: RondaCurta[]): { maior: (CargaMedida & { em: string }) | null; medidas: number; suspeitas: number } {
  let maior: (CargaMedida & { em: string }) | null = null, medidas = 0, suspeitas = 0
  for (const r of rondas) {
    const m = cargaMedida(equips, r.leituras)
    if (!m) continue
    if (m.suspeita) { suspeitas++; continue }
    medidas++
    if (!maior || m.tr > maior.tr) maior = { ...m, em: r.feita_em }
  }
  return { maior, medidas, suspeitas }
}

/** Liga a máquina. Chiller leva junto uma bomba primária e uma secundária, se nenhuma estiver ligada. */
export function ligar(equips: Equip[], c: Cenario, chave: string): Cenario {
  const r: Cenario = { ...c, [chave]: 'ligado' }
  if (equips.find(e => e.chave === chave)?.grupo !== 'chiller') return r
  for (const g of ['primaria', 'secundaria'] as const) {
    const bs = bombas(equips, g, chave)
    const b = bs.some(x => ligado(r, x.chave)) ? null : bs.find(x => r[x.chave] !== 'falha')
    if (b) r[b.chave] = 'ligado'
  }
  return r
}
/** Desliga ou põe em falha. As primárias que ficam sem chiller ligado param junto. */
export function parar(equips: Equip[], c: Cenario, chave: string, estado: 'desligado' | 'falha'): Cenario {
  const r: Cenario = { ...c, [chave]: estado }
  if (equips.find(e => e.chave === chave)?.grupo !== 'chiller') return r
  for (const b of bombas(equips, 'primaria', chave)) if (ligado(r, b.chave) && !b.liga.some(k => ligado(r, k))) r[b.chave] = 'desligado'
  return r
}

export function simular(equips: Equip[], c: Cenario, p: Premissas): Resultado {
  const chillers: MaquinaSim[] = equips.filter(e => e.grupo === 'chiller' && ligado(c, e.chave)).map(e => {
    const tr = capacidadeTR(e)
    const sem = (g: 'primaria' | 'secundaria') => { const bs = bombas(equips, g, e.chave); return bs.length > 0 && !bs.some(b => ligado(c, b.chave)) }
    const motivo = sem('primaria') ? 'sem bomba primária' : sem('secundaria') ? 'sem bomba secundária' : tr == null ? 'sem capacidade em TR no cadastro' : null
    return { equip: e, tr: motivo ? 0 : tr!, carga: 0, uso: 0, queda: null, motivo }
  })
  const capacidade = chillers.reduce((s, m) => s + m.tr, 0), uso = capacidade ? Math.min(1, p.carga / capacidade) : 0
  for (const m of chillers) if (m.tr) { m.uso = uso; m.carga = m.tr * uso; m.queda = m.equip.vazao ? m.carga * TR_KCAL / m.equip.vazao : null }

  let kw = 0
  const estimados: Equip[] = [], semConsumo: Equip[] = []
  for (const e of equips) if (ligado(c, e.chave)) {
    const m = chillers.find(x => x.equip === e)
    if (m?.motivo && capacidadeTR(e) != null) continue   // sem água circulando, o chiller não parte
    const k = consumoCheio(e)
    if (!k) { semConsumo.push(e); continue }
    kw += m ? k.kw * m.uso : k.kw
    if (k.estimado) estimados.push(e)
  }
  const av = avisos(equips, comoLeituras(c))
  if (capacidade && p.carga > 0 && uso < MIN_USO) av.push({ nivel: 'atencao', chave: chillers.find(m => m.tr)!.equip.chave, texto: `Os chillers ligados trabalhariam com ${Math.round(uso * 100)}% da capacidade. Com tão pouca carga, tendem a ligar e desligar toda hora.` })
  const folga = capacidade - p.carga
  return { chillers, capacidade, folga, kw, estimados, semConsumo, aquece: folga < 0 && p.volume ? -folga * TR_KCAL / p.volume : null, avisos: av }
}

const subconjuntos = <T,>(l: T[]) => Array.from({ length: 2 ** l.length }, (_, i) => l.filter((_x, j) => i >> j & 1))
// Mais que isso não existe numa casa de máquinas e a conta explodiria
const LIMITE = 10

/** Conjunto de chillers que atende a carga gastando menos; se nenhum atende, o de maior capacidade. */
export function melhorCombinacao(equips: Equip[], c: Cenario, p: Premissas): { cenario: Cenario; atende: boolean } | null {
  const livres = equips.filter(e => c[e.chave] !== 'falha' && capacidadeTR(e) != null).slice(0, LIMITE)
  if (!livres.length) return null
  const base = livres.reduce((s, e) => parar(equips, s, e.chave, 'desligado'), c)
  let melhor: { cenario: Cenario; r: Resultado; n: number } | null = null
  for (const g of subconjuntos(livres)) {
    const cenario = g.reduce((s, e) => ligar(equips, s, e.chave), base), r = simular(equips, cenario, p), n = g.length
    const m = melhor
    const ganha = !m || (r.folga >= 0 && m.r.folga < 0)
      || (r.folga >= 0 && m.r.folga >= 0 && (r.kw < m.r.kw - 0.05 || (Math.abs(r.kw - m.r.kw) <= 0.05 && n < m.n)))
      || (r.folga < 0 && m.r.folga < 0 && r.capacidade > m.r.capacidade)
    if (ganha) melhor = { cenario, r, n }
  }
  return melhor && { cenario: melhor.cenario, atende: melhor.r.folga >= 0 }
}

export interface SeParar { equip: Equip; falta: number; aquece: number | null; ligar: Equip[]; cobre: boolean; cenario: Cenario; socorro: Cenario }
/** Para cada chiller produzindo: o que falta se ele parar e quais dos desligados cobrem. */
export function seParar(equips: Equip[], c: Cenario, p: Premissas): SeParar[] {
  return simular(equips, c, p).chillers.filter(m => m.tr > 0).map(m => {
    const cenario = parar(equips, c, m.equip.chave, 'falha'), r = simular(equips, cenario, p)
    let lista: Equip[] = [], socorro = cenario, atual = r
    if (r.folga < 0) for (const g of subconjuntos(equips.filter(e => cenario[e.chave] === 'desligado' && capacidadeTR(e) != null).slice(0, LIMITE))) {
      const s = g.reduce((x, e) => ligar(equips, x, e.chave), cenario), rs = simular(equips, s, p)
      const melhora = atual.folga < 0 ? rs.capacidade > atual.capacidade : rs.folga >= 0 && (g.length < lista.length || (g.length === lista.length && rs.capacidade < atual.capacidade))
      if (melhora) { lista = g; socorro = s; atual = rs }
    }
    return { equip: m.equip, falta: Math.max(0, -r.folga), aquece: r.aquece, ligar: lista, cobre: atual.folga >= 0, cenario, socorro }
  })
}
