'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronDown, Copy, FileDown, FileText, GitBranch, Loader2, Pencil, Plus, Search } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { formatarData, mesLocal } from '@/lib/datas'
import { STATUS_LABEL, TIPO_LABEL, moeda, revisaoLabel, type StatusProposta, type TipoProposta } from '@/lib/propostas/modelo'
import { criarRevisao, duplicarProposta } from '@/lib/propostas/acoes'
import { exportarProposta, type Formato } from '@/lib/propostas/exportar'

type Linha = {
  id: string; numero: string; revisao: number; data_emissao: string; tipo: TipoProposta; status: StatusProposta
  cliente_nome: string | null; assunto: string | null; valor_total: number; recorrencia_preco: 'unico' | 'mensal'
}

const COR_STATUS: Record<StatusProposta, string> = {
  rascunho: 'bg-slate-100 text-slate-700',
  enviada: 'bg-blue-50 text-[#2C5A8A]',
  aprovada: 'bg-emerald-50 text-emerald-700',
  recusada: 'bg-red-50 text-red-700',
}

function MenuExportar({ id, ocupado, onExportar }: { id: string; ocupado: string | null; onExportar: (id: string, f: Formato) => void }) {
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fechar = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAberto(false) }
    document.addEventListener('mousedown', fechar)
    return () => document.removeEventListener('mousedown', fechar)
  }, [aberto])
  const gerando = ocupado?.startsWith(id + ':')
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setAberto(a => !a)} disabled={!!gerando} aria-expanded={aberto} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#374151] border border-[#E2E8F0] hover:bg-[#F8FAFC]">
        {gerando ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} Exportar <ChevronDown size={12} />
      </button>
      {aberto && (
        <div className="absolute right-0 top-full mt-1 z-20 w-44 bg-white border border-[#E2E8F0] rounded-lg shadow-lg py-1">
          {([['pdf', 'PDF (A4)'], ['docx', 'Word (.docx)'], ['pptx', 'PowerPoint (.pptx)']] as const).map(([f, rot]) => (
            <button key={f} type="button" onClick={() => { setAberto(false); onExportar(id, f) }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F8FAFC]">{rot}</button>
          ))}
          <Link href={`/propostas/${id}/imprimir`} className="block px-3 py-2 text-sm hover:bg-[#F8FAFC] border-t border-[#F1F5F9]">Visualizar / imprimir</Link>
        </div>
      )}
    </div>
  )
}

