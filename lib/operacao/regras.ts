// Operação de planta: tipos, conferência das leituras e avisos.
// Sem acesso a banco nem a tela, para servir ao app, ao link do técnico e às rotas.

export type Estado = 'ligado' | 'desligado' | 'falha'
export type Grupo = 'chiller' | 'primaria' | 'secundaria' | 'vrf' | 'outro'
export interface Campo { id: string; nome: string; un: string; min?: number | null; max?: number | null; ajuste?: number | null }
export interface Planta {
  id: string; contrato_id: string; nome: string; desenho_path: string | null
  intervalo_min: number; hora_inicio: string | null; hora_fim: string | null
  // Só existem depois da migração 2026_12_27_operacao_simulacao.sql
  volume_agua?: number | null; tarifa?: number | null
}
export interface Equip {
  id: string; planta_id: string; chave: string; grupo: Grupo; nome: string
  marca: string | null; modelo: string | null; serie: string | null; capacidade: string | null
  atende: string | null; dados: string | null; liga: string[]; par: string | null
  vazao: number | null; campos: Campo[]; ativo: boolean; ordem: number
  consumo?: number | null
}
export interface Leitura { estado: Estado; valores?: Record<string, number> }
export type Leituras = Record<string, Leitura>
export interface Ronda {
  id: string; planta_id: string; feita_em: string; leituras: Leituras; observacao: string | null
  tecnico_id: string | null; autor_nome: string; editada_em: string | null; editada_por: string | null
}
export type TipoAviso = 'falha' | 'max' | 'min' | 'ajuste' | 'inverso' | 'sem_primaria' | 'sem_secundaria' | 'bomba_sobra' | 'par_duas' | 'par_nenhuma'
export interface Aviso { nivel: 'grave' | 'atencao'; texto: string; chave: string; tipo?: TipoAviso; campo?: Campo; valor?: number }

