import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { carregarCasa } from '@/lib/residenciasServidor'
import { formatarData } from '@/lib/datas'
import { hojeBrasilia, PESO_NIVEL, resumoAparelho, situacao, type Nivel } from '@/lib/residencias'
import Cabecalho from './Cabecalho'
import { BotoesPedido, Historico } from './Acoes'
import { Barra, Etiqueta, Ilustracao, VISUAL } from './Desenho'
import Filtros from './Filtros'
import LinhaDoAno from './LinhaDoAno'
import Termo from './Termo'

// A casa vista por dentro: um cômodo por aparelho, com a situação de cada um
export default async function CasaPage({ params }: { params: { token: string } }) {
  const casa = await carregarCasa(params.token)
  if (!casa) notFound()

  const hoje = hojeBrasilia()
  const lista = casa.aparelhos.map(a => ({ a, s: situacao(a, casa.servicos, hoje) }))
    .sort((x, y) => PESO_NIVEL[x.s.nivel] - PESO_NIVEL[y.s.nivel] || (x.s.proxima ?? '').localeCompare(y.s.proxima ?? ''))
  const atrasadas = lista.filter(x => x.s.nivel === 'atrasada')
  const proxima = lista.filter(x => x.s.proxima && x.s.proxima >= hoje).sort((x, y) => x.s.proxima!.localeCompare(y.s.proxima!))[0]
  const resumo = !lista.length ? undefined
    : atrasadas.length === 1 ? `A preventiva do aparelho "${atrasadas[0].a.nome}" está atrasada.`
    : atrasadas.length ? `${atrasadas.length} aparelhos estão com a preventiva atrasada.`
    : proxima ? `Próxima preventiva: ${proxima.a.nome}, ${formatarData(proxima.s.proxima)}.`
    : 'Ainda não há preventiva marcada. Peça a primeira para começar o acompanhamento.'
  // Quem precisa de preventiva já vem marcado; sem ninguém vencendo, vêm todos
  const vencendo = lista.filter(x => x.s.nivel === 'atrasada' || x.s.nivel === 'perto').map(x => x.a.id)
  const podeRegistrar = casa.temSenha && !casa.faltaTermo
  const todos = casa.aparelhos.map(a => a.id)
  const proximas = Object.fromEntries(lista.filter(x => x.s.proxima).map(x => [x.a.id, { data: x.s.proxima!, nivel: x.s.nivel as Nivel }]))

  return (
    <>
      <Cabecalho titulo={casa.nome} detalhe={resumo} />
      <main className="max-w-5xl mx-auto px-4 mt-5 sm:mt-6">
        {casa.temSenha && casa.faltaTermo && <Termo token={casa.token} />}
        {lista.length === 0 ? <p className="bg-white rounded-2xl p-5 text-sm">Os aparelhos desta casa ainda não foram cadastrados.</p> : (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start">
            {/* No celular as duas colunas viram uma só, com os pedidos logo depois dos aparelhos */}
            <div className="contents lg:block lg:space-y-4 min-w-0">
              {/* As divisórias são o fundo aparecendo entre os cômodos, como paredes numa planta */}
              <ul className="order-1 min-w-0 grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-white">
                {lista.map(({ a, s }, i) => (
                  <li key={a.id} className={lista.length % 2 && i === lista.length - 1 ? 'col-span-2' : ''}>
                    <Link href={`/pub/casa/${casa.token}/${a.id}`} className="group flex flex-col h-full rounded-xl overflow-hidden bg-[#F6F8FA] hover:bg-[#EEF3F8]">
                      <div className="bg-[#DCE8F4] border-b-[5px] border-[#C2D3E4] px-3 pt-2 pb-1">
                        <Ilustracao tipo={a.tipo} className="h-[84px] w-full" />
                      </div>
                      <div className="p-3 flex-1 flex flex-col">
                        <p className="flex items-start justify-between gap-1 font-bold text-[#0A1A2F] leading-tight">
                          <span className="min-w-0 break-words">{a.nome}</span><ChevronRight size={18} className="shrink-0 text-[#5A6573] group-hover:translate-x-0.5 transition-transform" />
                        </p>
                        <p className="text-[13px] text-[#5A6573] mt-0.5 mb-3 leading-snug">{resumoAparelho(a)}</p>
                        <div className="mt-auto space-y-2.5">
                          <Etiqueta s={s} curta />
                          <Barra parte={s.nivel === 'atrasada' ? 1 : s.passou} cor={VISUAL[s.nivel].cor} rotulo={s.texto} />
                          <p className="text-[13px] text-[#5A6573]">{s.proxima ? `${s.nivel === 'atrasada' ? 'Venceu' : 'Preventiva'} em ${formatarData(s.proxima)}` : 'Peça a primeira preventiva'}</p>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="order-3 min-w-0"><LinhaDoAno aparelhos={casa.aparelhos} servicos={casa.servicos} hoje={hoje} proximas={proximas} /></div>
            </div>
            <div className="contents lg:block lg:space-y-4 min-w-0">
              <div className="order-2 min-w-0"><BotoesPedido aparelhos={casa.aparelhos} servicos={casa.servicos} inicial={vencendo.length ? vencendo : todos} whatsapp={casa.whatsapp} agenda={proxima ? `/pub/casa/${casa.token}/agenda` : undefined} /></div>
              <div className="order-4 min-w-0"><Filtros token={casa.token} aparelhos={casa.aparelhos} servicos={casa.servicos} hoje={hoje} temSenha={podeRegistrar} /></div>
              <div className="order-5 min-w-0"><Historico token={casa.token} aparelhos={casa.aparelhos} servicos={casa.servicos} marcados={todos} temSenha={podeRegistrar} mostrarAparelho /></div>
            </div>
          </div>
        )}
      </main>
    </>
  )
}
