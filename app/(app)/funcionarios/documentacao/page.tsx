'use client'

// Controle de documentação dos funcionários: painel (números, próximos
// vencimentos, situação por tipo), matriz rápida funcionário × documento
// (com modo para marcar quem é obrigado a ter o quê) e visão detalhada.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as XLSX from 'xlsx'
import { Plus, Loader2, FolderCheck, SlidersHorizontal, Check, ChevronDown, ChevronRight, Search, Download, Users, Settings2, GraduationCap } from 'lucide-react'
import Topbar from '@/components/Topbar'
import { useAccess } from '@/lib/useAccess'
import { mensagemErro } from '@/lib/erros'
import { hojeLocal } from '@/lib/datas'
import {
  SITUACAO, carregarDocumentacao, chaveExig, contar, dataBR, definirExigencia, definirExigencias, erroMigracao,
  montarItens, textoDias, textoValidade,
  type DadosDocumentacao, type DocRegistro, type ItemDoc, type Situacao,
} from '@/lib/documentacao'
import ModalLancarDocumento from './ModalLancarDocumento'
import { BadgeSituacao, CabecalhoTabela, ICONE_SITUACAO, LinhasDocumento, textoBadge } from './componentes'

type Filtro = 'pendencia' | 'valido' | 'vence' | 'vencido' | 'faltando' | 'aguardando' | 'semAnexo' | 'todos'
type Lancar = { tipoId?: string; funcionarioIds?: string[]; registro?: DocRegistro }

const passaFiltro = (i: ItemDoc, f: Filtro) => {
  if (f === 'todos') return true
  if (f === 'pendencia') return i.situacao !== 'valido' || i.semAnexo
  if (f === 'semAnexo') return i.semAnexo
  if (f === 'vencido') return i.situacao === 'vencido' || i.situacao === 'desatualizado'
  return i.situacao === f
}

