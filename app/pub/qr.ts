// URL da ficha pública (QR) e imagem do QR — usados na tela do sistema e na etiqueta impressa,
// para os dois apontarem para a mesma origem: NEXT_PUBLIC_SITE_URL quando configurado,
// senão a origem de quem está usando (window.location.origin no client, host da requisição no servidor).
export function urlPublica(caminho: string, origemFallback: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || origemFallback).replace(/\/+$/, '')
  return `${base}${caminho}`
}

// Imagem do QR gerada pelo api.qrserver.com (não há lib de QR instalada no projeto)
export function qrImagemUrl(conteudo: string, tamanho = 300, margem = 6, cor = '000000'): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${tamanho}x${tamanho}&margin=${margem}&color=${cor}&data=${encodeURIComponent(conteudo)}`
}

// Origem de quem abriu a página (no servidor), usada quando NEXT_PUBLIC_SITE_URL não está configurada
export function origemRequisicao(h: { get(nome: string): string | null }): string {
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'marv-gestao.vercel.app'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}
