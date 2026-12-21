// Propostas comerciais: tipos, textos padrão MARV e cálculos.
// Puro (sem navegador nem Supabase) para valer na tela e nos três exportes.

import { MARCA, anosDeEmpresa } from './marca'

export type TipoProposta = 'servico_obra' | 'contrato_manutencao'
export type StatusProposta = 'rascunho' | 'enviada' | 'aprovada' | 'recusada'
export type Recorrencia = 'unico' | 'mensal'

export interface Elaborador { nome: string; detalhe: string }
export interface ItemParque { classe: string; quantidade: string; detalhe: string; periodicidade: string }
export interface ItemPreco { item: string; descricao: string; unidade: string; quantidade: number; valor_unitario: number }

export interface Proposta {
  id?: string
  created_at?: string
  updated_at?: string
  numero: string
  revisao: number
  data_emissao: string
  tipo: TipoProposta
  status: StatusProposta
  incluir_capa_contracapa: boolean

  cliente_id: string | null
  cliente_nome: string
  cliente_contato_nome: string
  cliente_contato_cargo: string
  cliente_telefone: string
  cliente_celular: string
  cliente_email: string
  cliente_logo_url: string | null

  unidade_nome: string
  endereco_local: string
  setor_alvo: string
  foto_local_url: string | null

  elaboradores: Elaborador[]
  assunto: string
  texto_abertura: string

  foto_equipamento_url: string | null
  equipamento_existente_titulo: string
  diagnostico_tecnico: string
  especificacao_proposta: string
  tem_datasheet_anexo: boolean
  datasheet_url: string | null
  parque_equipamentos: ItemParque[]
  incluir_quem_somos: boolean
  incluir_consideracoes: boolean
  consideracoes_preliminares: string[]
  escopo_incluso: string[]
  fora_de_escopo: string[]

  itens_preco: ItemPreco[]
  valor_total: number
  recorrencia_preco: Recorrencia

  condicao_pagamento: string
  validade_dias: number | null
  prazo_entrega_material: string
  tempo_execucao_servico: string
  vigencia_contrato: string
  sla_emergencial: string
  horario_execucao: string
  garantia: string

  observacoes_internas: string
}

export const TIPO_LABEL: Record<TipoProposta, string> = {
  servico_obra: 'Serviço / Peça / Obra',
  contrato_manutencao: 'Contrato Mensal PMOC / CAG',
}

export const STATUS_LABEL: Record<StatusProposta, string> = {
  rascunho: 'Rascunho',
  enviada: 'Enviada',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
}

export const ELABORADORES_PADRAO: Elaborador[] = [
  { nome: 'Eng. Marcelo Lopes Leal', detalhe: 'marcelo@marvservicos.com.br · (21) 98755-5049 · CREA-RJ' },
  { nome: 'Eng. João Victor Leal', detalhe: 'Eng. Mecânico & Seg. do Trabalho · (21) 98905-0030 · CREA-RJ' },
]

// ─── Textos padrão por tipo ────────────────────────────────────────────────
// "Título: texto" vira título em negrito nos exportes (ver separarTitulo).

