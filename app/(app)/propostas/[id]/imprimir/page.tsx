'use client'

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, FileDown, Loader2, Printer } from 'lucide-react'
import { mensagemErro } from '@/lib/erros'
import { carregarProposta, gerarArquivo, baixarBlob } from '@/lib/propostas/exportar'
import { numeroCompleto } from '@/lib/propostas/modelo'

// PDF A4 da proposta salva: pré-visualização, download e impressão.
// O PDF é o mesmo do botão "Exportar PDF" (gerado a partir do registro salvo).
export default function ImprimirPropostaPage() {
  const { id } = useParams<{ id: string }>()
  const [arquivo, setArquivo] = useState<{ url: string; blob: Blob; nome: string; titulo: string } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    let url = ''
    let vivo = true
    ;(async () => {
      try {
        const p = await carregarProposta(id)
        const { blob, nome } = await gerarArquivo(p, 'pdf')
        url = URL.createObjectURL(blob)
        if (vivo) setArquivo({ url, blob, nome, titulo: numeroCompleto(p) })
      } catch (e) {
        if (vivo) setErro(mensagemErro(e as Error, 'Não foi possível gerar o PDF'))
      }
    })()
    return () => { vivo = false; if (url) URL.revokeObjectURL(url) }
  }, [id])

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#E5E7EB]">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 bg-[#0A1A2F] text-white pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <Link href={`/propostas/${id}`} className="p-2 -ml-2 rounded-lg hover:bg-white/10" aria-label="Voltar para a proposta"><ArrowLeft size={18} /></Link>
        <span className="flex-1 min-w-0 truncate text-sm font-semibold tabular-nums">{arquivo ? `Proposta ${arquivo.titulo}` : 'Proposta'}</span>
        {arquivo && (
          <>
            <button type="button" onClick={() => frame.current?.contentWindow?.print()} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-white/10"><Printer size={16} /> Imprimir</button>
            <button type="button" onClick={() => baixarBlob(arquivo.blob, arquivo.nome)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm bg-white text-[#0A1A2F] font-semibold"><FileDown size={16} /> Baixar PDF</button>
          </>
        )}
      </div>
      {erro ? (
        <div className="p-8 text-sm text-red-600">{erro}</div>
      ) : arquivo ? (
        <iframe ref={frame} src={arquivo.url} title="Pré-visualização da proposta" className="flex-1 w-full border-0" />
      ) : (
        <div className="flex-1 flex items-center justify-center gap-2 text-sm text-[#475569]"><Loader2 size={18} className="animate-spin" /> Gerando PDF A4…</div>
      )}
    </div>
  )
}
