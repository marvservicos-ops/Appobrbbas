// Propostas comerciais: tipos, modelos de partida MARV e cálculos.
// Puro (sem navegador nem Supabase) para valer na tela e nos três exportes.

import { MARCA } from './marca'

export type TipoProposta = 'servico_obra' | 'contrato_manutencao'
export type StatusProposta = 'rascunho' | 'enviada' | 'aprovada' | 'recusada'
export type Recorrencia = 'unico' | 'mensal'
export type ModeloProposta = 'obra_contrato' | 'servico' | 'emergencial' | 'pmoc'

export interface Elaborador { nome: string; detalhe: string }
export interface ItemParque { classe: string; quantidade: string; detalhe: string; periodicidade: string }
// grupo: agrupa itens na planilha (ex.: "Dia 01/10", "Catálogo") com subtotal por grupo
export interface ItemPreco { item: string; descricao: string; unidade: string; quantidade: number; valor_unitario: number; grupo?: string }
export interface FotoProposta { url: string; legenda: string }
export interface SecaoLivre { titulo: string; texto: string }

export interface Proposta {
  id?: string
  created_at?: string
  updated_at?: string
  numero: string
  revisao: number
  data_emissao: string
  tipo: TipoProposta
  modelo: ModeloProposta
  status: StatusProposta
  incluir_capa_contracapa: boolean

  empresa_id: string | null  // cliente master (ex.: Globo)
  cliente_id: string | null  // gestor / contato dentro do cliente
  obra_id: string | null     // obra aberta (em orçamento) por esta proposta; revisões compartilham
  cliente_nome: string
  cliente_contato_nome: string
  cliente_contato_cargo: string
  cliente_telefone: string
  cliente_celular: string
  cliente_email: string
  cliente_logo_url: string | null
  referencia_contratual: string

  unidade_nome: string
  endereco_local: string
  setor_alvo: string
  foto_local_url: string | null

  elaboradores: Elaborador[]
  assunto: string
  texto_abertura: string

  foto_equipamento_url: string | null // legado: virou a 1ª foto de `fotos`
  fotos: FotoProposta[]
  equipamento_existente_titulo: string
  diagnostico_tecnico: string
  especificacao_proposta: string
  tem_datasheet_anexo: boolean
  datasheet_url: string | null
  parque_equipamentos: ItemParque[]
  incluir_quem_somos: boolean
  incluir_consideracoes: boolean
  consideracoes_preliminares: string[]
  secoes_livres: SecaoLivre[]
  escopo_incluso: string[]
  fora_de_escopo: string[]

  itens_preco: ItemPreco[]
  valor_total: number
  recorrencia_preco: Recorrencia