const PADRAO_OBRA = {
  assunto: 'Fornecimento e instalação de equipamento no sistema de climatização',
  texto_abertura: 'Em atendimento à solicitação de V. Sas., apresentamos nossa proposta técnica e comercial para a execução dos serviços e fornecimentos no sistema de climatização abaixo especificados.',
  consideracoes_preliminares: [
    'Esta proposta foi elaborada com base nas informações técnicas recebidas e/ou na vistoria técnica realizada no local.',
    'Para serviços de grande monta que exijam movimentação especial, içamento (munck/guindaste) ou logística extraordinária não discriminada na planilha, os recursos serão previamente alinhados entre as partes sob o gerenciamento técnico da MARV.',
    'Atividades contínuas de operação ou manutenção preventiva não discriminadas nesta proposta não estão inclusas neste escopo.',
    'A liberação de acesso, autorizações prediais, desligamentos programados e condições adequadas para execução dos serviços ficarão sob coordenação da contratante.',
  ],
  escopo_incluso: [
    'Fornecimento: equipamentos e materiais de instalação conforme a especificação técnica desta proposta.',
    'Mão de obra especializada: desmontagem controlada, montagem, alinhamento e comissionamento.',
    'Testes e medições: testes elétricos e térmicos com instrumentos calibrados (RBC) e registro dos resultados.',
    'Entrega limpa: proteção prévia da área de trabalho e limpeza final ao término da atividade.',
  ],
  fora_de_escopo: [
    'Alimentação elétrica principal do sistema com suas proteções externas e aterramento exclusivo.',
    'Serviços elétricos externos ao equipamento alvo.',
    'Redes ou pontos externos de dreno não discriminados no escopo.',
    'Serviços de construção civil, alvenaria, gesso/forro, marcenaria ou pintura de qualquer natureza.',
    'Pontos estruturais de suportação para unidades evaporadoras/condensadoras não previstos.',
    'Qualquer serviço adicional ou alteração solicitada após a aprovação desta proposta (será objeto de alinhamento e aprovação prévia entre as partes).',
  ],
  itens_preco: [
    { item: '01', descricao: 'Fornecimento do equipamento / peça (conforme especificação técnica)', unidade: 'un', quantidade: 1, valor_unitario: 0 },
    { item: '02', descricao: 'Mão de obra especializada de instalação, ajustes, testes e entrega limpa', unidade: 'vb', quantidade: 1, valor_unitario: 0 },
  ] as ItemPreco[],
  parque_equipamentos: [] as ItemParque[],
  recorrencia_preco: 'unico' as Recorrencia,
  incluir_capa_contracapa: false,
}

const PADRAO_CONTRATO = {
  assunto: 'Manutenção Preventiva, PMOC & Operação HVAC',
  texto_abertura: 'Em atendimento à solicitação de V. Sas., apresentamos nossa proposta técnica e comercial para a prestação de serviços contínuos de manutenção preventiva programada conforme PMOC (Lei nº 13.589/2018 e ABNT NBR 13971) e atendimento corretivo sob demanda do sistema de climatização da unidade abaixo identificada.',
  consideracoes_preliminares: [
    'Esta proposta foi elaborada com base no levantamento do parque de equipamentos informado pela contratante e/ou na vistoria técnica realizada no local.',
    'As quantidades do parque serão confirmadas no inventário inicial; divergências relevantes serão ajustadas de comum acordo entre as partes.',
    'A liberação de acesso, autorizações prediais e janelas de desligamento programado ficarão sob coordenação da contratante.',
    'Manutenções corretivas extraordinárias e fornecimento de peças serão tratados mediante orçamento específico e aprovação prévia da contratante.',
  ],
  escopo_incluso: [
    'Implantação & governança legal: elaboração e atualização anual do PMOC com emissão de ART (CREA-RJ), inventário completo e etiquetagem patrimonial com QR Code em cada equipamento, integrada ao sistema digital marv-gestão.',
    'Preventivas programadas: rotinas mensal, trimestral, semestral e anual conforme NBR 13971 e manuais dos fabricantes (adotando sempre o critério mais rigoroso em Chillers e VRF), com rodízio programado de lavagem profunda de serpentinas e turbinas.',
    'Rigor técnico & ESG: higienização exclusiva com bactericidas/fungicidas registrados na ANVISA, medições elétricas e térmicas (diferencial de temperatura, tensão, corrente e pressões) com instrumentos calibrados RBC e recolhimento ambiental de fluidos refrigerantes.',
    'Transparência & gestão: relatório fotográfico e técnico mensal (antes/depois, medições tabuladas e resumo executivo) em até 48h após a conclusão das preventivas, e Reunião Executiva Trimestral (QBR · 20 min).',
    'Equipe & documentação: mão de obra CLT especializada com supervisão de engenharia própria; ASO, PGR, PCMSO, NR-10, NR-35, EPIs com CA e gestão em portais de terceiros.',
    'Insumos e logística: produtos de higienização homologados pela ANVISA, pastilhas sanitizantes de bandeja, ferramental, instrumentos calibrados, deslocamento e tributos (Simples Nacional).',
  ],
  fora_de_escopo: [
    'Fornecimento de peças de reposição, compressores, placas eletrônicas, motores, válvulas, filtros descartáveis especiais e fluidos refrigerantes para recarga decorrente de vazamentos ou falhas corretivas (orçados à parte mediante aprovação prévia).',
    'Serviços de reforma/retrofit, remanejamento de equipamentos, construção civil, alvenaria, forro, marcenaria, pintura ou adequação de alimentação elétrica principal/aterramento externo.',
    'Tratamento químico de água de CAG/torres de resfriamento e análises laboratoriais de qualidade do ar (QAI), salvo quando expressamente contratados à parte.',
    'Içamentos especiais (munck/guindaste) ou atividades fora do horário contratado sem alinhamento prévio.',
  ],
  itens_preco: [
    { item: '01', descricao: 'Manutenção preventiva mensal — Evaporadoras / Splits / VRF', unidade: 'mês', quantidade: 1, valor_unitario: 0 },
    { item: '02', descricao: 'Manutenção preventiva mensal — Self / Splitão / Fancoils', unidade: 'mês', quantidade: 1, valor_unitario: 0 },
  ] as ItemPreco[],
  parque_equipamentos: [
    { classe: 'Evaporadoras Split / Cassete / Piso-Teto', quantidade: '', detalhe: '9.000 a 60.000 BTU/h', periodicidade: 'Mensal + rodízio' },
    { classe: 'Sistemas VRF / Condensadoras', quantidade: '', detalhe: '', periodicidade: 'Mensal / Trimestral' },
    { classe: 'Self-Contained (Splitão) / Fancoils', quantidade: '', detalhe: '', periodicidade: 'Mensal / Trimestral' },
  ] as ItemParque[],
  recorrencia_preco: 'mensal' as Recorrencia,
  incluir_capa_contracapa: true,
}

