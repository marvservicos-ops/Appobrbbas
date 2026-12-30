import { CalendarClock, CircleAlert, CircleCheck, CircleDashed } from 'lucide-react'
import type { Nivel, Situacao } from '@/lib/residencias'

// Situação nunca é só cor: sempre vem com ícone e texto.
export const VISUAL: Record<Nivel, { cor: string; texto: string; fundo: string; Icone: typeof CircleCheck }> = {
  atrasada: { cor: '#C92A2A', texto: 'text-[#A61E1E]', fundo: 'bg-[#FDECEC]', Icone: CircleAlert },
  perto: { cor: '#D97706', texto: 'text-[#8A4B06]', fundo: 'bg-[#FEF3DC]', Icone: CalendarClock },
  em_dia: { cor: '#12805C', texto: 'text-[#0C6347]', fundo: 'bg-[#E3F5EE]', Icone: CircleCheck },
  sem_data: { cor: '#5A6573', texto: 'text-[#46505C]', fundo: 'bg-[#E8ECF1]', Icone: CircleDashed },
}

const Ar = ({ d }: { d: string[] }) => (
  <g fill="none" stroke="#3C8DDB" strokeWidth="2.5" strokeLinecap="round" className="casa-ar">
    {d.map((x, i) => <path key={x} d={x} pathLength={100} style={{ animationDelay: `${i * -0.7}s` }} />)}
  </g>
)

/** O aparelho dentro do cômodo, conforme o tipo. Decorativo: o nome do tipo está sempre escrito ao lado. */
export function Ilustracao({ tipo, className = '' }: { tipo: string; className?: string }) {
  const t = tipo.toLowerCase()
  const corpo = { fill: '#FFFFFF', stroke: '#0A1A2F', strokeWidth: 2, strokeLinejoin: 'round' as const }
  const desenho = t.startsWith('cassete') ? (
    <>
      <path d="M0 9H160" stroke="#B9C6D4" strokeWidth="2" />
      <path d="M38 9h84l-9 15H47z" {...corpo} />
      <path d="M62 14h36M60 18.5h40" stroke="#B9C6D4" strokeWidth="2" strokeLinecap="round" />
      <Ar d={['M42 30c-8 9-16 11-26 13', 'M64 31c-3 10-8 16-15 22', 'M96 31c3 10 8 16 15 22', 'M118 30c8 9 16 11 26 13']} />
    </>
  ) : t.startsWith('janela') ? (
    <>
      <rect x="44" y="8" width="72" height="42" rx="4" {...corpo} />
      <path d="M52 18h38M52 25h38M52 32h38M52 39h38" stroke="#B9C6D4" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="104" cy="21" r="4" fill="#0A1A2F" /><circle cx="104" cy="35" r="4" fill="none" stroke="#0A1A2F" strokeWidth="2" />
      <Ar d={['M56 56c-2 6 4 8 2 15', 'M80 56c-2 6 4 8 2 15', 'M104 56c-2 6 4 8 2 15']} />
    </>
  ) : t.startsWith('built') || t.startsWith('fan') ? (
    <>
      <path d="M0 14H160" stroke="#B9C6D4" strokeWidth="2" />
      <rect x="28" y="9" width="104" height="11" rx="2" {...corpo} />
      <path d="M36 14.5h88" stroke="#0A1A2F" strokeWidth="2.5" strokeDasharray="9 5" />
      <Ar d={['M46 28c-3 9 5 13 1 24', 'M69 28c-3 9 5 13 1 24', 'M92 28c-3 9 5 13 1 24', 'M115 28c-3 9 5 13 1 24']} />
    </>
  ) : (
    <>
      <rect x="25" y="10" width="110" height="31" rx="7" {...corpo} />
      <path d="M33 33h94" stroke="#0A1A2F" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M36 17h70" stroke="#D5DAE0" strokeWidth="2" strokeLinecap="round" /><circle cx="124" cy="20" r="2.5" fill="#3C8DDB" />
      <Ar d={['M45 48c-4 8 4 12 0 22', 'M68 48c-4 8 4 12 0 22', 'M91 48c-4 8 4 12 0 22', 'M114 48c-4 8 4 12 0 22']} />
    </>
  )
  return <svg viewBox="0 0 160 76" aria-hidden="true" className={className}>{desenho}</svg>
}

/** Barra de um valor contra o limite. A parte vazia é o mesmo tom, mais claro. */
export function Barra({ parte, cor, rotulo }: { parte: number | null; cor: string; rotulo: string }) {
  if (parte === null) return <div role="img" aria-label={rotulo} className="h-2 rounded-full border border-dashed border-[#9AA7B5]" />
  return (
    <div role="img" aria-label={rotulo} className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: `${cor}2E` }}>
      <div className="h-full rounded-full" style={{ width: `${Math.max(parte * 100, 3)}%`, backgroundColor: cor }} />
    </div>
  )
}

export function Etiqueta({ s, curta = false }: { s: Situacao; curta?: boolean }) {
  const { Icone, cor, texto, fundo } = VISUAL[s.nivel]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${fundo} ${texto} ${curta ? 'text-[13px] pl-1.5 pr-2.5 py-1' : 'text-sm pl-2 pr-3 py-1.5'}`}>
      <Icone size={curta ? 14 : 16} color={cor} className="shrink-0" /> {curta ? s.curto : s.texto}
    </span>
  )
}