  condicao_pagamento: string
  validade_dias: number | null
  validade_texto: string
  prazo_entrega_material: string
  tempo_execucao_servico: string
  vigencia_contrato: string
  sla_emergencial: string
  horario_execucao: string
  garantia: string
  declaracao: string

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

export const HORARIO_PADRAO = 'Segunda a sexta-feira, das 08h00 às 17h00 (janelas especiais sob alinhamento prévio).'
export const GARANTIA_PADRAO = '90 dias para serviços executados e garantia integral do fabricante para equipamentos/peças.'

// ─── Modelos de partida ────────────────────────────────────────────────────
// Cada modelo só preenche o ponto de partida; tudo continua editável.
// "Título: texto" vira título em negrito nos exportes (ver separarTitulo).

type Padrao = {
  tipo: TipoProposta
  rotulo: string
  descricao: string
  assunto_exemplo: string
  texto_abertura: string
  consideracoes_preliminares: string[]
  secoes_livres: SecaoLivre[]
  escopo_incluso: string[]
  fora_de_escopo: string[]
  itens_preco: ItemPreco[]
  parque_equipamentos: ItemParque[]
  recorrencia_preco: Recorrencia
  incluir_capa_contracapa: boolean
  incluir_quem_somos: boolean
  condicao_pagamento: string
  validade_dias: number | null
  validade_texto: string
  prazo_entrega_material: string
  tempo_execucao_servico: string
  vigencia_contrato: string
  sla_emergencial: string
  horario_execucao: string
  garantia: string
  declaracao: string
}

const item = (n: number, descricao: string, unidade: string, quantidade = 1, grupo = ''): ItemPreco =>
  ({ item: String(n).padStart(2, '0'), descricao, unidade, quantidade, valor_unitario: 0, ...(grupo ? { grupo } : {}) })

const FORA_SERVICO = [
  'Alimentação elétrica principal do sistema com suas proteções externas e aterramento exclusivo.',
  'Serviços elétricos externos ao equipamento alvo.',
  'Redes ou pontos externos de dreno não discriminados no escopo.',
  'Serviços de construção civil, alvenaria, gesso/forro, marcenaria ou pintura de qualquer natureza.',
  'Pontos estruturais de suportação para unidades evaporadoras/condensadoras não previstos.',
  'Qualquer serviço adicional ou alteração solicitada após a aprovação desta proposta (será objeto de alinhamento e aprovação prévia entre as partes).',
]

export const MODELOS: Record<ModeloProposta, Padrao> = {
  // Obras dentro de contrato guarda-chuva (ex.: Globo, tomada de preços)
  obra_contrato: {
    tipo: 'servico_obra',
    rotulo: 'Obra em contrato (tomada de preços)',
    descricao: 'Cliente com contrato guarda-chuva: catálogo / fora de catálogo, condições do contrato',
    assunto_exemplo: 'Adequação do sistema de ar-condicionado PL70',
    texto_abertura: 'Em atendimento ao convite efetuado por V. Sas., estamos enviando nossa proposta para a execução dos serviços conforme solicitações e projeto preliminar.',
    consideracoes_preliminares: [
      'Os serviços serão executados conforme cronograma a ser elaborado junto à contratante, em horário diurno e em dias de semana.',
      'Será mantido um encarregado técnico durante o período relacionado em planilha, ou um engenheiro na condução dos serviços.',
      'Os materiais serão entregues no local da obra pela contratada; a movimentação do material retirado é de responsabilidade da MARV.',
      'Será por conta da contratada a execução do projeto as built, ART e Databook.',
      'Serviços de civil e qualquer tipo de serviço de contingência por conta da contratante.',
      'Movimentação vertical e horizontal do equipamento próxima ao local de instalação por conta da contratada; havendo necessidade de andaimes, estes serão de responsabilidade da contratante.',
      'Toda e qualquer modificação da planilha, do projeto ou das atividades, e todo material não incluso nesta proposta, será objeto de orçamento à parte.',
    ],
    secoes_livres: [{ titulo: 'Descrição dos Serviços', texto: 'Conforme documentos enviados por e-mail.' }],
    escopo_incluso: [],
    fora_de_escopo: [
      'Pontos de automação e sensores.',
      'Transporte vertical e horizontal de grande monta, fornecimento e instalação de quadros elétricos, ponto de alimentação elétrica junto ao equipamento externo, variadores, potenciômetros e dreno.',
      'Serviços de elétrica, controlador digital e balanceamento.',
    ],
    itens_preco: [item(1, 'Serviços de catálogo', 'vb'), item(2, 'Serviços fora de catálogo', 'vb')],
    parque_equipamentos: [],
    recorrencia_preco: 'unico',
    incluir_capa_contracapa: false,
    incluir_quem_somos: false,
    condicao_pagamento: 'Conforme condições do contrato.',
    validade_dias: null,
    validade_texto: 'Pelo período de vigência do contrato.',
    prazo_entrega_material: 'Entrega de equipamentos conforme condições dos fornecedores (20 a 30 dias).',
    tempo_execucao_servico: 'Conforme cronograma de serviços a ser elaborado com a contratante.',
    vigencia_contrato: '',
    sla_emergencial: '',
    horario_execucao: 'Diurno, em dias de semana (fins de semana e período noturno sob alinhamento prévio).',
    garantia: GARANTIA_PADRAO,
    declaracao: 'Proposta sujeita aos termos e condições do contrato celebrado entre a {cliente} e a MARV Manutenção e Serviços Ltda.',
  },

  // Serviço avulso: peça, equipamento, fancoil, instalação pontual
  servico: {
    tipo: 'servico_obra',
    rotulo: 'Serviço, peça ou equipamento',
    descricao: 'Fornecimento e/ou instalação pontual: troca de peças, fancoil, split, bomba, motor',
    assunto_exemplo: 'Fornecimento e instalação de fancoil 10 TR — 3º pavimento',
    texto_abertura: 'Em atendimento à solicitação de V. Sas., apresentamos nossa proposta técnica e comercial para a execução dos serviços e fornecimentos no sistema de climatização abaixo especificados.',
    consideracoes_preliminares: [
      'Esta proposta foi elaborada com base nas informações técnicas recebidas e/ou na vistoria técnica realizada no local.',
      'Para serviços de grande monta que exijam movimentação especial, içamento (munck/guindaste) ou logística extraordinária não discriminada na planilha, os recursos serão previamente alinhados entre as partes sob o gerenciamento técnico da MARV.',
      'Atividades contínuas de operação ou manutenção preventiva não discriminadas nesta proposta não estão inclusas neste escopo.',
      'A liberação de acesso, autorizações prediais, desligamentos programados e condições adequadas para execução dos serviços ficarão sob coordenação da contratante.',
    ],
    secoes_livres: [],
    escopo_incluso: [
      'Fornecimento: equipamentos, peças e materiais de instalação conforme a especificação técnica desta proposta.',
      'Mão de obra especializada: desmontagem controlada, montagem, alinhamento e comissionamento.',
      'Testes e medições: testes elétricos e térmicos com instrumentos calibrados (RBC) e registro dos resultados.',
      'Entrega limpa: proteção prévia da área de trabalho e limpeza final ao término da atividade.',
    ],
    fora_de_escopo: FORA_SERVICO,
    itens_preco: [
      item(1, 'Fornecimento do equipamento / peça (conforme especificação técnica)', 'un'),
      item(2, 'Mão de obra especializada de instalação, ajustes, testes e entrega limpa', 'vb'),
    ],
    parque_equipamentos: [],
    recorrencia_preco: 'unico',
    incluir_capa_contracapa: false,
    incluir_quem_somos: true,
    condicao_pagamento: `100% em 21 dias após a emissão da Nota Fiscal. ${MARCA.regimeTributario}`,
    validade_dias: 15,
    validade_texto: '',
    prazo_entrega_material: '05 (cinco) dias úteis após aprovação / emissão da Ordem de Compra.',
    tempo_execucao_servico: '01 (um) dia útil após chegada do material e liberação de acesso.',
    vigencia_contrato: '',
    sla_emergencial: '',
    horario_execucao: HORARIO_PADRAO,
    garantia: GARANTIA_PADRAO,
    declaracao: '',
  },

  // Atendimento emergencial / corretiva cobrada por hora (tabela contratual)
  emergencial: {
    tipo: 'servico_obra',
    rotulo: 'Atendimento emergencial / corretiva',
    descricao: 'Mão de obra por hora (engenheiro, encarregado, mecânico) + materiais, separados por dia',
    assunto_exemplo: 'Condensadora LG cobertura — vazamento de gás',
    texto_abertura: 'Em atendimento à solicitação de V. Sas., apresentamos o detalhamento dos serviços e do atendimento emergencial realizados no sistema de climatização.',
    consideracoes_preliminares: [
      'Nossa proposta foi elaborada com base em nossa inspeção visual e no atendimento emergencial realizado no sistema.',
      'Mão de obra cobrada por hora, conforme tabela de preços contratual.',
    ],
    secoes_livres: [{ titulo: 'Serviços Realizados', texto: '' }],
    escopo_incluso: [],
    fora_de_escopo: [
      'Peças, componentes e materiais não discriminados na planilha (orçados à parte mediante aprovação prévia).',
      'Serviços de construção civil, elétrica externa ao equipamento e içamentos especiais.',
    ],
    itens_preco: [
      item(1, 'Engenheiro', 'h', 6, 'Dia 1'),
      item(2, 'Encarregado', 'h', 6, 'Dia 1'),
      item(3, 'Mecânico', 'h', 6, 'Dia 1'),
      item(4, 'Material', 'un', 1, 'Dia 1'),
    ],
    parque_equipamentos: [],
    recorrencia_preco: 'unico',
    incluir_capa_contracapa: false,
    incluir_quem_somos: false,
    condicao_pagamento: `100% em 15 dias após a conclusão dos serviços. ${MARCA.regimeTributario}`,
    validade_dias: 7,
    validade_texto: '',
    prazo_entrega_material: '',
    tempo_execucao_servico: '',
    vigencia_contrato: '',
    sla_emergencial: '',
    horario_execucao: '',
    garantia: 'Serviços com 90 dias de garantia; materiais conforme condições do fabricante.',
    declaracao: '',
  },

  // Contrato mensal de manutenção PMOC / operação CAG
  pmoc: {
    tipo: 'contrato_manutencao',
    rotulo: 'Contrato mensal PMOC / CAG',
    descricao: 'Manutenção preventiva PMOC, operação CAG, parque de equipamentos e valor mensal',
    assunto_exemplo: 'Manutenção Preventiva, PMOC & Operação HVAC',
    texto_abertura: 'Em atendimento à solicitação de V. Sas., apresentamos nossa proposta técnica e comercial para a prestação de serviços contínuos de manutenção preventiva programada conforme PMOC (Lei nº 13.589/2018 e ABNT NBR 13971) e atendimento corretivo sob demanda do sistema de climatização da unidade abaixo identificada.',
    consideracoes_preliminares: [
      'Esta proposta foi elaborada com base no levantamento do parque de equipamentos informado pela contratante e/ou na vistoria técnica realizada no local.',
      'As quantidades do parque serão confirmadas no inventário inicial; divergências relevantes serão ajustadas de comum acordo entre as partes.',
      'A liberação de acesso, autorizações prediais e janelas de desligamento programado ficarão sob coordenação da contratante.',
      'Manutenções corretivas extraordinárias e fornecimento de peças serão tratados mediante orçamento específico e aprovação prévia da contratante.',
    ],
    secoes_livres: [],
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
      item(1, 'Manutenção preventiva mensal — Evaporadoras / Splits / VRF', 'mês'),
      item(2, 'Manutenção preventiva mensal — Self / Splitão / Fancoils', 'mês'),
    ],
    parque_equipamentos: [
      { classe: 'Evaporadoras Split / Cassete / Piso-Teto', quantidade: '', detalhe: '9.000 a 60.000 BTU/h', periodicidade: 'Mensal + rodízio' },
      { classe: 'Sistemas VRF / Condensadoras', quantidade: '', detalhe: '', periodicidade: 'Mensal / Trimestral' },
      { classe: 'Self-Contained (Splitão) / Fancoils', quantidade: '', detalhe: '', periodicidade: 'Mensal / Trimestral' },
    ],
    recorrencia_preco: 'mensal',
    incluir_capa_contracapa: true,
    incluir_quem_somos: true,
    condicao_pagamento: `Faturamento mensal após execução das preventivas, com vencimento em 21 dias da emissão da Nota Fiscal. ${MARCA.regimeTributario}`,
    validade_dias: 15,
    validade_texto: '',
    prazo_entrega_material: '',
    tempo_execucao_servico: '',
    vigencia_contrato: '12 (doze) meses a partir da assinatura, com renovação automática e reajuste anual pelo IPCA. Rescisão sem multa mediante aviso prévio por escrito de 30 dias.',
    sla_emergencial: 'Atendimento técnico programado em até 24h/48h após abertura de chamado, para diagnóstico e restabelecimento operacional.',
    horario_execucao: HORARIO_PADRAO,
    garantia: GARANTIA_PADRAO,
    declaracao: '',
  },
}

