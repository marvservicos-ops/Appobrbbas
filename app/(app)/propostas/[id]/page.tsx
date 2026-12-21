'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { mensagemErro } from '@/lib/erros'
import type { Proposta } from '@/lib/propostas/modelo'
import { carregarProposta } from '@/lib/propostas/exportar'
import FormProposta from '../FormProposta'

export default function EditarPropostaPage() {
  const { id } = useParams<{ id: string }>()
  const [p, setP] = useState<Proposta | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    setP(null)
    carregarProposta(id).then(setP).catch(e => setErro(mensagemErro(e, 'Não foi possível abrir a proposta')))
  }, [id])

  if (erro) return (
    <div className="p-8 space-y-3">
      <p className="text-sm text-red-600">{erro}</p>
      <Link href="/propostas" className="btn-secondary">Voltar para propostas</Link>
    </div>
  )
  if (!p) return <div className="p-8 flex items-center gap-2 text-sm text-[#64748B]"><Loader2 size={16} className="animate-spin" /> Carregando proposta…</div>
  // key: trocar de revisão/duplicata remonta o formulário com os dados novos
  return <FormProposta key={p.id} inicial={p} />
}
