'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowDown, ArrowLeft, ArrowUp, ChevronDown, Copy, CopyPlus, FileDown, FileSpreadsheet, FileText, GitBranch, ImagePlus,
  Loader2, Plus, Presentation, RotateCcw, Save, Trash2, UserPlus, X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { prepararImagem } from '@/lib/utils/imagem'
import {
  ELABORADORES_PADRAO, MODELOS, ORDEM_MODELOS, STATUS_LABEL, agruparItens, calcularTotal, moeda, revisaoLabel, subtotal,
  trocarModelo, valorPorExtenso,
  type Elaborador, type FotoProposta, type ItemParque, type ItemPreco, type Proposta, type SecaoLivre, type StatusProposta,
} from '@/lib/propostas/modelo'
import {
  criarObraDaProposta, criarRevisao, duplicarProposta, enviarAnexo, excluirObraRecemCriada, excluirProposta, listarObras, listarTiposServico,
  salvarProposta, sincronizarObra, tipoSugerido, urlAssinada, type ObraOpcao,
} from '@/lib/propostas/acoes'
import StatusChip from '@/components/StatusChip'
import { exportarProposta, type Formato } from '@/lib/propostas/exportar'

type EmpresaOpcao = { id: string; razao_social: string; apelido: string | null; endereco: string | null; cidade: string | null; estado: string | null; cep: string | null }
type ContatoOpcao = { id: string; nome: string; email: string | null; telefone: string | null; tipo: string | null; empresa_id: string | null }

const nomeEmpresa = (e: EmpresaOpcao) => e.apelido || e.razao_social

// ─── Peças de formulário ───────────────────────────────────────────────────