const CONDICOES_OBRA = {
  condicao_pagamento: `100% em 21 dias após a emissão da Nota Fiscal. ${MARCA.regimeTributario}`,
  prazo_entrega_material: '05 (cinco) dias úteis após aprovação / emissão da Ordem de Compra.',
  tempo_execucao_servico: '01 (um) dia útil após chegada do material e liberação de acesso.',
  vigencia_contrato: '',
  sla_emergencial: '',
}

const CONDICOES_CONTRATO = {
  condicao_pagamento: `Faturamento mensal após execução das preventivas, com vencimento em 21 dias da emissão da Nota Fiscal. ${MARCA.regimeTributario}`,
  prazo_entrega_material: '',
  tempo_execucao_servico: '',
  vigencia_contrato: '12 (doze) meses a partir da assinatura, com renovação automática e reajuste anual pelo IPCA. Rescisão sem multa mediante aviso prévio por escrito de 30 dias.',
  sla_emergencial: 'Atendimento técnico programado em até 24h/48h após abertura de chamado, para diagnóstico e restabelecimento operacional.',
}

export const PADROES = {
  servico_obra: { ...PADRAO_OBRA, ...CONDICOES_OBRA },
  contrato_manutencao: { ...PADRAO_CONTRATO, ...CONDICOES_CONTRATO },
}

export const HORARIO_PADRAO = 'Segunda a sexta-feira, das 08h00 às 17h00 (janelas especiais sob alinhamento prévio).'
export const GARANTIA_PADRAO = '90 dias para serviços executados e garantia integral do fabricante para equipamentos/peças.'

