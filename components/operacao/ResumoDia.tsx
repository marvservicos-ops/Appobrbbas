'use client'

// Resumo do dia no app: painel, o que vai para o cliente, recado e o PDF.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Download, Share2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { hojeLocal, parseData, somarDias } from '@/lib/datas'
import { mensagemErro } from '@/lib/erros'
import { carregarDia, type Dia } from '@/lib/operacao/resumoDados'
import { horaMs, lista, meiaNoite, noRelatorio, type Escolhas } from '@/lib/operacao/resumo'
import ResumoPainel from './ResumoPainel'

const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const compartilha = (f: File) => typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] })

export default function ResumoDia({ plantaId, onVoltar }: { plantaId: string; onVoltar: () => void }) {
  const [sb] = useState(createClient)
  // De manhã se confere e manda o dia anterior; à tarde, interessa o de hoje
  const [dia, setDia] = useState(() => new Date().getHours() < 12 ? somarDias(hojeLocal(), -1) : hojeLocal())
  const [d, setD] = useState<Dia | null>(null), [casos, setCasos] = useState<{ id: string; titulo: string; situacao: string }[]>([])
  const [esc, setEsc] = useState<Escolhas>({ comentario: '', marcas: {} })
  const [recado, setRecado] = useState(''), [erro, setErro] = useState(''), [ok, setOk] = useState('')
  const [gerando, setGerando] = useState(false), [pdf, setPdf] = useState<File | null>(null), [link, setLink] = useState(''), [erroPdf, setErroPdf] = useState('')
  const pedido = useRef(0), gravacao = useRef<Promise<unknown>>(Promise.resolve())

  const carregar = useCallback(async () => {
    const n = ++pedido.current, ini = new Date(meiaNoite(dia)), fim = new Date(meiaNoite(somarDias(dia, 1)))
    try {
      const [x, c] = await Promise.all([carregarDia(sb, plantaId, dia),
        sb.from('operacao_diagnosticos').select('id, titulo, situacao, created_at').eq('planta_id', plantaId).gte('created_at', ini.toISOString()).lt('created_at', fim.toISOString()).order('created_at')])
      if (n !== pedido.current) return
      setD(x); setEsc(x.escolhas); setRecado(x.escolhas.comentario); setCasos(c.data ?? []); setErro('')
    } catch (e) { if (n === pedido.current) setErro(mensagemErro(e as Error, 'Não foi possível montar o resumo')) }
  }, [sb, plantaId, dia])
  useEffect(() => { setD(null); setPdf(null); setOk(''); setErroPdf(''); carregar() }, [carregar])

  // Uma gravação por vez, na ordem dos toques
  function gravar(novo: Escolhas): Promise<boolean> {
    const antes = esc
    setEsc(novo); setErro(''); setPdf(null)
    const p = gravacao.current.then(async () => {
      const { error } = await sb.from('operacao_resumos').upsert({ planta_id: plantaId, dia, comentario: novo.comentario, marcas: novo.marcas }, { onConflict: 'planta_id,dia' })
      if (error) { setEsc(antes); setErro(mensagemErro(error, 'Não foi possível salvar')); return false }
      return true
    })
    gravacao.current = p
    return p
  }
  const mudou = recado.trim() !== esc.comentario
  const salvarRecado = async () => { setOk(''); const r = await gravar({ ...esc, comentario: recado.trim() }); if (r) setOk('Recado salvo.'); return r }
  function trocarDia(novo: string) {
    if (mudou && !confirm('O recado para o cliente não foi salvo. Sair deste dia mesmo assim?')) return
    setDia(novo)
  }

  async function gerar() {
    setErroPdf(''); setPdf(null); setGerando(true)
    try {
      await gravacao.current
      if (mudou && !(await salvarRecado())) return
      const r = await fetch(`/api/manutencao/operacao/resumo?planta=${plantaId}&dia=${dia}`, { cache: 'no-store' })
      if (!r.ok) { const j = await r.json().catch(() => null); setErroPdf(j?.error ?? 'Não foi possível gerar o PDF.'); return }
      const f = new File([await r.blob()], `Operação ${d!.planta.nome.replace(/[\\/:*?"<>|]/g, ' ')} ${dia.split('-').reverse().join('-')}.pdf`, { type: 'application/pdf' })
      setPdf(f); baixar(f)
    } catch { setErroPdf('Sem conexão. Verifique a internet.') } finally { setGerando(false) }
  }
  function baixar(f: File) {
    const u = URL.createObjectURL(f), a = document.createElement('a')
    a.href = u; a.download = f.name; a.click(); setLink(v => { if (v) URL.revokeObjectURL(v); return u })
  }

  const r = d?.resumo, hoje = hojeLocal(), trava = !d || d.semTabela
  const marca = (id: string, padrao: boolean, texto: React.ReactNode) => {
    const v = noRelatorio(esc, id, padrao)
    return <li key={id} className="border-b border-[#E2E8F0]"><label className="flex gap-3 min-h-11 py-2.5 text-sm items-start"><input type="checkbox" className="w-4 h-4 mt-0.5 shrink-0" checked={v} disabled={trava} onChange={e => gravar({ ...esc, marcas: { ...esc.marcas, [id]: e.target.checked } })} /><span className={v ? 'text-[#0F172A]' : 'text-[#64748B]'}>{texto}</span></label></li>
  }
  return (
    <div className="space-y-6 pb-20 max-w-5xl">
      <button onClick={() => { if (!mudou || confirm('O recado para o cliente não foi salvo. Sair mesmo assim?')) onVoltar() }} className="flex items-center gap-1.5 min-h-11 text-sm text-[#475569] hover:text-[#0F172A]"><ArrowLeft size={16} aria-hidden /> Voltar para a operação</button>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="font-syne font-bold text-xl text-[#0F172A]">Resumo do dia</h2>
          <p className="text-sm text-[#475569] mt-1 first-letter:uppercase">{parseData(dia).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}{dia === hoje && ', ainda em andamento'}</p></div>
        <div className="flex items-center gap-1">
          <button aria-label="Dia anterior" className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-[#E8ECF1]" onClick={() => trocarDia(somarDias(dia, -1))}><ChevronLeft size={18} /></button>
          <input type="date" aria-label="Dia" className="field !w-auto" value={dia} max={hoje} onChange={e => e.target.value && e.target.value <= hoje && trocarDia(e.target.value)} />
          <button aria-label="Dia seguinte" className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-[#E8ECF1] disabled:opacity-40" disabled={dia >= hoje} onClick={() => trocarDia(somarDias(dia, 1))}><ChevronRight size={18} /></button>
        </div>
      </div>
      {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
      {!d || !r ? !erro && <p className="text-sm text-[#475569]">Carregando…</p> : <>
        <div className="card"><ResumoPainel r={r} /></div>

        {r.feitas > 0 && <section className="card space-y-5">
          <div><h3 className="font-syne font-semibold text-lg text-[#0F172A]">Relatório do cliente</h3>
            <p className="text-sm text-[#475569] mt-1 max-w-prose">Leva tudo o que está acima, mais o que estiver marcado aqui. As falhas aparecem no gráfico e no texto mesmo com a ocorrência desmarcada.</p></div>
          {d.semTabela && <p className="text-sm text-[#713F12] bg-[#FEF3C7] rounded-lg px-3 py-2.5">Para escrever o recado e escolher o que entra, falta rodar a migração 2026_12_28_operacao_resumo.sql no Supabase. O PDF já funciona sem isso.</p>}
          <div><h4 className="text-sm font-medium text-[#334155] pb-1 border-b border-[#CBD5E1]">Ocorrências</h4>
            {r.ocorrencias.length ? <ul>{r.ocorrencias.map(o => marca(o.id, true, o.texto))}</ul> : <p className="text-sm text-[#475569] py-2.5">Nenhuma ocorrência nas leituras.</p>}</div>
          {r.observacoes.length > 0 && <div><h4 className="text-sm font-medium text-[#334155] pb-1 border-b border-[#CBD5E1]">Observações dos técnicos (só vão se você marcar)</h4>
            <ul>{r.observacoes.map(o => marca(o.id, false, <><span className="whitespace-pre-line">{o.texto}</span> <span className="text-[#64748B]">({o.autor}, {horaMs(new Date(o.em).getTime())})</span></>))}</ul></div>}
          <div><label htmlFor="recado" className="block text-sm font-medium text-[#334155] mb-1">Recado para o cliente (opcional)</label>
            <textarea id="recado" rows={3} maxLength={2000} className="field" disabled={trava} value={recado} onChange={e => { setRecado(e.target.value); setOk('') }} />
            {(mudou || ok) && <div className="flex items-center gap-3 mt-2">{mudou && <button className="btn-secondary" onClick={salvarRecado}>Salvar recado</button>}{ok && !mudou && <p role="status" className="text-sm text-[#0F7A48]">{ok}</p>}</div>}</div>
          <div className="border-t border-[#E2E8F0] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-primary" disabled={gerando} onClick={gerar}><Download size={16} aria-hidden /> {gerando ? 'Gerando o PDF…' : 'Baixar PDF'}</button>
              {pdf && compartilha(pdf) && <button className="btn-secondary" onClick={() => navigator.share({ files: [pdf] }).catch(() => {})}><Share2 size={16} aria-hidden /> Compartilhar</button>}
              <a className="min-h-11 inline-flex items-center px-2 text-sm font-medium text-[#2F55D4]" target="_blank" rel="noopener" href={`/print/operacao/${plantaId}?dia=${dia}`}>Ver como o cliente recebe</a>
            </div>
            {pdf && <p role="status" className="text-sm text-[#0F7A48] mt-2">PDF pronto: <a className="underline underline-offset-4" href={link} download={pdf.name}>{pdf.name}</a></p>}
            {erroPdf && <p role="alert" className="text-sm text-[#B91C1C] mt-2">{erroPdf} Você também pode abrir “Ver como o cliente recebe” e imprimir em PDF.</p>}
            {dia === hoje && <p className="text-sm text-[#64748B] mt-2">O dia ainda não acabou: o PDF sai com o que foi lido até agora.</p>}
          </div>
        </section>}

        {r.feitas > 0 && <section>
          <h3 className="font-syne font-semibold text-[#0F172A]">Só para o escritório</h3>
          <p className="text-sm text-[#64748B] mb-2">Não vai no relatório do cliente.</p>
          <dl className="grid sm:grid-cols-3 gap-x-6 gap-y-4 text-sm">
            <div><dt className="text-[#475569]">Energia estimada</dt><dd className="text-lg font-semibold text-[#0F172A]">{Math.round(r.kwh).toLocaleString('pt-BR')} kWh{d.planta.tarifa ? `, ${reais(r.kwh * Number(d.planta.tarifa))}` : ''}</dd>
              <dd className="text-[#64748B]">Consumo de placa vezes as horas ligadas. Chiller entra na proporção da carga medida ou, sem temperatura, a plena carga.{r.semConsumo.length > 0 && ` Sem consumo no cadastro, ficou de fora: ${lista(r.semConsumo.map(e => e.nome))}.`}</dd></div>
            <div><dt className="text-[#475569]">Maior carga medida</dt><dd className="text-lg font-semibold text-[#0F172A]">{r.carga ? `${r.carga.tr} TR às ${horaMs(new Date(r.carga.em).getTime())}` : 'sem medida'}</dd><dd className="text-[#64748B]">Pela vazão de projeto e pela queda de temperatura da água.</dd></div>
            <div><dt className="text-[#475569]">Quem leu</dt><dd className="text-lg font-semibold text-[#0F172A]">{lista(r.autores) || 'sem nome'}</dd>
              {casos.length > 0 && <dd className="text-[#64748B]">Diagnósticos abertos no dia: {lista(casos.map(c => `${c.titulo}${c.situacao === 'resolvido' ? ' (resolvido)' : ''}`))}.</dd>}</div>
          </dl>
        </section>}
      </>}
    </div>
  )
}