export default function PropostasPage() {
  const router = useRouter()
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState<'' | TipoProposta>('')
  const [status, setStatus] = useState<'' | StatusProposta>('')
  const [todasRevisoes, setTodasRevisoes] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)

  useEffect(() => {
    createClient().from('propostas')
      .select('id,numero,revisao,data_emissao,tipo,status,cliente_nome,assunto,valor_total,recorrencia_preco')
      .order('data_emissao', { ascending: false }).order('numero', { ascending: false }).order('revisao', { ascending: false })
      .then(({ data, error }) => {
        if (error) setErro(mensagemErro(error, 'Não foi possível carregar as propostas'))
        setLinhas((data ?? []).map(r => ({ ...r, valor_total: Number(r.valor_total) || 0 })) as Linha[])
        setCarregando(false)
      })
  }, [])

  // Só a revisão mais recente de cada número conta nos indicadores
  const vigentes = useMemo(() => {
    const m = new Map<string, Linha>()
    for (const l of linhas) { const a = m.get(l.numero); if (!a || l.revisao > a.revisao) m.set(l.numero, l) }
    return Array.from(m.values())
  }, [linhas])

  const kpis = useMemo(() => {
    const mes = mesLocal()
    const noMes = vigentes.filter(l => l.data_emissao?.startsWith(mes)).length
    const abertas = vigentes.filter(l => l.status === 'rascunho' || l.status === 'enviada').length
    const aprovadas = vigentes.filter(l => l.status === 'aprovada').length
    const decididasOuEnviadas = vigentes.filter(l => l.status !== 'rascunho').length
    const taxa = decididasOuEnviadas ? Math.round((aprovadas / decididasOuEnviadas) * 100) : null
    return { noMes, abertas, aprovadas, taxa, decididasOuEnviadas }
  }, [vigentes])

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return (todasRevisoes ? linhas : vigentes)
      .filter(l => !tipo || l.tipo === tipo)
      .filter(l => !status || l.status === status)
      .filter(l => !q || [l.numero, l.cliente_nome, l.assunto].some(v => v?.toLowerCase().includes(q)))
      .sort((a, b) => (b.data_emissao || '').localeCompare(a.data_emissao || '') || b.numero.localeCompare(a.numero) || b.revisao - a.revisao)
  }, [linhas, vigentes, todasRevisoes, tipo, status, busca])

  async function exportar(id: string, f: Formato) {
    setOcupado(`${id}:${f}`); setErro(null)
    try { await exportarProposta(id, f) } catch (e) { setErro(mensagemErro(e as Error, 'Não foi possível gerar o arquivo')) } finally { setOcupado(null) }
  }

  async function copiar(id: string, como: 'revisao' | 'duplicar') {
    setOcupado(`${id}:${como}`); setErro(null)
    try {
      const novo = como === 'revisao' ? await criarRevisao(id) : await duplicarProposta(id)
      router.push(`/propostas/${novo}`)
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Não foi possível copiar a proposta'))
      setOcupado(null)
    }
  }

  const Kpi = ({ rotulo, valor, dica }: { rotulo: string; valor: string | number; dica?: string }) => (
    <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3">
      <p className="text-xs font-medium text-[#64748B]">{rotulo}</p>
      <p className="text-2xl font-semibold text-[#0A1A2F] tabular-nums mt-0.5">{valor}</p>
      {dica && <p className="text-[11px] text-[#94A3B8]">{dica}</p>}
    </div>
  )

  return (
    <div className="px-4 md:px-8 py-5 md:py-7 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2C5A8A]">Comercial</p>
          <h1 className="text-xl md:text-2xl font-semibold text-[#0F172A]">Propostas comerciais</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/propostas/nova?tipo=contrato_manutencao" className="btn-secondary"><Plus size={16} /> Contrato PMOC</Link>
          <Link href="/propostas/nova" className="btn-primary !bg-[#0A1A2F] hover:!bg-[#11243E]"><Plus size={16} /> Nova proposta</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi rotulo="Propostas no mês" valor={kpis.noMes} />
        <Kpi rotulo="Em aberto" valor={kpis.abertas} dica="Rascunho + enviadas" />
        <Kpi rotulo="Aprovadas" valor={kpis.aprovadas} />
        <Kpi rotulo="Taxa de conversão" valor={kpis.taxa == null ? '—' : `${kpis.taxa}%`} dica={kpis.decididasOuEnviadas ? `Aprovadas ÷ ${kpis.decididasOuEnviadas} enviadas/decididas` : 'Sem propostas enviadas'} />
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input className="field !pl-9" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por número, cliente ou assunto" aria-label="Buscar propostas" />
        </div>
        <select className="field !w-auto" value={tipo} onChange={e => setTipo(e.target.value as '' | TipoProposta)} aria-label="Filtrar por tipo">
          <option value="">Todos os tipos</option>
          {(Object.keys(TIPO_LABEL) as TipoProposta[]).map(t => <option key={t} value={t}>{TIPO_LABEL[t]}</option>)}
        </select>
        <select className="field !w-auto" value={status} onChange={e => setStatus(e.target.value as '' | StatusProposta)} aria-label="Filtrar por status">
          <option value="">Todos os status</option>
          {(Object.keys(STATUS_LABEL) as StatusProposta[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-[#374151] px-1">
          <input type="checkbox" checked={todasRevisoes} onChange={e => setTodasRevisoes(e.target.checked)} /> Revisões anteriores
        </label>
      </div>

      {erro && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{erro}</p>}

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {carregando ? (
          <div className="p-8 flex items-center gap-2 text-sm text-[#64748B]"><Loader2 size={16} className="animate-spin" /> Carregando…</div>
        ) : filtradas.length === 0 ? (
          <div className="p-10 text-center">
            <FileText size={28} className="mx-auto text-[#CBD5E1]" />
            <p className="mt-2 text-sm text-[#64748B]">{linhas.length ? 'Nenhuma proposta com esses filtros.' : 'Nenhuma proposta ainda.'}</p>
            {!linhas.length && <Link href="/propostas/nova" className="btn-primary mt-4 !bg-[#0A1A2F]"><Plus size={16} /> Criar a primeira</Link>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-white bg-[#0A1A2F]">
                  <th className="px-4 py-3">Número / Rev.</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3 hidden lg:table-cell">Assunto</th>
                  <th className="px-4 py-3 hidden md:table-cell">Tipo</th>
                  <th className="px-4 py-3 text-right">Valor total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtradas.map(l => (
                  <tr key={l.id} className="border-t border-[#F1F5F9] hover:bg-[#F8FAFC] align-top">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Link href={`/propostas/${l.id}`} className="font-semibold text-[#0A1A2F] tabular-nums hover:underline">{l.numero}</Link>
                      <span className="block text-xs text-[#64748B] tabular-nums">{revisaoLabel(l.revisao)} · {formatarData(l.data_emissao)}</span>
                    </td>
                    <td className="px-4 py-3 min-w-[160px] text-[#1B2430]">{l.cliente_nome || '—'}</td>
                    <td className="px-4 py-3 hidden lg:table-cell text-[#475569] max-w-[320px]"><span className="line-clamp-2">{l.assunto || '—'}</span></td>
                    <td className="px-4 py-3 hidden md:table-cell text-[#475569] whitespace-nowrap">{l.tipo === 'contrato_manutencao' ? 'Contrato PMOC' : 'Serviço / Obra'}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                      {moeda(l.valor_total)}{l.recorrencia_preco === 'mensal' && <span className="text-xs text-[#64748B]"> /mês</span>}
                    </td>
                    <td className="px-4 py-3"><span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${COR_STATUS[l.status]}`}>{STATUS_LABEL[l.status]}</span></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link href={`/propostas/${l.id}`} title="Editar" aria-label={`Editar ${l.numero}`} className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9]"><Pencil size={15} /></Link>
                        <button type="button" title="Nova revisão" aria-label={`Nova revisão de ${l.numero}`} disabled={!!ocupado} onClick={() => copiar(l.id, 'revisao')} className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9]">
                          {ocupado === `${l.id}:revisao` ? <Loader2 size={15} className="animate-spin" /> : <GitBranch size={15} />}
                        </button>
                        <button type="button" title="Duplicar como nova proposta" aria-label={`Duplicar ${l.numero}`} disabled={!!ocupado} onClick={() => copiar(l.id, 'duplicar')} className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9]">
                          {ocupado === `${l.id}:duplicar` ? <Loader2 size={15} className="animate-spin" /> : <Copy size={15} />}
                        </button>
                        <MenuExportar id={l.id} ocupado={ocupado} onExportar={exportar} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