export function novaProposta(tipo: TipoProposta, numero: string, dataEmissao: string): Proposta {
  const pd = PADROES[tipo]
  return {
    numero,
    revisao: 0,
    data_emissao: dataEmissao,
    tipo,
    status: 'rascunho',
    incluir_capa_contracapa: pd.incluir_capa_contracapa,
    cliente_id: null,
    cliente_nome: '',
    cliente_contato_nome: '',
    cliente_contato_cargo: '',
    cliente_telefone: '',
    cliente_celular: '',
    cliente_email: '',
    cliente_logo_url: null,
    unidade_nome: '',
    endereco_local: '',
    setor_alvo: '',
    foto_local_url: null,
    elaboradores: ELABORADORES_PADRAO.map(e => ({ ...e })),
    assunto: pd.assunto,
    texto_abertura: pd.texto_abertura,
    foto_equipamento_url: null,
    equipamento_existente_titulo: '',
    diagnostico_tecnico: '',
    especificacao_proposta: '',
    tem_datasheet_anexo: false,
    datasheet_url: null,
    parque_equipamentos: pd.parque_equipamentos.map(i => ({ ...i })),
    incluir_quem_somos: true,
    incluir_consideracoes: true,
    consideracoes_preliminares: [...pd.consideracoes_preliminares],
    escopo_incluso: [...pd.escopo_incluso],
    fora_de_escopo: [...pd.fora_de_escopo],
    itens_preco: pd.itens_preco.map(i => ({ ...i })),
    valor_total: 0,
    recorrencia_preco: pd.recorrencia_preco,
    condicao_pagamento: pd.condicao_pagamento,
    validade_dias: 15,
    prazo_entrega_material: pd.prazo_entrega_material,
    tempo_execucao_servico: pd.tempo_execucao_servico,
    vigencia_contrato: pd.vigencia_contrato,
    sla_emergencial: pd.sla_emergencial,
    horario_execucao: HORARIO_PADRAO,
    garantia: GARANTIA_PADRAO,
    observacoes_internas: '',
  }
}

// Troca de tipo: carrega os padrões do novo tipo só onde o usuário não mexeu
// (campo vazio ou ainda igual ao padrão do tipo anterior). O que foi digitado fica.
export function trocarTipo(p: Proposta, novo: TipoProposta): Proposta {
  if (p.tipo === novo) return p
  const antigo = PADROES[p.tipo]
  const pd = PADROES[novo]
  const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const vazio = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0)
  const r: Proposta = { ...p, tipo: novo }
  const chaves = [
    'assunto', 'texto_abertura', 'consideracoes_preliminares', 'escopo_incluso', 'fora_de_escopo',
    'itens_preco', 'parque_equipamentos', 'recorrencia_preco', 'incluir_capa_contracapa',
    'condicao_pagamento', 'prazo_entrega_material', 'tempo_execucao_servico', 'vigencia_contrato', 'sla_emergencial',
  ] as const
  for (const k of chaves) {
    const atual = p[k]
    if (vazio(atual) || igual(atual, antigo[k]) || typeof atual === 'boolean') {
      const v = pd[k]
      ;(r as any)[k] = Array.isArray(v) ? v.map(x => (typeof x === 'object' ? { ...x } : x)) : v
    }
  }
  return r
}

// ─── Cálculos e formatação ─────────────────────────────────────────────────

export const arred2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100
export const subtotal = (i: ItemPreco) => arred2((Number(i.quantidade) || 0) * (Number(i.valor_unitario) || 0))
export const calcularTotal = (itens: ItemPreco[]) => arred2((itens ?? []).reduce((s, i) => s + subtotal(i), 0))

export const moeda = (n: number | null | undefined) =>
  (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const qtd = (n: number | null | undefined) =>
  (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3, minimumIntegerDigits: 2 })

export const revisaoLabel = (r: number | null | undefined) => `Rev. ${String(r ?? 0).padStart(2, '0')}`
export const numeroCompleto = (p: Pick<Proposta, 'numero' | 'revisao'>) => `${p.numero} · ${revisaoLabel(p.revisao)}`

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export function dataPorExtenso(iso: string) {
  const [a, m, d] = (iso || '').slice(0, 10).split('-').map(Number)
  if (!a || !m || !d) return ''
  return `${d} de ${MESES[m - 1]} de ${a}`
}

// Próximo número sequencial do ano (MARV-2026-001, 002...), a partir dos já usados.
export function sugerirNumero(usados: string[], ano: number) {
  const prefixo = `MARV-${ano}-`
  const max = usados.reduce((m, n) => {
    if (!n?.startsWith(prefixo)) return m
    const v = parseInt(n.slice(prefixo.length), 10)
    return Number.isFinite(v) && v > m ? v : m
  }, 0)
  return `${prefixo}${String(max + 1).padStart(3, '0')}`
}

