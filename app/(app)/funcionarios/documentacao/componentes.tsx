'use client'

// Peças da documentação usadas na página geral e na ficha do funcionário.

import { Fragment, useState } from 'react'
import Link from 'next/link'
import { Check, Clock, TriangleAlert, Minus, Eye, RefreshCw, History, Pencil, Paperclip, PenLine, Printer } from 'lucide-react'
import { abrirArquivoPrivado } from '@/lib/documentosAssinados'
import {
  BUCKET_DOCUMENTACAO, SITUACAO, arquivoDoRegistro, dataBR, textoDias, validadeDoRegistro,
  type DocRegistro, type ItemDoc, type Situacao,
} from '@/lib/documentacao'

export const ICONE_SITUACAO: Record<Situacao, typeof Check> = {
  valido: Check, vence: Clock, vencido: TriangleAlert, desatualizado: TriangleAlert, faltando: Minus, aguardando: PenLine,
}

export function textoBadge(item: ItemDoc): string {
  if (item.situacao === 'faltando') return 'Faltando'
  if (item.situacao === 'desatualizado') return 'Desatualizado (mudou a função)'
  if (item.situacao === 'valido' && item.dias == null) return 'Válido'
  return textoDias(item)
}

export function BadgeSituacao({ item }: { item: ItemDoc }) {
  return (
    <span className={`inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${SITUACAO[item.situacao].cls}`}>
      {textoBadge(item)}
    </span>
  )
}

export function BarraPrazo({ item }: { item: ItemDoc }) {
  if (item.prazoUsado == null) return <span className="text-[11px] text-[#CBD5E1]">—</span>
  const cor = item.situacao === 'vencido' ? 'bg-red-500' : item.situacao === 'vence' ? 'bg-amber-400' : 'bg-emerald-500'
  return (
    <div className="w-20 h-1.5 bg-[#F1F5F9] rounded-full" title={`${item.prazoUsado}% do prazo usado`}>
      <div className={`h-1.5 rounded-full ${cor}`} style={{ width: `${item.prazoUsado}%` }} />
    </div>
  )
}

const arquivoDe = arquivoDoRegistro

function BotaoVer({ r }: { r: DocRegistro }) {
  const path = arquivoDe(r)
  if (!path) {
    // Certificado gerado na turma, ainda sem a via assinada: reimprime
    if (r.lote?.certificado && r.lote_id) {
      return (
        <Link href={`/print/certificado/${r.lote_id}?registro=${r.id}`} target="_blank" className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#4F7CFF]" title="Imprimir certificado" aria-label="Imprimir certificado">
          <Printer size={14} />
        </Link>
      )
    }
    // Gerado em Documentos RH sem via assinada: abre a impressão do documento
    if (!r.emitido) return null
    return (
      <Link href={`/print/documento/${r.emitido.emissao_id}?doc=${r.emitido_id}`} target="_blank" className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#4F7CFF]" title="Imprimir documento" aria-label="Imprimir documento">
        <Printer size={14} />
      </Link>
    )
  }
  return (
    <button onClick={() => abrirArquivoPrivado(BUCKET_DOCUMENTACAO, path)} className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#4F7CFF]" title="Ver arquivo" aria-label="Ver arquivo">
      <Eye size={14} />
    </button>
  )
}

