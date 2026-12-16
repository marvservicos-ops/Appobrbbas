'use client'

// Pasta de documentos emitidos do funcionário (políticas, termos, comunicados),
// com a via assinada de cada um: anexar arquivo ou escanear.

import { useEffect, useState } from 'react'
import { FileText, Loader2, Printer, Eye, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { formatarData } from '@/lib/datas'
import { statusInicial } from '@/lib/documentosFuncionario'
import { abrirArquivoPrivado, subirArquivoAssinado } from '@/lib/documentosAssinados'
import { BotoesAnexarEscanear } from '@/components/DocumentoAssinado'

const BUCKET_DOCS = 'funcionarios-docs'

interface Emitido {
  id: string
  emissao_id: string
  status: 'pendente' | 'assinado' | 'entregue'
  arquivo_assinado_path: string | null
  assinado_em: string | null
  created_at: string
  modelo: { nome: string; versao: string; exige_assinatura: boolean; coletivo: boolean } | null
  emissao: { data_emissao: string } | null
}

const STATUS: Record<Emitido['status'], { texto: string; cls: string }> = {
  pendente: { texto: 'Aguardando assinatura', cls: 'bg-amber-50 text-amber-700' },
  assinado: { texto: 'Assinado', cls: 'bg-emerald-50 text-emerald-700' },
  entregue: { texto: 'Entregue', cls: 'bg-[#F1F5F9] text-[#64748B]' },
}

export default function DocumentosEmitidos({ funcionarioId }: { funcionarioId: string }) {
  const [docs, setDocs] = useState<Emitido[]>([])
  const [loading, setLoading] = useState(true)
  const [enviando, setEnviando] = useState<string | null>(null)
  const [erro, setErro] = useState('')

  async function load() {
    const { data, error } = await createClient().from('doc_emitidos')
      .select('id, emissao_id, status, arquivo_assinado_path, assinado_em, created_at, modelo:modelo_id(nome, versao, exige_assinatura, coletivo), emissao:emissao_id(data_emissao)')
      .eq('funcionario_id', funcionarioId)
      .order('created_at', { ascending: false })
    if (error) setErro(mensagemErro(error, 'Erro ao carregar documentos'))
    setDocs((data ?? []) as unknown as Emitido[])
    setLoading(false)
  }

  useEffect(() => { load() }, [funcionarioId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Documento coletivo é um papel só, com a lista de recebimento: a via
  // assinada vale para todos os funcionários da mesma emissão.
  async function anexar(d: Emitido, arquivos: File[]) {
    const file = arquivos[0]
    if (!file) return
    setEnviando(d.id)
    setErro('')
    const sb = createClient()
    try {
      const { path } = await subirArquivoAssinado(BUCKET_DOCS, `assinados/${d.emissao_id}`, file)
      const dados = { arquivo_assinado_path: path, status: 'assinado' as const, assinado_em: new Date().toISOString() }
      const upd = sb.from('doc_emitidos').update(dados)
      const { error } = d.modelo?.coletivo ? await upd.eq('emissao_id', d.emissao_id) : await upd.eq('id', d.id)
      if (error) {
        await sb.storage.from(BUCKET_DOCS).remove([path])
        throw error
      }
      // Substituiu uma via anterior: apaga o arquivo antigo
      if (d.arquivo_assinado_path && d.arquivo_assinado_path !== path) await sb.storage.from(BUCKET_DOCS).remove([d.arquivo_assinado_path])
      setDocs(prev => prev.map(x => x.id === d.id ? { ...x, ...dados } : x))
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Falha ao anexar a via assinada'))
    } finally {
      setEnviando(null)
    }
  }

  async function removerVia(d: Emitido) {
    if (!d.arquivo_assinado_path) return
    const aviso = d.modelo?.coletivo ? ' Este documento é coletivo: a via sai de todos os funcionários da mesma emissão.' : ''
    if (!confirm(`Remover a via assinada de "${d.modelo?.nome ?? 'documento'}"?${aviso}`)) return
    const sb = createClient()
    const dados = { arquivo_assinado_path: null, status: statusInicial(d.modelo ?? { exige_assinatura: true, coletivo: false }), assinado_em: null }
    const upd = sb.from('doc_emitidos').update(dados)
    const { error } = d.modelo?.coletivo ? await upd.eq('emissao_id', d.emissao_id) : await upd.eq('id', d.id)
    if (error) { setErro(mensagemErro(error, 'Falha ao remover')); return }
    await sb.storage.from(BUCKET_DOCS).remove([d.arquivo_assinado_path])
    setDocs(prev => prev.map(x => x.id === d.id ? { ...x, ...dados } : x))
  }

  async function abrir(path: string) {
    if (!(await abrirArquivoPrivado(BUCKET_DOCS, path))) setErro('Não foi possível abrir o arquivo.')
  }

  return (
    <>
      <div className="mt-8 mb-3">
        <h2 className="font-syne font-semibold text-[#0F172A]">Documentos</h2>
      </div>
      {loading ? (
        <div className="card flex justify-center py-8"><Loader2 size={18} className="animate-spin text-[#4F7CFF]" /></div>
      ) : docs.length === 0 ? (
        <div className="card flex flex-col items-center justify-center py-14 text-center">
          <FileText size={28} className="text-[#CBD5E1] mb-3" />
          <p className="text-sm font-medium text-[#374151]">Nenhum documento emitido</p>
          <p className="text-xs text-[#94A3B8] mt-1">Políticas, termos e comunicados emitidos para este funcionário aparecerão aqui.</p>
        </div>
      ) : (
        <div className="card p-0 overflow-hidden divide-y divide-[#F1F5F9]">
          {docs.map(d => {
            const st = STATUS[d.status] ?? STATUS.pendente
            return (
              <div key={d.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#0F172A] truncate">
                    {d.modelo?.nome ?? 'Documento'} <span className="text-xs text-[#94A3B8] font-normal">v{d.modelo?.versao}</span>
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Emitido em {formatarData(d.emissao?.data_emissao ?? d.created_at.slice(0, 10))}
                    {d.assinado_em && ` · via assinada anexada em ${new Date(d.assinado_em).toLocaleDateString('pt-BR')}`}
                    {d.modelo?.coletivo && ' · coletivo'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${st.cls}`}>{st.texto}</span>
                  <a href={`/print/documento/${d.emissao_id}${d.modelo?.coletivo ? '' : `?doc=${d.id}`}`} target="_blank" rel="noopener noreferrer"
                    title="Imprimir" aria-label="Imprimir" className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#4F7CFF] hover:bg-[#EEF2FF]"><Printer size={14} /></a>
                  {d.arquivo_assinado_path ? (
                    <>
                      <button onClick={() => abrir(d.arquivo_assinado_path!)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 border border-emerald-200 px-2.5 py-1.5 rounded-lg hover:bg-emerald-50">
                        <Eye size={13} /> Ver assinado
                      </button>
                      <button onClick={() => removerVia(d)} title="Remover via assinada" aria-label="Remover via assinada"
                        className="p-1.5 rounded-lg text-[#94A3B8] hover:text-red-500 hover:bg-red-50"><X size={14} /></button>
                    </>
                  ) : (
                    <BotoesAnexarEscanear tamanho="pequeno" enviando={enviando === d.id} disabled={!!enviando}
                      tituloScanner={`Escanear — ${d.modelo?.nome ?? 'documento'}`} onArquivos={fs => anexar(d, fs)} />
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {erro && <p className="text-xs text-red-600 mt-2">{erro}</p>}
    </>
  )
}
