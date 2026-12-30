'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'
import { formatarData } from '@/lib/datas'
import { nomeServico, somarMesesData, type Aparelho, type Nivel, type Servico } from '@/lib/residencias'
import { VISUAL } from './Desenho'

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

// Doze meses: quatro para trás e sete para a frente. Uma linha por aparelho, com o que
// foi feito e quando vence a próxima preventiva. Tocar na marca mostra o detalhe.
export default function LinhaDoAno({ aparelhos, servicos, hoje, proximas }: {
  aparelhos: Aparelho[]; servicos: Servico[]; hoje: string; proximas: Record<string, { data: string; nivel: Nivel }>
}) {
  const [sel, setSel] = useState<string | null>(null)
  const atual = hoje.slice(0, 7)
  const meses = Array.from({ length: 12 }, (_, i) => somarMesesData(`${atual}-01`, i - 4).slice(0, 7))

  const celula = (a: Aparelho, m: string) => {
    const feitos = servicos.filter(s => s.aparelho_id === a.id && s.data.startsWith(m))
    const prevista = proximas[a.id]?.data.startsWith(m) ? proximas[a.id] : null
    const linhas = [
      ...feitos.map(s => `${nomeServico(s.tipo)} em ${formatarData(s.data)}, ${s.empresa}`),
      ...(prevista ? [`Preventiva ${prevista.nivel === 'atrasada' ? 'venceu' : 'prevista para'}${prevista.nivel === 'atrasada' ? ' em' : ''} ${formatarData(prevista.data)}`] : []),
    ]
    return { feitos, prevista, linhas }
  }
  const [selAp, selMes] = sel?.split('|') ?? []
  const escolhido = aparelhos.find(a => a.id === selAp)

  return (
    <section className="bg-white rounded-2xl p-5">
      <h2 className="text-lg font-bold text-[#0A1A2F]">{aparelhos.length > 1 ? 'O ano dos aparelhos' : 'O ano do aparelho'}</h2>
      <div className="mt-4">
        <div className="grid grid-cols-12" aria-hidden="true">
          {meses.map((m, i) => (
            <div key={m} className={`text-center text-[11px] leading-tight pb-1.5 ${m === atual ? 'font-bold text-[#0A1A2F]' : 'text-[#5A6573]'}`}>
              {MES[Number(m.slice(5)) - 1]}<br />{i === 0 || m.endsWith('-01') ? m.slice(0, 4) : '\u00a0'}
            </div>
          ))}
        </div>
        {aparelhos.map(a => (
          <div key={a.id} className="border-t border-[#E4E8ED] pt-2 pb-1">
            {aparelhos.length > 1 && <p className="text-sm font-semibold text-[#0A1A2F]">{a.nome}</p>}
            <div className="grid grid-cols-12">
              {meses.map(m => {
                const { feitos, prevista, linhas } = celula(a, m)
                const id = `${a.id}|${m}`
                const fundo = m === atual ? 'bg-[#EAF1F8]' : ''
                if (!linhas.length) return <span key={m} className={`h-11 flex items-center justify-center ${fundo}`}><i className="w-1 h-1 rounded-full bg-[#D5DAE0]" /></span>
                const preventiva = feitos.some(s => s.tipo === 'preventiva')
                return (
                  <button key={m} onClick={() => setSel(sel === id ? null : id)} aria-pressed={sel === id} title={linhas.join('\n')}
                    aria-label={`${a.nome}, ${MES[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}: ${linhas.join('; ')}`}
                    className={`h-11 flex flex-col items-center justify-center gap-0.5 rounded-lg ${sel === id ? 'bg-[#D3E3F3]' : `${fundo} hover:bg-[#EAF1F8]`}`}>
                    {preventiva ? <i className="w-5 h-5 rounded-full bg-[#0A1A2F] flex items-center justify-center"><Check size={13} color="#fff" strokeWidth={3} /></i>
                      : feitos.length > 0 && <i className="w-2.5 h-2.5 rounded-full bg-[#3C8DDB]" />}
                    {prevista && <i className="w-4 h-4 rounded-full border-[3px] bg-white" style={{ borderColor: VISUAL[prevista.nivel].cor }} />}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div aria-live="polite" className="mt-2 min-h-[44px] text-sm">
        {escolhido ? <><p className="font-semibold text-[#0A1A2F]">{escolhido.nome}</p>{celula(escolhido, selMes).linhas.map(l => <p key={l} className="text-[#46505C]">{l}</p>)}</>
          : (
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[#5A6573] text-[13px] pt-1">
              <li className="flex items-center gap-1.5"><i className="w-4 h-4 rounded-full bg-[#0A1A2F] flex items-center justify-center"><Check size={10} color="#fff" strokeWidth={3} /></i> Preventiva feita</li>
              <li className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-[#3C8DDB]" /> Outro serviço</li>
              <li className="flex items-center gap-1.5"><i className="w-3.5 h-3.5 rounded-full border-[3px] border-[#5A6573]" /> Preventiva prevista</li>
            </ul>
          )}
      </div>
    </section>
  )
}
