'use client'

// Campo padrão para guardar a via assinada de termos e contratos:
// "Anexar arquivo" (PDF ou imagem já escaneados) ou "Escanear" (câmera → PDF).

import { useCallback, useEffect, useRef, useState } from 'react'
import { Paperclip, ScanLine, Loader2, FileText, Image as ImageIcon, Trash2, Eye, X, FileCheck2 } from 'lucide-react'
import ScannerDocumentoModal from '@/components/ScannerDocumentoModal'
import { mensagemErro } from '@/lib/erros'
import {
  ACEITA_DOC_ASSINADO, BUCKET_ASSINADOS, abrirArquivoPrivado, enviarDocAssinado, listarDocsAssinados, removerDocAssinado,
  type DocAssinado, type OrigemDocAssinado,
} from '@/lib/documentosAssinados'

// Só os dois botões. Quem usa decide o que fazer com o arquivo.
export function BotoesAnexarEscanear({ onArquivos, multiplo = false, disabled, enviando, tituloScanner, tamanho = 'normal', aceita = ACEITA_DOC_ASSINADO }: {
  onArquivos: (arquivos: File[]) => void | Promise<void>
  multiplo?: boolean
  disabled?: boolean
  enviando?: boolean
  tituloScanner?: string
  tamanho?: 'normal' | 'pequeno'
  aceita?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [scanner, setScanner] = useState(false)
  const cls = tamanho === 'pequeno'
    ? 'inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors disabled:opacity-50'
    : 'flex-1 inline-flex items-center justify-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border transition-colors disabled:opacity-50'
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => inputRef.current?.click()} disabled={disabled || enviando}
          className={`${cls} border-[#E2E8F0] text-[#374151] hover:border-[#4F7CFF] hover:text-[#4F7CFF]`}>
          {enviando ? <Loader2 size={14} className="animate-spin" /> : <Paperclip size={14} />} {enviando ? 'Enviando...' : 'Anexar arquivo'}
        </button>
        <button type="button" onClick={() => setScanner(true)} disabled={disabled || enviando}
          className={`${cls} border-[#C7D2FE] text-[#4F7CFF] bg-[#EEF2FF] hover:bg-[#E0E7FF]`}>
          <ScanLine size={14} /> Escanear
        </button>
      </div>
      <input ref={inputRef} type="file" accept={aceita} multiple={multiplo} className="hidden"
        onChange={e => { const fs = Array.from(e.target.files ?? []); e.target.value = ''; if (fs.length) onArquivos(fs) }} />
      {scanner && (
        <ScannerDocumentoModal titulo={tituloScanner} onClose={() => setScanner(false)} onConcluir={f => onArquivos([f])} />
      )}
    </>
  )
}

function ehImagem(d: { tipo?: string | null; nome?: string | null; path: string }) {
  return (d.tipo ?? '').startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(d.nome ?? d.path)
}