function Secao({ n, titulo, sub, aberta, alternar, children }: { n: number; titulo: string; sub?: string; aberta: boolean; alternar: () => void; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-[#E2E8F0] rounded-xl">
      <button type="button" onClick={alternar} aria-expanded={aberta} className="w-full flex items-center gap-3 px-4 md:px-5 py-4 text-left">
        <span className="w-7 h-7 shrink-0 rounded-md bg-[#0A1A2F] text-white text-xs font-semibold flex items-center justify-center tabular-nums">{n}</span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-[#0F172A]">{titulo}</span>
          {sub && <span className="block text-xs text-[#64748B] truncate">{sub}</span>}
        </span>
        <ChevronDown size={18} className={`text-[#64748B] transition-transform ${aberta ? 'rotate-180' : ''}`} />
      </button>
      {aberta && <div className="px-4 md:px-5 pb-5 pt-1 space-y-4 border-t border-[#F1F5F9]">{children}</div>}
    </section>
  )
}

function Campo({ rotulo, dica, children, className = '' }: { rotulo: string; dica?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-xs font-medium text-[#64748B] mb-1">{rotulo}</span>
      {children}
      {dica && <span className="block text-[11px] text-[#94A3B8] mt-1">{dica}</span>}
    </label>
  )
}

function Chave({ ativo, onChange, rotulo, dica }: { ativo: boolean; onChange: (v: boolean) => void; rotulo: string; dica?: string }) {
  return (
    <button type="button" role="switch" aria-checked={ativo} onClick={() => onChange(!ativo)} className="flex items-start gap-3 text-left w-full">
      <span className={`mt-0.5 w-10 h-6 shrink-0 rounded-full p-0.5 transition-colors ${ativo ? 'bg-[#0A1A2F]' : 'bg-[#CBD5E1]'}`}>
        <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${ativo ? 'translate-x-4' : ''}`} />
      </span>
      <span>
        <span className="block text-sm font-medium text-[#0F172A]">{rotulo}</span>
        {dica && <span className="block text-xs text-[#64748B]">{dica}</span>}
      </span>
    </button>
  )
}

function UploadFoto({ rotulo, path, campo, onChange, pdf = false }: { rotulo: string; path: string | null; campo: string; onChange: (p: string | null) => void; pdf?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [arrastando, setArrastando] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let vivo = true
    setUrl(null)
    if (path) urlAssinada(path).then(u => { if (vivo) setUrl(u) })
    return () => { vivo = false }
  }, [path])

  async function enviar(arquivo?: File | null) {
    if (!arquivo) return
    setErro(null)
    if (pdf ? arquivo.type !== 'application/pdf' : !arquivo.type.startsWith('image/') && !/\.hei[cf]$/i.test(arquivo.name)) {
      setErro(pdf ? 'Envie um arquivo PDF.' : 'Envie uma imagem (JPG, PNG ou foto do celular).')
      return
    }
    setEnviando(true)
    try {
      const f = pdf ? arquivo : await prepararImagem(arquivo, 2000)
      onChange(await enviarAnexo(f, campo))
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Falha no envio'))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div>
      <span className="block text-xs font-medium text-[#64748B] mb-1">{rotulo}</span>
      <div
        onDragOver={e => { e.preventDefault(); setArrastando(true) }}
        onDragLeave={() => setArrastando(false)}
        onDrop={e => { e.preventDefault(); setArrastando(false); enviar(e.dataTransfer.files?.[0]) }}
        className={`relative rounded-lg border-2 border-dashed transition-colors ${arrastando ? 'border-[#2C5A8A] bg-[#F3F4F6]' : 'border-[#E2E8F0]'} ${path ? 'p-2' : 'p-4'}`}>
        {path ? (
          <div className="flex items-center gap-3">
            {pdf ? (
              <a href={url ?? '#'} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-[#2C5A8A] underline"><FileText size={18} /> Datasheet anexado</a>
            ) : url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={rotulo} className="h-20 w-28 object-cover rounded-md bg-[#F3F4F6]" />
            ) : <div className="h-20 w-28 rounded-md bg-[#F3F4F6] animate-pulse" />}
            <div className="flex flex-col gap-1">
              <button type="button" onClick={() => input.current?.click()} className="text-xs font-medium text-[#2C5A8A] hover:underline text-left">Trocar</button>
              <button type="button" onClick={() => onChange(null)} className="text-xs font-medium text-red-600 hover:underline text-left">Remover</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => input.current?.click()} disabled={enviando} className="w-full flex flex-col items-center gap-1 text-sm text-[#64748B]">
            {enviando ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
            <span>{enviando ? 'Enviando…' : 'Arraste aqui ou clique para escolher'}</span>
          </button>
        )}
        <input ref={input} type="file" className="hidden" accept={pdf ? 'application/pdf' : 'image/*,.heic,.heif'} onChange={e => { enviar(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {erro && <p className="text-xs text-red-600 mt-1">{erro}</p>}
    </div>
  )
}

function EditorLista({ titulo, itens, onChange, padrao, numerada }: { titulo: string; itens: string[]; onChange: (v: string[]) => void; padrao: string[]; numerada?: boolean }) {
  const mover = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= itens.length) return
    const n = [...itens];[n[i], n[j]] = [n[j], n[i]]; onChange(n)
  }
  const diferente = JSON.stringify(itens) !== JSON.stringify(padrao)
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold text-[#0F172A]">{titulo}</span>
        {diferente && (
          <button type="button" onClick={() => { if (confirm(`Restaurar o texto padrão MARV de "${titulo}"? O que foi editado nesta lista será substituído.`)) onChange([...padrao]) }}
            className="inline-flex items-center gap-1 text-xs text-[#2C5A8A] hover:underline"><RotateCcw size={12} /> Restaurar padrão MARV</button>
        )}
      </div>
      <div className="space-y-2">
        {itens.map((t, i) => (
          <div key={i} className="flex gap-2 items-start">
            <span className="w-7 pt-2.5 text-xs font-semibold text-[#2C5A8A] tabular-nums text-right shrink-0">{numerada ? `${i + 1}.` : '▪'}</span>
            <textarea className="field min-h-[44px] flex-1 resize-y" rows={Math.min(5, Math.max(1, Math.ceil(t.length / 90)))} value={t}
              onChange={e => { const n = [...itens]; n[i] = e.target.value; onChange(n) }} />
            <div className="flex flex-col shrink-0">
              <button type="button" aria-label="Subir" onClick={() => mover(i, -1)} disabled={i === 0} className="p-1 text-[#64748B] disabled:opacity-30"><ArrowUp size={14} /></button>
              <button type="button" aria-label="Descer" onClick={() => mover(i, 1)} disabled={i === itens.length - 1} className="p-1 text-[#64748B] disabled:opacity-30"><ArrowDown size={14} /></button>
            </div>
            <button type="button" aria-label="Remover item" onClick={() => onChange(itens.filter((_, k) => k !== i))} className="p-2 text-[#94A3B8] hover:text-red-600 shrink-0"><X size={16} /></button>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => onChange([...itens, ''])} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> Adicionar item</button>
      <p className="text-[11px] text-[#94A3B8] mt-1">Dica: comece com &quot;Título: texto&quot; para o título sair em negrito no documento.</p>
    </div>
  )
}

const numero = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) ? n : 0 }

// ─── Galeria de fotos (várias, com legenda) ────────────────────────────────

function Miniatura({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    urlAssinada(path).then(u => { if (vivo) setUrl(u) })
    return () => { vivo = false }
  }, [path])
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full animate-pulse bg-[#E2E8F0]" />
}

function GaleriaFotos({ fotos, onChange }: { fotos: FotoProposta[]; onChange: (f: FotoProposta[]) => void }) {
  const [enviando, setEnviando] = useState(0)
  const [erro, setErro] = useState<string | null>(null)
  const [arrastando, setArrastando] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const atual = useRef(fotos)
  atual.current = fotos

  async function enviar(lista: FileList | null | undefined) {
    const arquivos = Array.from(lista ?? []).filter(a => a.type.startsWith('image/') || /\.hei[cf]$/i.test(a.name))
    if (!arquivos.length) { if (lista?.length) setErro('Envie imagens (JPG, PNG ou fotos do celular).'); return }
    setErro(null)
    setEnviando(n => n + arquivos.length)
    for (const a of arquivos) {
      try {
        const path = await enviarAnexo(await prepararImagem(a, 2000), 'foto')
        onChange([...atual.current, { url: path, legenda: '' }])
      } catch (e) {
        setErro(mensagemErro(e as Error, 'Falha no envio de uma foto'))
      } finally {
        setEnviando(n => n - 1)
      }
    }
  }

  const mover = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= fotos.length) return
    const n = [...fotos];[n[i], n[j]] = [n[j], n[i]]; onChange(n)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold text-[#0F172A]">Fotos <span className="font-normal text-[#64748B]">({fotos.length})</span></span>
        <span className="text-[11px] text-[#94A3B8]">Saem 2 por linha no documento, com a legenda embaixo</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {fotos.map((f, i) => (
          <div key={f.url} className="rounded-lg border border-[#E2E8F0] overflow-hidden bg-white">
            <div className="relative aspect-[4/3] bg-[#F3F4F6]">
              <Miniatura path={f.url} />
              <span className="absolute top-1 left-1 text-[10px] font-semibold bg-[#0A1A2F]/80 text-white rounded px-1.5 py-0.5 tabular-nums">{i + 1}</span>
              <div className="absolute top-1 right-1 flex gap-0.5">
                <button type="button" aria-label="Mover para trás" onClick={() => mover(i, -1)} disabled={i === 0} className="p-1 rounded bg-white/90 text-[#475569] disabled:opacity-30"><ArrowUp size={12} className="-rotate-90" /></button>
                <button type="button" aria-label="Mover para frente" onClick={() => mover(i, 1)} disabled={i === fotos.length - 1} className="p-1 rounded bg-white/90 text-[#475569] disabled:opacity-30"><ArrowDown size={12} className="-rotate-90" /></button>
                <button type="button" aria-label="Remover foto" onClick={() => onChange(fotos.filter((_, k) => k !== i))} className="p-1 rounded bg-white/90 text-red-600"><X size={12} /></button>
              </div>
            </div>
            <input className="w-full px-2 py-1.5 text-xs border-t border-[#E2E8F0] outline-none focus:bg-[#F8FAFC]" value={f.legenda} placeholder="Legenda (ex.: plaqueta da condensadora)"
              onChange={e => onChange(fotos.map((x, k) => (k === i ? { ...x, legenda: e.target.value } : x)))} aria-label={`Legenda da foto ${i + 1}`} />
          </div>
        ))}
        <button type="button" onClick={() => input.current?.click()}
          onDragOver={e => { e.preventDefault(); setArrastando(true) }}
          onDragLeave={() => setArrastando(false)}
          onDrop={e => { e.preventDefault(); setArrastando(false); enviar(e.dataTransfer.files) }}
          className={`aspect-[4/3] rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-1 text-xs text-[#64748B] transition-colors ${arrastando ? 'border-[#2C5A8A] bg-[#F3F4F6]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}>
          {enviando ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
          <span className="text-center px-2">{enviando ? `Enviando ${enviando}…` : 'Adicionar fotos (pode escolher várias)'}</span>
        </button>
      </div>
      <input ref={input} type="file" multiple className="hidden" accept="image/*,.heic,.heif" onChange={e => { enviar(e.target.files); e.target.value = '' }} />
      {erro && <p className="text-xs text-red-600 mt-1">{erro}</p>}
    </div>
  )
}

// ─── Seções de texto livre ─────────────────────────────────────────────────

const SUGESTOES_SECAO: SecaoLivre[] = [
  { titulo: 'Descrição dos Serviços', texto: '' },
  { titulo: 'Serviços Realizados', texto: '' },
  { titulo: 'Referências de Projeto', texto: '' },
  { titulo: 'Materiais Substituídos', texto: '' },
]

function EditorSecoesLivres({ secoes, onChange }: { secoes: SecaoLivre[]; onChange: (s: SecaoLivre[]) => void }) {
  const set = (i: number, campo: keyof SecaoLivre, v: string) => onChange(secoes.map((x, k) => (k === i ? { ...x, [campo]: v } : x)))
  const mover = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= secoes.length) return
    const n = [...secoes];[n[i], n[j]] = [n[j], n[i]]; onChange(n)
  }
  const faltando = SUGESTOES_SECAO.filter(sg => !secoes.some(x => x.titulo.trim().toLowerCase() === sg.titulo.toLowerCase()))
  return (
    <div>
      <span className="block text-sm font-semibold text-[#0F172A]">Seções livres</span>
      <p className="text-[11px] text-[#94A3B8] mb-2">Viram seções numeradas no documento. Linha em branco separa parágrafos; linhas começando com &quot;-&quot; viram lista.</p>
      <div className="space-y-3">
        {secoes.map((sl, i) => (
          <div key={i} className="rounded-lg border border-[#E2E8F0] p-3 space-y-2">
            <div className="flex gap-2 items-center">
              <input className="field flex-1 font-semibold" value={sl.titulo} onChange={e => set(i, 'titulo', e.target.value)} placeholder="Título da seção" aria-label="Título da seção" />
              <button type="button" aria-label="Subir seção" onClick={() => mover(i, -1)} disabled={i === 0} className="p-1.5 text-[#64748B] disabled:opacity-30"><ArrowUp size={14} /></button>
              <button type="button" aria-label="Descer seção" onClick={() => mover(i, 1)} disabled={i === secoes.length - 1} className="p-1.5 text-[#64748B] disabled:opacity-30"><ArrowDown size={14} /></button>
              <button type="button" aria-label="Remover seção" onClick={() => onChange(secoes.filter((_, k) => k !== i))} className="p-1.5 text-[#94A3B8] hover:text-red-600"><X size={16} /></button>
            </div>
            <textarea className="field resize-y" rows={Math.min(10, Math.max(3, sl.texto.split('\n').length + 1))} value={sl.texto} onChange={e => set(i, 'texto', e.target.value)}
              placeholder={/realizad/i.test(sl.titulo)
                ? 'Primeiro dia (01/10/2026): atendimento emergencial com carga de gás…\n\nSegundo dia (02/10/2026): reparo da serpentina, teste de vazamento, vácuo e nova carga de gás.'
                : /refer/i.test(sl.titulo) ? '- PF-226099-VAC-101-TER-R00\n- PF-226099-VAC-102-01P-R01' : 'Texto da seção…'} />
            {!sl.texto.trim() && <p className="text-[11px] text-amber-600">Seção vazia não sai no documento.</p>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 mt-2">
        {faltando.map(sg => (
          <button key={sg.titulo} type="button" onClick={() => onChange([...secoes, { ...sg }])} className="inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> {sg.titulo}</button>
        ))}
        <button type="button" onClick={() => onChange([...secoes, { titulo: '', texto: '' }])} className="inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> Outra seção</button>
      </div>
    </div>
  )
}

// ─── Planilha de preços (com grupos opcionais) ─────────────────────────────

const GRADE = 'md:grid-cols-[56px_1fr_64px_80px_120px_120px_64px]'

function LinhaItem({ it, onChange, onSubir, onDescer, onRemover, primeiro, ultimo }: {
  it: ItemPreco; onChange: (campo: keyof ItemPreco, v: string | number) => void; onSubir: () => void; onDescer: () => void; onRemover: () => void; primeiro: boolean; ultimo: boolean
}) {
  return (
    <div className={`grid grid-cols-4 ${GRADE} gap-2 items-start p-2 md:p-0 rounded-lg bg-[#F8FAFC] md:bg-transparent`}>
      <input className="field tabular-nums" value={it.item} onChange={e => onChange('item', e.target.value)} aria-label="Item" />
      <textarea className="field col-span-3 md:col-span-1 resize-y min-h-[44px]" rows={1} value={it.descricao} onChange={e => onChange('descricao', e.target.value)} placeholder="Descrição do fornecimento / serviço" aria-label="Descrição" />
      <input className="field" value={it.unidade} onChange={e => onChange('unidade', e.target.value)} placeholder="un" aria-label="Unidade" />
      <input className="field tabular-nums" type="number" inputMode="decimal" min={0} step="any" value={it.quantidade} onChange={e => onChange('quantidade', numero(e.target.value))} aria-label="Quantidade" />
      <input className="field tabular-nums col-span-2 md:col-span-1" type="number" inputMode="decimal" min={0} step="0.01" value={it.valor_unitario} onChange={e => onChange('valor_unitario', numero(e.target.value))} aria-label="Valor unitário" />
      <span className="col-span-3 md:col-span-1 self-center text-right text-sm font-semibold tabular-nums text-[#0F172A]">{moeda(subtotal(it))}</span>
      <div className="flex justify-end">
        <button type="button" aria-label="Subir item" onClick={onSubir} disabled={primeiro} className="p-1.5 text-[#64748B] disabled:opacity-30"><ArrowUp size={14} /></button>
        <button type="button" aria-label="Descer item" onClick={onDescer} disabled={ultimo} className="p-1.5 text-[#64748B] disabled:opacity-30"><ArrowDown size={14} /></button>
        <button type="button" aria-label="Remover item" onClick={onRemover} className="p-1.5 text-[#94A3B8] hover:text-red-600"><Trash2 size={14} /></button>
      </div>
    </div>
  )
}

function PlanilhaPrecos({ itens, onChange, unidadePadrao }: { itens: ItemPreco[]; onChange: (i: ItemPreco[]) => void; unidadePadrao: string }) {
  const agrupado = itens.some(i => i.grupo?.trim())
  const proxNum = () => String(itens.length + 1).padStart(2, '0')
  const novoItem = (grupo?: string): ItemPreco => ({ item: proxNum(), descricao: '', unidade: unidadePadrao, quantidade: 1, valor_unitario: 0, ...(grupo ? { grupo } : {}) })
  const setItem = (idx: number, campo: keyof ItemPreco, v: string | number) => onChange(itens.map((it, k) => (k === idx ? { ...it, [campo]: v } : it)))
  // move dentro do mesmo grupo (ou na lista inteira, sem grupos)
  const vizinho = (idx: number, d: number) => {
    const g = (itens[idx].grupo ?? '').trim()
    for (let j = idx + d; j >= 0 && j < itens.length; j += d) if (!agrupado || (itens[j].grupo ?? '').trim() === g) return j
    return -1
  }
  const mover = (idx: number, d: number) => {
    const j = vizinho(idx, d)
    if (j < 0) return
    const n = [...itens];[n[idx], n[j]] = [n[j], n[idx]]; onChange(n)
  }
  const linha = (it: ItemPreco) => {
    const idx = itens.indexOf(it)
    return <LinhaItem key={idx} it={it} onChange={(c, v) => setItem(idx, c, v)} onSubir={() => mover(idx, -1)} onDescer={() => mover(idx, 1)} onRemover={() => onChange(itens.filter((_, k) => k !== idx))} primeiro={vizinho(idx, -1) < 0} ultimo={vizinho(idx, 1) < 0} />
  }

  function alternarGrupos() {
    if (agrupado) {
      const n = new Set(itens.map(i => (i.grupo ?? '').trim())).size
      if (n > 1 && !confirm('Juntar todos os itens numa lista só? Os nomes dos grupos serão descartados.')) return
      onChange(itens.map(({ grupo, ...r }) => { void grupo; return r }))
    } else {
      onChange((itens.length ? itens : [novoItem()]).map(i => ({ ...i, grupo: 'Grupo 1' })))
    }
  }
  const renomear = (de: string, para: string) => onChange(itens.map(i => ((i.grupo ?? '').trim() === de ? { ...i, grupo: para || ' ' } : i)))
  const nomeLivre = () => { let k = new Set(itens.map(i => i.grupo)).size + 1; while (itens.some(i => i.grupo === `Grupo ${k}`)) k++; return `Grupo ${k}` }
  function duplicarGrupo(g: string, lista: ItemPreco[]) {
    const m = /^(.*?)(\d+)\s*$/.exec(g)
    let nome = m ? `${m[1]}${Number(m[2]) + 1}` : `${g} (2)`
    while (itens.some(i => (i.grupo ?? '').trim() === nome)) nome += '′'
    onChange([...itens, ...lista.map((i, k) => ({ ...i, grupo: nome, item: String(itens.length + k + 1).padStart(2, '0') }))])
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chave ativo={agrupado} onChange={alternarGrupos} rotulo="Separar itens por grupos" dica="Ex.: Dia 1 / Dia 2, Catálogo / Fora de catálogo — cada grupo com subtotal" />
      </div>
      <div className={`hidden md:grid ${GRADE} gap-2 text-[11px] font-semibold uppercase tracking-wide text-[#64748B] px-1`}>
        <span>Item</span><span>Descrição</span><span>Un.</span><span>Qtd.</span><span>Unitário (R$)</span><span className="text-right">Subtotal</span><span />
      </div>
      {agrupado ? (
        <>
          {agruparItens(itens).map(({ grupo, itens: lista }) => (
            <div key={grupo} className="rounded-lg border border-[#E2E8F0] p-2 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input className="field !w-auto flex-1 min-w-[160px] font-semibold text-[#2C5A8A]" defaultValue={grupo} key={grupo}
                  onBlur={e => { const v = e.target.value.trim(); if (v && v !== grupo) renomear(grupo, v) }} aria-label="Nome do grupo" placeholder="Nome do grupo (ex.: Dia 01/10/2026)" />
                <span className="text-sm tabular-nums text-[#475569]">Subtotal <b className="text-[#0F172A]">{moeda(calcularTotal(lista))}</b></span>
                <button type="button" onClick={() => duplicarGrupo(grupo, lista)} className="inline-flex items-center gap-1 text-xs font-medium text-[#2C5A8A] hover:underline"><CopyPlus size={13} /> Duplicar grupo</button>
                <button type="button" onClick={() => { if (confirm(`Remover o grupo "${grupo}" e seus ${lista.length} itens?`)) onChange(itens.filter(i => (i.grupo ?? '').trim() !== grupo)) }} className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"><Trash2 size={13} /> Remover</button>
              </div>
              {lista.map(linha)}
              <button type="button" onClick={() => onChange([...itens, novoItem(grupo)])} className="inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> Item neste grupo</button>
            </div>
          ))}
          <button type="button" onClick={() => onChange([...itens, novoItem(nomeLivre())])} className="inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> Novo grupo</button>
        </>
      ) : (
        <>
          {itens.map(linha)}
          <button type="button" onClick={() => onChange([...itens, novoItem()])} className="inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> Adicionar item</button>
        </>
      )}
    </div>
  )
}

// ─── Formulário ────────────────────────────────────────────────────────────

export default function FormProposta({ inicial }: { inicial: Proposta }) {
  const router = useRouter()
  const [p, setP] = useState<Proposta>(inicial)
  const [salvo, setSalvo] = useState(() => JSON.stringify(inicial))
  const [abertas, setAbertas] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: false, 4: false, 5: false })
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [empresas, setEmpresas] = useState<EmpresaOpcao[]>([])
  const [contatos, setContatos] = useState<ContatoOpcao[]>([])
  const [novoGestor, setNovoGestor] = useState<{ nome: string; telefone: string; email: string } | null>(null)
  // Obra: proposta nova abre uma obra em orçamento ao salvar (menos contrato PMOC, que é recorrente)
  const [obras, setObras] = useState<ObraOpcao[]>([])
  const [tiposServico, setTiposServico] = useState<string[]>([])
  const [abrirObra, setAbrirObra] = useState(() => !inicial.id && !inicial.obra_id && inicial.modelo !== 'pmoc')
  const [tipoServico, setTipoServico] = useState('')

  const contrato = p.tipo === 'contrato_manutencao'
  const total = useMemo(() => calcularTotal(p.itens_preco), [p.itens_preco])
  const sujo = JSON.stringify(p) !== salvo
  const set = <K extends keyof Proposta>(k: K, v: Proposta[K]) => setP(atual => ({ ...atual, [k]: v }))
  const alternar = (n: number) => setAbertas(a => ({ ...a, [n]: !a[n] }))

  useEffect(() => {
    const sb = createClient()
    sb.from('empresas').select('id,razao_social,apelido,endereco,cidade,estado,cep').order('razao_social')
      .then(({ data }) => setEmpresas((data ?? []) as EmpresaOpcao[]))
    sb.from('clientes').select('id,nome,email,telefone,tipo,empresa_id').order('nome')
      .then(({ data }) => setContatos((data ?? []) as ContatoOpcao[]))
    listarObras().then(setObras).catch(() => undefined)
    listarTiposServico().then(setTiposServico).catch(() => undefined)
    // Duplicata: chega com ?abrirObra=1 para abrir a obra dela no primeiro salvamento
    const q = new URLSearchParams(window.location.search)
    if (q.get('abrirObra') === '1') {
      if (!inicial.obra_id) setAbrirObra(true)
      router.replace(window.location.pathname)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Aviso ao sair com alterações não salvas
  useEffect(() => {
    if (!sujo) return
    const f = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [sujo])

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 3500)
    return () => clearTimeout(t)
  }, [aviso])

  // Nova proposta aberta a partir de um cliente/gestor da lista: preenche os dados dele
  const preenchido = useRef(false)
  useEffect(() => {
    if (preenchido.current || inicial.id || (!inicial.empresa_id && !inicial.cliente_id)) return
    if ((inicial.empresa_id && !empresas.length) || (inicial.cliente_id && !contatos.length)) return
    preenchido.current = true
    if (inicial.empresa_id) escolherEmpresa(inicial.empresa_id)
    if (inicial.cliente_id) escolherGestor(inicial.cliente_id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresas, contatos])

  const empresa = empresas.find(e => e.id === p.empresa_id) ?? null
  const gestores = useMemo(() => contatos.filter(c => !p.empresa_id || c.empresa_id === p.empresa_id), [contatos, p.empresa_id])

  function enderecoEmpresa(e: EmpresaOpcao) {
    return [e.endereco, [e.cep && `CEP ${e.cep}`, e.cidade && `${e.cidade}${e.estado ? ` — ${e.estado}` : ''}`].filter(Boolean).join(' · ')].filter(Boolean).join(' — ')
  }

  function escolherEmpresa(id: string) {
    const e = empresas.find(x => x.id === id)
    setP(a => {
      const gestorFora = a.cliente_id && contatos.find(c => c.id === a.cliente_id)?.empresa_id !== id
      return {
        ...a,
        empresa_id: e?.id ?? null,
        cliente_nome: e ? e.razao_social || e.apelido || a.cliente_nome : a.cliente_nome,
        endereco_local: a.endereco_local || (e ? enderecoEmpresa(e) : ''),
        cliente_id: gestorFora ? null : a.cliente_id,
      }
    })
  }

  function escolherGestor(id: string) {
    const c = contatos.find(x => x.id === id)
    if (!c) { set('cliente_id', null); return }
    const e = c.empresa_id ? empresas.find(x => x.id === c.empresa_id) : undefined
    setP(a => ({
      ...a,
      cliente_id: c.id,
      empresa_id: a.empresa_id || c.empresa_id || null,
      cliente_nome: a.cliente_nome || e?.razao_social || e?.apelido || '',
      cliente_contato_nome: c.nome || a.cliente_contato_nome,
      cliente_email: c.email || '',
      cliente_telefone: c.telefone || '',
    }))
  }

  async function cadastrarGestor() {
    if (!novoGestor?.nome.trim()) { setErro('Informe o nome do gestor.'); return }
    setOcupado('gestor'); setErro(null)
    try {
      const { data, error } = await createClient().from('clientes')
        .insert({ nome: novoGestor.nome.trim(), telefone: novoGestor.telefone.trim() || null, email: novoGestor.email.trim() || null, tipo: 'Gestor', empresa_id: p.empresa_id })
        .select('id,nome,email,telefone,tipo,empresa_id').single()
      if (error) throw error
      const c = data as ContatoOpcao
      setContatos(l => [...l, c].sort((a, b) => a.nome.localeCompare(b.nome)))
      setP(a => ({ ...a, cliente_id: c.id, cliente_contato_nome: c.nome, cliente_email: c.email || '', cliente_telefone: c.telefone || '' }))
      setNovoGestor(null)
      setAviso('Gestor cadastrado.')
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Não foi possível cadastrar o gestor'))
    } finally {
      setOcupado(null)
    }
  }

  async function salvar(): Promise<Proposta | null> {
    setErro(null)
    if (!p.numero.trim()) { setErro('Informe o número da proposta.'); setAbertas(a => ({ ...a, 1: true })); return null }
    if (!p.assunto.trim()) { setErro('Informe o assunto da proposta (vira o título do documento).'); setAbertas(a => ({ ...a, 1: true })); return null }
    if (!p.cliente_nome.trim()) { setErro('Informe o cliente (razão social ou nome do edifício).'); setAbertas(a => ({ ...a, 2: true })); return null }
    setOcupado('salvar')
    const anterior = JSON.parse(salvo) as Proposta
    let criada: string | null = null
    try {
      let aSalvar = p
      if (abrirObra && !p.obra_id) {
        criada = await criarObraDaProposta(p, tipoServicoObra)
        aSalvar = { ...p, obra_id: criada }
      }
      const r = await salvarProposta(aSalvar)
      let msg = criada ? 'Proposta salva e obra aberta.' : 'Proposta salva.'
      if (aSalvar.obra_id && !r.obra_id) {
        // Banco ainda sem a coluna obra_id: desfaz a obra recém-aberta e avisa
        if (criada) await excluirObraRecemCriada(criada).catch(() => undefined)
        criada = null
        msg = 'Proposta salva, mas sem ligar à obra — rode a migration 2026_12_23_propostas_obras.sql no Supabase.'
      }
      // Status da proposta → obra (aprovada, recusada, reaberta)
      const mudouStatus = anterior.status !== r.status
      const ligouAgora = !!r.obra_id && r.obra_id !== anterior.obra_id
      if (r.obra_id && !criada && (mudouStatus || (ligouAgora && (r.status === 'aprovada' || r.status === 'recusada')))) {
        try {
          const novo = await sincronizarObra(r.obra_id, r.id!, r.status)
          if (novo) msg += ` A obra passou para "${novo}".`
        } catch {
          msg += ' Não foi possível atualizar o status da obra — ajuste na tela da obra.'
        }
      }
      if (r.obra_id) setAbrirObra(false)
      setP(r)
      setSalvo(JSON.stringify(r))
      if (r.obra_id) listarObras().then(setObras).catch(() => undefined)
      if (!inicial.id) router.replace(`/propostas/${r.id}`)
      if (aSalvar.obra_id && !r.obra_id) setErro(msg)
      else setAviso(msg)
      return r
    } catch (e) {
      if (criada) await excluirObraRecemCriada(criada).catch(() => undefined)
      const msg = mensagemErro(e as Error, 'Não foi possível salvar')
      setErro(/column|coluna|schema cache|obra_id|check constraint|violates/i.test(msg) ? `${msg} — rode no Supabase as migrations pendentes (a mais recente é 2026_12_23_propostas_obras.sql).` : msg)
      return null
    } finally {
      setOcupado(null)
    }
  }

  async function exportar(formato: Formato) {
    let id = p.id
    if (!id || sujo || (abrirObra && !p.obra_id)) {
      const r = await salvar()
      if (!r) return
      id = r.id
    }
    setOcupado(formato)
    setErro(null)
    try {
      await exportarProposta(id!, formato)
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Não foi possível gerar o arquivo'))
    } finally {
      setOcupado(null)
    }
  }

  async function copiarComo(tipo: 'revisao' | 'duplicar') {
    if (!p.id) return
    if (sujo && !confirm('Há alterações não salvas. Salvar antes de criar a cópia?')) return
    if (sujo && !(await salvar())) return
    setOcupado(tipo)
    try {
      const novoId = tipo === 'revisao' ? await criarRevisao(p.id) : await duplicarProposta(p.id)
      // Revisão fica na mesma obra; duplicata abre a obra dela ao salvar
      router.push(`/propostas/${novoId}${tipo === 'duplicar' && (p.obra_id || p.modelo !== 'pmoc') ? '?abrirObra=1' : ''}`)
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Não foi possível copiar'))
      setOcupado(null)
    }
  }

  async function excluir() {
    if (!p.id) return
    if (!confirm(`Excluir a proposta ${p.numero} ${revisaoLabel(p.revisao)}? Esta ação não pode ser desfeita.`)) return
    setOcupado('excluir')
    try {
      await excluirProposta(p.id)
      router.push('/propostas')
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Não foi possível excluir'))
      setOcupado(null)
    }
  }

  const setParque = (i: number, campo: keyof ItemParque, v: string) =>
    set('parque_equipamentos', p.parque_equipamentos.map((it, k) => (k === i ? { ...it, [campo]: v } : it)))
  const setElab = (i: number, campo: keyof Elaborador, v: string) =>
    set('elaboradores', p.elaboradores.map((e, k) => (k === i ? { ...e, [campo]: v } : e)))

  const tipoServicoObra = tipoServico || tipoSugerido(p.modelo, tiposServico)
  const obraLigada = obras.find(o => o.id === p.obra_id) ?? null
  const obraSalva = useMemo(() => (JSON.parse(salvo) as Proposta).obra_id, [salvo])
  // Obras que ainda podem receber a proposta; as do mesmo gestor primeiro
  const obrasOpcoes = useMemo(() => {
    const ativas = obras.filter(o => o.id === p.obra_id || (o.status !== 'Concluída' && o.status !== 'Não aprovada'))
    const doGestor = (o: ObraOpcao) => !!p.cliente_id && (o.gestor_id === p.cliente_id || o.comprador_id === p.cliente_id || o.cliente_id === p.cliente_id)
    return [...ativas.filter(doGestor), ...ativas.filter(o => !doGestor(o))]
  }, [obras, p.obra_id, p.cliente_id])
  const escolhaObra = abrirObra && !p.obra_id ? '__nova' : (p.obra_id ?? '')
  function escolherObra(v: string) {
    setAbrirObra(v === '__nova')
    set('obra_id', v && v !== '__nova' ? v : null)
  }

  const pd = MODELOS[p.modelo]
  const elabFaltando = ELABORADORES_PADRAO.filter(e => !p.elaboradores.some(x => x.nome === e.nome))
  const mensal = p.recorrencia_preco === 'mensal'

  return (
    <div className="pb-40 md:pb-28">
      {/* Cabeçalho */}
      <div className="px-4 md:px-8 pt-5 md:pt-7 pb-4 flex flex-wrap items-start gap-3">
        <Link href="/propostas" className="mt-1 p-2 -ml-2 rounded-lg hover:bg-[#F1F5F9]" aria-label="Voltar para propostas"><ArrowLeft size={18} className="text-[#64748B]" /></Link>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2C5A8A]">{inicial.id ? 'Editar proposta' : 'Nova proposta'}</p>
          <h1 className="text-xl md:text-2xl font-semibold text-[#0F172A] truncate">
            <span className="tabular-nums">{p.numero || 'MARV-…'}</span> <span className="text-[#64748B] font-normal">· {revisaoLabel(p.revisao)}</span>
          </h1>
          {sujo && <p className="text-xs text-amber-600 mt-0.5">Alterações não salvas</p>}
        </div>
        {p.id && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => copiarComo('revisao')} disabled={!!ocupado} className="btn-secondary"><GitBranch size={16} /> Nova revisão</button>
            <button type="button" onClick={() => copiarComo('duplicar')} disabled={!!ocupado} className="btn-secondary"><Copy size={16} /> Duplicar</button>
            <Link href={`/propostas/${p.id}/imprimir`} className="btn-secondary"><FileText size={16} /> Visualizar</Link>
          </div>
        )}
      </div>

      <div className="px-4 md:px-8 max-w-5xl space-y-3">
        {/* 1. Modelo & identificação */}
        <Secao n={1} titulo="Modelo & identificação" sub={`${pd.rotulo} · ${STATUS_LABEL[p.status]}`} aberta={abertas[1]} alternar={() => alternar(1)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Modelo de proposta">
            {ORDEM_MODELOS.map(m => (
              <button key={m} type="button" role="radio" aria-checked={p.modelo === m} onClick={() => { setP(a => trocarModelo(a, m)); if (!p.id && !p.obra_id) setAbrirObra(m !== 'pmoc') }}
                className={`px-4 py-3 rounded-lg border-2 text-left transition-colors ${p.modelo === m ? 'border-[#0A1A2F] bg-[#F3F4F6]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}>
                <span className="block text-sm font-semibold text-[#0F172A]">{MODELOS[m].rotulo}</span>
                <span className="block text-xs text-[#64748B]">{MODELOS[m].descricao}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#94A3B8] -mt-2">O modelo só dá o ponto de partida. Ao trocar, cláusulas ainda no padrão são trocadas; o que você já editou continua. Tudo abaixo é editável.</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Campo rotulo="Número *" className="col-span-2 md:col-span-1"><input className="field tabular-nums" value={p.numero} onChange={e => set('numero', e.target.value)} /></Campo>
            <Campo rotulo="Revisão"><input className="field tabular-nums" type="number" min={0} value={p.revisao} onChange={e => set('revisao', Math.max(0, parseInt(e.target.value) || 0))} /></Campo>
            <Campo rotulo="Data de emissão"><input className="field" type="date" value={p.data_emissao} onChange={e => set('data_emissao', e.target.value)} /></Campo>
            <Campo rotulo="Status" className="col-span-2 md:col-span-1">
              <select className="field" value={p.status} onChange={e => set('status', e.target.value as StatusProposta)}>
                {(Object.keys(STATUS_LABEL) as StatusProposta[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </Campo>
          </div>
          <Campo rotulo="Assunto * (título da proposta)" dica="Escreva o que é esta proposta — sai como título do documento.">
            <input className="field" value={p.assunto} onChange={e => set('assunto', e.target.value)} placeholder={`Ex.: ${pd.assunto_exemplo}`} />
          </Campo>
          <Campo rotulo="Referência contratual (opcional)" dica="Sai abaixo do título. Ex.: Tomada de preços · Contrato Jurídico 318922 · ACGC10004615">
            <input className="field" value={p.referencia_contratual} onChange={e => set('referencia_contratual', e.target.value)} placeholder="Tomada de preços · Contrato Jurídico …" />
          </Campo>
          <Campo rotulo="Texto de abertura" dica='Vem depois de "Prezados Senhores,".'>
            <textarea className="field resize-y" rows={3} value={p.texto_abertura} onChange={e => set('texto_abertura', e.target.value)} />
          </Campo>
          <Chave ativo={p.incluir_capa_contracapa} onChange={v => set('incluir_capa_contracapa', v)} rotulo="Incluir capa e contracapa azul-marinho" dica="Ideal para contratos e propostas de valor alto; para obras do dia a dia, deixe desligado." />
        </Secao>

        {/* 2. Cliente, gestor & local */}
        <Secao n={2} titulo="Cliente, gestor & local" sub={[p.cliente_nome, p.cliente_contato_nome].filter(Boolean).join(' · ') || 'Cliente master, gestor da obra, local da prestação'} aberta={abertas[2]} alternar={() => alternar(2)}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Campo rotulo="Cliente master (empresa)" dica={empresas.length ? 'Ex.: Globo. Cadastre empresas em Clientes.' : 'Nenhuma empresa cadastrada — preencha abaixo à mão.'}>
              <select className="field" value={p.empresa_id ?? ''} onChange={e => escolherEmpresa(e.target.value)} disabled={!empresas.length}>
                <option value="">— Sem cliente cadastrado —</option>
                {empresas.map(e => <option key={e.id} value={e.id}>{nomeEmpresa(e)}{e.apelido && e.apelido !== e.razao_social ? ` · ${e.razao_social}` : ''}</option>)}
              </select>
            </Campo>
            <Campo rotulo={empresa ? `Gestor / contato em ${nomeEmpresa(empresa)}` : 'Gestor / contato'} dica="A lista de propostas é separada por cliente e por gestor.">
              <div className="flex gap-2">
                <select className="field flex-1" value={p.cliente_id ?? ''} onChange={e => escolherGestor(e.target.value)}>
                  <option value="">— Nenhum —</option>
                  {gestores.map(c => <option key={c.id} value={c.id}>{c.nome}{c.tipo ? ` · ${c.tipo}` : ''}</option>)}
                </select>
                <button type="button" onClick={() => setNovoGestor(g => (g ? null : { nome: '', telefone: '', email: '' }))} className="btn-secondary !px-3" title="Cadastrar novo gestor" aria-label="Cadastrar novo gestor"><UserPlus size={16} /></button>
              </div>
            </Campo>
          </div>
          {novoGestor && (
            <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3 space-y-2">
              <p className="text-sm font-semibold text-[#0F172A]">Novo gestor{empresa ? ` em ${nomeEmpresa(empresa)}` : ''}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input className="field" value={novoGestor.nome} onChange={e => setNovoGestor({ ...novoGestor, nome: e.target.value })} placeholder="Nome *" aria-label="Nome do gestor" autoFocus />
                <input className="field" type="tel" value={novoGestor.telefone} onChange={e => setNovoGestor({ ...novoGestor, telefone: e.target.value })} placeholder="Telefone" aria-label="Telefone do gestor" />
                <input className="field" type="email" value={novoGestor.email} onChange={e => setNovoGestor({ ...novoGestor, email: e.target.value })} placeholder="E-mail" aria-label="E-mail do gestor" />
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={cadastrarGestor} disabled={!!ocupado} className="btn-primary !bg-[#0A1A2F]">{ocupado === 'gestor' ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Cadastrar e usar</button>
                <button type="button" onClick={() => setNovoGestor(null)} className="btn-secondary">Cancelar</button>
              </div>
              {!empresa && <p className="text-[11px] text-amber-600">Escolha antes o cliente master para o gestor ficar dentro dele.</p>}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#F1F5F9]">
            <Campo rotulo="Cliente no documento (razão social / edifício) *" className="md:col-span-2"><input className="field" value={p.cliente_nome} onChange={e => set('cliente_nome', e.target.value)} /></Campo>
            <Campo rotulo="Contato (gestor / solicitante)"><input className="field" value={p.cliente_contato_nome} onChange={e => set('cliente_contato_nome', e.target.value)} /></Campo>
            <Campo rotulo="Cargo / área"><input className="field" value={p.cliente_contato_cargo} onChange={e => set('cliente_contato_cargo', e.target.value)} placeholder="Engenheiro de Projetos · Infraestrutura" /></Campo>
            <Campo rotulo="Telefone"><input className="field" type="tel" value={p.cliente_telefone} onChange={e => set('cliente_telefone', e.target.value)} /></Campo>
            <Campo rotulo="Celular"><input className="field" type="tel" value={p.cliente_celular} onChange={e => set('cliente_celular', e.target.value)} /></Campo>
            <Campo rotulo="E-mail" className="md:col-span-2"><input className="field" type="email" value={p.cliente_email} onChange={e => set('cliente_email', e.target.value)} /></Campo>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#F1F5F9]">
            <Campo rotulo="Local de execução (unidade / prédio / pavimento)"><input className="field" value={p.unidade_nome} onChange={e => set('unidade_nome', e.target.value)} placeholder="EG-CC26 · Portaria 01 · Garita de segurança" /></Campo>
            <Campo rotulo={contrato ? 'Escopo / áreas atendidas' : 'Setor / equipamento alvo'}><input className="field" value={p.setor_alvo} onChange={e => set('setor_alvo', e.target.value)} placeholder={contrato ? 'CAG, VRF e splits dos pavimentos' : 'Opcional — ex.: Casa de máquinas · Self Carrier'} /></Campo>
            <Campo rotulo="Endereço completo" className="md:col-span-2"><input className="field" value={p.endereco_local} onChange={e => set('endereco_local', e.target.value)} placeholder="Estrada dos Bandeirantes, 6700 — Curicica · Rio de Janeiro — RJ" /></Campo>
          </div>
          <div className="pt-2 border-t border-[#F1F5F9] space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Campo rotulo="Obra desta proposta" dica={p.obra_id ? 'As revisões desta proposta ficam na mesma obra. Aprovar ou recusar aqui atualiza o status da obra.' : 'A obra é aberta "Em orçamento" ao salvar e acompanha o status da proposta.'}>
                <select className="field" value={escolhaObra} onChange={e => escolherObra(e.target.value)}>
                  {!p.obra_id && <option value="__nova">+ Abrir obra nova em orçamento ao salvar</option>}
                  <option value="">— Não ligar a uma obra —</option>
                  {obrasOpcoes.length > 0 && (
                    <optgroup label="Ligar a uma obra existente">
                      {obrasOpcoes.map(o => <option key={o.id} value={o.id}>{o.titulo} · {o.status}</option>)}
                    </optgroup>
                  )}
                </select>
              </Campo>
              {escolhaObra === '__nova' && tiposServico.length > 0 && (
                <Campo rotulo="Tipo de serviço da obra">
                  <select className="field" value={tipoServicoObra} onChange={e => setTipoServico(e.target.value)}>
                    {tiposServico.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Campo>
              )}
              {obraLigada && p.obra_id === obraSalva && (
                <div className="flex items-center gap-2 md:pt-5">
                  <StatusChip status={obraLigada.status} />
                  <Link href={`/obras/${obraLigada.id}`} className="text-sm font-medium text-[#2C5A8A] hover:underline">Abrir a obra →</Link>
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <UploadFoto rotulo="Foto principal do local (opcional)" campo="local" path={p.foto_local_url} onChange={v => set('foto_local_url', v)} />
            <UploadFoto rotulo="Logo do cliente (opcional)" campo="logo" path={p.cliente_logo_url} onChange={v => set('cliente_logo_url', v)} />
          </div>
          <div className="pt-2 border-t border-[#F1F5F9]">
            <span className="block text-sm font-semibold text-[#0F172A] mb-2">Elaboração técnica MARV</span>
            <div className="space-y-2">
              {p.elaboradores.map((e, i) => (
                <div key={i} className="grid grid-cols-1 md:grid-cols-[1fr_2fr_auto] gap-2 items-start">
                  <input className="field" value={e.nome} onChange={ev => setElab(i, 'nome', ev.target.value)} placeholder="Eng. Nome" aria-label="Nome do elaborador" />
                  <input className="field" value={e.detalhe} onChange={ev => setElab(i, 'detalhe', ev.target.value)} placeholder="E-mail · telefone · CREA-RJ" aria-label="Contato do elaborador" />
                  <button type="button" aria-label="Remover elaborador" onClick={() => set('elaboradores', p.elaboradores.filter((_, k) => k !== i))} className="p-2.5 text-[#94A3B8] hover:text-red-600 justify-self-end"><X size={16} /></button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 mt-2">
              {elabFaltando.map(e => (
                <button key={e.nome} type="button" onClick={() => set('elaboradores', [...p.elaboradores, { ...e }])} className="inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> {e.nome}</button>
              ))}
              <button type="button" onClick={() => set('elaboradores', [...p.elaboradores, { nome: '', detalhe: '' }])} className="inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> Outro</button>
            </div>
          </div>
        </Secao>

        {/* 3. Escopo, fotos & textos */}
        <Secao n={3} titulo="Escopo, fotos & textos" sub={`${p.fotos.length} foto(s) · ${p.secoes_livres.filter(s => s.texto.trim()).length} seção(ões) livre(s)`} aberta={abertas[3]} alternar={() => alternar(3)}>
          <GaleriaFotos fotos={p.fotos} onChange={f => set('fotos', f)} />

          <div className="pt-3 border-t border-[#F1F5F9]">
            <EditorSecoesLivres secoes={p.secoes_livres} onChange={v => set('secoes_livres', v)} />
          </div>

          <div className="pt-3 border-t border-[#F1F5F9]">
            {contrato ? (
              <div className="space-y-3">
                <span className="block text-sm font-semibold text-[#0F172A]">Parque de equipamentos coberto</span>
                <div className="space-y-2">
                  {p.parque_equipamentos.map((it, i) => (
                    <div key={i} className="grid grid-cols-2 md:grid-cols-[2fr_80px_1.5fr_1fr_auto] gap-2 items-start p-2 md:p-0 rounded-lg bg-[#F8FAFC] md:bg-transparent">
                      <input className="field col-span-2 md:col-span-1" value={it.classe} onChange={e => setParque(i, 'classe', e.target.value)} placeholder="Classe / equipamento" aria-label="Classe" />
                      <input className="field tabular-nums" value={it.quantidade} onChange={e => setParque(i, 'quantidade', e.target.value)} placeholder="Qtd." aria-label="Quantidade" />
                      <input className="field" value={it.detalhe} onChange={e => setParque(i, 'detalhe', e.target.value)} placeholder="Capacidade / detalhe" aria-label="Detalhe" />
                      <input className="field" value={it.periodicidade} onChange={e => setParque(i, 'periodicidade', e.target.value)} placeholder="Periodicidade" aria-label="Periodicidade" />
                      <button type="button" aria-label="Remover linha" onClick={() => set('parque_equipamentos', p.parque_equipamentos.filter((_, k) => k !== i))} className="p-2.5 text-[#94A3B8] hover:text-red-600 justify-self-end"><X size={16} /></button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => set('parque_equipamentos', [...p.parque_equipamentos, { classe: '', quantidade: '', detalhe: '', periodicidade: 'Mensal' }])} className="inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> Adicionar classe</button>
                <Campo rotulo="Atendimento corretivo / emergencial (SLA)"><input className="field" value={p.sla_emergencial} onChange={e => set('sla_emergencial', e.target.value)} /></Campo>
              </div>
            ) : (
              <div className="space-y-3">
                <span className="block text-sm font-semibold text-[#0F172A]">Levantamento técnico <span className="font-normal text-[#64748B]">(opcional — só sai o que for preenchido)</span></span>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Campo rotulo="Equipamento existente"><input className="field" value={p.equipamento_existente_titulo} onChange={e => set('equipamento_existente_titulo', e.target.value)} placeholder="Condensadora hi-wall Electrolux 18.000 BTU/h" /></Campo>
                  <Campo rotulo="Diagnóstico técnico"><textarea className="field resize-y" rows={2} value={p.diagnostico_tecnico} onChange={e => set('diagnostico_tecnico', e.target.value)} placeholder="Condição encontrada ou motivo da substituição/instalação." /></Campo>
                </div>
                <Campo rotulo="Especificação do equipamento / material proposto" dica='Uma característica por linha. "Modelo / Capacidade: ..." sai com o título em negrito.'>
                  <textarea className="field resize-y font-mono text-sm" rows={4} value={p.especificacao_proposta} onChange={e => set('especificacao_proposta', e.target.value)}
                    placeholder={'Modelo / Capacidade: Fancoil Trane 10 TR\nTensão / Frequência: 220/380 V · 60 Hz'} />
                </Campo>
                <Chave ativo={p.tem_datasheet_anexo} onChange={v => set('tem_datasheet_anexo', v)} rotulo="Datasheet do fabricante em anexo" dica="Acrescenta a observação no documento. O PDF pode ficar guardado aqui para enviar junto." />
                {p.tem_datasheet_anexo && <UploadFoto rotulo="Datasheet (PDF, opcional)" campo="datasheet" pdf path={p.datasheet_url} onChange={v => set('datasheet_url', v)} />}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#F1F5F9]">
            <Chave ativo={p.incluir_quem_somos} onChange={v => set('incluir_quem_somos', v)} rotulo='Incluir "Quem Somos"' dica="Apresentação da MARV — útil para cliente novo." />
            <Chave ativo={p.incluir_consideracoes} onChange={v => set('incluir_consideracoes', v)} rotulo="Incluir considerações preliminares" />
          </div>
          {p.incluir_consideracoes && <EditorLista titulo="Considerações preliminares" numerada itens={p.consideracoes_preliminares} onChange={v => set('consideracoes_preliminares', v)} padrao={pd.consideracoes_preliminares} />}
          <EditorLista titulo={contrato ? 'Escopo técnico incluso (PMOC)' : 'Serviços e materiais inclusos'} itens={p.escopo_incluso} onChange={v => set('escopo_incluso', v)} padrao={pd.escopo_incluso} />
          <EditorLista titulo="Fora de escopo (exclusões)" itens={p.fora_de_escopo} onChange={v => set('fora_de_escopo', v)} padrao={pd.fora_de_escopo} />
        </Secao>

        {/* 4. Preços & condições */}
        <Secao n={4} titulo="Planilha de preços & condições" sub={`Total ${moeda(total)}${mensal ? ' / mês' : ''}`} aberta={abertas[4]} alternar={() => alternar(4)}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-[#0F172A]">Cobrança</span>
            {(['unico', 'mensal'] as const).map(r => (
              <button key={r} type="button" onClick={() => set('recorrencia_preco', r)} aria-pressed={p.recorrencia_preco === r}
                className={`px-3 py-1.5 rounded-lg text-sm border ${p.recorrencia_preco === r ? 'border-[#0A1A2F] bg-[#0A1A2F] text-white' : 'border-[#E2E8F0] text-[#374151]'}`}>
                {r === 'unico' ? 'Valor único' : 'Mensal'}
              </button>
            ))}
          </div>
          <PlanilhaPrecos itens={p.itens_preco} onChange={v => set('itens_preco', v)} unidadePadrao={contrato ? 'mês' : 'un'} />
          <div className="rounded-lg bg-[#0A1A2F] text-white px-4 py-3 border-t-2 border-[#3C8DDB]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider">{mensal ? 'Investimento mensal total' : 'Investimento total'} · impostos inclusos</span>
              <span className="text-lg font-bold tabular-nums">{moeda(total)}{mensal ? ' / mês' : ''}</span>
            </div>
            {total > 0 && <p className="text-xs text-[#D5DAE0] mt-1">({valorPorExtenso(total)}{mensal ? ' por mês' : ''})</p>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#F1F5F9]">
            <Campo rotulo={contrato ? 'Faturamento & pagamento' : 'Condições de pagamento'} className="md:col-span-2">
              <textarea className="field resize-y" rows={2} value={p.condicao_pagamento} onChange={e => set('condicao_pagamento', e.target.value)} />
            </Campo>
            {contrato ? (
              <Campo rotulo="Vigência, reajuste & rescisão" className="md:col-span-2"><textarea className="field resize-y" rows={2} value={p.vigencia_contrato} onChange={e => set('vigencia_contrato', e.target.value)} /></Campo>
            ) : (
              <>
                <Campo rotulo="Prazo de entrega (material)" dica="Vazio = não sai no documento."><input className="field" value={p.prazo_entrega_material} onChange={e => set('prazo_entrega_material', e.target.value)} /></Campo>
                <Campo rotulo="Prazo / tempo de execução (serviço)" dica="Vazio = não sai no documento."><input className="field" value={p.tempo_execucao_servico} onChange={e => set('tempo_execucao_servico', e.target.value)} /></Campo>
              </>
            )}
            <div className="grid grid-cols-[110px_1fr] gap-2">
              <Campo rotulo="Validade (dias)"><input className="field tabular-nums" type="number" min={1} value={p.validade_dias ?? ''} onChange={e => set('validade_dias', e.target.value === '' ? null : Math.max(1, parseInt(e.target.value) || 1))} disabled={!!p.validade_texto.trim()} /></Campo>
              <Campo rotulo="…ou validade em texto"><input className="field" value={p.validade_texto} onChange={e => set('validade_texto', e.target.value)} placeholder="Pelo período deste contrato" /></Campo>
            </div>
            <Campo rotulo="Horário de execução" dica="Vazio = não sai no documento."><input className="field" value={p.horario_execucao} onChange={e => set('horario_execucao', e.target.value)} /></Campo>
            <Campo rotulo="Garantia" className="md:col-span-2"><textarea className="field resize-y" rows={2} value={p.garantia} onChange={e => set('garantia', e.target.value)} /></Campo>
            <Campo rotulo="Declaração (opcional)" className="md:col-span-2" dica="Sai como seção antes do aceite. {cliente} é trocado pelo nome do cliente.">
              <textarea className="field resize-y" rows={2} value={p.declaracao} onChange={e => set('declaracao', e.target.value)} placeholder="Proposta sujeita aos termos e condições do contrato celebrado entre a {cliente} e a MARV Manutenção e Serviços Ltda." />
            </Campo>
          </div>
        </Secao>

        {/* 5. Interno */}
        <Secao n={5} titulo="Observações internas" sub="Nunca saem no PDF, Word ou PowerPoint" aberta={abertas[5]} alternar={() => alternar(5)}>
          <textarea className="field resize-y" rows={4} value={p.observacoes_internas} onChange={e => set('observacoes_internas', e.target.value)} placeholder="Margem, negociação, histórico com o cliente…" />
          {p.id && (
            <button type="button" onClick={excluir} disabled={!!ocupado} className="inline-flex items-center gap-1.5 text-sm font-medium text-red-600 hover:underline"><Trash2 size={14} /> Excluir esta revisão</button>
          )}
        </Secao>

        {erro && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{erro}</p>}
      </div>

      {/* Barra de ações fixa */}
      <div className="fixed z-30 left-0 right-0 md:left-[220px] bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-0 bg-white/95 backdrop-blur border-t border-[#E2E8F0]">
        <div className="px-4 md:px-8 py-3 flex flex-wrap items-center gap-2 max-w-5xl">
          <button type="button" onClick={salvar} disabled={!!ocupado} className="btn-primary !bg-[#0A1A2F] hover:!bg-[#11243E]">
            {ocupado === 'salvar' ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Salvar proposta
          </button>
          <span className="hidden sm:block w-px h-7 bg-[#E2E8F0] mx-1" />
          {([['pdf', 'PDF', FileDown], ['docx', 'Word (.docx)', FileSpreadsheet], ['pptx', 'PowerPoint (.pptx)', Presentation]] as const).map(([f, rot, Icone]) => (
            <button key={f} type="button" onClick={() => exportar(f)} disabled={!!ocupado} className="btn-secondary">
              {ocupado === f ? <Loader2 size={16} className="animate-spin" /> : <Icone size={16} />} <span className="hidden sm:inline">Exportar</span> {rot}
            </button>
          ))}
          {aviso && <span role="status" className="text-sm text-emerald-700 ml-auto">{aviso}</span>}
        </div>
      </div>
    </div>
  )
}