export const ORDEM_MODELOS: ModeloProposta[] = ['obra_contrato', 'servico', 'emergencial', 'pmoc']
export const modeloPadrao = (tipo: TipoProposta): ModeloProposta => (tipo === 'contrato_manutencao' ? 'pmoc' : 'servico')
export const ehModelo = (v: unknown): v is ModeloProposta => typeof v === 'string' && v in MODELOS

const copia = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

export function novaProposta(modelo: ModeloProposta, numero: string, dataEmissao: string): Proposta {
  const pd = MODELOS[modelo]
  return {
    numero,
    revisao: 0,
    data_emissao: dataEmissao,
    tipo: pd.tipo,
    modelo,
    status: 'rascunho',
    incluir_capa_contracapa: pd.incluir_capa_contracapa,
    empresa_id: null,
    cliente_id: null,
    obra_id: null,
    cliente_nome: '',
    cliente_contato_nome: '',
    cliente_contato_cargo: '',
    cliente_telefone: '',
    cliente_celular: '',
    cliente_email: '',
    cliente_logo_url: null,
    referencia_contratual: '',
    unidade_nome: '',
    endereco_local: '',
    setor_alvo: '',
    foto_local_url: null,
    elaboradores: copia(ELABORADORES_PADRAO),
    assunto: '',
    texto_abertura: pd.texto_abertura,
    foto_equipamento_url: null,
    fotos: [],
    equipamento_existente_titulo: '',
    diagnostico_tecnico: '',
    especificacao_proposta: '',
    tem_datasheet_anexo: false,
    datasheet_url: null,
    parque_equipamentos: copia(pd.parque_equipamentos),
    incluir_quem_somos: pd.incluir_quem_somos,
    incluir_consideracoes: true,
    consideracoes_preliminares: [...pd.consideracoes_preliminares],
    secoes_livres: copia(pd.secoes_livres),
    escopo_incluso: [...pd.escopo_incluso],
    fora_de_escopo: [...pd.fora_de_escopo],
    itens_preco: copia(pd.itens_preco),
    valor_total: 0,
    recorrencia_preco: pd.recorrencia_preco,
    condicao_pagamento: pd.condicao_pagamento,
    validade_dias: pd.validade_dias,
    validade_texto: pd.validade_texto,
    prazo_entrega_material: pd.prazo_entrega_material,
    tempo_execucao_servico: pd.tempo_execucao_servico,
    vigencia_contrato: pd.vigencia_contrato,
    sla_emergencial: pd.sla_emergencial,
    horario_execucao: pd.horario_execucao,
    garantia: pd.garantia,
    declaracao: pd.declaracao,
    observacoes_internas: '',
  }
}

