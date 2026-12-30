import type { Situacao } from '@/lib/residencias'

const COR: Record<Situacao['nivel'], string> = {
  atrasada: 'bg-red-50 text-red-700',
  perto: 'bg-amber-50 text-amber-800',
  em_dia: 'bg-emerald-50 text-emerald-700',
  sem_data: 'bg-[#F1F5F9] text-[#475569]',
}

export default function Selo({ s }: { s: Situacao }) {
  return <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${COR[s.nivel]}`}>{s.texto}</span>
}
