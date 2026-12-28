// Resumo de um dia da operação: contas em cima das leituras, sem banco e sem tela.
// Cada leitura vale até a próxima. Se a próxima não veio a tempo, vale por um intervalo e o resto do período fica "sem leitura".
import { TOLERANCIA_MIN, avisos, comUnidade, minutos, rendimento, type Aviso, type Campo, type Equip, type Estado, type Planta, type Ronda } from './regras'
import { capacidadeTR, consumoCheio, maiorCarga } from './simulacao'

const MIN = 60000
/** A planta fica no Brasil: o dia e as horas são sempre os de Brasília, mesmo com o relatório gerado no servidor (UTC). */
export const FUSO = 'America/Sao_Paulo'
export const meiaNoite = (dia: string) => new Date(`${dia}T00:00:00-03:00`).getTime()
export interface Trecho { de: number; ate: number; estado: Estado | null }
export interface Faixa { campo: Campo; min: number; media: number; max: number; n: number }
export interface MaquinaDia { equip: Equip; trechos: Trecho[]; ligado: number; falha: number; faixas: Faixa[]; serie: { t: number; ligado: boolean; partida: boolean; valores: Record<string, number> }[] }
export interface Ocorrencia { id: string; chave: string; nivel: Aviso['nivel']; texto: string }
export interface Resumo {
  ini: number; fim: number            // janela mostrada nos gráficos
  ate: number                         // até onde o dia já passou
  passo: number                       // maior distância entre leituras seguidas, em ms
  ultima: number | null               // hora da última leitura do dia
  feitas: number; esperadas: number; autores: string[]
  buracos: { de: number; ate: number }[]
  maquinas: MaquinaDia[]
  ocorrencias: Ocorrencia[]
  observacoes: { id: string; em: string; autor: string; texto: string }[]
  emFalha: Equip[]; operaram: MaquinaDia[]; saidaMedia: number | null
  kwh: number; semConsumo: Equip[]
  carga: { tr: number; em: string } | null
}

