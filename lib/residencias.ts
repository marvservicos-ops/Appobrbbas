// Residências: controle de manutenção entregue ao cliente sem contrato.
// Regras usadas pela tela da MARV e pelas páginas que o cliente abre pelo QR.

import { diasEntre, formatarData } from '@/lib/datas'

export type TipoServico = 'preventiva' | 'corretiva' | 'filtros' | 'instalacao'

export const TIPOS_SERVICO: { valor: TipoServico; label: string }[] = [
  { valor: 'preventiva', label: 'Manutenção preventiva' },
  { valor: 'corretiva', label: 'Atendimento corretivo' },
  { valor: 'filtros', label: 'Limpeza de filtros' },
  { valor: 'instalacao', label: 'Instalação' },
]
export const nomeServico = (t: TipoServico) => TIPOS_SERVICO.find(x => x.valor === t)?.label ?? t

export interface Residencia {
  id: string
  nome: string
  cliente_nome: string | null
  cliente_telefone: string | null
  endereco: string | null
  observacoes: string | null
  token: string
  ativo: boolean
}

export interface Aparelho {
  id: string
  residencia_id: string
  nome: string
  tipo: string
  marca: string | null
  capacidade_btu: number | null
  tensao: string | null
  refrigerante: string | null
  modelo_interna: string | null
  serie_interna: string | null
  modelo_externa: string | null
  serie_externa: string | null
  data_instalacao: string | null
  garantia_ate: string | null
  nota_path: string | null
  nota_nome: string | null
  intervalo_meses: number
  primeira_preventiva: string | null
  ativo: boolean
}

export interface Servico {
  id: string
  aparelho_id: string
  data: string
  tipo: TipoServico
  empresa: string
  descricao: string | null
  registrado_por: 'marv' | 'cliente'
}

export const DIAS_AVISO = 30