export const GRUPOS: { id: Grupo; nome: string }[] = [
  { id: 'chiller', nome: 'Chillers' },
  { id: 'primaria', nome: 'Bombas primárias' },
  { id: 'secundaria', nome: 'Bombas secundárias' },
  { id: 'vrf', nome: 'VRFs' },
  { id: 'outro', nome: 'Outros' },
]
export const ESTADOS: { id: Estado; nome: string }[] = [
  { id: 'desligado', nome: 'Desligado' }, { id: 'ligado', nome: 'Ligado' }, { id: 'falha', nome: 'Em falha' },
]
/** Bomba é feminino: "ligada", "desligada". */
export const nomeEstado = (e: Estado, grupo?: Equip['grupo']) => { const n = ESTADOS.find(x => x.id === e)!.nome; return grupo === 'primaria' || grupo === 'secundaria' ? n.replace(/ado$/, 'ada') : n }
export const CAMPOS_CHILLER: Campo[] = [
  { id: 'entrada', nome: 'Entrada de água', un: '°C' }, { id: 'saida', nome: 'Saída de água', un: '°C' },
]
export const num1 = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const comUnidade = (n: number, un: string) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}${un ? ' ' + un : ''}`

const ehTemp = (c: Campo) => /°\s*c/i.test(c.un)
/** Número impossível para o campo (dedo escorregou: 72 em vez de 7,2). */
export function valorImpossivel(c: Campo, v: number): boolean {
  return !Number.isFinite(v) || Math.abs(v) > 1e6 || (ehTemp(c) && (v < -10 || v > 60))
}

/** Confere o que chegou do celular contra o cadastro; devolve só o que é conhecido. */
export function conferirRonda(equips: Equip[], corpo: any, opcoes: { agora?: number; semPrazo?: boolean } = {}):
  { ok: true; feita_em: string; leituras: Leituras; observacao: string | null } | { ok: false; erro: string } {
  const agora = opcoes.agora ?? Date.now(), feita = new Date(corpo?.feita_em ?? '').getTime()
  if (Number.isNaN(feita)) return { ok: false, erro: 'Informe a hora da leitura.' }
  if (feita > agora + 5 * 60000) return { ok: false, erro: 'A hora da leitura está no futuro.' }
  if (!opcoes.semPrazo && feita < agora - 48 * 3600000) return { ok: false, erro: 'Só dá para lançar leituras das últimas 48 horas.' }
  const leituras: Leituras = {}
  for (const e of equips) {
    if (!e.ativo) continue
    const l = corpo?.leituras && Object.prototype.hasOwnProperty.call(corpo.leituras, e.chave) ? corpo.leituras[e.chave] : null
    if (!l || !ESTADOS.some(s => s.id === l.estado)) return { ok: false, erro: `Diga se ${e.nome} está ligado ou desligado.` }
    const valores: Record<string, number> = {}
    if (l.estado !== 'desligado') for (const c of e.campos) {
      const v = l.valores?.[c.id]
      if (v == null) continue
      if (typeof v !== 'number' || valorImpossivel(c, v)) return { ok: false, erro: `Confira ${c.nome.toLowerCase()} de ${e.nome}.` }
      valores[c.id] = v
    }
    leituras[e.chave] = { estado: l.estado, valores }
  }
  const obs = typeof corpo?.observacao === 'string' ? corpo.observacao.trim().slice(0, 2000) : ''
  return { ok: true, feita_em: new Date(feita).toISOString(), leituras, observacao: obs || null }
}

/** Temperatura em que o chiller está ajustado para entregar a água (guardada na leitura de saída). */
export const ajusteAgua = (e: Equip) => e.grupo === 'chiller' ? e.campos.find(c => c.id === 'saida')?.ajuste ?? null : null
/** Folga normal do controle do chiller em torno do ajuste. */
const TOLERANCIA_AJUSTE = 1
/** Chiller ligado que não consegue baixar a água até o ajuste; null = não dá para saber. */
export function acimaDoAjuste(e: Equip, l?: Leitura): boolean | null {
  const a = ajusteAgua(e), v = l?.valores?.saida
  return a == null || v == null || l?.estado !== 'ligado' ? null : v > a + TOLERANCIA_AJUSTE
}

/** Queda de temperatura da água no chiller e capacidade estimada pela vazão de projeto. */
export function rendimento(e: Equip, l?: Leitura): { queda: number; tr: number | null } | null {
  const a = l?.valores?.entrada, b = l?.valores?.saida
  if (e.grupo !== 'chiller' || l?.estado !== 'ligado' || a == null || b == null) return null
  const queda = Math.round((a - b) * 100) / 100
  return { queda, tr: e.vazao && queda > 0 ? Math.round(e.vazao * queda / 3.024) : null }
}

/** O que merece olhar na leitura. Não decide nada: só aponta. */
export function avisos(equips: Equip[], ls: Leituras): Aviso[] {
  const out: Aviso[] = [], ativos = equips.filter(e => e.ativo && ls[e.chave])
  const est = (c: string) => ls[c]?.estado, ligado = (c: string) => est(c) === 'ligado'
  const por = (tipo: TipoAviso, nivel: Aviso['nivel'], e: Equip, texto: string, campo?: Campo, valor?: number) => out.push({ nivel, texto, chave: e.chave, tipo, campo, valor })
  for (const e of ativos) {
    const l = ls[e.chave]
    if (l.estado === 'falha') por('falha', 'grave', e, `${e.nome} está em falha.`)
    if (l.estado !== 'desligado') for (const c of e.campos) {
      const v = l.valores?.[c.id]
      if (v == null) continue
      if (c.max != null && v > c.max) por('max', 'atencao', e, `${e.nome}: ${c.nome.toLowerCase()} em ${comUnidade(v, c.un)}, acima do limite de ${comUnidade(c.max, c.un)}.`, c, v)
      if (c.min != null && v < c.min) por('min', 'atencao', e, `${e.nome}: ${c.nome.toLowerCase()} em ${comUnidade(v, c.un)}, abaixo do limite de ${comUnidade(c.min, c.un)}.`, c, v)
    }
    if (e.grupo === 'chiller' && l.estado === 'ligado') {
      const saida = e.campos.find(c => c.id === 'saida')
      // acima do limite já saiu no aviso de cima
      if (acimaDoAjuste(e, l) && !(saida?.max != null && l.valores!.saida > saida.max)) por('ajuste', 'atencao', e, `${e.nome}: água saindo a ${comUnidade(l.valores!.saida, '°C')}, acima do ajuste de ${comUnidade(saida!.ajuste!, '°C')}. Ou acabou de partir, ou o prédio pede mais do que ele entrega, ou ele está rendendo menos.`, saida, l.valores!.saida)
      const r = rendimento(e, l)
      if (r && r.queda <= 0) por('inverso', 'grave', e, `${e.nome} está ligado, mas a água não sai mais fria do que entra.`)
      for (const [g, n] of [['primaria', 'primária'], ['secundaria', 'secundária']] as const) {
        const bs = ativos.filter(b => b.grupo === g && b.liga.includes(e.chave))
        if (bs.length && !bs.some(b => ligado(b.chave))) por(g === 'primaria' ? 'sem_primaria' : 'sem_secundaria', g === 'primaria' ? 'grave' : 'atencao', e, `${e.nome} está ligado sem nenhuma bomba ${n} ligada.`)
      }
    }
    if (e.grupo === 'primaria' && l.estado === 'ligado' && e.liga.length && !e.liga.some(ligado)) por('bomba_sobra', 'atencao', e, `${e.nome} está ligada com o chiller parado.`)
    const p = e.par ? ativos.find(x => x.chave === e.par) : null
    if (p && e.chave < p.chave) {
      if (ligado(e.chave) && ligado(p.chave)) por('par_duas', 'atencao', e, `${e.nome} e ${p.nome} estão ligadas ao mesmo tempo, e uma é reserva da outra.`)
      if (!ligado(e.chave) && !ligado(p.chave)) por('par_nenhuma', 'grave', e, `${e.nome} e ${p.nome} estão paradas${e.atende ? `: ${e.atende} sem bomba` : ''}.`)
    }
  }
  return out.sort((a, b) => Number(b.nivel === 'grave') - Number(a.nivel === 'grave'))
}

export const TOLERANCIA_MIN = 15
export const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
/** Situação da próxima leitura. Usa o relógio de quem está olhando (Brasil). */
export function situacao(p: Pick<Planta, 'intervalo_min' | 'hora_inicio' | 'hora_fim'>, ultima: string | null, agora = new Date()):
  { tipo: 'sem' | 'em_dia' | 'atrasada' | 'fora'; minutos: number | null } {
  const min = ultima ? Math.max(0, Math.floor((agora.getTime() - new Date(ultima).getTime()) / 60000)) : null
  const limite = p.intervalo_min + TOLERANCIA_MIN
  if (p.hora_inicio && p.hora_fim) {
    const a = minutos(p.hora_inicio), b = minutos(p.hora_fim), t = agora.getHours() * 60 + agora.getMinutes()
    const desde = (t - a + 1440) % 1440, turno = (b - a + 1440) % 1440 || 1440
    if (desde > turno) return { tipo: 'fora', minutos: min }
    // no começo do turno a última leitura é do turno anterior: conta a partir da abertura
    if (min == null || min > desde) return { tipo: desde > TOLERANCIA_MIN ? (min == null ? 'sem' : 'atrasada') : 'em_dia', minutos: min }
  }
  if (min == null) return { tipo: 'sem', minutos: null }
  return { tipo: min > limite ? 'atrasada' : 'em_dia', minutos: min }
}
export function haQuanto(min: number): string {
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  if (min < 1440) return `há ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`
  const d = Math.floor(min / 1440); return `há ${d} ${d === 1 ? 'dia' : 'dias'}`
}
export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Arquivo preparado da planta (equipamentos + 3D). */
export interface ArquivoPlanta { nome: string; equipamentos: Omit<Equip, 'id' | 'planta_id' | 'ativo' | 'ordem'>[]; desenho: string | null }
export function lerArquivoPlanta(texto: string): ArquivoPlanta {
  let d: any
  try { d = JSON.parse(texto) } catch { throw new Error('Este arquivo não é de uma planta preparada para a operação.') }
  if (d?.formato !== 'marv-operacao' || d.versao !== 1 || !Array.isArray(d.equipamentos) || !d.equipamentos.length) throw new Error('Este arquivo não é de uma planta preparada para a operação.')
  const t = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : null
  const chaves = new Set<string>()
  const equipamentos = d.equipamentos.map((e: any) => {
    const chave = t(e.chave), nome = t(e.nome)
    if (!chave || !/^\w{1,40}$/.test(chave) || !nome || chaves.has(chave) || !GRUPOS.some(g => g.id === e.grupo)) throw new Error('O arquivo tem um equipamento sem identificação válida.')
    chaves.add(chave)
    return { chave, nome, grupo: e.grupo as Grupo, marca: t(e.marca), modelo: t(e.modelo), serie: t(e.serie), capacidade: t(e.capacidade), atende: t(e.atende), dados: t(e.dados),
      liga: Array.isArray(e.liga) ? e.liga.filter((x: unknown) => typeof x === 'string') : [], par: t(e.par), vazao: typeof e.vazao === 'number' && e.vazao > 0 ? e.vazao : null,
      consumo: typeof e.consumo === 'number' && e.consumo > 0 ? e.consumo : null,
      campos: Array.isArray(e.campos) ? e.campos.filter((c: any) => t(c?.id) && t(c?.nome)).map((c: any) => ({ id: c.id, nome: c.nome, un: t(c.un) ?? '', min: c.min ?? null, max: c.max ?? null, ...(typeof c.ajuste === 'number' ? { ajuste: c.ajuste } : {}) })) : [] }
  })
  return { nome: t(d.nome) ?? 'Planta', equipamentos, desenho: t(d.desenho) }
}