// "Título: texto" → { titulo, texto }. Só separa quando o trecho antes dos
// dois-pontos é curto (não corta frases que têm ":" no meio).
export function separarTitulo(s: string): { titulo?: string; texto: string } {
  const m = /^([^:\n]{3,60}):\s+([\s\S]+)$/.exec((s ?? '').trim())
  return m ? { titulo: m[1].trim(), texto: m[2].trim() } : { texto: (s ?? '').trim() }
}

// Normaliza uma linha vinda do banco (jsonb nulo, números como texto etc.)
export function normalizarProposta(row: any): Proposta {
  const base = novaProposta(row?.tipo === 'contrato_manutencao' ? 'contrato_manutencao' : 'servico_obra', row?.numero ?? '', row?.data_emissao ?? '')
  const lista = (v: any) => (Array.isArray(v) ? v.map((x: any) => String(x ?? '')) : [])
  const p: Proposta = { ...base }
  for (const k of Object.keys(base) as (keyof Proposta)[]) {
    if (row?.[k] !== undefined && row?.[k] !== null) (p as any)[k] = row[k]
    else if (typeof base[k] === 'string') (p as any)[k] = ''
  }
  p.id = row?.id
  p.created_at = row?.created_at
  p.updated_at = row?.updated_at
  p.foto_local_url = row?.foto_local_url ?? null
  p.foto_equipamento_url = row?.foto_equipamento_url ?? null
  p.cliente_logo_url = row?.cliente_logo_url ?? null
  p.datasheet_url = row?.datasheet_url ?? null
  p.cliente_id = row?.cliente_id ?? null
  p.elaboradores = Array.isArray(row?.elaboradores) ? row.elaboradores.map((e: any) => ({ nome: String(e?.nome ?? ''), detalhe: String(e?.detalhe ?? '') })) : []
  p.parque_equipamentos = Array.isArray(row?.parque_equipamentos)
    ? row.parque_equipamentos.map((i: any) => ({ classe: String(i?.classe ?? ''), quantidade: String(i?.quantidade ?? ''), detalhe: String(i?.detalhe ?? ''), periodicidade: String(i?.periodicidade ?? '') }))
    : []
  p.itens_preco = Array.isArray(row?.itens_preco)
    ? row.itens_preco.map((i: any) => ({ item: String(i?.item ?? ''), descricao: String(i?.descricao ?? ''), unidade: String(i?.unidade ?? ''), quantidade: Number(i?.quantidade) || 0, valor_unitario: Number(i?.valor_unitario) || 0 }))
    : []
  p.consideracoes_preliminares = lista(row?.consideracoes_preliminares)
  p.escopo_incluso = lista(row?.escopo_incluso)
  p.fora_de_escopo = lista(row?.fora_de_escopo)
  p.revisao = Number(row?.revisao) || 0
  p.validade_dias = row?.validade_dias == null ? null : Number(row.validade_dias)
  p.valor_total = calcularTotal(p.itens_preco)
  return p
}

// Campos que vão para o banco (sem id/carimbos; valor_total recalculado).
export function paraGravar(p: Proposta) {
  const { id, created_at, updated_at, ...resto } = p
  void id; void created_at; void updated_at
  return {
    ...resto,
    cliente_id: p.cliente_id || null,
    validade_dias: p.validade_dias == null || Number.isNaN(Number(p.validade_dias)) ? null : Number(p.validade_dias),
    consideracoes_preliminares: p.consideracoes_preliminares.map(s => s.trim()).filter(Boolean),
    escopo_incluso: p.escopo_incluso.map(s => s.trim()).filter(Boolean),
    fora_de_escopo: p.fora_de_escopo.map(s => s.trim()).filter(Boolean),
    elaboradores: p.elaboradores.filter(e => e.nome.trim()),
    parque_equipamentos: p.parque_equipamentos.filter(i => i.classe.trim() || i.quantidade.trim() || i.detalhe.trim()),
    itens_preco: p.itens_preco.filter(i => i.descricao.trim() || i.valor_unitario),
    valor_total: calcularTotal(p.itens_preco),
  }
}
