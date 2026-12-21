// Monta o conteúdo da proposta uma vez só: os três exportes (PDF, Word e
// PowerPoint) desenham esta mesma estrutura, então nunca divergem no texto,
// na numeração das seções ou nos valores.

import { MARCA, anosDeEmpresa } from './marca'
import {
  type Proposta, type ItemParque, separarTitulo, calcularTotal, subtotal, moeda, qtd,
  numeroCompleto, dataPorExtenso, valorPorExtenso, agruparItens,
} from './modelo'

// 'local', 'logoCliente' e 'foto-0', 'foto-1'… (galeria)
export type ChaveFoto = string
export const chaveGaleria = (i: number) => `foto-${i}`

export interface ItemLista { titulo?: string; texto: string }
export interface LinhaCampo { rotulo: string; valor: string }
// tipo 'grupo' = faixa de título do grupo; 'subtotal' = soma do grupo
export interface LinhaPreco { tipo?: 'grupo' | 'subtotal'; item: string; descricao: string; unidade: string; quantidade: string; unitario: string; subtotal: string }

export type Bloco =
  | { tipo: 'paragrafo'; texto: string; destaque?: boolean }
  | { tipo: 'subtitulo'; texto: string }
  | { tipo: 'lista'; itens: ItemLista[]; numerada?: string } // numerada = prefixo da seção ("2") → 2.1, 2.2
  | { tipo: 'campos'; linhas: LinhaCampo[] }
  | { tipo: 'foto-campos'; foto: ChaveFoto | null; legenda: string; linhas: LinhaCampo[] }
  | { tipo: 'autoridade'; linhas: { rotulo: string; titulo: string; texto: string }[] }
  | { tipo: 'faixa'; titulo: string; linhas: string[] }
  | { tipo: 'parque'; itens: ItemParque[] }
  | { tipo: 'galeria'; fotos: { chave: ChaveFoto; legenda: string }[] }
  | { tipo: 'precos'; linhas: LinhaPreco[]; rotuloTotal: string; total: string; extenso?: string; colunaValor: string; nota?: string }
  | { tipo: 'aceite'; texto: string; marv: string[]; cliente: string[]; dataLinha: string }

export interface Secao { numero: string; titulo: string; blocos: Bloco[] }

export interface DocumentoProposta {
  capa: boolean
  numero: string            // MARV-2026-001 · Rev. 00
  localData: string         // Rio de Janeiro, 21 de dezembro de 2026.
  kicker: string            // PROPOSTA TÉCNICA E COMERCIAL
  titulo: string            // assunto
  referencia: string        // Tomada de preços · Contrato Jurídico 318922
  anos: number
  seloCapa: string          // DESDE 2000 · 26 ANOS DE ENGENHARIA · CREA-RJ · DESTAQUE ESG
  cliente: {
    nome: string; contato: string; cargo: string; telefone: string; email: string; local: string
  }
  temLogoCliente: boolean
  destinatario: string[]    // linhas do bloco "Destinatário"
  elaboracao: { nome: string; detalhe: string }[]
  abertura: string
  localidade: Bloco | null  // foto-campos da unidade
  secoes: Secao[]
  contatos: string[]        // cartão de contato da contracapa
}

const limpo = (s?: string | null) => (s ?? '').trim()
const itens = (l: string[]) => l.map(s => limpo(s)).filter(Boolean).map(separarTitulo)
const MARCADOR = /^\s*[•▪\-*–]\s+/

// Texto livre → parágrafos (linha em branco separa) e listas (linhas com "-" ou "•")
export function blocosDeTexto(texto: string): Bloco[] {
  const blocos: Bloco[] = []
  let par: string[] = []
  let lista: string[] = []
  const fecharPar = () => { if (par.length) blocos.push({ tipo: 'paragrafo', texto: par.join('\n') }); par = [] }
  const fecharLista = () => { if (lista.length) blocos.push({ tipo: 'lista', itens: lista.map(separarTitulo) }); lista = [] }
  for (const bruta of (texto ?? '').split('\n')) {
    const l = bruta.trimEnd()
    if (!l.trim()) { fecharPar(); fecharLista(); continue }
    if (MARCADOR.test(l)) { fecharPar(); lista.push(l.replace(MARCADOR, '').trim()) }
    else { fecharLista(); par.push(l.trim()) }
  }
  fecharPar(); fecharLista()
  return blocos
}