// 'aaaa-mm-dd' somando meses, sem pular mês curto (31/08 + 6 = 28/02)
export function somarMesesData(v: string, n: number): string {
  const [a, m, d] = v.split('-').map(Number)
  const total = a * 12 + (m - 1) + n
  const ano = Math.floor(total / 12), mes = total % 12
  const dia = Math.min(d, new Date(ano, mes + 1, 0).getDate())
  return `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

/** Mais recente primeiro. */
export const ordenarServicos = (s: Servico[]) => [...s].sort((a, b) => b.data.localeCompare(a.data))

export type Nivel = 'atrasada' | 'perto' | 'em_dia' | 'sem_data'
export interface Situacao {
  nivel: Nivel
  texto: string
  /** Versão curta, para dentro do desenho da casa. */
  curto: string
  proxima: string | null
  /** Última preventiva: começo da contagem até a próxima. */
  desde: string | null
  /** Quanto do prazo já passou, de 0 a 1. Sem data para comparar, null. */
  passou: number | null
  ultima: Servico | null
}

/** Só a preventiva conta para o prazo; limpeza de filtros e conserto não. */
export function situacao(ap: Aparelho, servicos: Servico[], hoje: string): Situacao {
  const doAparelho = ordenarServicos(servicos.filter(s => s.aparelho_id === ap.id))
  const ultima = doAparelho[0] ?? null
  const preventiva = doAparelho.find(s => s.tipo === 'preventiva')
  const proxima = preventiva ? somarMesesData(preventiva.data, ap.intervalo_meses) : ap.primeira_preventiva
  const desde = preventiva?.data ?? null
  if (!proxima) return { nivel: 'sem_data', texto: 'Sem preventiva marcada', curto: 'Sem data', proxima: null, desde, passou: null, ultima }
  const total = desde ? diasEntre(desde, proxima) : 0
  const passou = desde && total > 0 ? Math.min(1, Math.max(0, diasEntre(desde, hoje) / total)) : null
  const base = { proxima, desde, passou, ultima }
  const dias = diasEntre(hoje, proxima)
  const n = Math.abs(dias)
  const qtd = `${n} ${n === 1 ? 'dia' : 'dias'}`
  if (dias < 0) return { nivel: 'atrasada', texto: `Preventiva atrasada há ${qtd}`, curto: `Atrasada há ${qtd}`, ...base }
  if (dias === 0) return { nivel: 'perto', texto: 'Preventiva vence hoje', curto: 'Vence hoje', ...base }
  return { nivel: dias <= DIAS_AVISO ? 'perto' : 'em_dia', texto: `${n === 1 ? 'Falta' : 'Faltam'} ${qtd} para a preventiva`, curto: `${n === 1 ? 'Falta' : 'Faltam'} ${qtd}`, ...base }
}

// ── Filtros: o próprio morador limpa, todo mês ──
export const DIAS_FILTRO = 30
/** Dias desde a última limpeza; a preventiva também conta, porque inclui os filtros. */
export function diasFiltro(ap: Aparelho, servicos: Servico[], hoje: string): number | null {
  const s = ordenarServicos(servicos.filter(x => x.aparelho_id === ap.id && (x.tipo === 'filtros' || x.tipo === 'preventiva')))[0]
  return s ? Math.max(0, diasEntre(s.data, hoje)) : null
}

export const PESO_NIVEL: Record<Nivel, number> = { atrasada: 0, perto: 1, sem_data: 2, em_dia: 3 }

export const capacidade = (ap: Aparelho) => ap.capacidade_btu ? `${ap.capacidade_btu.toLocaleString('pt-BR')} BTU/h` : ''
export const resumoAparelho = (ap: Aparelho) => [ap.tipo, ap.marca, capacidade(ap)].filter(Boolean).join(' · ')

function linhasAparelho(ap: Aparelho, ultima: string): string[] {
  const unidade = (rotulo: string, modelo: string | null, serie: string | null) =>
    (modelo || serie) ? `${rotulo}: ${[modelo, serie && `série ${serie}`].filter(Boolean).join(', ')}` : ''
  return [
    `Aparelho: ${[ap.tipo, ap.marca, capacidade(ap), ap.tensao, ap.refrigerante].filter(Boolean).join(', ')}`,
    unidade('Unidade interna', ap.modelo_interna, ap.serie_interna),
    unidade('Unidade externa', ap.modelo_externa, ap.serie_externa),
    ultima,
  ].filter(Boolean)
}

/** Texto pronto para o WhatsApp. O último serviço só entra se o cliente quiser contar. */
export function textoPedido(p: { pedido: 'preventiva' | 'corretiva'; aparelhos: Aparelho[]; servicos: Servico[]; defeito?: string; comUltimo?: boolean }): string {
  const ultimaDe = (ap: Aparelho) => {
    const s = p.comUltimo ? ordenarServicos(p.servicos.filter(x => x.aparelho_id === ap.id))[0] : undefined
    return s ? `Último serviço: ${nomeServico(s.tipo)}, ${formatarData(s.data)}, ${s.empresa}` : ''
  }
  const tipo = p.pedido === 'preventiva' ? 'manutenção preventiva' : 'conserto'
  const varios = p.aparelhos.length > 1
  const partes = [`Olá! Preciso de ${tipo} em ${varios ? `${p.aparelhos.length} aparelhos` : 'um aparelho'} de ar-condicionado.`]
  if (p.pedido === 'corretiva' && p.defeito?.trim()) partes.push(`Defeito: ${p.defeito.trim()}`)
  for (const ap of p.aparelhos) partes.push([`*${ap.nome}*`, ...linhasAparelho(ap, ultimaDe(ap))].join('\n'))
  partes.push('Quando vocês podem atender?')
  return partes.join('\n\n')
}

/** Só números com DDI. Número brasileiro sem o 55 ganha o 55. */
export function numeroWhats(v: string | null | undefined): string {
  const n = (v ?? '').replace(/\D/g, '')
  return n.length === 10 || n.length === 11 ? `55${n}` : n
}
export const linkWhats = (numero: string | null | undefined, texto: string) =>
  `https://wa.me/${numeroWhats(numero)}?text=${encodeURIComponent(texto)}`

/** Hoje em Brasília: no servidor o relógio é UTC. */
export const hojeBrasilia = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

// ── Registro de serviço (mesma conferência na tela e no servidor) ──
export interface DadosServico { data: string; tipo: TipoServico; empresa: string; descricao: string | null }

export function conferirServico(d: { data?: unknown; tipo?: unknown; empresa?: unknown; descricao?: unknown }, hoje: string): { erro: string } | { dados: DadosServico } {
  const data = String(d.data ?? ''), empresa = String(d.empresa ?? '').trim(), descricao = String(d.descricao ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(data)) || data < '2000-01-01') return { erro: 'Informe a data do serviço.' }
  if (data > hoje) return { erro: 'A data do serviço não pode ser no futuro.' }
  const tipo = TIPOS_SERVICO.find(t => t.valor === d.tipo)?.valor
  if (!tipo) return { erro: 'Escolha o tipo de serviço.' }
  if (!empresa) return { erro: 'Informe quem fez o serviço.' }
  if (empresa.length > 120 || descricao.length > 1000) return { erro: 'O texto ficou longo demais.' }
  return { dados: { data, tipo, empresa, descricao: descricao || null } }
}

// ── Agenda do celular (.ics) ──
const icsTexto = (t: string) => t.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n')
// O padrão limita a linha a 75 bytes; a continuação começa com espaço
function dobrar(linha: string): string {
  const partes: string[] = []
  let atual = '', bytes = 0
  for (const c of Array.from(linha)) {
    const b = new TextEncoder().encode(c).length
    if (bytes + b > 73) { partes.push(atual); atual = ''; bytes = 0 }
    atual += c; bytes += b
  }
  return [...partes, atual].join('\r\n ')
}

export function gerarAgenda(eventos: { id: string; data: string; titulo: string; descricao: string; url: string }[]): string {
  const carimbo = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')
  const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MARV//Manutencao//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const e of eventos) {
    const dia = e.data.replace(/-/g, '')
    linhas.push('BEGIN:VEVENT', `UID:${e.id}@marv-manutencao`, `DTSTAMP:${carimbo}`, `DTSTART;VALUE=DATE:${dia}`,
      `SUMMARY:${icsTexto(e.titulo)}`, `DESCRIPTION:${icsTexto(e.descricao)}`, `URL:${e.url}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsTexto(e.titulo)}`, 'TRIGGER:-P7D', 'END:VALARM', 'END:VEVENT')
  }
  linhas.push('END:VCALENDAR')
  return linhas.map(dobrar).join('\r\n') + '\r\n'
}
