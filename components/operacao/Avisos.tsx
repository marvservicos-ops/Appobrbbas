import { AlertTriangle } from 'lucide-react'
import type { Aviso } from '@/lib/operacao/regras'

export default function Avisos({ lista }: { lista: Aviso[] }) {
  if (!lista.length) return null
  return (
    <ul className="space-y-2">
      {lista.map((a, i) => (
        <li key={i} className={`flex gap-2.5 rounded-lg px-3 py-2.5 text-sm ${a.nivel === 'grave' ? 'bg-[#FEE2E2] text-[#7F1D1D]' : 'bg-[#FEF3C7] text-[#713F12]'}`}>
          <AlertTriangle size={17} className="shrink-0 mt-0.5" aria-hidden /> <span>{a.texto}</span>
        </li>
      ))}
    </ul>
  )
}
