import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { formatarData } from '@/lib/datas'
import { DATA_TERMO, TERMO, VERSAO_TERMO } from '@/lib/termoResidencias'
import Cabecalho from '../Cabecalho'

// Aberto a quem tem o link, com ou sem aceite
export default function TermoPage({ params }: { params: { token: string } }) {
  return (
    <>
      <Cabecalho titulo="Termo de uso e privacidade" detalhe={`Versão ${VERSAO_TERMO}, de ${formatarData(DATA_TERMO)}`} acima={
        <Link href={`/pub/casa/${params.token}`} className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-[#D5DAE0] hover:text-white"><ArrowLeft size={16} /> Ver a casa</Link>
      } />
      <main className="max-w-5xl mx-auto px-4 mt-5 sm:mt-6">
        <div className="bg-white rounded-2xl p-5 sm:p-8 space-y-7 max-w-3xl">
          {TERMO.map((s, i) => (
            <section key={s.titulo} className="max-w-[68ch]">
              <h2 className="text-lg font-bold text-[#0A1A2F]">{i + 1}. {s.titulo}</h2>
              {s.itens.map(x => <p key={x} className="text-[15px] leading-relaxed mt-2">{x}</p>)}
            </section>
          ))}
        </div>
      </main>
    </>
  )
}
