'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { X, PlayCircle, CheckCircle2, Circle, ArrowRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'

// Checklist ao colocar uma obra "Em Andamento": sem previsão de término,
// medições (receita) e previsão de materiais não dá para acompanhar prazo
// nem margem da obra. A previsão de término é obrigatória; medições e
// materiais podem ficar para depois, mas continuam aparecendo nas Pendências.

interface Props {
  obra: { id: string; titulo: string; previsao_termino?: string | null }
  onClose: () => void
  /** Chamado depois que o status foi gravado como "Em Andamento". */
  onIniciada: (previsaoTermino: string) => void
}

export default function ModalInicioObra({ obra, onClose, onIniciada }: Props) {
  const [previsao, setPrevisao] = useState(obra.previsao_termino ?? '')
  const [medicoes, setMedicoes] = useState<number | null>(null)
  const [previsaoMateriais, setPrevisaoMateriais] = useState<number | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    const sb = createClient()
    const carregar = () => Promise.all([
      sb.from('obra_medicoes').select('id', { count: 'exact', head: true }).eq('obra_id', obra.id),
      sb.from('obra_previsao_materiais').select('id', { count: 'exact', head: true }).eq('obra_id', obra.id),
    ]).then(([m, p]) => {
      setMedicoes(m.count ?? 0)
      setPrevisaoMateriais(p.count ?? 0)
    })
    carregar()
    // "Cadastrar" abre em outra aba: ao voltar para esta, confere de novo
    window.addEventListener('focus', carregar)
    return () => window.removeEventListener('focus', carregar)
  }, [obra.id])

  const carregando = medicoes === null || previsaoMateriais === null
  const faltando = [
    !previsao && 'previsão de término',
    medicoes === 0 && 'medições',
    previsaoMateriais === 0 && 'previsão de materiais',
  ].filter(Boolean) as string[]

  async function iniciar() {
    if (!previsao) { setErro('Informe a previsão de término para colocar a obra em andamento.'); return }
    setSalvando(true)
    setErro('')
    const { error } = await createClient().from('obras')
      .update({ status: 'Em Andamento', previsao_termino: previsao }).eq('id', obra.id)
    setSalvando(false)
    if (error) { setErro(mensagemErro(error, 'Não foi possível colocar a obra em andamento')); return }
    onIniciada(previsao)
  }

  const linkFinanceiro = (aba: string) => `/obras/${obra.id}/financeiro?aba=${aba}`

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full max-w-[520px] max-h-[calc(100dvh-env(safe-area-inset-top))] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 bg-[#EEF2FF] rounded-lg flex items-center justify-center shrink-0">
              <PlayCircle size={16} className="text-[#4F7CFF]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-syne font-semibold text-[#0F172A]">Iniciar obra</h2>
              <p className="text-xs text-[#64748B] truncate">{obra.titulo}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Fechar" title="Fechar" className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#F1F5F9] transition-colors">
            <X size={16} className="text-[#64748B]" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-[#475569]">
            Antes de colocar a obra em andamento, confira o cadastro mínimo para acompanhar prazo e margem:
          </p>

          {/* 1. Previsão de término (obrigatória) */}
          <div className="flex items-start gap-3 p-3 rounded-lg border border-[#E2E8F0]">
            {previsao ? <CheckCircle2 size={18} className="text-emerald-500 mt-0.5 shrink-0" /> : <Circle size={18} className="text-[#CBD5E1] mt-0.5 shrink-0" />}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[#0F172A]">Previsão de término <span className="text-red-500">*</span></p>
              <input type="date" value={previsao} onChange={e => { setPrevisao(e.target.value); setErro('') }} className="field mt-2" />
            </div>
          </div>

          {/* 2. Medições */}
          <ItemChecklist
            ok={!!medicoes}
            carregando={medicoes === null}
            titulo="Medições (receita da obra)"
            detalhe={medicoes ? `${medicoes} ${medicoes === 1 ? 'medição cadastrada' : 'medições cadastradas'}` : 'Valor do contrato dividido nas medições previstas'}
            href={linkFinanceiro('medicoes')}
          />

          {/* 3. Previsão de materiais */}
          <ItemChecklist
            ok={!!previsaoMateriais}
            carregando={previsaoMateriais === null}
            titulo="Previsão de materiais (orçado)"
            detalhe={previsaoMateriais ? `${previsaoMateriais} ${previsaoMateriais === 1 ? 'item previsto' : 'itens previstos'}` : 'Quanto de material a obra deve consumir, para comparar com o comprado'}
            href={linkFinanceiro('centro-custos')}
          />

          {!carregando && faltando.length > 0 && previsao && (
            <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
              Dá para iniciar sem {faltando.join(' e ')}, mas a obra vai aparecer nas Pendências até isso ser cadastrado.
            </p>
          )}
          {erro && <p className="text-sm text-red-600">{erro}</p>}
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 px-6 py-4 border-t border-[#E2E8F0]">
          <button onClick={onClose} className="btn-secondary">Cancelar</button>
          <button onClick={iniciar} disabled={salvando || carregando || !previsao} className="btn-primary disabled:opacity-50">
            {salvando ? 'Salvando…' : faltando.length > 0 && previsao ? 'Iniciar assim mesmo' : 'Colocar em andamento'}
          </button>
        </div>
      </div>
    </div>
  )
}

function ItemChecklist({ ok, carregando, titulo, detalhe, href }: {
  ok: boolean; carregando: boolean; titulo: string; detalhe: string; href: string
}) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-lg border border-[#E2E8F0]">
      {ok ? <CheckCircle2 size={18} className="text-emerald-500 mt-0.5 shrink-0" /> : <Circle size={18} className="text-[#CBD5E1] mt-0.5 shrink-0" />}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-[#0F172A]">{titulo}</p>
        <p className="text-xs text-[#64748B] mt-0.5">{carregando ? 'Verificando…' : detalhe}</p>
      </div>
      {!carregando && (
        <Link href={href} target="_blank" className="text-xs font-medium text-[#4F7CFF] hover:underline flex items-center gap-1 shrink-0 mt-0.5">
          {ok ? 'Ver' : 'Cadastrar'} <ArrowRight size={12} />
        </Link>
      )}
    </div>
  )
}
