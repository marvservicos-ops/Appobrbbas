'use client'

import dynamic from 'next/dynamic'
import { useParams } from 'next/navigation'

// O motor 3D só existe no navegador e é pesado: carrega apenas nesta tela
const Obra3D = dynamic(() => import('@/components/obra3d/Obra3D'), {
  ssr: false,
  loading: () => <p className="p-6 text-sm text-[#64748B]">Abrindo a obra em 3D…</p>,
})

export default function Obra3DPage() {
  const { id } = useParams<{ id: string }>()
  return <Obra3D key={id} obraId={id} />
}
