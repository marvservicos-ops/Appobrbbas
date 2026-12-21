// Identidade MARV v1.0 aplicada às propostas comerciais.
// Fica isolada aqui para os três exportes (PDF, Word, PowerPoint) e a tela
// usarem exatamente os mesmos textos e cores.

export const MARCA = {
  nomeComercial: 'MARV — Engenharia de Climatização',
  razaoSocial: 'MARV Manutenção e Serviços Ltda.',
  descritor: 'Engenharia de Climatização',
  tagline: 'Engenharia de precisão. Cuidado em cada detalhe.',
  fundacao: { ano: 2000, mes: 2 }, // fevereiro de 2000
  site: 'marvservicos.com.br',
  telefones: '(21) 2435-6773 / 3327-7621',
  cidade: 'Rio de Janeiro',
  rodape1: 'MARV Manutenção e Serviços Ltda. · Rua Cândido Benício, 2326 · CEP 21321-801 · Rio de Janeiro — RJ',
  rodape2: 'Tel.: (21) 2435-6773 / 3327-7621 · CNPJ 03.709.796/0001-44 · IM 02727838 · IE 77844112 · marvservicos.com.br',
  regimeTributario: 'Impostos inclusos — Empresa optante pelo Simples Nacional.',
} as const

// Paleta oficial (sem #). Azul sinal só como acento em fundo escuro.
export const COR = {
  marinho: '0A1A2F',
  marinhoCaixa: '11243E',
  aco: '2C5A8A',
  sinal: '3C8DDB',
  concreto: 'D5DAE0',
  grafite: '5A6573',
  offWhite: 'F3F4F6',
  tinta: '1B2430',
  branco: 'FFFFFF',
} as const

export const hex = (c: string) => `#${c}`

// Selo "Um M de duas metades" — geometria oficial (não alterar nem fechar o vão).
export const SELO = {
  viewBox: '0 0 64 64',
  rx: 6,
  transformM: 'translate(9.6 9.6) scale(0.7)',
  pathsM: [
    'M12 50V14h9l10 14v15.5l-10-14V50z',
    'M52 50V14h-9l-10 14v15.5l10-14V50z',
  ],
} as const

export function seloSvg(fundo: string, frente: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SELO.viewBox}"><rect width="64" height="64" rx="${SELO.rx}" fill="${fundo}"/><g transform="${SELO.transformM}" fill="${frente}">${SELO.pathsM.map(d => `<path d="${d}"/>`).join('')}</g></svg>`
}

// Arquivos da marca servidos de /public. As assinaturas PNG têm 2400 px e já
// trazem a área de proteção (margem) embutida.
export const ARQUIVOS_MARCA = {
  principalNegativa: { caminho: '/propostas/marca/MARV_assinatura-principal_negativa.png', w: 2400, h: 630 },
  principalPositiva: { caminho: '/propostas/marca/MARV_assinatura-principal_positiva.png', w: 2400, h: 630 },
  // Sem a área de proteção (para alinhar à margem no Word e no PowerPoint)
  principalNegativaJusta: { caminho: '/propostas/marca/MARV_assinatura-principal_negativa_justa.png', w: 2085, h: 315 },
  principalPositivaJusta: { caminho: '/propostas/marca/MARV_assinatura-principal_positiva_justa.png', w: 2085, h: 315 },
  // Selo negativo: quadrado branco com o M marinho (para fundo escuro)
  seloNegativa: { caminho: '/propostas/marca/MARV_selo-mestre_negativa.png', w: 1024, h: 1024 },
  fundoMarinho: { caminho: '/propostas/marca/fundo-marinho.png', w: 8, h: 8 },
} as const

// Fração da assinatura principal que é margem de proteção (32 de 128 px na
// vertical; 32 de 487,61 na horizontal). Usada para alinhar o logo à margem.
export const PROTECAO_PRINCIPAL = { x: 32 / 487.61, y: 32 / 128 }

export const FONTES_PDF = [
  { arquivo: '/propostas/fontes/archivo-latin-400-normal.woff', peso: 400 },
  { arquivo: '/propostas/fontes/archivo-latin-500-normal.woff', peso: 500 },
  { arquivo: '/propostas/fontes/archivo-latin-600-normal.woff', peso: 600 },
  { arquivo: '/propostas/fontes/archivo-latin-700-normal.woff', peso: 700 },
] as const

// Idade da empresa na data da proposta (fundada em fev/2000).
export function anosDeEmpresa(dataIso?: string | null): number {
  const d = dataIso && /^\d{4}-\d{2}-\d{2}/.test(dataIso) ? new Date(dataIso.slice(0, 10) + 'T12:00:00') : new Date()
  let anos = d.getFullYear() - MARCA.fundacao.ano
  if (d.getMonth() + 1 < MARCA.fundacao.mes) anos -= 1
  return anos
}
