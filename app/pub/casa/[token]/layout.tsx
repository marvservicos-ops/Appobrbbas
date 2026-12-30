import type { Metadata } from 'next'
import localFont from 'next/font/local'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Controle de manutenção | MARV',
  description: 'Manutenção dos aparelhos de ar-condicionado',
  robots: { index: false, follow: false }, // o link é a chave da casa
  referrer: 'no-referrer',
}

const archivo = localFont({
  src: [
    { path: '../../../../public/propostas/fontes/archivo-latin-400-normal.woff', weight: '400' },
    { path: '../../../../public/propostas/fontes/archivo-latin-500-normal.woff', weight: '500' },
    { path: '../../../../public/propostas/fontes/archivo-latin-600-normal.woff', weight: '600' },
    { path: '../../../../public/propostas/fontes/archivo-latin-700-normal.woff', weight: '700' },
  ],
})

// O ar saindo dos aparelhos. Quem pediu menos movimento no celular vê parado (globals.css).
const CSS = `.casa-ar path{stroke-dasharray:55 45;animation:casa-ar 2.8s linear infinite}@keyframes casa-ar{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}`

export default function CasaLayout({ children, params }: { children: React.ReactNode; params: { token: string } }) {
  return (
    <div className={`${archivo.className} min-h-dvh bg-[#E9EDF2] text-[#1B2430] pb-10 [&_:is(h1,h2)]:[font-family:inherit]`}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {children}
      <nav aria-label="Seus dados" className="flex flex-wrap justify-center gap-x-6 mt-6 px-4 text-sm font-semibold text-[#2C5A8A]">
        <a href={`/pub/casa/${params.token}/dados`} className="min-h-11 inline-flex items-center">Baixar os dados da casa</a>
        <a href={`/pub/casa/${params.token}/termo`} className="min-h-11 inline-flex items-center">Termo de uso e privacidade</a>
      </nav>
      <p className="text-center text-xs text-[#5A6573] mt-2 px-4">MARV — Engenharia de Climatização · marvservicos.com.br</p>
    </div>
  )
}
