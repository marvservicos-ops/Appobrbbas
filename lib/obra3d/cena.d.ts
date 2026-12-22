import type { Desenho, Peca } from './etapas'

export type Vista = 'andar' | '3d' | 'planta'
export type Camada = 'paredes' | 'exist' | 'forro' | 'retirar' | 'moveis' | 'malha' | 'placas'
export interface Cena {
  atualiza(pecas: Record<string, Peca>): void
  seleciona(chave: string | null, voar?: boolean): void
  foca(chave: string): void
  filtra(letra: string, situacao: string): void
  momento(m: 'final' | 'hoje'): void
  camada(k: Camada, liga: boolean): void
  vista(v: Vista): void
  verTudo(): void
  irPara(x: number, y: number): void
  distancia(chave: string): number
  teste: unknown
  destroi(): void
}
export function criarCena(o: {
  box: HTMLElement
  mapa: HTMLCanvasElement
  joy: HTMLElement
  veu: HTMLElement
  D: Desenho
  pecas: Record<string, Peca>
  quando: {
    sel(chave: string | null): void
    mira(chave: string | null): void
    dica(d: { id: string; x: number; y: number } | null): void
    ajuda(mostra: boolean): void
  }
}): Cena