// Lista das vias assinadas de um termo/contrato + botões para incluir mais.
export function DocumentosAssinados({ origem, refId, titulo = 'Documento assinado', descricao, onChange }: {
  origem: OrigemDocAssinado
  refId: string
  titulo?: string
  descricao?: string
  onChange?: (qtd: number) => void
}) {
  const [docs, setDocs] = useState<DocAssinado[]>([])
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const carregar = useCallback(async () => {
    const { data, error } = await listarDocsAssinados(origem, refId)
    if (error) setErro(/relation|does not exist|schema cache/i.test(error.message)
      ? 'Falta rodar a migração 2026_12_16_documentos_assinados.sql no Supabase.'
      : mensagemErro(error, 'Falha ao carregar os documentos'))
    setDocs((data ?? []) as DocAssinado[])
    setCarregando(false)
  }, [origem, refId])

  useEffect(() => { carregar() }, [carregar])

  async function enviar(arquivos: File[]) {
    setEnviando(true)
    setErro('')
    const novos: DocAssinado[] = []
    for (const f of arquivos) {
      try { novos.push(await enviarDocAssinado(origem, refId, f)) }
      catch (e) { setErro(mensagemErro(e as Error, `Falha ao enviar "${f.name}"`)) }
    }
    setEnviando(false)
    if (novos.length) {
      setDocs(prev => {
        const lista = [...prev, ...novos]
        onChangeRef.current?.(lista.length)
        return lista
      })
    }
  }

  async function excluir(doc: DocAssinado) {
    if (!confirm(`Excluir "${doc.nome ?? 'arquivo'}"? Não dá para desfazer.`)) return
    try {
      await removerDocAssinado(doc)
      setDocs(prev => {
        const lista = prev.filter(d => d.id !== doc.id)
        onChangeRef.current?.(lista.length)
        return lista
      })
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Falha ao excluir'))
    }
  }

  async function abrir(doc: DocAssinado) {
    if (!(await abrirArquivoPrivado(BUCKET_ASSINADOS, doc.path))) setErro('Não foi possível abrir o arquivo.')
  }

  return (
    <div className="rounded-xl border border-[#E2E8F0] p-3 space-y-2.5">
      <div className="flex items-center gap-2">
        <FileCheck2 size={15} className={docs.length ? 'text-emerald-600' : 'text-[#94A3B8]'} />
        <p className="text-sm font-medium text-[#0F172A]">{titulo}</p>
        {docs.length > 0 && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Anexado</span>}
      </div>
      {descricao && <p className="text-xs text-[#64748B] -mt-1">{descricao}</p>}

      {carregando ? (
        <p className="text-xs text-[#94A3B8] flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Carregando...</p>
      ) : docs.length === 0 ? (
        <p className="text-xs text-[#94A3B8]">Nenhuma via assinada anexada ainda.</p>
      ) : (
        <ul className="space-y-1.5">
          {docs.map(d => (
            <li key={d.id} className="flex items-center gap-2 text-sm bg-[#F8FAFC] rounded-lg px-2.5 py-1.5">
              {ehImagem(d) ? <ImageIcon size={14} className="text-[#64748B] shrink-0" /> : <FileText size={14} className="text-red-500 shrink-0" />}
              <button type="button" onClick={() => abrir(d)} className="flex-1 min-w-0 text-left truncate text-[#374151] hover:text-[#4F7CFF]" title="Abrir">
                {d.nome ?? 'arquivo'}
              </button>
              <span className="text-[11px] text-[#94A3B8] whitespace-nowrap">{new Date(d.created_at).toLocaleDateString('pt-BR')}</span>
              <button type="button" onClick={() => abrir(d)} title="Abrir" aria-label="Abrir" className="p-1 text-[#94A3B8] hover:text-[#4F7CFF]"><Eye size={14} /></button>
              <button type="button" onClick={() => excluir(d)} title="Excluir" aria-label="Excluir" className="p-1 text-[#94A3B8] hover:text-red-500"><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}

      <BotoesAnexarEscanear onArquivos={enviar} multiplo enviando={enviando} tituloScanner={`Escanear — ${titulo}`} />
      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  )
}

// O mesmo campo dentro de um modal, para abrir a partir de listas
export function ModalDocumentosAssinados({ origem, refId, titulo, subtitulo, onClose, onChange }: {
  origem: OrigemDocAssinado
  refId: string
  titulo: string
  subtitulo?: string
  onClose: () => void
  onChange?: (qtd: number) => void
}) {
  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-[440px]" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between px-5 py-4 border-b border-[#E2E8F0]">
          <div>
            <h3 className="font-syne font-semibold text-[#0F172A]">{titulo}</h3>
            {subtitulo && <p className="text-xs text-[#64748B] mt-0.5">{subtitulo}</p>}
          </div>
          <button onClick={onClose} aria-label="Fechar" className="p-2 -m-2 rounded-lg hover:bg-[#F1F5F9]"><X size={16} className="text-[#64748B]" /></button>
        </div>
        <div className="p-5">
          <DocumentosAssinados origem={origem} refId={refId} titulo="Via assinada" onChange={onChange} />
        </div>
      </div>
    </div>
  )
}
