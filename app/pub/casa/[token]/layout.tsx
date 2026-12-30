import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Controle de manutenção | MARV',
  description: 'Manutenção dos aparelhos de ar-condicionado',
  robots: { index: false, follow: false }, // o link é a chave da casa
  referrer: 'no-referrer',
}

export default function CasaLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#F3F4F6] text-[#1B2430] pb-10">
      {children}
      <p className="text-center text-xs text-[#5A6573] mt-8 px-4">MARV — Engenharia de Climatização · marvservicos.com.br</p>
    </div>
  )
}
