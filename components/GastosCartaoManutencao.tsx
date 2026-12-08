'use client'

// Gastos do cartão corporativo classificados para um contrato de manutenção.
// Só leitura: o lançamento é feito (e editado) na tela do Cartão corporativo.
// O cartão é exclusivo do administrador; para os demais a lista vem vazia.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CreditCard, Paperclip } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { formatarData } from '@/lib/datas'
import { formatarMoeda } from '@/lib/numero'

interface Gasto {
  id: string
  competencia: string
  data: string
  estabelecimento: string
  descricao: string | null
  parcela: string | null
  valor: number
  comprovantes: { id: string }[]
}

export default function GastosCartaoManutencao({ contratoId }: { contratoId: string }) {
  const [gastos, setGastos] = useState<Gasto[]>([])

  useEffect(() => {
    createClient().from('cartao_lancamentos')
      .select('id, competencia, data, estabelecimento, descricao, parcela, valor, comprovantes:cartao_comprovantes(id)')
      .eq('contrato_manutencao_id', contratoId).eq('destino', 'manutencao').order('data', { ascending: false })
      // Erro (sem permissão ou migração ainda não rodada): não mostra nada
      .then(({ data, error }) => setGastos(error ? [] : (data ?? []) as Gasto[]))
  }, [contratoId])

  if (gastos.length === 0) return null
  const total = gastos.reduce((s, g) => s + Number(g.valor || 0), 0)

  return (
    <div className="card mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="font-syne font-semibold text-[#0F172A] flex items-center gap-2">
          <CreditCard size={16} className="text-orange-500" /> Gastos no cartão corporativo
        </h3>
        <p className="text-sm text-[#64748B]">Total <strong className="text-[#0F172A]">{formatarMoeda(total)}</strong></p>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {gastos.map(g => (
          <Link key={g.id} href={`/cartao-corporativo?mes=${g.competencia}`}
            className="flex items-center justify-between gap-3 py-2.5 hover:bg-[#F8FAFC] -mx-2 px-2 rounded-lg">
            <div className="min-w-0">
              <p className="text-sm text-[#0F172A] truncate">{g.descricao || g.estabelecimento}</p>
              <p className="text-xs text-[#94A3B8] flex items-center gap-2">
                {formatarData(g.data)}{g.descricao ? ` · ${g.estabelecimento}` : ''}{g.parcela ? ` · parc. ${g.parcela}` : ''}
                {g.comprovantes.length > 0 && <span className="inline-flex items-center gap-0.5"><Paperclip size={10} />{g.comprovantes.length}</span>}
              </p>
            </div>
            <span className="text-sm font-medium text-[#0F172A] shrink-0">{formatarMoeda(Number(g.valor))}</span>
          </Link>
        ))}
      </div>
      <p className="text-xs text-[#94A3B8] mt-3">Para editar, abra o gasto no Cartão corporativo.</p>
    </div>
  )
}
