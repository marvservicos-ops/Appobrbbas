'use client'

// Tipos de documento controlados (ASO, NRs, comprovante de residência...).
// O prazo de cada um é definido aqui pelo usuário.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, Pencil, Loader2, FolderCheck, Paperclip, Award } from 'lucide-react'
import Topbar from '@/components/Topbar'
import { useAccess } from '@/lib/useAccess'
import { mensagemErro } from '@/lib/erros'
import { carregarDocumentacao, erroMigracao, textoValidade, type DadosDocumentacao, type DocTipo } from '@/lib/documentacao'
import ModalTipoDocumento from '../ModalTipoDocumento'

export default function TiposDocumentoPage() {
  const router = useRouter()
  const { isAdmin, loading: accessLoading } = useAccess()
  const [dados, setDados] = useState<DadosDocumentacao | null>(null)
  const [erro, setErro] = useState('')
  const [modal, setModal] = useState<{ tipo: DocTipo | null } | null>(null)

  useEffect(() => {
    if (!accessLoading && !isAdmin) router.replace('/obras')
  }, [isAdmin, accessLoading, router])

  const carregar = useCallback(async () => {
    try {
      setDados(await carregarDocumentacao())
    } catch (e) {
      const msg = (e as Error).message ?? ''
      setErro(erroMigracao(msg) ? 'Falta rodar a migração 2026_12_17_documentacao_funcionarios.sql no Supabase.' : mensagemErro(e as Error, 'Erro ao carregar'))
      setDados({ funcionarios: [], tipos: [], exigencias: new Set(), registros: [] })
    }
  }, [])

  useEffect(() => { carregar() }, [carregar])

  const exigidosPorTipo = useMemo(() => {
    const m = new Map<string, Set<string>>()
    const ativos = new Set(dados?.funcionarios.map(f => f.id))
    dados?.exigencias.forEach(k => {
      const [fid, tid] = k.split(':')
      if (!ativos.has(fid)) return
      if (!m.has(tid)) m.set(tid, new Set())
      m.get(tid)!.add(fid)
    })
    return m
  }, [dados])

  const vazio = useMemo(() => new Set<string>(), [])

  return (
    <div>
      <Topbar />
      <div className="p-4 md:p-6 max-w-5xl">
        <Link href="/funcionarios/documentacao" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#0F172A] mb-3">
          <ArrowLeft size={15} /> Documentação
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="font-syne text-xl md:text-2xl font-bold text-[#0F172A]">Tipos de documento</h1>
            <p className="text-xs md:text-sm text-[#64748B] mt-0.5">O que é controlado, por quanto tempo vale e de quem é obrigatório</p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/funcionarios/documentacao/certificado"
              className="flex items-center gap-2 text-sm px-3 py-2 rounded-xl border border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9] transition-colors font-medium whitespace-nowrap">
              <Award size={15} /> Certificados
            </Link>
            <button onClick={() => setModal({ tipo: null })} className="btn-primary text-sm whitespace-nowrap">
              <Plus size={15} /> Novo tipo
            </button>
          </div>
        </div>

        {erro && <p className="text-sm text-[#EF4444] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2 mb-4">{erro}</p>}

        {!dados ? (
          <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[#4F7CFF]" /></div>
        ) : dados.tipos.length === 0 && !erro ? (
          <div className="card text-center py-12">
            <FolderCheck size={28} className="mx-auto text-[#CBD5E1] mb-2" />
            <p className="text-sm font-medium text-[#0F172A]">Cadastre o primeiro tipo de documento</p>
            <p className="text-xs text-[#64748B] mt-1">Por exemplo: ASO, NR-35, comprovante de residência. Você define quanto tempo cada um vale.</p>
            <button onClick={() => setModal({ tipo: null })} className="btn-primary text-sm mt-4"><Plus size={15} /> Novo tipo</button>
          </div>
        ) : (
          <div className="card p-0 md:p-0 overflow-x-auto">
            <table className="w-full text-sm min-w-[560px]">
              <thead>
                <tr className="text-left text-xs text-[#64748B] border-b border-[#E2E8F0]">
                  <th className="px-4 py-3 font-medium">Documento</th>
                  <th className="px-4 py-3 font-medium">Validade</th>
                  <th className="px-4 py-3 font-medium">Aviso</th>
                  <th className="px-4 py-3 font-medium">Obrigatório para</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {dados.tipos.map(t => (
                  <tr key={t.id} className={`border-b border-[#F1F5F9] last:border-0 ${t.ativo ? '' : 'opacity-50'}`}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0F172A]">{t.nome}</p>
                      <p className="text-xs text-[#94A3B8] flex items-center gap-2">
                        {t.exige_anexo && <span className="inline-flex items-center gap-1"><Paperclip size={11} /> Exige arquivo</span>}
                        {t.cert_ativo && <span className="inline-flex items-center gap-1 text-[#4F7CFF]"><Award size={11} /> Certificado</span>}
                        {!t.ativo && <span className="text-[#EF4444]">Inativo</span>}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[#374151]">{textoValidade(t)}</td>
                    <td className="px-4 py-3 text-[#64748B]">{t.validade_modo === 'meses' ? `${t.aviso_dias} dias antes` : '—'}</td>
                    <td className="px-4 py-3 text-[#374151]">{exigidosPorTipo.get(t.id)?.size ?? 0} de {dados.funcionarios.length} funcionários</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setModal({ tipo: t })}
                        className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg border border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9]">
                        <Pencil size={13} /> Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && dados && (
        <ModalTipoDocumento
          tipo={modal.tipo}
          funcionarios={dados.funcionarios}
          exigidos={modal.tipo ? exigidosPorTipo.get(modal.tipo.id) ?? vazio : vazio}
          onClose={() => setModal(null)}
          onSalvo={() => { setModal(null); carregar() }}
        />
      )}
    </div>
  )
}
