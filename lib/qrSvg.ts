import { QRCodeDecoderErrorCorrectionLevel, QRCodeEncoder } from '@zxing/library'

// QR desenhado aqui mesmo, sem mandar o endereço a um site de fora. Usado nos links
// que funcionam como chave de acesso (residências).
export function qrSvgDataUri(conteudo: string, cor = '#000000'): string {
  const m = QRCodeEncoder.encode(conteudo, QRCodeDecoderErrorCorrectionLevel.M, new Map()).getMatrix()
  const n = m.getWidth()
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m.get(x, y) === 1) d += `M${x} ${y}h1v1h-1z`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="${cor}"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
