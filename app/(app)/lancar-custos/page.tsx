'use client'

// Lançamento de custos da empresa por quem NÃO é admin (permissão
// 'lancar_custos'). A pessoa lança e vê só o que ela mesma lançou: sem
// totais, sem lançamentos de outras pessoas. Pode corrigir ou excluir
// enquanto o admin não conferiu. A trava está no banco (migração
// 2026_12_09_lancar_custos_administrativos.sql), não só nesta tela.

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Clock, Eye, FileText, Loader2, Paperclip, Pencil, Plus, Trash2, X } from 'lucide-react'
import Topbar from '@/components/Topbar'
import { createClient } from '@/lib/supabase/client'
import { useAccess } from '@/lib/useAccess'
import { mensagemErro } from '@/lib/erros'
import { formatarData, hojeLocal } from '@/lib/datas'
import { parseNumeroBR } from '@/lib/numero'
import { prepararImagem } from '@/lib/utils/imagem'
import { sanitizarNomeArquivo } from '@/lib/utils/nomeArquivo'
import { BUCKET_CUSTOS_ADM, abrirComprovanteCusto } from '@/lib/custosAdministrativos'

const moeda = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0)
const ACEITA = 'image/*,application/pdf,.heic,.heif'

interface Categoria { id: string; nome: string; cor: string }

interface Lancamento {
  id: string
  descricao: string
  categoria_id: string | null
  valor: number
  data: string
  observacao: string | null
  conferido_em: string | null
  comprovante_path: string | null
  comprovante_nome: string | null
}

