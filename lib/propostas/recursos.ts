// Imagens que os exportes embutem (logos MARV + fotos da proposta).
// Tipos puros aqui; o carregamento no navegador fica em carregarRecursos.ts.

import type { ChaveFoto } from './documento'

export interface Imagem {
  dados: Uint8Array
  w: number
  h: number
  formato: 'png' | 'jpg'
}

export type ChaveMarca = 'principalNegativa' | 'principalPositiva' | 'principalNegativaJusta' | 'principalPositivaJusta' | 'seloNegativa' | 'fundoMarinho'
export type RecursosMarca = Record<ChaveMarca, Imagem>

export interface Recursos {
  marca: RecursosMarca
  fotos: Record<ChaveFoto, Imagem | undefined>
  // URLs (navegador) ou caminhos absolutos (Node) dos .woff da Archivo, para o PDF
  fontes: { src: string; peso: number }[]
}

export function base64(dados: Uint8Array): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(dados).toString('base64')
  let s = ''
  const passo = 0x8000
  for (let i = 0; i < dados.length; i += passo) s += String.fromCharCode.apply(null, Array.from(dados.subarray(i, i + passo)))
  return btoa(s)
}

export const dataUri = (img: Imagem) => `data:image/${img.formato === 'jpg' ? 'jpeg' : 'png'};base64,${base64(img.dados)}`

// Encaixa a imagem numa caixa (largura e altura máximas) sem distorcer.
export function encaixar(img: { w: number; h: number }, maxW: number, maxH: number) {
  const r = Math.min(maxW / img.w, maxH / img.h)
  return { w: img.w * r, h: img.h * r }
}
