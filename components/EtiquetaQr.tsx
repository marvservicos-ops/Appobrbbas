import localFont from 'next/font/local'
import EtiquetaPrintButton from '@/components/EtiquetaPrintButton'
import { qrImagemUrl } from '@/app/pub/qr'
import { COR, hex } from '@/lib/propostas/marca'

const archivo = localFont({
  src: [
    { path: '../public/propostas/fontes/archivo-latin-500-normal.woff', weight: '500' },
    { path: '../public/propostas/fontes/archivo-latin-700-normal.woff', weight: '700' },
  ],
})

// Etiqueta impressa de equipamento e de ferramenta: a placa de patrimônio da identidade v1.0,
// em 90 x 55 mm. O tracejado é a linha de corte.
const CSS = `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { background: white; height: 100%; }
  .etiqueta {
    width: 90mm; height: 55mm; padding: 5mm; background: white;
    border: 0.3mm dashed #94A3B8;
    display: flex; flex-direction: column; justify-content: space-between;
    color: ${hex(COR.marinho)}; overflow: hidden;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .etiqueta .linha { display: flex; gap: 5mm; align-items: center; }
  .etiqueta .qr { width: 37mm; height: 37mm; flex: none; display: block; }
  .etiqueta .texto { min-width: 0; flex: 1; }
  .etiqueta .logo { width: 34mm; height: auto; display: block; margin-bottom: 4.5mm; }
  .etiqueta .rotulo { font-size: 2.3mm; font-weight: 500; letter-spacing: 0.08em; text-transform: uppercase; color: ${hex(COR.grafite)}; margin-bottom: 0.8mm; }
  .etiqueta .nome { font-weight: 700; line-height: 1.12; overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }
  .etiqueta .detalhe { font-size: 2.7mm; font-weight: 500; line-height: 1.3; margin-top: 1.2mm; color: ${hex(COR.tinta)}; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .etiqueta .pe { font-size: 2.5mm; font-weight: 500; color: ${hex(COR.tinta)}; }
  @media screen {
    body { background: #F1F5F9; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; gap: 28px; padding: 16px; }
    .etiqueta { zoom: 1.6; box-shadow: 0 4px 24px #0002; }
    .print-btn { background: ${hex(COR.marinho)}; color: white; border: none; padding: 12px 24px; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; }
  }
  @media screen and (max-width: 600px) { .etiqueta { zoom: 1; } }
  @media print {
    @page { margin: 0; }
    html, body { width: 100%; height: 100%; }
    body { display: flex; align-items: center; justify-content: center; }
    .print-btn { display: none; }
  }
`

function tamanhoNome(nome: string) {
  const maiorPalavra = Math.max(...nome.split(/\s+/).map(p => p.length))
  if (nome.length <= 10 && maiorPalavra <= 8) return '6mm'
  if (nome.length <= 22 && maiorPalavra <= 10) return '4.8mm'
  return '3.7mm'
}

export default function EtiquetaQr({ rotulo, nome, detalhe, chamada, url, qrSrc }: {
  rotulo: string; nome: string; detalhe?: string; chamada: string; url: string
  /** QR já desenhado; sem ele, a imagem vem do gerador externo. */
  qrSrc?: string
}) {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className={`etiqueta ${archivo.className}`}>
        <div className="linha">
          <img src={qrSrc ?? qrImagemUrl(url, 600, 0, COR.marinho)} alt="QR Code" className="qr" />
          <div className="texto">
            <img src="/marv-assinatura-compacta.svg" alt="MARV" className="logo" />
            <p className="rotulo">{rotulo}</p>
            <p className="nome" style={{ fontSize: tamanhoNome(nome) }}>{nome}</p>
            {detalhe && <p className="detalhe">{detalhe}</p>}
          </div>
        </div>
        <p className="pe">{chamada}</p>
      </div>
      <EtiquetaPrintButton />
    </>
  )
}
