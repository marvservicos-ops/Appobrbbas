import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { carregarCasa } from '@/lib/residenciasServidor'
import { formatarData } from '@/lib/datas'
import { capacidade, hojeBrasilia, nomeServico, resumoAparelho, situacao } from '@/lib/residencias'
import Selo from '@/components/residencias/Selo'
import Cabecalho from '../Cabecalho'
import { BotoesPedido, Historico, VerNota } from '../Acoes'

// Aberta pelo QR colado no aparelho
export default async function AparelhoCasaPage({ params }: { params: { token: string; aparelhoId: string } }) {
  const casa = await carregarCasa(params.token)
  if (!casa) notFound()
  const ap = casa.aparelhos.find(a => a.id === params.aparelhoId)
  if (!ap) redirect(`/pub/casa/${casa.token}`) // aparelho trocado: o QR antigo leva para a casa

  const hoje = hojeBrasilia()
  const servicos = casa.servicos.filter(s => s.aparelho_id === ap.id)
  const s = situacao(ap, servicos, hoje)
  const dados = ([
    ['Marca', ap.marca], ['Capacidade', capacidade(ap)], ['Tensão', ap.tensao], ['Fluido', ap.refrigerante],
    ['Modelo (interna)', ap.modelo_interna], ['Série (interna)', ap.serie_interna],
    ['Modelo (externa)', ap.modelo_externa], ['Série (externa)', ap.serie_externa],
    ['Instalado em', formatarData(ap.data_instalacao)],
    ['Garantia', ap.garantia_ate && (ap.garantia_ate >= hoje ? `Até ${formatarData(ap.garantia_ate)}` : `Terminou em ${formatarData(ap.garantia_ate)}`)],
  ] as [string, string | null][]).filter(([, v]) => v)

  return (
    <>
      <Cabecalho titulo={ap.nome} detalhe={resumoAparelho(ap)} acima={
        <Link href={`/pub/casa/${casa.token}`} className="inline-flex items-center gap-1.5 min-h-11 text-sm text-[#D5DAE0] hover:text-white">
          <ArrowLeft size={15} /> {casa.nome}: ver todos os aparelhos
        </Link>
      } />
      <main className="max-w-xl mx-auto px-4 mt-4 space-y-4">
        <section className="bg-white rounded-xl border border-[#D5DAE0] p-4">
          <Selo s={s} />
          <dl className="grid grid-cols-2 gap-4 mt-4 text-sm">
            <div>
              <dt className="text-[#5A6573]">Último serviço</dt>
              <dd className="font-semibold text-[#0A1A2F]">{s.ultima ? formatarData(s.ultima.data) : 'Sem registro'}</dd>
              {s.ultima && <dd className="text-[#5A6573]">{nomeServico(s.ultima.tipo)}, {s.ultima.empresa}</dd>}
            </div>
            <div>
              <dt className="text-[#5A6573]">Próxima preventiva</dt>
              <dd className="font-semibold text-[#0A1A2F]">{s.proxima ? formatarData(s.proxima) : 'A definir'}</dd>
              <dd className="text-[#5A6573]">{ap.intervalo_meses === 1 ? 'Todo mês' : `A cada ${ap.intervalo_meses} meses`}</dd>
            </div>
          </dl>
        </section>
        <BotoesPedido aparelhos={[ap]} servicos={servicos} inicial={[ap.id]} whatsapp={casa.whatsapp} agenda={s.proxima && s.proxima >= hoje ? `/pub/casa/${casa.token}/agenda?aparelho=${ap.id}` : undefined} />
        <Historico token={casa.token} aparelhos={casa.aparelhos} servicos={servicos} marcados={[ap.id]} temSenha={casa.temSenha} mostrarAparelho={false} />
        {(dados.length > 0 || ap.nota_path) && (
          <section className="bg-white rounded-xl border border-[#D5DAE0] p-4">
            <h2 className="font-semibold text-[#0A1A2F] mb-3">Dados do aparelho</h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {dados.map(([r, v]) => <div key={r} className="min-w-0"><dt className="text-[#5A6573]">{r}</dt><dd className="font-semibold text-[#0A1A2F] break-words">{v}</dd></div>)}
            </dl>
            {ap.nota_path && casa.temSenha && <VerNota token={casa.token} aparelhoId={ap.id} />}
          </section>
        )}
      </main>
    </>
  )
}
