import type { Metadata } from 'next'
import OperacaoTecnico from '@/components/operacao/OperacaoTecnico'

export const metadata: Metadata = { title: 'Operação | MARV', robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default function Page({ params }: { params: { token: string } }) {
  return <OperacaoTecnico token={params.token} />
}