export default function LancarCustosPage() {
  const router = useRouter()
  const { profile, can, loading: accessLoading } = useAccess()
  const permitido = can('lancar_custos')
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [lancamentos, setLancamentos] = useState<Lancamento[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [form, setForm] = useState<{ aberto: boolean; item: Lancamento | null }>({ aberto: false, item: null })

  useEffect(() => {
    if (!accessLoading && !permitido) router.replace('/obras')
  }, [accessLoading, permitido, router])

  useEffect(() => {
    if (!accessLoading && permitido && profile) load()
  }, [accessLoading, permitido, profile]) // eslint-disable-line react-hooks/exhaustive-deps

  async function load() {
    if (!profile) return
    setLoading(true)
    setErro(null)
    const sb = createClient()
    const [{ data: cats, error: catErr }, { data: lancs, error: lancErr }] = await Promise.all([
      sb.from('categorias_administrativas').select('id, nome, cor').order('nome'),
      // Filtro explícito: mesmo o admin, nesta tela, vê só o que ele lançou
      sb.from('custos_administrativos')
        .select('id, descricao, categoria_id, valor, data, observacao, conferido_em, comprovante_path, comprovante_nome')
        .eq('criado_por', profile.id)
        .order('data', { ascending: false })
        .limit(100),
    ])
    if (catErr || lancErr) {
      setErro(mensagemErro(catErr ?? lancErr, 'Erro ao carregar os lançamentos'))
      setLoading(false)
      return
    }
    setCategorias((cats ?? []) as Categoria[])
    setLancamentos((lancs ?? []) as Lancamento[])
    setLoading(false)
  }

  async function excluir(l: Lancamento) {
    if (!confirm(`Excluir o lançamento "${l.descricao}"?`)) return
    const sb = createClient()
    const { error } = await sb.from('custos_administrativos').delete().eq('id', l.id)
    if (error) { alert(mensagemErro(error, 'Não foi possível excluir')); return }
    if (l.comprovante_path) await sb.storage.from(BUCKET_CUSTOS_ADM).remove([l.comprovante_path])
    load()
  }

  const nomeCategoria = (id: string | null) => categorias.find(c => c.id === id)?.nome ?? 'Sem categoria'
  const corCategoria = (id: string | null) => categorias.find(c => c.id === id)?.cor ?? '#94A3B8'

  if (accessLoading || !permitido) {
    return (
      <div className="flex flex-col h-full">
        <Topbar />
        <div className="flex items-center justify-center py-16">
          {accessLoading
            ? <Loader2 size={24} className="animate-spin text-[#4F7CFF]" />
            : <p className="text-sm text-[#64748B]">Você não tem permissão para lançar custos.</p>}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <Topbar />
      <div className="p-4 md:p-6 flex-1 overflow-y-auto max-w-3xl w-full">
        <div className="flex items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="font-syne text-xl font-bold text-[#0F172A]">Lançar gastos</h1>
            <p className="text-sm text-[#64748B] mt-0.5">Gastos da empresa (escritório, copa, contas...). Aqui aparecem só os que você lançou.</p>
          </div>
          <button onClick={() => setForm({ aberto: true, item: null })} className="btn-primary flex items-center gap-2 text-sm shrink-0">
            <Plus size={15} /> Novo gasto
          </button>
        </div>

        {erro && !loading && (
          <div className="card flex flex-col items-center justify-center py-10 text-center mb-6">
            <p className="text-sm font-medium text-red-600">{erro}</p>
            <button onClick={load} className="btn-primary mt-4 text-sm">Tentar de novo</button>
          </div>
        )}

        {!erro && (loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-[#4F7CFF]" />
          </div>
        ) : lancamentos.length === 0 ? (
          <div className="card flex flex-col items-center justify-center py-16 text-center">
            <p className="text-sm font-medium text-[#374151]">Você ainda não lançou nenhum gasto</p>
            <button onClick={() => setForm({ aberto: true, item: null })} className="btn-primary mt-4 text-sm flex items-center gap-2">
              <Plus size={14} /> Lançar o primeiro
            </button>
          </div>
        ) : (
          <div className="card p-0 overflow-hidden">
            {lancamentos.map(l => {
              const conferido = Boolean(l.conferido_em)
              return (
                <div key={l.id} className="flex items-center gap-3 px-4 py-3 border-b border-[#F8FAFC] last:border-0">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{l.descricao}</p>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                        style={{ backgroundColor: corCategoria(l.categoria_id) + '20', color: corCategoria(l.categoria_id) }}>
                        {nomeCategoria(l.categoria_id)}
                      </span>
                      {conferido
                        ? <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600 flex items-center gap-1 shrink-0"><CheckCircle2 size={10} /> Conferido</span>
                        : <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-600 flex items-center gap-1 shrink-0"><Clock size={10} /> Aguardando conferência</span>}
                    </div>
                    <p className="text-xs text-[#94A3B8] mt-0.5">{formatarData(l.data)}{l.observacao ? ` · ${l.observacao}` : ''}</p>
                  </div>
                  <span className="text-sm font-semibold text-[#0F172A] shrink-0">{moeda(Number(l.valor))}</span>
                  <div className="flex gap-1 shrink-0">
                    {l.comprovante_path && (
                      <button onClick={() => abrirComprovanteCusto(l.comprovante_path!)} aria-label="Ver comprovante" title="Ver comprovante"
                        className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#F1F5F9]">
                        <Eye size={14} className="text-[#64748B]" />
                      </button>
                    )}
                    {!conferido && (
                      <>
                        <button onClick={() => setForm({ aberto: true, item: l })} aria-label="Editar gasto" title="Editar gasto"
                          className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#EEF2FF]">
                          <Pencil size={14} className="text-[#4F7CFF]" />
                        </button>
                        <button onClick={() => excluir(l)} aria-label="Excluir gasto" title="Excluir gasto"
                          className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-red-50">
                          <Trash2 size={14} className="text-red-400" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ))}

        {!erro && !loading && lancamentos.some(l => l.conferido_em) && (
          <p className="text-[11px] text-[#94A3B8] mt-3">Gasto conferido pelo administrador não pode mais ser alterado. Se tiver algum erro, avise o administrador.</p>
        )}
      </div>

      {form.aberto && profile && (
        <ModalGasto
          item={form.item}
          categorias={categorias}
          pasta={profile.id}
          onClose={() => setForm({ aberto: false, item: null })}
          onSaved={() => { setForm({ aberto: false, item: null }); load() }}
        />
      )}
    </div>
  )
}

function ModalGasto({ item, categorias, pasta, onClose, onSaved }: {
  item: Lancamento | null; categorias: Categoria[]; pasta: string; onClose: () => void; onSaved: () => void
}) {
  const [descricao, setDescricao] = useState(item?.descricao ?? '')
  const [categoriaId, setCategoriaId] = useState(item?.categoria_id ?? '')
  const [valor, setValor] = useState(item ? String(item.valor).replace('.', ',') : '')
  const [data, setData] = useState(item?.data ?? hojeLocal())
  const [observacao, setObservacao] = useState(item?.observacao ?? '')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [tirarComprovante, setTirarComprovante] = useState(false)
  const [lendo, setLendo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function escolherArquivo(f: File | null | undefined) {
    if (!f) return
    setArquivo(f); setTirarComprovante(false)
    // Lê data, valor e descrição do comprovante para preencher o que está vazio
    setLendo(true)
    try {
      const fd = new FormData()
      fd.append('file', await prepararImagem(f))
      const res = await fetch('/api/cartao/ler-comprovante', { method: 'POST', body: fd })
      if (res.ok) {
        const lido = await res.json() as { data?: string | null; valor?: number | null; descricao?: string | null; estabelecimento?: string | null }
        if (lido.valor && !valor) setValor(String(lido.valor).replace('.', ','))
        if (lido.data && !item) setData(lido.data)
        if (!descricao && (lido.descricao || lido.estabelecimento)) setDescricao(lido.descricao || lido.estabelecimento || '')
      }
    } catch { /* leitura automática é só ajuda */ }
    setLendo(false)
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseNumeroBR(valor)
    if (!descricao.trim()) { alert('Informe o que foi comprado ou pago.'); return }
    if (!(v > 0)) { alert('Informe o valor do gasto.'); return }
    if (!categoriaId) { alert('Escolha a categoria.'); return }
    setSalvando(true)
    const sb = createClient()
    let novoPath: string | null = null
    try {
      if (arquivo) {
        const preparado = await prepararImagem(arquivo)
        novoPath = `${pasta}/${crypto.randomUUID()}-${sanitizarNomeArquivo(preparado.name)}`
        const { error } = await sb.storage.from(BUCKET_CUSTOS_ADM).upload(novoPath, preparado, { contentType: preparado.type || undefined })
        if (error) throw error
      }
      const manterAntigo = !arquivo && !tirarComprovante
      const payload = {
        descricao: descricao.trim(),
        categoria_id: categoriaId,
        valor: v,
        data,
        recorrencia: 'unico',
        ativo: true,
        observacao: observacao.trim() || null,
        comprovante_path: novoPath ?? (manterAntigo ? item?.comprovante_path ?? null : null),
        comprovante_nome: novoPath ? arquivo!.name : (manterAntigo ? item?.comprovante_nome ?? null : null),
      }
      const { error } = item
        ? await sb.from('custos_administrativos').update(payload).eq('id', item.id)
        : await sb.from('custos_administrativos').insert(payload)
      if (error) throw error
      if (item?.comprovante_path && (novoPath || tirarComprovante)) await sb.storage.from(BUCKET_CUSTOS_ADM).remove([item.comprovante_path])
      onSaved()
    } catch (err) {
      if (novoPath) await sb.storage.from(BUCKET_CUSTOS_ADM).remove([novoPath])
      alert(mensagemErro(err as Error, 'Não foi possível salvar o gasto'))
      setSalvando(false)
    }
  }

  const temAntigo = Boolean(item?.comprovante_path) && !tirarComprovante && !arquivo

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4">
      <form onSubmit={salvar} className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full sm:max-w-md max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0] sticky top-0 bg-white z-10">
          <h2 className="font-syne font-semibold text-[#0F172A]">{item ? 'Editar gasto' : 'Novo gasto'}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" title="Fechar" className="p-2 -mr-2"><X size={16} className="text-[#64748B]" /></button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Comprovante (foto ou PDF)</label>
            <input ref={inputRef} type="file" accept={ACEITA} className="hidden"
              onChange={e => { escolherArquivo(e.target.files?.[0]); e.target.value = '' }} />
            {arquivo || temAntigo ? (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-[#E2E8F0]">
                <FileText size={14} className="text-[#64748B] shrink-0" />
                <span className="text-xs text-[#374151] truncate flex-1">{arquivo?.name ?? item?.comprovante_nome ?? 'Comprovante'}</span>
                {lendo && <Loader2 size={13} className="animate-spin text-[#4F7CFF]" />}
                <button type="button" onClick={() => { setArquivo(null); setTirarComprovante(true) }} aria-label="Tirar comprovante" title="Tirar comprovante" className="p-1">
                  <X size={13} className="text-[#94A3B8]" />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => inputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 py-3 border-2 border-dashed border-[#E2E8F0] rounded-xl text-sm text-[#64748B] hover:border-[#4F7CFF] hover:text-[#4F7CFF] transition-colors">
                <Paperclip size={15} /> Anexar comprovante
              </button>
            )}
            <p className="text-[11px] text-[#94A3B8] mt-1">Ao anexar, a data, o valor e a descrição são preenchidos sozinhos quando possível.</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Descrição *</label>
            <input className="field" value={descricao} onChange={e => setDescricao(e.target.value)} placeholder="Ex: Pão e café da copa, conta de luz..." />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Categoria *</label>
            <select className="field" value={categoriaId} onChange={e => setCategoriaId(e.target.value)}>
              <option value="">Escolha...</option>
              {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1.5">Valor (R$) *</label>
              <input className="field" inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} placeholder="0,00" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#374151] mb-1.5">Data do pagamento</label>
              <input type="date" className="field" value={data} onChange={e => setData(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#374151] mb-1.5">Observação</label>
            <input className="field" value={observacao} onChange={e => setObservacao(e.target.value)} placeholder="Opcional" />
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 text-sm font-medium text-[#64748B] border border-[#E2E8F0] rounded-xl hover:bg-[#F1F5F9]">
              Cancelar
            </button>
            <button type="submit" disabled={salvando || lendo}
              className="flex-1 btn-primary flex items-center justify-center gap-2 py-2.5 disabled:opacity-50">
              {salvando ? <Loader2 size={15} className="animate-spin" /> : null}
              {salvando ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