export function montarDocumento(p: Proposta, opcoes: { temFoto?: Partial<Record<ChaveFoto, boolean>> } = {}): DocumentoProposta {
  const temFoto = opcoes.temFoto ?? {}
  const contrato = p.tipo === 'contrato_manutencao'
  const anos = anosDeEmpresa(p.data_emissao)
  const total = calcularTotal(p.itens_preco)
  const mensal = p.recorrencia_preco === 'mensal'
  const secoes: Secao[] = []
  const nova = (titulo: string, blocos: Bloco[]) => {
    const s = { numero: String(secoes.length + 1), titulo, blocos }
    secoes.push(s)
    return s
  }

  // 1. Quem somos
  if (p.incluir_quem_somos) {
    nova(`Quem Somos — ${anos} Anos de Engenharia`, [
      {
        tipo: 'paragrafo',
        texto: `Fundada em fevereiro de 2000 no Rio de Janeiro, a ${MARCA.nomeComercial} atua há ${anos} anos em engenharia, instalação, retrofit, operação e manutenção de sistemas de ar-condicionado prediais e industriais de missão crítica. Nosso foco vai além de manter equipamentos funcionando: entregamos previsibilidade técnica, conformidade legal completa e cuidado em cada ambiente atendido.`,
      },
      {
        tipo: 'autoridade',
        linhas: [
          { rotulo: 'Desde 2000', titulo: `${anos} Anos de Mercado`, texto: 'Histórico consolidado em operações corporativas de grande porte, com pontualidade rigorosa e equipes CLT próprias.' },
          { rotulo: 'CREA-RJ', titulo: 'Engenharia Própria', texto: 'Acompanhamento direto por Engenheiro Mecânico e Engenheiro de Segurança do Trabalho — responsabilidade técnica real.' },
          { rotulo: 'ESG', titulo: 'Destaque em Governança', texto: 'Reconhecimento em programa corporativo ESG, gestão ambiental de fluidos refrigerantes, químicos ANVISA e compliance.' },
        ],
      },
      {
        tipo: 'faixa',
        titulo: 'Especialidades técnicas atendidas',
        linhas: [
          'Central de Água Gelada (CAG), Chillers, Bombas e Torres de Resfriamento',
          'Sistemas VRF / VRV, Self-Contained (Splitão), Fancoils e Câmaras Frias',
          'Evaporadoras Split, Cassete, Piso-Teto, Dutados e Renovação de Ar (QAI)',
        ],
      },
      { tipo: 'subtitulo', texto: 'Identificação, Uniformes & Segurança do Trabalho (SST)' },
      {
        tipo: 'lista',
        itens: [
          { titulo: 'Identificação', texto: 'equipe CLT com crachá funcional MARV (nome, função, foto e habilitações NR-10 / NR-35), além do crachá de acesso da contratante quando aplicável.' },
          { titulo: 'Uniformes', texto: 'equipe permanentemente uniformizada no padrão corporativo MARV, em perfeitas condições de apresentação.' },
          { titulo: 'Cuidado em campo', texto: 'ferramental próprio e instrumentos calibrados (RBC), proteção prévia da área de trabalho, bloqueio elétrico (LOTO) e entrega do ambiente limpo ao término da atividade.' },
          { titulo: 'SST & compliance', texto: 'EPIs com Certificado de Aprovação (CA) compatíveis com cada tarefa e documentação de SST mantida em dia nos portais da contratante.' },
        ],
      },
    ])
  }

  // 2. Considerações preliminares
  const consideracoes = itens(p.consideracoes_preliminares)
  if (p.incluir_consideracoes && consideracoes.length) {
    const s = nova('Considerações Preliminares', [])
    s.blocos.push({ tipo: 'lista', itens: consideracoes, numerada: s.numero })
  }

  // Seções de texto livre (Descrição dos serviços, Serviços realizados, Referências de projeto…)
  for (const sl of p.secoes_livres ?? []) {
    const blocos = blocosDeTexto(sl.texto)
    if (limpo(sl.titulo) && blocos.length) nova(limpo(sl.titulo), blocos)
  }

  // Galeria de fotos (equipamentos, plaquetas, local, antes/depois)
  const fotosValidas = (p.fotos ?? []).map((f, i) => ({ chave: chaveGaleria(i), legenda: limpo(f.legenda) })).filter(f => temFoto[f.chave])
  const galeria: Bloco | null = fotosValidas.length ? { tipo: 'galeria', fotos: fotosValidas } : null

  // 3. Conteúdo técnico
  if (contrato) {
    const blocos: Bloco[] = [
      {
        tipo: 'paragrafo',
        texto: 'Objeto: manutenção preventiva programada conforme PMOC (Lei nº 13.589/2018 e ABNT NBR 13971) e atendimento corretivo sob demanda, cobrindo o parque de equipamentos abaixo.',
      },
    ]
    const parque = p.parque_equipamentos.filter(i => limpo(i.classe))
    if (parque.length) blocos.push({ tipo: 'parque', itens: parque })
    nova('Objeto & Parque de Equipamentos', blocos)

    const escopo = itens(p.escopo_incluso)
    const bl: Bloco[] = []
    if (escopo.length) bl.push({ tipo: 'lista', itens: escopo })
    if (limpo(p.sla_emergencial)) bl.push({ tipo: 'lista', itens: [{ titulo: 'Atendimento corretivo / emergencial (SLA)', texto: limpo(p.sla_emergencial) }] })
    if (bl.length) nova('Escopo Técnico da Manutenção (PMOC & SLA)', bl)
    if (galeria) nova('Registro Fotográfico', [galeria])
  } else {
    const blocos: Bloco[] = []
    const linhasEq: LinhaCampo[] = []
    if (limpo(p.equipamento_existente_titulo)) linhasEq.push({ rotulo: 'Equipamento existente', valor: limpo(p.equipamento_existente_titulo) })
    if (limpo(p.diagnostico_tecnico)) linhasEq.push({ rotulo: 'Diagnóstico técnico', valor: limpo(p.diagnostico_tecnico) })
    if (linhasEq.length) blocos.push({ tipo: 'campos', linhas: linhasEq })
    if (galeria) blocos.push(galeria)
    const espec = limpo(p.especificacao_proposta)
    if (espec) {
      blocos.push({ tipo: 'subtitulo', texto: 'Dados técnicos do equipamento / material proposto' })
      const linhas = espec.split('\n').map(l => l.replace(/^\s*[•▪\-*]\s*/, '').trim()).filter(Boolean)
      blocos.push({ tipo: 'lista', itens: linhas.map(separarTitulo) })
    }
    if (p.tem_datasheet_anexo) {
      blocos.push({ tipo: 'paragrafo', texto: 'Demais informações técnicas constam na folha técnica (datasheet) do fabricante, enviada em anexo.', destaque: true })
    }
    const soFotos = blocos.length === 1 && galeria
    if (blocos.length) nova(soFotos ? 'Registro Fotográfico' : linhasEq.length || espec ? 'Levantamento & Especificação Técnica' : 'Levantamento & Registro Fotográfico', blocos)

    const escopo = itens(p.escopo_incluso)
    if (escopo.length) nova('Escopo de Serviços & Materiais Inclusos', [{ tipo: 'lista', itens: escopo }])
  }

  const fora = itens(p.fora_de_escopo)
  if (fora.length) nova('Fora de Escopo (Exclusões)', [{ tipo: 'lista', itens: fora }])

  // Investimento
  const validos = p.itens_preco.filter(i => limpo(i.descricao) || i.valor_unitario)
  const grupos = agruparItens(validos)
  const agrupado = grupos.some(g => g.grupo)
  const linhasPreco: LinhaPreco[] = []
  let n = 0
  for (const g of grupos) {
    if (agrupado) linhasPreco.push({ tipo: 'grupo', item: '', descricao: g.grupo || 'Outros itens', unidade: '', quantidade: '', unitario: '', subtotal: '' })
    for (const i of g.itens) {
      n++
      linhasPreco.push({
        item: limpo(i.item) || String(n).padStart(2, '0'),
        descricao: limpo(i.descricao),
        unidade: limpo(i.unidade),
        quantidade: qtd(i.quantidade),
        unitario: moeda(i.valor_unitario),
        subtotal: moeda(subtotal(i)),
      })
    }
    if (agrupado && grupos.length > 1) {
      linhasPreco.push({ tipo: 'subtotal', item: '', descricao: `Subtotal — ${g.grupo || 'Outros itens'}`, unidade: '', quantidade: '', unitario: '', subtotal: moeda(calcularTotal(g.itens)) })
    }
  }
  nova(mensal ? 'Investimento Mensal' : 'Investimento', [{
    tipo: 'precos',
    linhas: linhasPreco,
    colunaValor: mensal ? 'Valor mensal' : 'Subtotal',
    rotuloTotal: mensal ? 'Investimento mensal total (impostos inclusos)' : 'Investimento total (impostos inclusos)',
    total: moeda(total) + (mensal ? ' / mês' : ''),
    extenso: total > 0 ? `(${valorPorExtenso(total)}${mensal ? ' por mês' : ''})` : undefined,
    nota: MARCA.regimeTributario,
  }])

  // Condições comerciais
  const contatoTecnico = p.elaboradores.filter(e => limpo(e.nome)).map(e => `${limpo(e.nome)} — ${limpo(e.detalhe)}`).join('\n')
  const cond: LinhaCampo[] = []
  const add = (rotulo: string, valor?: string | null) => { if (limpo(valor)) cond.push({ rotulo, valor: limpo(valor) }) }
  add(contrato ? 'Faturamento & pagamento' : 'Condições de pagamento', p.condicao_pagamento)
  if (contrato) {
    add('Vigência, reajuste & rescisão', p.vigencia_contrato)
    add('Atendimento emergencial (SLA)', p.sla_emergencial)
  } else {
    add('Prazo de entrega (material)', p.prazo_entrega_material)
    add('Tempo de execução (serviço)', p.tempo_execucao_servico)
  }
  if (limpo(p.validade_texto)) add('Validade da proposta', p.validade_texto)
  else if (p.validade_dias) add('Validade da proposta', `${String(p.validade_dias).padStart(2, '0')} dias corridos a partir da data de emissão.`)
  add('Horário de execução', p.horario_execucao)
  add('Garantia', p.garantia)
  add('Contato técnico', [contatoTecnico, `Escritório: ${MARCA.telefones}`].filter(Boolean).join('\n'))
  nova(contrato ? 'Condições Comerciais, Vigência & Garantia' : 'Condições Comerciais, Prazos & Garantia', [{ tipo: 'campos', linhas: cond }])

  // Declaração (ex.: proposta sujeita aos termos do contrato guarda-chuva)
  const declaracao = limpo(p.declaracao).replace(/\{cliente\}/g, limpo(p.cliente_nome) || 'contratante')
  if (declaracao) nova('Declaração', [{ tipo: 'paragrafo', texto: declaracao }])

  // Aceite
  const ano = (p.data_emissao || '').slice(0, 4) || String(new Date().getFullYear())
  const responsavel = p.elaboradores.find(e => limpo(e.nome))
  nova('Aceite Formal', [{
    tipo: 'aceite',
    texto: 'Na expectativa de que nossa proposta atenda integralmente às necessidades de V. Sas., colocamo-nos à inteira disposição para quaisquer esclarecimentos técnicos ou comerciais que se façam necessários.',
    marv: [MARCA.razaoSocial, responsavel ? `${limpo(responsavel.nome)} · CREA-RJ` : 'Engenharia · CREA-RJ', MARCA.descritor],
    cliente: [
      limpo(p.cliente_contato_nome) || 'Nome do aprovador',
      [limpo(p.cliente_contato_cargo), limpo(p.cliente_nome)].filter(Boolean).join(' · ') || 'Cargo / Empresa',
      contrato ? 'Nº do contrato / Ordem de Compra' : 'Nº da Ordem de Compra (se aplicável)',
    ],
    dataLinha: `Data: ____ de ______________ de ${ano}.`,
  }])

  const destinatario = [
    limpo(p.cliente_contato_nome),
    limpo(p.cliente_contato_cargo),
    limpo(p.cliente_nome),
    [limpo(p.cliente_telefone) && `Tel.: ${limpo(p.cliente_telefone)}`, limpo(p.cliente_celular) && `Cel.: ${limpo(p.cliente_celular)}`].filter(Boolean).join(' · '),
    limpo(p.cliente_email) && `E-mail: ${limpo(p.cliente_email)}`,
  ].filter(Boolean) as string[]

  const linhasLocal: LinhaCampo[] = []
  if (limpo(p.unidade_nome)) linhasLocal.push({ rotulo: 'Unidade / Edifício', valor: limpo(p.unidade_nome) })
  if (limpo(p.endereco_local)) linhasLocal.push({ rotulo: 'Endereço', valor: limpo(p.endereco_local) })
  if (limpo(p.setor_alvo)) linhasLocal.push({ rotulo: contrato ? 'Escopo / Áreas atendidas' : 'Setor / Equipamento alvo', valor: limpo(p.setor_alvo) })

  const elaboracao = p.elaboradores.filter(e => limpo(e.nome)).map(e => ({ nome: limpo(e.nome), detalhe: limpo(e.detalhe) }))

  return {
    capa: p.incluir_capa_contracapa,
    numero: numeroCompleto(p),
    localData: `${MARCA.cidade}, ${dataPorExtenso(p.data_emissao)}.`,
    kicker: contrato ? 'Proposta de Contrato' : 'Proposta Técnica e Comercial',
    titulo: limpo(p.assunto) || (contrato ? 'Manutenção Preventiva, PMOC & Operação HVAC' : 'Proposta de serviços'),
    referencia: limpo(p.referencia_contratual),
    anos,
    seloCapa: `DESDE 2000 · ${anos} ANOS DE ENGENHARIA · CREA-RJ · DESTAQUE ESG`,
    cliente: {
      nome: limpo(p.cliente_nome),
      contato: limpo(p.cliente_contato_nome),
      cargo: limpo(p.cliente_contato_cargo),
      telefone: [limpo(p.cliente_telefone), limpo(p.cliente_celular)].filter(Boolean).join(' · '),
      email: limpo(p.cliente_email),
      local: [limpo(p.unidade_nome), limpo(p.endereco_local)].filter(Boolean).join(' — '),
    },
    temLogoCliente: Boolean(temFoto.logoCliente),
    destinatario,
    elaboracao,
    abertura: limpo(p.texto_abertura),
    localidade: linhasLocal.length || temFoto.local
      ? { tipo: 'foto-campos', foto: temFoto.local ? 'local' : null, legenda: 'Local de prestação dos serviços', linhas: linhasLocal }
      : null,
    secoes,
    contatos: [
      ...elaboracao.map(e => `${e.nome} · ${e.detalhe.replace(/\s*·\s*CREA-RJ$/, '')}`),
      `Escritório: ${MARCA.telefones}`,
      MARCA.site,
    ],
  }
}

// Nome do arquivo exportado: "Proposta MARV-2026-001 Rev00 - Cliente.pdf"
export function nomeArquivoProposta(p: Pick<Proposta, 'numero' | 'revisao' | 'cliente_nome'>, ext: string) {
  const cliente = (p.cliente_nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 -]+/g, '').trim().slice(0, 40)
  const base = `Proposta ${p.numero || 'MARV'} Rev${String(p.revisao ?? 0).padStart(2, '0')}${cliente ? ` - ${cliente}` : ''}`
  return `${base}.${ext}`
}
