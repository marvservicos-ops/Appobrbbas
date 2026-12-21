'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Building2, ChevronDown, ChevronRight, Copy, FileDown, FileText, GitBranch, LayoutList, Loader2, Pencil, Plus, Search, UserRound } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { formatarData, mesLocal } from '@/lib/datas'
import { MODELOS, ORDEM_MODELOS, STATUS_LABEL, moeda, revisaoLabel, type ModeloProposta, type StatusProposta, type TipoProposta } from '@/lib/propostas/modelo'
import { criarRevisao, duplicarProposta } from '@/lib/propostas/acoes'
import { exportarProposta, type Formato } from '@/lib/propostas/exportar'

const modeloDe = (l: { modelo?: ModeloProposta | null; tipo: TipoProposta }): ModeloProposta =>
  l.modelo && MODELOS[l.modelo] ? l.modelo : l.tipo === 'contrato_manutencao' ? 'pmoc' : 'servico'

type Linha = {
  id: string; numero: string; revisao: number; data_emissao: string; tipo: TipoProposta; status: StatusProposta
  cliente_nome: string | null; assunto: string | null; valor_total: number; recorrencia_preco: 'unico' | 'mensal'
  cliente_contato_nome: string | null; cliente_id: string | null; empresa_id: string | null; modelo: ModeloProposta | null
}

type Grupo<T> = { chave: string; nome: string; itens: T[] }

const COR_STATUS: Record<StatusProposta, string> = {
  rascunho: 'bg-slate-100 text-slate-700',
  enviada: 'bg-blue-50 text-[#2C5A8A]',
  aprovada: 'bg-emerald-50 text-emerald-700',
  recusada: 'bg-red-50 text-red-700',
}

const SEM_CLIENTE = '~sem-cliente'
const SEM_GESTOR = '~sem-gestor'
const chaveTexto = (s?: string | null) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')

function useFecharFora(aberto: boolean, fechar: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberto) return
    const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) fechar() }
    document.addEventListener('mousedown', f)
    return () => document.removeEventListener('mousedown', f)
  }, [aberto, fechar])
  return ref
}

