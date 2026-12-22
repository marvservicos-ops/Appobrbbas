// Peças da obra em 3D: situação, tipos, etapas padrão e o formato do arquivo do desenho.

export type Servico = 'instalar' | 'remanejar' | 'retirar'
export type Situacao = 'fazer' | 'andamento' | 'pronto' | 'interf'

export interface Interferencia { motivo: string; detalhe?: string; responsavel?: string; prazo?: string }

export interface Peca {
  id: string
  modelo_id: string
  chave: string
  codigo: string
  servico: Servico
  tipo: string
  nome: string
  descricao: string | null
  vazao: number | null
  comprimento: number | null
  etapas: string[]
  feitas: number
  origem: number[] | null
  interferencia: Interferencia | null
  observacao: string | null
  ativa: boolean
  ordem: number
  atualizado_por_nome: string | null
  updated_at: string
}

export interface Modelo { id: string; obra_id: string; nome: string; descricao: string | null; arquivo_path: string }
export interface FotoPeca { id: string; peca_id: string; path: string; enviado_por: string | null; enviado_por_nome: string | null; created_at: string; url?: string }
export interface Historico { id: number; tipo: 'etapa' | 'interferencia' | 'cadastro'; de: number | null; para: number | null; detalhe: string | null; usuario_nome: string | null; created_at: string }

// Item como vem no arquivo do desenho (preparado fora do app)
export interface ItemDesenho { id: string; a: 'I' | 'R' | 'X'; t: string; n: string; s?: string; v?: number; m?: number; o?: number[]; d?: number[]; cod?: string; fases?: string[] }
export interface Desenho {
  formato: 'obra3d'
  versao: number
  nome: string
  descricao?: string
  ambientes?: [string, number, number][]
  itens: ItemDesenho[]
  [k: string]: unknown
}

export const ST: Record<Situacao, { n: string; c: number }> = {
  fazer: { n: 'A fazer', c: 0x5f7fb8 },
  andamento: { n: 'Em andamento', c: 0xf0a912 },
  pronto: { n: 'Pronto', c: 0x1a9e68 },
  interf: { n: 'Interferência', c: 0xe0393f },
}
export const SERVICO: Record<Servico, { letra: 'I' | 'R' | 'X'; verbo: string; tag: string }> = {
  instalar: { letra: 'I', verbo: 'Instalar', tag: 'A instalar' },
  remanejar: { letra: 'R', verbo: 'Remanejar', tag: 'A remanejar' },
  retirar: { letra: 'X', verbo: 'Retirar', tag: 'A retirar' },
}
const DE_LETRA = { I: 'instalar', R: 'remanejar', X: 'retirar' } as const

export const TIPOS: Record<string, string> = {
  equip: 'Máquinas', duto: 'Dutos', flex: 'Dutos flexíveis', difusor: 'Difusores', grelha: 'Grelhas',
  cobre: 'Linhas de cobre', dreno: 'Drenos', sensor: 'Sensores de temperatura', piso: 'Placas de piso',
  eletrica: 'Elétrica e automação', acess: 'Acessórios',
}
export const MOTIVOS = ['Viga ou estrutura', 'Elétrica', 'Hidráulica ou incêndio', 'Forro', 'Arquitetura', 'Falta de material', 'Área não liberada', 'Outro']

const INSTALAR: Record<string, string[]> = {
  duto: ['Fabricado', 'Montado', 'Vedado', 'Isolado'],
  flex: ['Passado', 'Conectado nas duas pontas'],
  difusor: ['Instalado', 'Vazão ajustada'],
  grelha: ['Instalada', 'Vazão ajustada'],
  equip: ['Suporte pronto', 'Posicionada', 'Dutos ligados', 'Elétrica ligada', 'Partida feita'],
  cobre: ['Passada', 'Soldada', 'Testada com nitrogênio', 'Isolada', 'Vácuo feito'],
  dreno: ['Passado', 'Testado'],
  eletrica: ['Infraestrutura passada', 'Ligado'],
  acess: ['Instalado'],
}
const REMANEJAR: Record<string, string[]> = {
  difusor: ['Retirado', 'Limpo e guardado', 'Reinstalado', 'Vazão ajustada'],
  grelha: ['Retirada', 'Limpa e guardada', 'Reinstalada'],
  sensor: ['Retirado', 'Reinstalado', 'Testado'],
  piso: ['Retirada', 'Reinstalada'],
  acess: ['Retirado', 'Reinstalado', 'Vazão ajustada'],
}
const RETIRAR = ['Desligada', 'Gás recolhido', 'Tubulação retirada', 'Máquina retirada']

/** Etapas de uma peça nova: as do arquivo do desenho, se vierem, ou o padrão pelo tipo. */
export function etapasPadrao(i: ItemDesenho): string[] {
  if (i.fases?.length) return i.fases
  if (i.a === 'X') return i.t === 'equip' ? RETIRAR : ['Retirado']
  if (i.a === 'R') return REMANEJAR[i.t] ?? ['Retirado', 'Reinstalado']
  return /^(Vedar|Septo)/.test(i.n) ? ['Feito'] : INSTALAR[i.t] ?? ['Instalado']
}

export const situacao = (p: Pick<Peca, 'etapas' | 'feitas' | 'interferencia'>): Situacao =>
  p.interferencia ? 'interf' : p.feitas >= p.etapas.length ? 'pronto' : p.feitas ? 'andamento' : 'fazer'

/** Lê e confere o arquivo do desenho. Lança erro com mensagem para a tela. */
export function lerDesenho(texto: string): Desenho {
  let d: Desenho
  try { d = JSON.parse(texto) } catch { throw new Error('Este arquivo não é um desenho 3D da MARV.') }
  if (d?.formato !== 'obra3d' || !Array.isArray(d.itens) || !d.itens.length || !d.casa || !d.param) throw new Error('Este arquivo não é um desenho 3D da MARV.')
  if (d.versao !== 1) throw new Error('Este desenho foi feito para uma versão mais nova do app. Atualize a página e tente de novo.')
  if (new Set(d.itens.map(i => i.id)).size !== d.itens.length) throw new Error('O desenho tem peças com identidade repetida.')
  return d
}

/** Linha de obra_3d_pecas para uma peça que ainda não existe no banco. */
export const pecaNova = (i: ItemDesenho, modelo_id: string, ordem: number) => ({
  modelo_id, chave: i.id, codigo: i.cod ?? i.id, servico: DE_LETRA[i.a], tipo: i.t, nome: i.n,
  descricao: i.s || null,
  vazao: i.v ?? null, comprimento: i.m ?? null, etapas: etapasPadrao(i), origem: i.o ?? null, ordem,
})

export interface EtapaEditada { nome: string; de: number | null }

/** Troca a lista de etapas mantendo o que já foi feito (etapa retirada sai da conta). */
export function aplicarEtapas(p: Pick<Peca, 'feitas'>, novas: EtapaEditada[]) {
  return { etapas: novas.map(e => e.nome.trim()), feitas: novas.filter(e => e.de !== null && e.de < p.feitas).length }
}

/** Quem fez cada etapa e quando, a partir do histórico (mais novo primeiro). */
export function quemFez(p: Peca, h: Historico[]) {
  return p.etapas.map((nome, k) => {
    if (k >= p.feitas) return null
    const u = h.find(x => x.tipo === 'etapa' && x.detalhe === nome)
    return u && (u.para ?? 0) > (u.de ?? 0) ? u : null
  })
}