// Linhas da tabela detalhada: o documento atual + histórico (expansível)
export function LinhasDocumento({ item, primeiraColuna, onLancar, onEditar }: {
  item: ItemDoc
  primeiraColuna: React.ReactNode
  onLancar: (item: ItemDoc) => void
  onEditar: (r: DocRegistro) => void
}) {
  const [verHist, setVerHist] = useState(false)
  const r = item.atual
  return (
    <Fragment>
      <tr className="border-b border-[#F1F5F9] last:border-0">
        <td className="px-3 py-2.5">
          {primeiraColuna}
          {!item.exigido && <span className="block text-[10px] text-[#94A3B8]">não obrigatório</span>}
        </td>
        <td className="px-3 py-2.5 text-[#374151] whitespace-nowrap">{r ? dataBR(r.data_documento) : '—'}</td>
        <td className="px-3 py-2.5 text-[#374151] whitespace-nowrap">
          {item.validade ? dataBR(item.validade) : r ? <span className="text-[#94A3B8]">{item.tipo.validade_modo === 'mudanca_funcao' ? 'Ao mudar função' : 'Não vence'}</span> : '—'}
          {r?.validade_manual && <span className="block text-[10px] text-[#94A3B8]">corrigida</span>}
        </td>
        <td className="px-3 py-2.5"><BarraPrazo item={item} /></td>
        <td className="px-3 py-2.5"><BadgeSituacao item={item} /></td>
        <td className="px-3 py-2.5">
          {!r ? null : item.semAnexo
            ? <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 whitespace-nowrap">Sem anexo</span>
            : arquivoDe(r) ? <Paperclip size={14} className="text-emerald-600" aria-label="Com anexo" /> : <span className="text-[11px] text-[#CBD5E1]">—</span>}
        </td>
        <td className="px-3 py-2.5">
          <div className="flex items-center justify-end gap-0.5">
            {!r ? (
              <button onClick={() => onLancar(item)} className="text-xs px-2.5 py-1.5 rounded-lg bg-[#EEF2FF] text-[#4F7CFF] font-medium hover:bg-[#E0E7FF]">Lançar</button>
            ) : (
              <>
                <BotaoVer r={r} />
                <button onClick={() => onEditar(r)} className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#4F7CFF]" title="Editar" aria-label="Editar"><Pencil size={14} /></button>
                <button onClick={() => onLancar(item)} className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#4F7CFF]" title="Renovar (lançar novo)" aria-label="Renovar"><RefreshCw size={14} /></button>
                {item.historico.length > 0 && (
                  <button onClick={() => setVerHist(v => !v)} className={`inline-flex items-center gap-0.5 p-1.5 rounded-lg text-xs hover:bg-[#F1F5F9] ${verHist ? 'text-[#4F7CFF]' : 'text-[#64748B]'}`} title="Histórico" aria-label="Histórico">
                    <History size={14} />{item.historico.length}
                  </button>
                )}
              </>
            )}
          </div>
        </td>
      </tr>
      {verHist && item.historico.map(h => {
        const v = validadeDoRegistro(item.tipo, h)
        return (
          <tr key={h.id} className="bg-[#F8FAFC] border-b border-[#F1F5F9] text-[#64748B]">
            <td className="px-3 py-2 pl-6 text-xs">Anterior</td>
            <td className="px-3 py-2 text-xs whitespace-nowrap">{dataBR(h.data_documento)}</td>
            <td className="px-3 py-2 text-xs whitespace-nowrap">{v ? dataBR(v) : '—'}</td>
            <td colSpan={3} className="px-3 py-2 text-xs">{h.observacoes ?? ''}</td>
            <td className="px-3 py-2">
              <div className="flex items-center justify-end gap-0.5">
                <BotaoVer r={h} />
                <button onClick={() => onEditar(h)} className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#4F7CFF]" aria-label="Editar"><Pencil size={14} /></button>
              </div>
            </td>
          </tr>
        )
      })}
    </Fragment>
  )
}

export function CabecalhoTabela({ primeira }: { primeira: string }) {
  return (
    <thead>
      <tr className="text-left text-[11px] text-[#64748B] border-b border-[#E2E8F0]">
        <th className="px-3 py-2 font-medium">{primeira}</th>
        <th className="px-3 py-2 font-medium">Data</th>
        <th className="px-3 py-2 font-medium">Vence em</th>
        <th className="px-3 py-2 font-medium">Prazo usado</th>
        <th className="px-3 py-2 font-medium">Situação</th>
        <th className="px-3 py-2 font-medium">Anexo</th>
        <th className="px-3 py-2" />
      </tr>
    </thead>
  )
}
