'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowDown, ArrowLeft, ArrowUp, ChevronDown, Copy, FileDown, FileSpreadsheet, FileText, GitBranch, ImagePlus,
  Loader2, Plus, Presentation, RotateCcw, Save, Trash2, X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { prepararImagem } from '@/lib/utils/imagem'
import {
  ELABORADORES_PADRAO, PADROES, STATUS_LABEL, TIPO_LABEL, calcularTotal, moeda, revisaoLabel, subtotal, trocarTipo,
  type Elaborador, type ItemParque, type ItemPreco, type Proposta, type StatusProposta, type TipoProposta,
} from '@/lib/propostas/modelo'
import { criarRevisao, duplicarProposta, enviarAnexo, excluirProposta, salvarProposta, urlAssinada } from '@/lib/propostas/acoes'
import { exportarProposta, type Formato } from '@/lib/propostas/exportar'

type ClienteOpcao = { id: string; nome: string; email: string | null; telefone: string | null; cargo: string | null; empresa: { razao_social: string; apelido: string | null; endereco: string | null; cidade: string | null; estado: string | null; cep: string | null } | null }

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

// ─── Formulário ────────────────────────────────────────────────────────────

export default function FormProposta({ inicial }: { inicial: Proposta }) {
  const router = useRouter()
  const [p, setP] = useState<Proposta>(inicial)
  const [salvo, setSalvo] = useState(() => JSON.stringify(inicial))
  const [abertas, setAbertas] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: false, 4: false, 5: false })
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [clientes, setClientes] = useState<ClienteOpcao[]>([])

  const contrato = p.tipo === 'contrato_manutencao'
  const total = useMemo(() => calcularTotal(p.itens_preco), [p.itens_preco])
  const sujo = JSON.stringify(p) !== salvo
  const set = <K extends keyof Proposta>(k: K, v: Proposta[K]) => setP(atual => ({ ...atual, [k]: v }))
  const alternar = (n: number) => setAbertas(a => ({ ...a, [n]: !a[n] }))

  useEffect(() => {
    createClient().from('clientes').select('id,nome,email,telefone,cargo,empresa:empresas(razao_social,apelido,endereco,cidade,estado,cep)').order('nome')
      .then(({ data }) => setClientes((data ?? []) as unknown as ClienteOpcao[]))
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

  function escolherCliente(id: string) {
    const c = clientes.find(x => x.id === id)
    if (!c) { set('cliente_id', null); return }
    const emp = c.empresa
    const endereco = emp ? [emp.endereco, [emp.cep && `CEP ${emp.cep}`, emp.cidade && `${emp.cidade}${emp.estado ? ` — ${emp.estado}` : ''}`].filter(Boolean).join(' · ')].filter(Boolean).join(' — ') : ''
    setP(a => ({
      ...a,
      cliente_id: c.id,
      cliente_nome: emp?.razao_social || emp?.apelido || a.cliente_nome,
      cliente_contato_nome: c.nome || a.cliente_contato_nome,
      cliente_contato_cargo: c.cargo || a.cliente_contato_cargo,
      cliente_email: c.email || a.cliente_email,
      cliente_telefone: c.telefone || a.cliente_telefone,
      endereco_local: a.endereco_local || endereco,
    }))
  }

  async function salvar(): Promise<Proposta | null> {
    setErro(null)
    if (!p.numero.trim()) { setErro('Informe o número da proposta.'); setAbertas(a => ({ ...a, 1: true })); return null }
    if (!p.cliente_nome.trim()) { setErro('Informe o cliente (razão social ou nome do edifício).'); setAbertas(a => ({ ...a, 2: true })); return null }
    setOcupado('salvar')
    try {
      const r = await salvarProposta(p)
      setP(r)
      setSalvo(JSON.stringify(r))
      if (!inicial.id) router.replace(`/propostas/${r.id}`)
      setAviso('Proposta salva.')
      return r
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Não foi possível salvar'))
      return null
    } finally {
      setOcupado(null)
    }
  }

  async function exportar(formato: Formato) {
    let id = p.id
    if (!id || sujo) {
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
      router.push(`/propostas/${novoId}`)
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

  const setItem = (i: number, campo: keyof ItemPreco, v: string | number) =>
    set('itens_preco', p.itens_preco.map((it, k) => (k === i ? { ...it, [campo]: v } : it)))
  const moverItem = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= p.itens_preco.length) return
    const n = [...p.itens_preco];[n[i], n[j]] = [n[j], n[i]]
    set('itens_preco', n)
  }
  const setParque = (i: number, campo: keyof ItemParque, v: string) =>
    set('parque_equipamentos', p.parque_equipamentos.map((it, k) => (k === i ? { ...it, [campo]: v } : it)))
  const setElab = (i: number, campo: keyof Elaborador, v: string) =>
    set('elaboradores', p.elaboradores.map((e, k) => (k === i ? { ...e, [campo]: v } : e)))

  const pd = PADROES[p.tipo]
  const elabFaltando = ELABORADORES_PADRAO.filter(e => !p.elaboradores.some(x => x.nome === e.nome))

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
        {/* 1. Tipo & identificação */}
        <Secao n={1} titulo="Tipo & identificação" sub={`${TIPO_LABEL[p.tipo]} · ${STATUS_LABEL[p.status]}`} aberta={abertas[1]} alternar={() => alternar(1)}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de proposta">
            {(['servico_obra', 'contrato_manutencao'] as TipoProposta[]).map(t => (
              <button key={t} type="button" role="radio" aria-checked={p.tipo === t} onClick={() => setP(a => trocarTipo(a, t))}
                className={`px-4 py-3 rounded-lg border-2 text-left transition-colors ${p.tipo === t ? 'border-[#0A1A2F] bg-[#F3F4F6]' : 'border-[#E2E8F0] hover:border-[#CBD5E1]'}`}>
                <span className="block text-sm font-semibold text-[#0F172A]">{TIPO_LABEL[t]}</span>
                <span className="block text-xs text-[#64748B]">{t === 'servico_obra' ? 'Fornecimento, peça, instalação ou obra pontual' : 'Manutenção preventiva PMOC, operação CAG, valor mensal'}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#94A3B8] -mt-2">Ao trocar o tipo, cláusulas e condições ainda no padrão são trocadas pelas do novo tipo; o que você já editou continua.</p>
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
          <Campo rotulo="Assunto (título da proposta)"><input className="field" value={p.assunto} onChange={e => set('assunto', e.target.value)} placeholder={pd.assunto} /></Campo>
          <Campo rotulo="Texto de abertura" dica='Vem depois de "Prezados Senhores,".'>
            <textarea className="field resize-y" rows={3} value={p.texto_abertura} onChange={e => set('texto_abertura', e.target.value)} />
          </Campo>
          <Chave ativo={p.incluir_capa_contracapa} onChange={v => set('incluir_capa_contracapa', v)} rotulo="Incluir capa e contracapa azul-marinho" dica="Padrão: ligado em contrato de manutenção, desligado em serviço/obra." />
        </Secao>

        {/* 2. Cliente, localidade & fotos */}
        <Secao n={2} titulo="Cliente, localidade & fotos" sub={p.cliente_nome || 'Destinatário, local da prestação e elaboração'} aberta={abertas[2]} alternar={() => alternar(2)}>
          {clientes.length > 0 && (
            <Campo rotulo="Puxar de um cliente cadastrado (opcional)">
              <select className="field" value={p.cliente_id ?? ''} onChange={e => escolherCliente(e.target.value)}>
                <option value="">— Preencher manualmente —</option>
                {clientes.map(c => <option key={c.id} value={c.id}>{c.nome}{c.empresa ? ` · ${c.empresa.apelido || c.empresa.razao_social}` : ''}</option>)}
              </select>
            </Campo>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Campo rotulo="Cliente (razão social / edifício) *" className="md:col-span-2"><input className="field" value={p.cliente_nome} onChange={e => set('cliente_nome', e.target.value)} /></Campo>
            <Campo rotulo="Contato (gestor / solicitante)"><input className="field" value={p.cliente_contato_nome} onChange={e => set('cliente_contato_nome', e.target.value)} /></Campo>
            <Campo rotulo="Cargo / área"><input className="field" value={p.cliente_contato_cargo} onChange={e => set('cliente_contato_cargo', e.target.value)} placeholder="Facilities / Infraestrutura" /></Campo>
            <Campo rotulo="Telefone"><input className="field" type="tel" value={p.cliente_telefone} onChange={e => set('cliente_telefone', e.target.value)} /></Campo>
            <Campo rotulo="Celular"><input className="field" type="tel" value={p.cliente_celular} onChange={e => set('cliente_celular', e.target.value)} /></Campo>
            <Campo rotulo="E-mail" className="md:col-span-2"><input className="field" type="email" value={p.cliente_email} onChange={e => set('cliente_email', e.target.value)} /></Campo>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#F1F5F9]">
            <Campo rotulo="Unidade / edifício / pavimento"><input className="field" value={p.unidade_nome} onChange={e => set('unidade_nome', e.target.value)} /></Campo>
            <Campo rotulo={contrato ? 'Escopo / áreas atendidas' : 'Setor / equipamento alvo'}><input className="field" value={p.setor_alvo} onChange={e => set('setor_alvo', e.target.value)} placeholder={contrato ? 'CAG, VRF e splits dos pavimentos' : 'Casa de máquinas · Self Carrier · TAG'} /></Campo>
            <Campo rotulo="Endereço completo" className="md:col-span-2"><input className="field" value={p.endereco_local} onChange={e => set('endereco_local', e.target.value)} placeholder="Rua / Av., nº — Bairro · CEP · Cidade — RJ" /></Campo>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <UploadFoto rotulo="Foto da unidade / local" campo="local" path={p.foto_local_url} onChange={v => set('foto_local_url', v)} />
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

        {/* 3. Escopo técnico */}
        <Secao n={3} titulo="Escopo técnico" sub={contrato ? 'Parque de equipamentos, escopo PMOC e exclusões' : 'Equipamento, diagnóstico, especificação e exclusões'} aberta={abertas[3]} alternar={() => alternar(3)}>
          {contrato ? (
            <div>
              <span className="block text-sm font-semibold text-[#0F172A] mb-2">Parque de equipamentos coberto</span>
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
              <button type="button" onClick={() => set('parque_equipamentos', [...p.parque_equipamentos, { classe: '', quantidade: '', detalhe: '', periodicidade: 'Mensal' }])} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> Adicionar classe</button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4">
                <UploadFoto rotulo="Foto do equipamento / plaqueta" campo="equipamento" path={p.foto_equipamento_url} onChange={v => set('foto_equipamento_url', v)} />
                <div className="space-y-3">
                  <Campo rotulo="Equipamento existente"><input className="field" value={p.equipamento_existente_titulo} onChange={e => set('equipamento_existente_titulo', e.target.value)} placeholder="Motor elétrico WEG — Self Carrier · TAG XX-01" /></Campo>
                  <Campo rotulo="Diagnóstico técnico"><textarea className="field resize-y" rows={3} value={p.diagnostico_tecnico} onChange={e => set('diagnostico_tecnico', e.target.value)} placeholder="Condição encontrada ou motivo técnico da substituição/instalação." /></Campo>
                </div>
              </div>
              <Campo rotulo="Especificação do equipamento / material proposto" dica='Uma característica por linha. "Modelo / Capacidade: ..." sai com o título em negrito.'>
                <textarea className="field resize-y font-mono text-sm" rows={5} value={p.especificacao_proposta} onChange={e => set('especificacao_proposta', e.target.value)}
                  placeholder={'Modelo / Capacidade: Motor WEG W22 IE3 · 4 CV · 4 polos\nTensão / Frequência: 220/380 V · 60 Hz · IP55'} />
              </Campo>
              <Chave ativo={p.tem_datasheet_anexo} onChange={v => set('tem_datasheet_anexo', v)} rotulo="Datasheet do fabricante em anexo" dica="Acrescenta a observação no documento. O PDF pode ficar guardado aqui para enviar junto." />
              {p.tem_datasheet_anexo && <UploadFoto rotulo="Datasheet (PDF, opcional)" campo="datasheet" pdf path={p.datasheet_url} onChange={v => set('datasheet_url', v)} />}
            </div>
          )}
          {contrato && (
            <Campo rotulo="Atendimento corretivo / emergencial (SLA)"><input className="field" value={p.sla_emergencial} onChange={e => set('sla_emergencial', e.target.value)} /></Campo>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#F1F5F9]">
            <Chave ativo={p.incluir_quem_somos} onChange={v => set('incluir_quem_somos', v)} rotulo='Incluir "Quem Somos"' />
            <Chave ativo={p.incluir_consideracoes} onChange={v => set('incluir_consideracoes', v)} rotulo="Incluir considerações preliminares" />
          </div>
          {p.incluir_consideracoes && <EditorLista titulo="Considerações preliminares" numerada itens={p.consideracoes_preliminares} onChange={v => set('consideracoes_preliminares', v)} padrao={pd.consideracoes_preliminares} />}
          <EditorLista titulo={contrato ? 'Escopo técnico incluso (PMOC)' : 'Serviços e materiais inclusos'} itens={p.escopo_incluso} onChange={v => set('escopo_incluso', v)} padrao={pd.escopo_incluso} />
          <EditorLista titulo="Fora de escopo (exclusões)" itens={p.fora_de_escopo} onChange={v => set('fora_de_escopo', v)} padrao={pd.fora_de_escopo} />
        </Secao>

        {/* 4. Preços & condições */}
        <Secao n={4} titulo="Planilha de preços & condições" sub={`Total ${moeda(total)}${p.recorrencia_preco === 'mensal' ? ' / mês' : ''}`} aberta={abertas[4]} alternar={() => alternar(4)}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-[#0F172A]">Cobrança</span>
            {(['unico', 'mensal'] as const).map(r => (
              <button key={r} type="button" onClick={() => set('recorrencia_preco', r)} aria-pressed={p.recorrencia_preco === r}
                className={`px-3 py-1.5 rounded-lg text-sm border ${p.recorrencia_preco === r ? 'border-[#0A1A2F] bg-[#0A1A2F] text-white' : 'border-[#E2E8F0] text-[#374151]'}`}>
                {r === 'unico' ? 'Valor único' : 'Mensal'}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <div className="hidden md:grid grid-cols-[56px_1fr_64px_80px_120px_120px_64px] gap-2 text-[11px] font-semibold uppercase tracking-wide text-[#64748B] px-1">
              <span>Item</span><span>Descrição</span><span>Un.</span><span>Qtd.</span><span>Unitário (R$)</span><span className="text-right">Subtotal</span><span />
            </div>
            {p.itens_preco.map((it, i) => (
              <div key={i} className="grid grid-cols-4 md:grid-cols-[56px_1fr_64px_80px_120px_120px_64px] gap-2 items-start p-2 md:p-0 rounded-lg bg-[#F8FAFC] md:bg-transparent">
                <input className="field tabular-nums" value={it.item} onChange={e => setItem(i, 'item', e.target.value)} aria-label="Item" />
                <textarea className="field col-span-3 md:col-span-1 resize-y min-h-[44px]" rows={1} value={it.descricao} onChange={e => setItem(i, 'descricao', e.target.value)} placeholder="Descrição do fornecimento / serviço" aria-label="Descrição" />
                <input className="field" value={it.unidade} onChange={e => setItem(i, 'unidade', e.target.value)} placeholder="un" aria-label="Unidade" />
                <input className="field tabular-nums" type="number" inputMode="decimal" min={0} step="any" value={it.quantidade} onChange={e => setItem(i, 'quantidade', numero(e.target.value))} aria-label="Quantidade" />
                <input className="field tabular-nums col-span-2 md:col-span-1" type="number" inputMode="decimal" min={0} step="0.01" value={it.valor_unitario} onChange={e => setItem(i, 'valor_unitario', numero(e.target.value))} aria-label="Valor unitário" />
                <span className="col-span-3 md:col-span-1 self-center text-right text-sm font-semibold tabular-nums text-[#0F172A]">{moeda(subtotal(it))}</span>
                <div className="flex justify-end">
                  <button type="button" aria-label="Subir item" onClick={() => moverItem(i, -1)} disabled={i === 0} className="p-1.5 text-[#64748B] disabled:opacity-30"><ArrowUp size={14} /></button>
                  <button type="button" aria-label="Descer item" onClick={() => moverItem(i, 1)} disabled={i === p.itens_preco.length - 1} className="p-1.5 text-[#64748B] disabled:opacity-30"><ArrowDown size={14} /></button>
                  <button type="button" aria-label="Remover item" onClick={() => set('itens_preco', p.itens_preco.filter((_, k) => k !== i))} className="p-1.5 text-[#94A3B8] hover:text-red-600"><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
            <button type="button" onClick={() => set('itens_preco', [...p.itens_preco, { item: String(p.itens_preco.length + 1).padStart(2, '0'), descricao: '', unidade: contrato ? 'mês' : 'un', quantidade: 1, valor_unitario: 0 }])}
              className="inline-flex items-center gap-1 text-sm font-medium text-[#2C5A8A] hover:underline"><Plus size={14} /> Adicionar item</button>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-[#0A1A2F] text-white px-4 py-3 border-t-2 border-[#3C8DDB]">
            <span className="text-xs font-semibold uppercase tracking-wider">{p.recorrencia_preco === 'mensal' ? 'Investimento mensal total' : 'Investimento total'} · impostos inclusos</span>
            <span className="text-lg font-bold tabular-nums">{moeda(total)}{p.recorrencia_preco === 'mensal' ? ' / mês' : ''}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#F1F5F9]">
            <Campo rotulo={contrato ? 'Faturamento & pagamento' : 'Condições de pagamento'} className="md:col-span-2">
              <textarea className="field resize-y" rows={2} value={p.condicao_pagamento} onChange={e => set('condicao_pagamento', e.target.value)} />
            </Campo>
            {contrato ? (
              <Campo rotulo="Vigência, reajuste & rescisão" className="md:col-span-2"><textarea className="field resize-y" rows={2} value={p.vigencia_contrato} onChange={e => set('vigencia_contrato', e.target.value)} /></Campo>
            ) : (
              <>
                <Campo rotulo="Prazo de entrega (material)"><input className="field" value={p.prazo_entrega_material} onChange={e => set('prazo_entrega_material', e.target.value)} /></Campo>
                <Campo rotulo="Tempo de execução (serviço)"><input className="field" value={p.tempo_execucao_servico} onChange={e => set('tempo_execucao_servico', e.target.value)} /></Campo>
              </>
            )}
            <Campo rotulo="Validade da proposta (dias corridos)"><input className="field tabular-nums" type="number" min={1} value={p.validade_dias ?? ''} onChange={e => set('validade_dias', e.target.value === '' ? null : Math.max(1, parseInt(e.target.value) || 1))} /></Campo>
            <Campo rotulo="Horário de execução"><input className="field" value={p.horario_execucao} onChange={e => set('horario_execucao', e.target.value)} /></Campo>
            <Campo rotulo="Garantia" className="md:col-span-2"><textarea className="field resize-y" rows={2} value={p.garantia} onChange={e => set('garantia', e.target.value)} /></Campo>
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
