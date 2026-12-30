// Rótulos de produtos: dados e conta de quantos cabem na folha A4.

export interface RotuloProduto {
  id: string
  nome: string
  descricao: string | null
  destaques: string | null
  modo_usar: string | null
  cuidado_titulo: string | null
  cuidado: string | null
  primeiros_socorros: string | null
  telefone_emergencia: string | null
  rodape: string | null
  largura_mm: number
  altura_mm: number
}

export type DadosRotulo = Omit<RotuloProduto, 'id'>

export const CAMPOS_ROTULO = 'id,nome,descricao,destaques,modo_usar,cuidado_titulo,cuidado,primeiros_socorros,telefone_emergencia,rodape,largura_mm,altura_mm'

// Mesmos limites do banco: o maior rótulo ainda cabe numa A4 com margem.
export const LARGURA_MM = { min: 60, max: 190 }
export const ALTURA_MM = { min: 40, max: 190 }

export const ROTULO_NOVO: DadosRotulo = {
  nome: '', descricao: null, destaques: null, modo_usar: null, cuidado_titulo: 'Cuidado!', cuidado: null,
  primeiros_socorros: null, telefone_emergencia: null, rodape: null, largura_mm: 120, altura_mm: 64,
}

export const linhas = (texto: string | null) => (texto ?? '').split('\n').map(l => l.trim()).filter(Boolean)

export const medidaCm = (r: { largura_mm: number; altura_mm: number }) =>
  `${(r.largura_mm / 10).toLocaleString('pt-BR')} x ${(r.altura_mm / 10).toLocaleString('pt-BR')} cm`

const MARGEM_IMPRESSORA = 5

/** Orientação da A4 em que cabem mais rótulos, com a margem que a impressora não alcança. */
export function folhaA4(largura: number, altura: number) {
  const opcoes = [[210, 297], [297, 210]].map(([w, h]) => {
    const colunas = Math.floor((w - 2 * MARGEM_IMPRESSORA) / largura)
    const fileiras = Math.floor((h - 2 * MARGEM_IMPRESSORA) / altura)
    return { w, h, colunas, fileiras, porFolha: colunas * fileiras }
  })
  return opcoes[1].porFolha > opcoes[0].porFolha ? opcoes[1] : opcoes[0]
}
