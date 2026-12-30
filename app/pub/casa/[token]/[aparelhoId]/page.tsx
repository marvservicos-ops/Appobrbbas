import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, ShieldCheck, ShieldOff } from 'lucide-react'
import { carregarCasa } from '@/lib/residenciasServidor'
import { diasEntre, formatarData } from '@/lib/datas'
import { capacidade, hojeBrasilia, resumoAparelho, situacao } from '@/lib/residencias'
import Cabecalho from '../Cabecalho'
import { BotoesPedido, Historico, VerNota } from '../Acoes'
import { Barra, Etiqueta, Ilustracao, VISUAL } from '../Desenho'
import Filtros from '../Filtros'
import LinhaDoAno from '../LinhaDoAno'
import Termo from '../Termo'

// Aberta pelo QR colado no aparelho
export default async function AparelhoCasaPage({ params }: { params: { token: string; aparelhoId: string } }) {
  const casa = await carregarCasa(params.token)
  if (!casa) notFound()
  const ap = casa.aparelhos.find(a => a.id === params.aparelhoId)
  if (!ap) redirect(`/pub/casa/${casa.token}`) // aparelho trocado: o QR antigo leva para a casa

  const podeRegistrar = casa.temSenha && !casa.faltaTermo
  const hoje = hojeBrasilia()
  const servicos = casa.servicos.filter(s => s.aparelho_id === ap.id)
  const s = situacao(ap, servicos, hoje)
  const dias = s.proxima ? Math.abs(diasEntre(hoje, s.proxima)) : null
  const intervalo = ap.intervalo_meses === 1 ? 'todo mês' : `a cada ${ap.intervalo_meses} meses`
  const garantiaVale = !!ap.garantia_ate && ap.garantia_ate >= hoje
  const dados = ([
    ['Marca', ap.marca], ['Capacidade', capacidade(ap)], ['Tensão', ap.tensao], ['Fluido', ap.refrigerante],
    ['Modelo (interna)', ap.modelo_interna], ['Série (interna)', ap.serie_interna],
    ['Modelo (externa)', ap.modelo_externa], ['Série (externa)', ap.serie_externa],
    ['Instalado em', formatarData(ap.data_instalacao)],
  ] as [string, string | null][]).filter(([, v]) => v)

  return (
    <>
      <Cabecalho titulo={ap.nome} detalhe={resumoAparelho(ap)} acima={
        <Link href={`/pub/casa/${casa.token}`} className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-[#D5DAE0] hover:text-white"><ArrowLeft size={16} /> Ver a casa toda</Link>
      } />
      <main className="max-w-5xl mx-auto px-4 mt-5 sm:mt-6">
        {casa.temSenha && casa.faltaTermo && <Termo token={casa.token} />}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start">
        <div className="space-y-4 min-w-0">
          <section className="rounded-2xl bg-white p-1.5">
            <div className="rounded-xl bg-[#DCE8F4] border-b-[6px] border-[#C2D3E4] pt-3 pb-1"><Ilustracao tipo={ap.tipo} className="h-32 w-full" /></div>
            <div className="p-4">
              {dias === null ? (
                <>
                  <Etiqueta s={s} />
                  <p className="text-[15px] mt-3 leading-snug">Peça a primeira preventiva. A partir dela, esta página conta o tempo até a próxima, {intervalo}.</p>
                </>
              ) : (
                <>
                  <p className="flex items-baseline gap-2 text-[#0A1A2F]">
                    <span className="text-6xl font-bold tracking-tight leading-none">{dias || 'Hoje'}</span>
                    <span className="text-lg font-semibold leading-tight">{dias === 0 ? 'vence a preventiva' : `${dias === 1 ? 'dia' : 'dias'} ${s.nivel === 'atrasada' ? 'de atraso' : 'para a preventiva'}`}</span>
                  </p>
                  <div className="mt-5"><Barra parte={s.nivel === 'atrasada' ? 1 : s.passou} cor={VISUAL[s.nivel].cor} rotulo={s.texto} /></div>
                  <div className="flex justify-between gap-4 text-[13px] mt-2">
                    <p className="text-[#5A6573]">{s.desde && <>Última<br /><b className="text-[#0A1A2F] font-semibold text-sm">{formatarData(s.desde)}</b></>}</p>
                    <p className="text-[#5A6573] text-right">{s.nivel === 'atrasada' ? 'Venceu' : 'Próxima'}<br /><b className="text-[#0A1A2F] font-semibold text-sm">{formatarData(s.proxima)}</b></p>
                  </div>
                  <p className="mt-4 text-[13px] text-[#5A6573]">Preventiva {intervalo}</p>
                </>
              )}
            </div>
          </section>
          <BotoesPedido aparelhos={[ap]} servicos={servicos} inicial={[ap.id]} whatsapp={casa.whatsapp} agenda={s.proxima && s.proxima >= hoje ? `/pub/casa/${casa.token}/agenda?aparelho=${ap.id}` : undefined} />
          <Filtros token={casa.token} aparelhos={[ap]} servicos={servicos} hoje={hoje} temSenha={podeRegistrar} umSo />
        </div>
        <div className="space-y-4 min-w-0">
          <LinhaDoAno aparelhos={[ap]} servicos={servicos} hoje={hoje} proximas={s.proxima ? { [ap.id]: { data: s.proxima, nivel: s.nivel } } : {}} />
          <Historico token={casa.token} aparelhos={casa.aparelhos} servicos={servicos} marcados={[ap.id]} temSenha={podeRegistrar} mostrarAparelho={false} />
          {(ap.garantia_ate || ap.nota_path) && (
            <section className="bg-white rounded-2xl p-5">
              <h2 className="text-lg font-bold text-[#0A1A2F]">Garantia</h2>
              {ap.garantia_ate && (
                <p className="flex items-center gap-2 mt-2 text-[15px]">
                  {garantiaVale ? <ShieldCheck size={20} color={VISUAL.em_dia.cor} className="shrink-0" /> : <ShieldOff size={20} color={VISUAL.sem_data.cor} className="shrink-0" />}
                  {garantiaVale ? `Vale até ${formatarData(ap.garantia_ate)}` : `Terminou em ${formatarData(ap.garantia_ate)}`}
                </p>
              )}
              {ap.nota_path && casa.temSenha && <VerNota token={casa.token} aparelhoId={ap.id} />}
            </section>
          )}
          {dados.length > 0 && (
            <section className="bg-white rounded-2xl p-5">
              <h2 className="text-lg font-bold text-[#0A1A2F] mb-3">Dados do aparelho</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
                {dados.map(([r, v]) => <div key={r} className="min-w-0"><dt className="text-[13px] text-[#5A6573]">{r}</dt><dd className="text-[15px] font-semibold text-[#0A1A2F] break-words">{v}</dd></div>)}
              </dl>
            </section>
          )}
        </div>
        </div>
      </main>
    </>
  )
}