export default function DocumentacaoPage() {
  const router = useRouter()
  const { isAdmin, loading: accessLoading } = useAccess()
  const [dados, setDados] = useState<DadosDocumentacao | null>(null)
  const [erro, setErro] = useState('')
  const [lancar, setLancar] = useState<Lancar | null>(null)
  const [editarExig, setEditarExig] = useState(false)
  const [mostrarDatas, setMostrarDatas] = useState(false)
  const [grupo, setGrupo] = useState<'funcionario' | 'documento'>('funcionario')
  const [filtro, setFiltro] = useState<Filtro>('pendencia')
  const [busca, setBusca] = useState('')
  const [abertos, setAbertos] = useState<Set<string> | null>(null) // null = abre os com pendência
  const detalheRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!accessLoading && !isAdmin) router.replace('/obras')
  }, [isAdmin, accessLoading, router])

  const carregar = useCallback(async () => {
    try {
      setDados(await carregarDocumentacao())
      setErro('')
    } catch (e) {
      const msg = (e as Error).message ?? ''
      setErro(erroMigracao(msg) ? 'Falta rodar a migração 2026_12_17_documentacao_funcionarios.sql no Supabase.' : mensagemErro(e as Error, 'Erro ao carregar a documentação'))
      setDados({ funcionarios: [], tipos: [], exigencias: new Set(), registros: [] })
    }
  }, [])

  useEffect(() => { carregar() }, [carregar])

  const tipos = useMemo(() => dados?.tipos.filter(t => t.ativo) ?? [], [dados])
  const itens = useMemo(() => (dados ? montarItens(dados, true) : []), [dados])
  const exigidos = useMemo(() => itens.filter(i => i.exigido), [itens])
  const c = useMemo(() => contar(itens), [itens])
  const porCelula = useMemo(() => new Map(itens.map(i => [chaveExig(i.funcionario.id, i.tipo.id), i])), [itens])

  const proximos = useMemo(() => exigidos
    .filter(i => i.dias != null && i.dias <= 60 && i.situacao !== 'valido')
    .sort((a, b) => (a.dias ?? 0) - (b.dias ?? 0))
    .slice(0, 6), [exigidos])

  const porTipo = useMemo(() => tipos.map(t => {
    const its = exigidos.filter(i => i.tipo.id === t.id)
    const emDia = its.filter(i => i.situacao === 'valido' || i.situacao === 'vence').length
    return { tipo: t, total: its.length, pct: its.length ? Math.round((emDia / its.length) * 100) : null }
  }).filter(x => x.total > 0), [tipos, exigidos])

  const funcEmDia = useMemo(() => {
    if (!dados) return { ok: 0, total: 0 }
    const comExig = dados.funcionarios.filter(f => exigidos.some(i => i.funcionario.id === f.id))
    const ok = comExig.filter(f => exigidos.filter(i => i.funcionario.id === f.id).every(i => i.situacao === 'valido' || i.situacao === 'vence'))
    return { ok: ok.length, total: comExig.length }
  }, [dados, exigidos])

  // ── Matriz: marcar/desmarcar exigência ──
  async function alternarExig(funcionarioId: string, tipoId: string) {
    if (!dados) return
    const k = chaveExig(funcionarioId, tipoId)
    const exigir = !dados.exigencias.has(k)
    const nova = new Set(dados.exigencias)
    if (exigir) nova.add(k); else nova.delete(k)
    setDados({ ...dados, exigencias: nova })
    try { await definirExigencia(funcionarioId, tipoId, exigir) }
    catch (e) { setErro(mensagemErro(e as Error, 'Falha ao gravar')); carregar() }
  }

  async function exigirTodos(pares: { funcionario_id: string; tipo_id: string }[]) {
    if (!dados) return
    const faltam = pares.filter(p => !dados.exigencias.has(chaveExig(p.funcionario_id, p.tipo_id)))
    const todosJa = faltam.length === 0
    if (todosJa && !confirm('Todos já estão marcados. Desmarcar todos desta linha/coluna?')) return
    const nova = new Set(dados.exigencias)
    pares.forEach(p => { const k = chaveExig(p.funcionario_id, p.tipo_id); if (todosJa) nova.delete(k); else nova.add(k) })
    setDados({ ...dados, exigencias: nova })
    try { await definirExigencias(todosJa ? pares : faltam, !todosJa) }
    catch (e) { setErro(mensagemErro(e as Error, 'Falha ao gravar')); carregar() }
  }

  function abrirNoDetalhe(chaveGrupo: string) {
    setGrupo('funcionario')
    setFiltro('todos')
    setAbertos(prev => new Set(Array.from(prev ?? []).concat(chaveGrupo)))
    setTimeout(() => document.getElementById(`grupo-${chaveGrupo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  function filtrarPorCard(f: Filtro) {
    setFiltro(f)
    setAbertos(null)
    setTimeout(() => detalheRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  // ── Visão detalhada ──
  const grupos = useMemo(() => {
    if (!dados) return []
    const b = busca.trim().toLowerCase()
    const base = itens.filter(i => (i.exigido || filtro === 'todos') && passaFiltro(i, filtro))
      .filter(i => !b || i.funcionario.nome.toLowerCase().includes(b) || i.tipo.nome.toLowerCase().includes(b))
    const lista = grupo === 'funcionario'
      ? dados.funcionarios.map(f => ({ chave: f.id, titulo: f.nome, sub: [f.cargo, f.funcao].filter(Boolean).join(' / '), todos: itens.filter(i => i.funcionario.id === f.id && i.exigido), mostrar: base.filter(i => i.funcionario.id === f.id) }))
      : tipos.map(t => ({ chave: t.id, titulo: t.nome, sub: textoValidade(t), todos: itens.filter(i => i.tipo.id === t.id && i.exigido), mostrar: base.filter(i => i.tipo.id === t.id) }))
    return lista
      .filter(g => g.mostrar.length > 0)
      .map(g => ({
        ...g,
        mostrar: [...g.mostrar].sort((a, b) => SITUACAO[a.situacao].ordem - SITUACAO[b.situacao].ordem || (a.dias ?? 1e9) - (b.dias ?? 1e9)),
        pior: Math.min(...g.todos.map(i => SITUACAO[i.situacao].ordem), 9),
        cont: contar(g.todos),
        emDia: g.todos.filter(i => i.situacao === 'valido' || i.situacao === 'vence').length,
      }))
      .sort((a, b) => a.pior - b.pior || a.titulo.localeCompare(b.titulo))
  }, [dados, itens, tipos, grupo, filtro, busca])

  const estaAberto = (g: { chave: string; pior: number }) => abertos ? abertos.has(g.chave) : g.pior < SITUACAO.valido.ordem || !!busca
  function alternarGrupo(g: { chave: string; pior: number }) {
    setAbertos(prev => {
      const base = prev ?? new Set(grupos.filter(x => estaAberto(x)).map(x => x.chave))
      const n = new Set(base)
      if (n.has(g.chave)) n.delete(g.chave); else n.add(g.chave)
      return n
    })
  }

  function exportarExcel() {
    const linhas = grupos.flatMap(g => g.mostrar).map(i => ({
      'Funcionário': i.funcionario.nome,
      'Cargo': [i.funcionario.cargo, i.funcionario.funcao].filter(Boolean).join(' / '),
      'Documento': i.tipo.nome,
      'Data': i.atual ? dataBR(i.atual.data_documento) : '',
      'Vence em': i.validade ? dataBR(i.validade) : '',
      'Situação': SITUACAO[i.situacao].texto,
      'Detalhe': textoDias(i),
      'Anexo': !i.atual ? '' : i.semAnexo ? 'Sem anexo' : 'Sim',
    }))
    const ws = XLSX.utils.json_to_sheet(linhas)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Documentação')
    XLSX.writeFile(wb, `documentacao-${hojeLocal()}.xlsx`)
  }

  const cards: { f: Filtro; rotulo: string; valor: number; cor: string }[] = [
    { f: 'valido', rotulo: 'Válidos', valor: c.valido, cor: 'text-emerald-600' },
    { f: 'vence', rotulo: 'Vencem em breve', valor: c.vence, cor: 'text-amber-600' },
    { f: 'vencido', rotulo: 'Vencidos', valor: c.vencido + c.desatualizado, cor: 'text-red-600' },
    { f: 'faltando', rotulo: 'Faltando', valor: c.faltando, cor: 'text-[#0F172A]' },
    { f: 'aguardando', rotulo: 'Aguardando assinatura', valor: c.aguardando, cor: 'text-indigo-600' },
  ]

  const filtros: { f: Filtro; rotulo: string; n: number }[] = [
    { f: 'pendencia', rotulo: 'Com pendência', n: exigidos.filter(i => passaFiltro(i, 'pendencia')).length },
    { f: 'vencido', rotulo: 'Vencidos', n: c.vencido + c.desatualizado },
    { f: 'vence', rotulo: 'Vencem em breve', n: c.vence },
    { f: 'faltando', rotulo: 'Faltando', n: c.faltando },
    { f: 'aguardando', rotulo: 'Aguardando assinatura', n: c.aguardando },
    { f: 'semAnexo', rotulo: 'Sem anexo', n: c.semAnexo },
    { f: 'valido', rotulo: 'Válidos', n: c.valido },
    { f: 'todos', rotulo: 'Todos', n: itens.length },
  ]

  return (
    <div>
      <Topbar />
      <div className="p-4 md:p-6 max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="font-syne text-xl md:text-2xl font-bold text-[#0F172A]">Documentação</h1>
            <p className="text-xs md:text-sm text-[#64748B] mt-0.5">Validade dos documentos de cada funcionário</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/funcionarios/documentacao/tipos"
              className="flex items-center gap-2 text-sm px-3 py-2 rounded-xl border border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9] transition-colors font-medium whitespace-nowrap">
              <Settings2 size={15} /> Tipos de documento
            </Link>
            {tipos.length > 0 && (
              <Link href="/funcionarios/documentacao/turma"
                className="flex items-center gap-2 text-sm px-3 py-2 rounded-xl border border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9] transition-colors font-medium whitespace-nowrap">
                <GraduationCap size={15} /> Turma de treinamento
              </Link>
            )}
            {tipos.length > 0 && (
              <button onClick={() => setLancar({})} className="btn-primary text-sm whitespace-nowrap"><Plus size={15} /> Lançar documento</button>
            )}
          </div>
        </div>

        {erro && <p className="text-sm text-[#EF4444] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2 mb-4">{erro}</p>}

        {!dados ? (
          <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#4F7CFF]" /></div>
        ) : tipos.length === 0 ? (
          !erro && (
            <div className="card text-center py-12">
              <FolderCheck size={28} className="mx-auto text-[#CBD5E1] mb-2" />
              <p className="text-sm font-medium text-[#0F172A]">Comece cadastrando os tipos de documento</p>
              <p className="text-xs text-[#64748B] mt-1">Para cada um você define quanto tempo vale e de quais funcionários é obrigatório.</p>
              <Link href="/funcionarios/documentacao/tipos" className="btn-primary text-sm mt-4"><Plus size={15} /> Cadastrar tipos</Link>
            </div>
          )
        ) : (
          <>
            {/* ── Painel ── */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-3">
              {cards.map(k => (
                <button key={k.f} onClick={() => filtrarPorCard(k.f)} className="text-left rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] transition-colors px-4 py-3">
                  <p className="text-xs text-[#64748B]">{k.rotulo}</p>
                  <p className={`text-2xl font-bold font-syne ${k.cor}`}>{k.valor}</p>
                </button>
              ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-3 mb-3">
              <div className="card md:p-4">
                <p className="text-sm font-semibold text-[#0F172A] mb-2">Próximos vencimentos</p>
                {proximos.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] py-4">Nada vencido nem vencendo nos próximos 60 dias.</p>
                ) : proximos.map(i => (
                  <div key={chaveExig(i.funcionario.id, i.tipo.id)} className="flex items-center justify-between gap-2 py-1.5 border-b border-[#F1F5F9] last:border-0 text-sm">
                    <span className="truncate"><span className="font-medium text-[#0F172A]">{i.funcionario.nome}</span> <span className="text-[#64748B]">· {i.tipo.nome}</span></span>
                    <BadgeSituacao item={i} />
                  </div>
                ))}
                <button onClick={() => filtrarPorCard('pendencia')} className="text-xs text-[#4F7CFF] hover:underline mt-2">Ver todas as pendências</button>
              </div>
              <div className="card md:p-4">
                <p className="text-sm font-semibold text-[#0F172A] mb-2">Situação por tipo <span className="font-normal text-xs text-[#94A3B8]">(% em dia)</span></p>
                {porTipo.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] py-4">Marque na matriz abaixo quem é obrigado a ter cada documento.</p>
                ) : porTipo.map(x => (
                  <div key={x.tipo.id} className="mb-2 text-sm">
                    <div className="flex justify-between"><span className="text-[#374151]">{x.tipo.nome}</span><span className="text-[#64748B] text-xs">{x.pct}%</span></div>
                    <div className="h-1.5 rounded-full bg-[#F1F5F9]">
                      <div className={`h-1.5 rounded-full ${x.pct! >= 90 ? 'bg-emerald-500' : x.pct! >= 75 ? 'bg-amber-400' : 'bg-red-500'}`} style={{ width: `${x.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card md:p-4 mb-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#374151]">
              <span className="inline-flex items-center gap-1.5"><Users size={15} className="text-[#64748B]" /> Funcionários 100% em dia: <b>{funcEmDia.ok} de {funcEmDia.total}</b></span>
              {c.semAnexo > 0 && (
                <button onClick={() => filtrarPorCard('semAnexo')} className="text-amber-700 hover:underline">{c.semAnexo} documento(s) lançado(s) sem o arquivo</button>
              )}
            </div>

            {/* ── Matriz rápida ── */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h2 className="font-syne font-bold text-[#0F172A]">Visão rápida</h2>
              <div className="flex items-center gap-3">
                {!editarExig && (
                  <label className="flex items-center gap-1.5 text-xs text-[#64748B]">
                    <input type="checkbox" checked={mostrarDatas} onChange={e => setMostrarDatas(e.target.checked)} /> Mostrar datas
                  </label>
                )}
                <button onClick={() => setEditarExig(v => !v)}
                  className={`flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg border font-medium ${editarExig ? 'bg-[#4F7CFF] border-[#4F7CFF] text-white' : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9]'}`}>
                  {editarExig ? <><Check size={13} /> Concluir</> : <><SlidersHorizontal size={13} /> Editar obrigatórios</>}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#94A3B8] mb-2">
              {editarExig
                ? 'Clique numa célula para marcar ou desmarcar se o funcionário é obrigado a ter o documento. "todos" marca a linha ou a coluna inteira.'
                : 'Verde válido · amarelo vence em breve · vermelho vencido · roxo aguardando assinatura · cinza faltando · vazio não obrigatório. Clique para ver o detalhe.'}
            </p>
            <div className="card p-0 md:p-0 overflow-x-auto mb-8">
              <table className="text-xs w-full">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                    <th className="text-left font-medium px-3 py-2 sticky left-0 bg-white min-w-[160px]">Funcionário</th>
                    {tipos.map(t => (
                      <th key={t.id} className="font-medium px-2 py-2 text-center min-w-[72px]">
                        <span className="block leading-tight">{t.nome}</span>
                        {editarExig && dados.funcionarios.length > 0 && (
                          <button onClick={() => exigirTodos(dados.funcionarios.map(f => ({ funcionario_id: f.id, tipo_id: t.id })))} className="text-[10px] text-[#4F7CFF] hover:underline">todos</button>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dados.funcionarios.map(f => (
                    <tr key={f.id} className="border-b border-[#F1F5F9] last:border-0">
                      <td className="px-3 py-1.5 sticky left-0 bg-white">
                        <span className="font-medium text-[#0F172A]">{f.nome}</span>
                        {editarExig && <button onClick={() => exigirTodos(tipos.map(t => ({ funcionario_id: f.id, tipo_id: t.id })))} className="ml-2 text-[10px] text-[#4F7CFF] hover:underline">todos</button>}
                      </td>
                      {tipos.map(t => {
                        const k = chaveExig(f.id, t.id)
                        const it = porCelula.get(k)
                        const exig = dados.exigencias.has(k)
                        if (editarExig) {
                          return (
                            <td key={t.id} className="px-2 py-1.5 text-center">
                              <button onClick={() => alternarExig(f.id, t.id)} aria-label={`${exig ? 'Desmarcar' : 'Marcar'} ${t.nome} para ${f.nome}`}
                                className={`w-7 h-7 rounded-md inline-flex items-center justify-center ${exig ? 'bg-[#EEF2FF] text-[#4F7CFF]' : 'border border-dashed border-[#CBD5E1] text-transparent hover:text-[#CBD5E1]'}`}>
                                <Check size={14} />
                              </button>
                            </td>
                          )
                        }
                        if (!exig || !it) return <td key={t.id} />
                        const Ic = ICONE_SITUACAO[it.situacao]
                        const txt = mostrarDatas
                          ? (it.situacao === 'faltando' ? '—' : it.validade ? dataBR(it.validade).slice(3) : 'ok')
                          : null
                        return (
                          <td key={t.id} className="px-2 py-1.5 text-center">
                            <button onClick={() => abrirNoDetalhe(f.id)} title={`${t.nome}: ${textoBadge(it)}${it.semAnexo ? ' · sem anexo' : ''}`}
                              className={`relative min-w-7 h-7 px-1 rounded-md inline-flex items-center justify-center ${SITUACAO[it.situacao].dot}`}>
                              {txt ?? <Ic size={14} />}
                              {it.semAnexo && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500" />}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ── Visão detalhada ── */}
            <div ref={detalheRef} className="scroll-mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="font-syne font-bold text-[#0F172A]">Visão detalhada</h2>
                <div className="flex rounded-lg border border-[#E2E8F0] p-0.5 text-xs">
                  {(['funcionario', 'documento'] as const).map(g => (
                    <button key={g} onClick={() => { setGrupo(g); setAbertos(null) }}
                      className={`px-3 py-1.5 rounded-md font-medium ${grupo === g ? 'bg-[#EEF2FF] text-[#4F7CFF]' : 'text-[#64748B]'}`}>
                      {g === 'funcionario' ? 'Por funcionário' : 'Por documento'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mb-3">
                {filtros.map(x => (
                  <button key={x.f} onClick={() => { setFiltro(x.f); setAbertos(null) }}
                    className={`text-xs px-3 py-1.5 rounded-full border ${filtro === x.f ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4F7CFF] font-medium' : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9]'}`}>
                    {x.rotulo} · {x.n}
                  </button>
                ))}
                <div className="relative ml-auto">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                  <input className="field !min-h-0 !py-1.5 pl-7 text-xs w-44" placeholder="Buscar" value={busca} onChange={e => setBusca(e.target.value)} />
                </div>
                <button onClick={exportarExcel} className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9]">
                  <Download size={13} /> Excel
                </button>
              </div>

              {grupos.length === 0 && <p className="text-sm text-[#94A3B8] py-6 text-center">Nada com esse filtro.</p>}
              <div className="space-y-2">
                {grupos.map(g => {
                  const aberto = estaAberto(g)
                  return (
                    <div key={g.chave} id={`grupo-${g.chave}`} className="bg-white border border-[#E2E8F0] rounded-xl scroll-mt-4">
                      <button onClick={() => alternarGrupo(g)} className="w-full flex flex-wrap items-center gap-2 px-4 py-3 text-left">
                        {aberto ? <ChevronDown size={16} className="text-[#94A3B8]" /> : <ChevronRight size={16} className="text-[#94A3B8]" />}
                        <span className="font-semibold text-sm text-[#0F172A]">{g.titulo}</span>
                        {g.sub && <span className="text-xs text-[#94A3B8]">{g.sub}</span>}
                        <span className="ml-auto flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-[#64748B]">{g.emDia} de {g.todos.length} em dia</span>
                          {(['vencido', 'desatualizado', 'faltando', 'aguardando', 'vence'] as Situacao[]).filter(s => g.cont[s]).map(s => (
                            <span key={s} className={`text-[11px] px-2 py-0.5 rounded-full ${SITUACAO[s].cls}`}>{g.cont[s]} {SITUACAO[s].texto.toLowerCase()}</span>
                          ))}
                        </span>
                      </button>
                      {aberto && (
                        <div className="px-2 pb-2 overflow-x-auto">
                          <table className="w-full text-sm min-w-[680px]">
                            <CabecalhoTabela primeira={grupo === 'funcionario' ? 'Documento' : 'Funcionário'} />
                            <tbody>
                              {g.mostrar.map(i => (
                                <LinhasDocumento key={chaveExig(i.funcionario.id, i.tipo.id)} item={i}
                                  primeiraColuna={<span className="font-medium text-[#0F172A]">{grupo === 'funcionario' ? i.tipo.nome : i.funcionario.nome}</span>}
                                  onLancar={it => setLancar({ tipoId: it.tipo.id, funcionarioIds: [it.funcionario.id] })}
                                  onEditar={r => setLancar({ registro: r })} />
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {lancar && dados && (
        <ModalLancarDocumento dados={dados} tipoId={lancar.tipoId} funcionarioIds={lancar.funcionarioIds} registro={lancar.registro}
          onClose={() => setLancar(null)} onSalvo={() => { setLancar(null); carregar() }} />
      )}
    </div>
  )
}
