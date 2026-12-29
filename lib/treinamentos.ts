export const BUCKET_TREINAMENTOS = 'treinamentos'

export interface VideoTreinamento {
  id: string
  titulo: string
  assunto: string
  descricao: string | null
  arquivo_path: string
  capa_path: string | null
  duracao_seg: number | null
}

export const formatarDuracao = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`

/**
 * Lê a duração e tira uma imagem de capa do próprio vídeo. Se o navegador não
 * conseguir abrir o arquivo, devolve vazio: o vídeo é publicado sem capa.
 */
export function lerVideo(arquivo: File): Promise<{ duracao: number | null; capa: Blob | null }> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(arquivo)
    const v = document.createElement('video')
    let duracao: number | null = null
    let acabou = false
    const fim = (capa: Blob | null) => {
      if (acabou) return
      acabou = true
      clearTimeout(limite)
      v.removeAttribute('src')
      URL.revokeObjectURL(url)
      resolve({ duracao, capa })
    }
    const limite = setTimeout(() => fim(null), 10000)
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.onerror = () => fim(null)
    v.onloadedmetadata = () => {
      if (Number.isFinite(v.duration)) duracao = Math.round(v.duration)
      v.currentTime = Math.min(2, (duracao ?? 0) / 2)
    }
    v.onseeked = () => {
      try {
        const c = document.createElement('canvas')
        c.width = 640
        c.height = Math.round((640 * v.videoHeight) / v.videoWidth)
        c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
        c.toBlob(b => fim(b), 'image/jpeg', 0.82)
      } catch { fim(null) }
    }
    v.src = url
  })
}
