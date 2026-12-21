'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { hojeLocal } from '@/lib/datas'
import { ehModelo, novaProposta, type ModeloProposta, type Proposta } from '@/lib/propostas/modelo'
import { proximoNumero } from '@/lib/propostas/acoes'
import FormProposta from '../FormProposta'

function Nova() {
  const params = useSearchParams()
  const [inicial, setInicial] = useState<Proposta | null>(null)

  useEffect(() => {
    const m = params.get('modelo')
    const modelo: ModeloProposta = ehModelo(m) ? m : params.get('tipo') === 'contrato_manutencao' ? 'pmoc' : 'servico'
    proximoNumero()
      .catch(() => `MARV-${new Date().getFullYear()}-001`)
      .then(n => setInicial({ ...novaProposta(modelo, n, hojeLocal()), empresa_id: params.get('empresa') || null, cliente_id: params.get('gestor') || null }))
  }, [params])

  if (!inicial) return <div className="p-8 flex items-center gap-2 text-sm text-[#64748B]"><Loader2 size={16} className="animate-spin" /> Preparando proposta…</div>
  return <FormProposta inicial={inicial} />
}

export default function NovaPropostaPage() {
  return <Suspense><Nova /></Suspense>
}