// Troca de modelo: carrega os padrões do novo modelo só onde o usuário não
// mexeu (campo vazio ou ainda igual ao padrão do modelo anterior).
export function trocarModelo(p: Proposta, novo: ModeloProposta): Proposta {
  if (p.modelo === novo) return p
  const antigo = MODELOS[p.modelo] ?? MODELOS[modeloPadrao(p.tipo)]
  const pd = MODELOS[novo]
  const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const vazio = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0)
  const r: Proposta = { ...p, modelo: novo, tipo: pd.tipo }
  const chaves = [
    'texto_abertura', 'consideracoes_preliminares', 'secoes_livres', 'escopo_incluso', 'fora_de_escopo',
    'itens_preco', 'parque_equipamentos', 'recorrencia_preco', 'incluir_capa_contracapa', 'incluir_quem_somos',
    'condicao_pagamento', 'validade_dias', 'validade_texto', 'prazo_entrega_material', 'tempo_execucao_servico',
    'vigencia_contrato', 'sla_emergencial', 'horario_execucao', 'garantia', 'declaracao',
  ] as const
  for (const k of chaves) {
    const atual = p[k]
    if (vazio(atual) || igual(atual, antigo[k]) || typeof atual === 'boolean') (r as any)[k] = copia(pd[k])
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

// R$ 13.764,52 → "treze mil, setecentos e sessenta e quatro reais e cinquenta e dois centavos"
const UNID = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const CEM = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']
function ate999(n: number): string {
  if (n === 0) return ''
  if (n === 100) return 'cem'
  const c = Math.floor(n / 100), r = n % 100
  const partes: string[] = []
  if (c) partes.push(CEM[c])
  if (r < 20) { if (r) partes.push(UNID[r]) }
  else { partes.push(DEZ[Math.floor(r / 10)] + (r % 10 ? ` e ${UNID[r % 10]}` : '')) }
  return partes.join(' e ')
}
function inteiroPorExtenso(n: number): string {
  if (n === 0) return 'zero'
  const escalas: [number, string, string][] = [[1e9, 'bilhão', 'bilhões'], [1e6, 'milhão', 'milhões'], [1e3, 'mil', 'mil'], [1, '', '']]
  const grupos: { v: number; txt: string }[] = []
  let resto = n
  for (const [div, sing, plur] of escalas) {
    const v = Math.floor(resto / div)
    resto %= div
    if (!v) continue
    const base = div === 1e3 && v === 1 ? '' : ate999(v)
    const nome = div === 1 ? '' : v === 1 ? sing : plur
    grupos.push({ v, txt: [base, nome].filter(Boolean).join(' ') })
  }
  // "e" antes do último grupo quando ele é < 100 ou centena redonda; senão vírgula
  return grupos.map((g, i) => {
    if (i === 0) return g.txt
    const ultimo = i === grupos.length - 1
    return (ultimo && (g.v < 100 || g.v % 100 === 0) ? ' e ' : ', ') + g.txt
  }).join('')
}
export function valorPorExtenso(valor: number): string {
  const centavosTot = Math.round(Math.abs(Number(valor) || 0) * 100)
  const reais = Math.floor(centavosTot / 100), centavos = centavosTot % 100
  const partes: string[] = []
  if (reais) {
    const txt = inteiroPorExtenso(reais)
    const de = reais >= 1e6 && reais % 1e6 === 0 ? ' de' : ''
    partes.push(`${txt}${de} ${reais === 1 ? 'real' : 'reais'}`)
  }
  if (centavos) partes.push(`${inteiroPorExtenso(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`)
  return partes.length ? partes.join(' e ') : 'zero real'
}

// Itens agrupados na ordem em que cada grupo aparece pela primeira vez
export function agruparItens(itens: ItemPreco[]): { grupo: string; itens: ItemPreco[] }[] {
  const ordem: string[] = []
  const mapa = new Map<string, ItemPreco[]>()
  for (const i of itens) {
    const g = (i.grupo ?? '').trim()
    if (!mapa.has(g)) { mapa.set(g, []); ordem.push(g) }
    mapa.get(g)!.push(i)
  }
  return ordem.map(g => ({ grupo: g, itens: mapa.get(g)! }))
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
  const tipo: TipoProposta = row?.tipo === 'contrato_manutencao' ? 'contrato_manutencao' : 'servico_obra'
  const modelo: ModeloProposta = ehModelo(row?.modelo) && MODELOS[row.modelo as ModeloProposta].tipo === tipo ? row.modelo : modeloPadrao(tipo)
  const base = novaProposta(modelo, row?.numero ?? '', row?.data_emissao ?? '')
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
  p.empresa_id = row?.empresa_id ?? null
  p.obra_id = row?.obra_id ?? null
  p.tipo = tipo
  p.modelo = modelo
  p.elaboradores = Array.isArray(row?.elaboradores) ? row.elaboradores.map((e: any) => ({ nome: String(e?.nome ?? ''), detalhe: String(e?.detalhe ?? '') })) : []
  p.parque_equipamentos = Array.isArray(row?.parque_equipamentos)
    ? row.parque_equipamentos.map((i: any) => ({ classe: String(i?.classe ?? ''), quantidade: String(i?.quantidade ?? ''), detalhe: String(i?.detalhe ?? ''), periodicidade: String(i?.periodicidade ?? '') }))
    : []
  p.itens_preco = Array.isArray(row?.itens_preco)
    ? row.itens_preco.map((i: any) => ({ item: String(i?.item ?? ''), descricao: String(i?.descricao ?? ''), unidade: String(i?.unidade ?? ''), quantidade: Number(i?.quantidade) || 0, valor_unitario: Number(i?.valor_unitario) || 0, ...(i?.grupo ? { grupo: String(i.grupo) } : {}) }))
    : []
  p.consideracoes_preliminares = lista(row?.consideracoes_preliminares)
  p.fotos = Array.isArray(row?.fotos)
    ? row.fotos.filter((f: any) => f?.url).map((f: any) => ({ url: String(f.url), legenda: String(f?.legenda ?? '') }))
    : []
  // legado: a antiga foto única de equipamento entra como 1ª foto da galeria
  if (!p.fotos.length && p.foto_equipamento_url) {
    p.fotos = [{ url: p.foto_equipamento_url, legenda: p.equipamento_existente_titulo || 'Equipamento / plaqueta existente' }]
  }
  p.foto_equipamento_url = null
  p.secoes_livres = Array.isArray(row?.secoes_livres)
    ? row.secoes_livres.map((x: any) => ({ titulo: String(x?.titulo ?? ''), texto: String(x?.texto ?? '') }))
    : []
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
    empresa_id: p.empresa_id || null,
    obra_id: p.obra_id || null,
    foto_equipamento_url: null,
    fotos: p.fotos.filter(f => f.url).map(f => ({ url: f.url, legenda: f.legenda.trim() })),
    secoes_livres: p.secoes_livres.map(x => ({ titulo: x.titulo.trim(), texto: x.texto.trim() })).filter(x => x.titulo || x.texto),
    itens_preco: p.itens_preco.filter(i => i.descricao.trim() || i.valor_unitario).map(i => {
      const { grupo, ...resto } = i
      return grupo?.trim() ? { ...resto, grupo: grupo.trim() } : resto
    }),
    validade_dias: p.validade_dias == null || Number.isNaN(Number(p.validade_dias)) ? null : Number(p.validade_dias),
    consideracoes_preliminares: p.consideracoes_preliminares.map(s => s.trim()).filter(Boolean),
    escopo_incluso: p.escopo_incluso.map(s => s.trim()).filter(Boolean),
    fora_de_escopo: p.fora_de_escopo.map(s => s.trim()).filter(Boolean),
    elaboradores: p.elaboradores.filter(e => e.nome.trim()),
    parque_equipamentos: p.parque_equipamentos.filter(i => i.classe.trim() || i.quantidade.trim() || i.detalhe.trim()),
    valor_total: calcularTotal(p.itens_preco),
  }
}