export const horas = (min: number) => { const h = Math.round(min / 30) / 2; return min > 0 && h === 0 ? 'menos de 0,5 h' : `${h.toLocaleString('pt-BR')} h` }
export const horaMs = (t: number, fimDoDia?: number) => { const h = new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: FUSO }); return t === fimDoDia && h === '00:00' ? '24:00' : h }
export const lista = (l: string[]) => l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`

/** Minutos do dia em que se espera leitura. */
export function horariosEsperados(p: Pick<Planta, 'intervalo_min' | 'hora_inicio' | 'hora_fim'>): number[] {
  const a = p.hora_inicio ? minutos(p.hora_inicio) : 0
  const turno = p.hora_inicio && p.hora_fim ? (minutos(p.hora_fim) - a + 1440) % 1440 || 1439 : 1439
  const out: number[] = []
  for (let m = 0; m <= turno; m += p.intervalo_min) out.push((a + m) % 1440)
  return out.sort((x, y) => x - y)
}

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const media = (l: number[]) => l.reduce((s, v) => s + v, 0) / l.length

/** Tempo que o chiller tem para gelar a água depois de ligar. */
const PARTIDA_MIN = 45
/** Sem leitura anterior que mostre a hora de ligar, só se procura partida no começo do turno. */
const ABERTURA_MIN = 120
const DA_PARTIDA: Aviso['tipo'][] = ['max', 'ajuste', 'inverso']
const ehAgua = (id?: string) => id === 'entrada' || id === 'saida'

/** Horas das leituras feitas com o chiller recém-ligado, quando a água ainda não gelou: não valem para média nem para ocorrência de temperatura. */
function partidasDe(e: Equip, ordem: Ronda[], inicioDia: number, abertura: number | null, passo: number): Set<number> {
  const out = new Set<number>()
  if (e.grupo !== 'chiller') return out
  const ls = ordem.filter(r => r.leituras[e.chave]).map(r => ({ t: new Date(r.feita_em).getTime(), l: r.leituras[e.chave] }))
  // Ninguém viu ligar: conta como partida se for no começo do turno e a água estiver mais quente do que ficou depois
  const parece = (i: number) => {
    const { t, l } = ls[i], v = l.valores?.saida
    if (abertura == null || v == null || t < inicioDia || Math.abs(t - abertura) > ABERTURA_MIN * MIN) return false
    const depois = ls.filter(x => x.t - t >= PARTIDA_MIN * MIN && x.l.estado === 'ligado' && x.l.valores?.saida != null).map(x => x.l.valores!.saida)
    return !depois.length || v > media(depois) + 1
  }
  let ligou: number | null = null
  ls.forEach(({ t, l }, i) => {
    if (l.estado !== 'ligado') { ligou = null; return }
    const ant = ls[i - 1], perto = ant && t - ant.t <= passo
    if (perto ? ant.l.estado !== 'ligado' : (!ant || ant.t < inicioDia || ant.l.estado !== 'ligado') && parece(i)) ligou = t
    if (ligou != null && t - ligou < PARTIDA_MIN * MIN) out.add(t)
  })
  return out
}

function ocorrenciasDe(equips: Equip[], doDia: Ronda[], partidas: Map<string, Set<number>>): Ocorrencia[] {
  const grupos = new Map<string, { a: Aviso; vezes: string[]; pior: number | null }>()
  for (const r of doDia) for (const a of avisos(equips, r.leituras)) {
    if (DA_PARTIDA.includes(a.tipo) && (!a.campo || ehAgua(a.campo.id)) && partidas.get(a.chave)?.has(new Date(r.feita_em).getTime())) continue
    const id = `${a.chave}:${a.tipo}:${a.campo?.id ?? ''}`, g = grupos.get(id) ?? { a, vezes: [], pior: null }
    g.vezes.push(r.feita_em)
    if (a.valor != null) g.pior = g.pior == null ? a.valor : a.tipo === 'min' ? Math.min(g.pior, a.valor) : Math.max(g.pior, a.valor)
    grupos.set(id, g)
  }
  const nome = (k?: string | null) => equips.find(e => e.chave === k)?.nome ?? ''
  return Array.from(grupos, ([id, { a, vezes, pior }]) => {
    const e = equips.find(x => x.chave === a.chave)!, c = a.campo, un = (n: number) => comUnidade(n, c?.un ?? '')
    const o: Record<NonNullable<Aviso['tipo']>, string> = {
      falha: `${e.nome} em falha`,
      max: `${e.nome}: ${c?.nome.toLowerCase()} acima do limite de ${un(c?.max ?? 0)}`,
      min: `${e.nome}: ${c?.nome.toLowerCase()} abaixo do limite de ${un(c?.min ?? 0)}`,
      ajuste: `${e.nome}: água saindo acima do ajuste de ${un(c?.ajuste ?? 0)}`,
      inverso: `${e.nome} ligado sem resfriar a água`,
      sem_primaria: `${e.nome} ligado sem bomba primária ligada`,
      sem_secundaria: `${e.nome} ligado sem bomba secundária ligada`,
      bomba_sobra: `${e.nome} ligada com o chiller parado`,
      par_duas: `${e.nome} e ${nome(e.par)} ligadas ao mesmo tempo`,
      par_nenhuma: `${e.nome} e ${nome(e.par)} paradas ao mesmo tempo`,
    }
    const h = (iso: string) => horaMs(new Date(iso).getTime())
    const quando = vezes.length === 1 ? `na leitura das ${h(vezes[0])}` : `em ${vezes.length} leituras, entre ${h(vezes[0])} e ${h(vezes[vezes.length - 1])}`
    return { id, chave: a.chave, nivel: a.nivel, texto: `${maiuscula(o[a.tipo!])}, ${quando}${pior != null ? `. Chegou a ${un(pior)}` : ''}.` }
  }).sort((a, b) => Number(b.nivel === 'grave') - Number(a.nivel === 'grave'))
}

/** `rondas` traz as do dia e, se houver, a última de antes da meia-noite. `inicioDia` e `fimDia` são as duas meias-noites. */
export function resumoDoDia(planta: Planta, todos: Equip[], rondas: Ronda[], inicioDia: number, fimDia: number, agora = Date.now()): Resumo {
  const em = (r: Ronda) => new Date(r.feita_em).getTime()
  const ordem = rondas.filter(r => em(r) < fimDia).sort((a, b) => em(a) - em(b)), doDia = ordem.filter(r => em(r) >= inicioDia)
  const intervalo = planta.intervalo_min * MIN, passo = intervalo + TOLERANCIA_MIN * MIN, ate = Math.max(inicioDia, Math.min(agora, fimDia))
  // Só quem foi lido no dia, mesmo que tenha saído de uso depois
  const equips = todos.filter(e => doDia.length ? doDia.some(r => r.leituras[e.chave]) : e.ativo).map(e => ({ ...e, ativo: true }))

  const vale = ordem.map((r, i) => {
    const t = em(r), prox = ordem[i + 1] ? em(ordem[i + 1]) : null
    return { r, de: Math.max(t, inicioDia), ate: Math.min(prox != null && prox - t <= passo ? prox : Math.min(t + intervalo, prox ?? Infinity), ate) }
  }).filter(v => v.ate > v.de)

  const esperados = horariosEsperados(planta), a = planta.hora_inicio ? minutos(planta.hora_inicio) : 0, b = planta.hora_fim ? minutos(planta.hora_fim) : 0
  const diurno = Boolean(planta.hora_inicio && planta.hora_fim) && a < b
  const turnos: [number, number][] = !planta.hora_inicio || a === b ? [[0, 1440]] : diurno ? [[a, b]] : [[0, b], [a, 1440]]

  const buracos: Resumo['buracos'] = []
  if (doDia.length) for (const [x, y] of turnos) {
    let t = inicioDia + x * MIN
    const fim = Math.min(inicioDia + y * MIN, ate)
    for (const v of [...vale.filter(v => v.ate > t && v.de < fim), { de: fim, ate: fim }]) {
      if (v.de - t > TOLERANCIA_MIN * MIN) buracos.push({ de: t, ate: v.de })
      t = Math.max(t, v.ate)
    }
  }

  const partidas = new Map(equips.map(e => [e.chave, partidasDe(e, ordem, inicioDia, planta.hora_inicio ? inicioDia + a * MIN : null, passo)]))
  const maquinas = equips.map((equip): MaquinaDia => {
    const trechos: Trecho[] = []
    let t = inicioDia
    const junta = (n: Trecho) => { const u = trechos[trechos.length - 1]; if (u && u.estado === n.estado && u.ate === n.de) u.ate = n.ate; else if (n.ate > n.de) trechos.push(n) }
    for (const v of vale) { junta({ de: t, ate: v.de, estado: null }); junta({ de: v.de, ate: v.ate, estado: v.r.leituras[equip.chave]?.estado ?? null }); t = v.ate }
    junta({ de: t, ate, estado: null })
    const soma = (s: Estado) => trechos.reduce((n, x) => n + (x.estado === s ? x.ate - x.de : 0), 0) / MIN
    const serie = doDia.filter(r => r.leituras[equip.chave]).map(r => { const l = r.leituras[equip.chave]; return { t: em(r), ligado: l.estado === 'ligado', partida: partidas.get(equip.chave)!.has(em(r)), valores: l.valores ?? {} } })
    const faixas = equip.campos.map(campo => ({ campo, v: serie.filter(s => s.ligado && !(s.partida && ehAgua(campo.id)) && s.valores[campo.id] != null).map(s => s.valores[campo.id]) }))
      .filter(f => f.v.length).map(({ campo, v }) => ({ campo, min: Math.min(...v), max: Math.max(...v), media: media(v), n: v.length }))
    return { equip, trechos, ligado: soma('ligado'), falha: soma('falha'), faixas, serie }
  })
  const esteve = (m: MaquinaDia, s: Estado) => doDia.some(r => r.leituras[m.equip.chave]?.estado === s) || m.trechos.some(x => x.estado === s)

  // Chiller gasta conforme a carga medida na leitura; sem as temperaturas, conta como plena carga
  let kwh = 0
  const semConsumo: Equip[] = []
  for (const m of maquinas) {
    if (!m.ligado) continue
    const k = consumoCheio(m.equip), cap = capacidadeTR(m.equip)
    if (!k) { semConsumo.push(m.equip); continue }
    for (const v of vale) {
      const l = v.r.leituras[m.equip.chave]
      if (l?.estado !== 'ligado') continue
      const tr = rendimento(m.equip, l)?.tr
      kwh += k.kw * (cap && tr != null ? Math.min(1, tr / cap) : 1) * (v.ate - v.de) / (60 * MIN)
    }
  }

  const naJanela = doDia.map(em), hora = 60 * MIN
  const ini = diurno ? Math.floor(Math.min(inicioDia + a * MIN, ...naJanela) / hora) * hora : inicioDia
  const fim = diurno ? Math.min(fimDia, Math.ceil(Math.max(inicioDia + b * MIN, ...vale.map(v => v.ate)) / hora) * hora) : fimDia
  const saidas = maquinas.filter(m => m.equip.grupo === 'chiller').flatMap(m => m.serie.filter(s => s.ligado && !s.partida && s.valores.saida != null).map(s => s.valores.saida))
  const maior = maiorCarga(equips, doDia).maior
  return {
    ini, fim, ate, passo, ultima: naJanela.length ? naJanela[naJanela.length - 1] : null, feitas: doDia.length, esperadas: esperados.filter(m => inicioDia + m * MIN <= ate).length, buracos,
    autores: Array.from(new Set(doDia.map(r => r.autor_nome).filter(Boolean))), maquinas, ocorrencias: ocorrenciasDe(equips, doDia, partidas),
    observacoes: doDia.filter(r => r.observacao).map(r => ({ id: r.id, em: r.feita_em, autor: r.autor_nome, texto: r.observacao! })),
    emFalha: maquinas.filter(m => esteve(m, 'falha')).map(m => m.equip), operaram: maquinas.filter(m => m.equip.grupo === 'chiller' && esteve(m, 'ligado')),
    saidaMedia: saidas.length ? media(saidas) : null, kwh, semConsumo, carga: maior && { tr: maior.tr, em: maior.em },
  }
}

/** O dia em uma ou duas frases. Diz sempre a verdade sobre falhas, mesmo que a linha da ocorrência tenha sido tirada do relatório. */
export function fraseDoDia(r: Resumo): string {
  if (!r.feitas) return 'Nenhuma leitura neste dia.'
  const op = r.operaram.length ? `Água gelada produzida por ${lista(r.operaram.map(m => `${m.equip.nome} (${horas(m.ligado)})`))}.` : 'Nenhum chiller ligado nas leituras.'
  const f = r.emFalha.length ? `Em falha durante o dia: ${lista(r.emFalha.map(e => e.nome))}.` : 'Nenhum equipamento em falha nas leituras.'
  return `${op} ${f}`
}

/** O que foi escolhido para um dia. Ocorrência entra no relatório por padrão; observação de técnico, só se marcada. */
export interface Escolhas { comentario: string; marcas: Record<string, boolean> }
export const noRelatorio = (e: Escolhas, id: string, padrao: boolean) => e.marcas[id] ?? padrao