function MenuExportar({ id, ocupado, onExportar }: { id: string; ocupado: string | null; onExportar: (id: string, f: Formato) => void }) {
  const [aberto, setAberto] = useState(false)
  const ref = useFecharFora(aberto, () => setAberto(false))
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

// Botão "Nova proposta" com a escolha do modelo de partida
function MenuNova({ query = '', rotulo = 'Nova proposta', compacto = false, claro = false }: { query?: string; rotulo?: string; compacto?: boolean; claro?: boolean }) {
  const [aberto, setAberto] = useState(false)
  const ref = useFecharFora(aberto, () => setAberto(false))
  const estilo = !compacto
    ? 'btn-primary !bg-[#0A1A2F] hover:!bg-[#11243E]'
    : `inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium ${claro ? 'text-white hover:bg-white/10' : 'text-[#2C5A8A] hover:bg-[#EEF2F6]'}`
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setAberto(a => !a)} aria-expanded={aberto} className={estilo}>
        <Plus size={compacto ? 14 : 16} /> {rotulo} <ChevronDown size={compacto ? 12 : 14} />
      </button>
      {aberto && (
        <div className="absolute right-0 top-full mt-1 z-30 w-80 max-w-[90vw] bg-white border border-[#E2E8F0] rounded-lg shadow-lg py-1">
          {ORDEM_MODELOS.map(m => (
            <Link key={m} href={`/propostas/nova?modelo=${m}${query}`} className="block px-3 py-2 hover:bg-[#F8FAFC]">
              <span className="block text-sm font-medium text-[#0F172A]">{MODELOS[m].rotulo}</span>
              <span className="block text-xs text-[#64748B]">{MODELOS[m].descricao}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

export default function PropostasPage() {
  const router = useRouter()
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [empresas, setEmpresas] = useState<Map<string, string>>(new Map())
  const [contatos, setContatos] = useState<Map<string, string>>(new Map())
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState<'' | ModeloProposta>('')
  const [status, setStatus] = useState<'' | StatusProposta>('')
  const [filtroCliente, setFiltroCliente] = useState('')
  const [filtroGestor, setFiltroGestor] = useState('')
  const [todasRevisoes, setTodasRevisoes] = useState(false)
  const [visao, setVisao] = useState<'cliente' | 'lista'>('cliente')
  const [fechados, setFechados] = useState<Set<string>>(new Set())
  const [ocupado, setOcupado] = useState<string | null>(null)

  useEffect(() => {
    const v = localStorage.getItem('propostas:visao')
    if (v === 'lista' || v === 'cliente') setVisao(v)
  }, [])
  const trocarVisao = (v: 'cliente' | 'lista') => { setVisao(v); localStorage.setItem('propostas:visao', v) }

  useEffect(() => {
    const sb = createClient()
    const base = 'id,numero,revisao,data_emissao,tipo,status,cliente_nome,assunto,valor_total,recorrencia_preco,cliente_contato_nome,cliente_id'
    const buscar = (colunas: string) => sb.from('propostas').select(colunas)
      .order('data_emissao', { ascending: false }).order('numero', { ascending: false }).order('revisao', { ascending: false })
    ;(async () => {
      // Antes da migration 2026_12_22 as colunas empresa_id/modelo não existem: cai para a consulta antiga
      let r = await buscar(`${base},empresa_id,modelo`)
      if (r.error && /column|coluna/i.test(r.error.message)) r = await buscar(base)
      if (r.error) setErro(mensagemErro(r.error, 'Não foi possível carregar as propostas'))
      setLinhas(((r.data ?? []) as any[]).map(x => ({ empresa_id: null, modelo: null, ...x, valor_total: Number(x.valor_total) || 0 })) as Linha[])
      setCarregando(false)
    })()
    sb.from('empresas').select('id,razao_social,apelido').then(({ data }) =>
      setEmpresas(new Map((data ?? []).map((e: any) => [e.id as string, (e.apelido || e.razao_social) as string]))))
    sb.from('clientes').select('id,nome').then(({ data }) =>
      setContatos(new Map((data ?? []).map((c: any) => [c.id as string, c.nome as string]))))
  }, [])

  // Cliente master: a empresa cadastrada; senão o nome digitado na proposta
  const clienteDe = (l: Linha) => {
    if (l.empresa_id && empresas.has(l.empresa_id)) return { chave: `e:${l.empresa_id}`, nome: empresas.get(l.empresa_id)! }
    const k = chaveTexto(l.cliente_nome)
    return k ? { chave: `t:${k}`, nome: l.cliente_nome!.trim() } : { chave: SEM_CLIENTE, nome: 'Sem cliente' }
  }
  const gestorDe = (l: Linha) => {
    if (l.cliente_id && contatos.has(l.cliente_id)) return { chave: `c:${l.cliente_id}`, nome: contatos.get(l.cliente_id)! }
    const k = chaveTexto(l.cliente_contato_nome)
    return k ? { chave: `t:${k}`, nome: l.cliente_contato_nome!.trim() } : { chave: SEM_GESTOR, nome: 'Sem gestor definido' }
  }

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

  /* eslint-disable react-hooks/exhaustive-deps */
  const opcoesCliente = useMemo(() => {
    const m = new Map<string, string>()
    for (const l of linhas) { const c = clienteDe(l); m.set(c.chave, c.nome) }
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  }, [linhas, empresas])

  const opcoesGestor = useMemo(() => {
    const m = new Map<string, string>()
    for (const l of linhas) if (!filtroCliente || clienteDe(l).chave === filtroCliente) { const g = gestorDe(l); m.set(g.chave, g.nome) }
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  }, [linhas, contatos, empresas, filtroCliente])

  const filtradas = useMemo(() => {
    const q = chaveTexto(busca)
    return (todasRevisoes ? linhas : vigentes)
      .filter(l => !tipo || modeloDe(l) === tipo)
      .filter(l => !status || l.status === status)
      .filter(l => !filtroCliente || clienteDe(l).chave === filtroCliente)
      .filter(l => !filtroGestor || gestorDe(l).chave === filtroGestor)
      .filter(l => !q || [l.numero, l.cliente_nome, l.assunto, clienteDe(l).nome, gestorDe(l).nome].some(v => chaveTexto(v).includes(q)))
      .sort((a, b) => (b.data_emissao || '').localeCompare(a.data_emissao || '') || b.numero.localeCompare(a.numero) || b.revisao - a.revisao)
  }, [linhas, vigentes, todasRevisoes, tipo, status, busca, filtroCliente, filtroGestor, empresas, contatos])

  // Cliente → gestor → propostas
  const arvore = useMemo(() => {
    const agrupar = (lista: Linha[], de: (l: Linha) => { chave: string; nome: string }, ultimo: string) => {
      const m = new Map<string, Grupo<Linha>>()
      for (const l of lista) {
        const g = de(l)
        if (!m.has(g.chave)) m.set(g.chave, { chave: g.chave, nome: g.nome, itens: [] })
        m.get(g.chave)!.itens.push(l)
      }
      return Array.from(m.values()).sort((a, b) => (a.chave === ultimo ? 1 : b.chave === ultimo ? -1 : a.nome.localeCompare(b.nome, 'pt-BR')))
    }
    return agrupar(filtradas, clienteDe, SEM_CLIENTE).map(c => ({ ...c, gestores: agrupar(c.itens, gestorDe, SEM_GESTOR) }))
  }, [filtradas, empresas, contatos])
  /* eslint-enable react-hooks/exhaustive-deps */

  // Valores somam só propostas de valor único (contrato mensal tem outra natureza)
  const resumo = (itens: Linha[]) => {
    const unico = (l: Linha) => (l.recorrencia_preco === 'mensal' ? 0 : l.valor_total)
    const aprovadas = itens.filter(l => l.status === 'aprovada')
    return {
      n: itens.length,
      emAberto: itens.filter(l => l.status === 'rascunho' || l.status === 'enviada').reduce((s, l) => s + unico(l), 0),
      aprovado: aprovadas.reduce((s, l) => s + unico(l), 0),
      nAprovadas: aprovadas.length,
    }
  }

  const alternarGrupo = (k: string) => setFechados(f => { const n = new Set(f); if (n.has(k)) n.delete(k); else n.add(k); return n })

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

  const acoes = (l: Linha) => (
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
  )

  const valor = (l: Linha) => <>{moeda(l.valor_total)}{l.recorrencia_preco === 'mensal' && <span className="text-xs text-[#64748B]"> /mês</span>}</>
  const selo = (s: StatusProposta) => <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${COR_STATUS[s]}`}>{STATUS_LABEL[s]}</span>
  const rotuloModelo = (l: Linha) => (l.modelo && MODELOS[l.modelo] ? MODELOS[l.modelo].rotulo : l.tipo === 'contrato_manutencao' ? 'Contrato PMOC' : 'Serviço / Obra')
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

  return (
    <div className="px-4 md:px-8 py-5 md:py-7 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2C5A8A]">Comercial</p>
          <h1 className="text-xl md:text-2xl font-semibold text-[#0F172A]">Propostas comerciais</h1>
        </div>
        <MenuNova />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi rotulo="Propostas no mês" valor={kpis.noMes} />
        <Kpi rotulo="Em aberto" valor={kpis.abertas} dica="Rascunho + enviadas" />
        <Kpi rotulo="Aprovadas" valor={kpis.aprovadas} />
        <Kpi rotulo="Taxa de conversão" valor={kpis.taxa == null ? '—' : `${kpis.taxa}%`} dica={kpis.decididasOuEnviadas ? `Aprovadas ÷ ${kpis.decididasOuEnviadas} enviadas/decididas` : 'Sem propostas enviadas'} />
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="inline-flex rounded-lg border border-[#E2E8F0] p-0.5 bg-white" role="tablist" aria-label="Forma de exibição">
          <button type="button" role="tab" aria-selected={visao === 'cliente'} onClick={() => trocarVisao('cliente')} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm ${visao === 'cliente' ? 'bg-[#0A1A2F] text-white' : 'text-[#374151]'}`}><Building2 size={14} /> Por cliente</button>
          <button type="button" role="tab" aria-selected={visao === 'lista'} onClick={() => trocarVisao('lista')} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm ${visao === 'lista' ? 'bg-[#0A1A2F] text-white' : 'text-[#374151]'}`}><LayoutList size={14} /> Lista</button>
        </div>
        <div className="relative flex-1 min-w-[220px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input className="field !pl-9" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por número, cliente, gestor ou assunto" aria-label="Buscar propostas" />
        </div>
        <select className="field !w-auto max-w-[220px]" value={filtroCliente} onChange={e => { setFiltroCliente(e.target.value); setFiltroGestor('') }} aria-label="Filtrar por cliente">
          <option value="">Todos os clientes</option>
          {opcoesCliente.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
        <select className="field !w-auto max-w-[220px]" value={filtroGestor} onChange={e => setFiltroGestor(e.target.value)} aria-label="Filtrar por gestor">
          <option value="">Todos os gestores</option>
          {opcoesGestor.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
        <select className="field !w-auto" value={tipo} onChange={e => setTipo(e.target.value as '' | ModeloProposta)} aria-label="Filtrar por modelo">
          <option value="">Todos os modelos</option>
          {ORDEM_MODELOS.map(m => <option key={m} value={m}>{MODELOS[m].rotulo}</option>)}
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

      {carregando ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 flex items-center gap-2 text-sm text-[#64748B]"><Loader2 size={16} className="animate-spin" /> Carregando…</div>
      ) : filtradas.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
          <FileText size={28} className="mx-auto text-[#CBD5E1]" />
          <p className="mt-2 text-sm text-[#64748B]">{linhas.length ? 'Nenhuma proposta com esses filtros.' : 'Nenhuma proposta ainda.'}</p>
          {!linhas.length && <div className="mt-4 inline-block"><MenuNova rotulo="Criar a primeira" /></div>}
        </div>
      ) : visao === 'cliente' ? (
        <div className="space-y-4">
          {arvore.map(c => {
            const r = resumo(c.itens)
            const aberto = !fechados.has(c.chave)
            const empresaId = c.chave.startsWith('e:') ? c.chave.slice(2) : ''
            return (
              <section key={c.chave} className="bg-white border border-[#E2E8F0] rounded-xl">
                <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 bg-[#0A1A2F] text-white rounded-t-xl ${aberto ? '' : 'rounded-b-xl'}`}>
                  <button type="button" onClick={() => alternarGrupo(c.chave)} aria-expanded={aberto} className="flex items-center gap-2 flex-1 min-w-[200px] text-left">
                    {aberto ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                    <Building2 size={16} className="text-[#3C8DDB] shrink-0" />
                    <span className="font-semibold truncate">{c.nome}</span>
                    <span className="text-xs text-[#D5DAE0] whitespace-nowrap">{plural(r.n, 'proposta', 'propostas')} · {plural(c.gestores.length, 'gestor', 'gestores')}</span>
                  </button>
                  <span className="text-xs text-[#D5DAE0] tabular-nums whitespace-nowrap">Em aberto <b className="text-white">{moeda(r.emAberto)}</b> · Aprovado <b className="text-white">{moeda(r.aprovado)}</b></span>
                  {empresaId && <MenuNova compacto claro rotulo="Nova" query={`&empresa=${empresaId}`} />}
                </div>
                {aberto && c.gestores.map(g => {
                  const rg = resumo(g.itens)
                  const chaveG = `${c.chave}|${g.chave}`
                  const abertoG = !fechados.has(chaveG)
                  const contatoId = g.chave.startsWith('c:') ? g.chave.slice(2) : ''
                  return (
                    <div key={g.chave} className="border-t border-[#E2E8F0] first:border-t-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 bg-[#F8FAFC]">
                        <button type="button" onClick={() => alternarGrupo(chaveG)} aria-expanded={abertoG} className="flex items-center gap-2 flex-1 min-w-[200px] text-left">
                          {abertoG ? <ChevronDown size={15} className="text-[#64748B]" /> : <ChevronRight size={15} className="text-[#64748B]" />}
                          <UserRound size={14} className="text-[#2C5A8A] shrink-0" />
                          <span className={`text-sm font-semibold truncate ${g.chave === SEM_GESTOR ? 'text-[#64748B] italic' : 'text-[#0F172A]'}`}>{g.nome}</span>
                          <span className="text-xs text-[#64748B] whitespace-nowrap">{plural(rg.n, 'proposta', 'propostas')}{rg.nAprovadas ? ` · ${plural(rg.nAprovadas, 'aprovada', 'aprovadas')}` : ''}</span>
                        </button>
                        <span className="text-xs text-[#64748B] tabular-nums whitespace-nowrap">Em aberto {moeda(rg.emAberto)}</span>
                        {empresaId && contatoId && <MenuNova compacto rotulo="Nova" query={`&empresa=${empresaId}&gestor=${contatoId}`} />}
                      </div>
                      {abertoG && (
                        <ul className="divide-y divide-[#F1F5F9]">
                          {g.itens.map(l => (
                            <li key={l.id} className="px-4 py-2.5 flex flex-wrap md:flex-nowrap items-center gap-x-4 gap-y-1 hover:bg-[#FBFCFD]">
                              <div className="w-[150px] shrink-0">
                                <Link href={`/propostas/${l.id}`} className="font-semibold text-[#0A1A2F] tabular-nums hover:underline">{l.numero}</Link>
                                <span className="block text-xs text-[#64748B] tabular-nums">{revisaoLabel(l.revisao)} · {formatarData(l.data_emissao)}</span>
                              </div>
                              <div className="flex-1 min-w-[180px]">
                                <Link href={`/propostas/${l.id}`} className="block text-sm text-[#1B2430] line-clamp-2 hover:underline">{l.assunto || '—'}</Link>
                                <span className="block text-xs text-[#94A3B8]">{rotuloModelo(l)}</span>
                              </div>
                              <div className="text-right tabular-nums font-medium text-[#0F172A] whitespace-nowrap md:w-[130px]">{valor(l)}</div>
                              <div className="md:w-[90px]">{selo(l.status)}</div>
                              {acoes(l)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )
                })}
              </section>
            )
          })}
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-white bg-[#0A1A2F]">
                  <th className="px-4 py-3">Número / Rev.</th>
                  <th className="px-4 py-3">Cliente · gestor</th>
                  <th className="px-4 py-3 hidden lg:table-cell">Assunto</th>
                  <th className="px-4 py-3 hidden md:table-cell">Modelo</th>
                  <th className="px-4 py-3 text-right">Valor total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtradas.map(l => {
                  const g = gestorDe(l)
                  return (
                    <tr key={l.id} className="border-t border-[#F1F5F9] hover:bg-[#F8FAFC] align-top">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link href={`/propostas/${l.id}`} className="font-semibold text-[#0A1A2F] tabular-nums hover:underline">{l.numero}</Link>
                        <span className="block text-xs text-[#64748B] tabular-nums">{revisaoLabel(l.revisao)} · {formatarData(l.data_emissao)}</span>
                      </td>
                      <td className="px-4 py-3 min-w-[160px] text-[#1B2430]">
                        {clienteDe(l).nome}
                        {g.chave !== SEM_GESTOR && <span className="block text-xs text-[#64748B]">{g.nome}</span>}
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell text-[#475569] max-w-[320px]"><span className="line-clamp-2">{l.assunto || '—'}</span></td>
                      <td className="px-4 py-3 hidden md:table-cell text-[#475569]">{rotuloModelo(l)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-[#0F172A] whitespace-nowrap">{valor(l)}</td>
                      <td className="px-4 py-3">{selo(l.status)}</td>
                      <td className="px-4 py-3">{acoes(l)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
