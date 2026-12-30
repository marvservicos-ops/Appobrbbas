import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { carregarCasa } from '@/lib/residenciasServidor'
import { formatarData } from '@/lib/datas'
import { hojeBrasilia, nomeServico, PESO_NIVEL, resumoAparelho, situacao } from '@/lib/residencias'
import Selo from '@/components/residencias/Selo'
import Cabecalho from './Cabecalho'
import { BotoesPedido, Historico } from './Acoes'

// A casa toda: situação de cada aparelho, pedido para um ou vários e histórico junto.
export default async function CasaPage({ params }: { params: { token: string } }) {
  const casa = await carregarCasa(params.token)
  if (!casa) notFound()

  const hoje = hojeBrasilia()
  const lista = casa.aparelhos.map(a => ({ a, s: situacao(a, casa.servicos, hoje) }))
    .sort((x, y) => PESO_NIVEL[x.s.nivel] - PESO_NIVEL[y.s.nivel] || (x.s.proxima ?? '').localeCompare(y.s.proxima ?? ''))
  const qtd = (n: number, um: string, varios: string) => n ? `${n} ${n === 1 ? um : varios}` : ''
  const conta = (nivel: string) => lista.filter(x => x.s.nivel === nivel).length
  const resumo = [
    `${lista.length} ${lista.length === 1 ? 'aparelho' : 'aparelhos'}`,
    qtd(conta('atrasada'), 'com preventiva atrasada', 'com preventiva atrasada'),
    qtd(conta('perto'), 'perto de vencer', 'perto de vencer'),
    qtd(conta('em_dia'), 'em dia', 'em dia'),
  ].filter(Boolean).join(' · ')
  // Quem precisa de preventiva já vem marcado; sem ninguém vencendo, vêm todos
  const vencendo = lista.filter(x => x.s.nivel === 'atrasada' || x.s.nivel === 'perto').map(x => x.a.id)
  const todos = casa.aparelhos.map(a => a.id)
  const temAgenda = lista.some(x => x.s.proxima && x.s.proxima >= hoje)

  return (
    <>
      <Cabecalho titulo={casa.nome} detalhe={resumo} />
      <main className="max-w-xl mx-auto px-4 mt-4 space-y-4">
        {lista.length === 0 ? <p className="bg-white rounded-xl border border-[#D5DAE0] p-4 text-sm">Os aparelhos desta casa ainda não foram cadastrados.</p> : (
          <>
            <ul className="bg-white rounded-xl border border-[#D5DAE0] divide-y divide-[#F3F4F6]">
              {lista.map(({ a, s }) => (
                <li key={a.id}>
                  <Link href={`/pub/casa/${casa.token}/${a.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-[#F8FAFC]">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[#0A1A2F]">{a.nome}</p>
                      <p className="text-sm text-[#5A6573] mb-2">{resumoAparelho(a)}</p>
                      <Selo s={s} />
                      <p className="text-sm text-[#5A6573] mt-2">{s.ultima ? `Último: ${nomeServico(s.ultima.tipo).toLowerCase()}, ${formatarData(s.ultima.data)}, ${s.ultima.empresa}` : 'Nenhum serviço registrado'}</p>
                    </div>
                    <ChevronRight size={18} className="text-[#5A6573] shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
            <BotoesPedido aparelhos={casa.aparelhos} servicos={casa.servicos} inicial={vencendo.length ? vencendo : todos} whatsapp={casa.whatsapp} agenda={temAgenda ? `/pub/casa/${casa.token}/agenda` : undefined} />
            <Historico token={casa.token} aparelhos={casa.aparelhos} servicos={casa.servicos} marcados={todos} temSenha={casa.temSenha} mostrarAparelho />
          </>
        )}
      </main>
    </>
  )
}
