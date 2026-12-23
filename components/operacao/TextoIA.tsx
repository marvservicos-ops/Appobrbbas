import type { ReactNode } from 'react'

const negrito = (t: string): ReactNode[] => t.split(/\*\*(.+?)\*\*/g).map((p, i) => i % 2 ? <strong key={i} className="font-semibold">{p}</strong> : p)

/** Resposta da IA: títulos, listas e negrito. Monta elementos, nunca HTML vindo de fora. */
export default function TextoIA({ texto }: { texto: string }) {
  return (
    <div className="space-y-1.5 text-[15px] leading-relaxed text-[#1E293B] max-w-prose break-words">
      {texto.split('\n').map((l, i) => {
        if (!l.trim()) return null
        const tit = l.match(/^\s*#{1,6}\s+(.*)$/), item = l.match(/^(\s*)([-*•]|\d+[.)])\s+(.*)$/)
        if (tit) return <h4 key={i} className="font-syne font-semibold text-base text-[#0F172A] pt-3 first:pt-0">{negrito(tit[1].replace(/\*\*/g, ''))}</h4>
        if (item) {
          const n = /\d/.test(item[2])
          return <div key={i} className={`flex gap-2 ${item[1].length >= 2 ? 'pl-6' : ''}`}><span className="shrink-0 min-w-[1.1rem] text-[#64748B] tabular-nums">{n ? item[2].replace(')', '.') : '•'}</span><p className="min-w-0">{negrito(item[3])}</p></div>
        }
        return <p key={i}>{negrito(l.trim())}</p>
      })}
    </div>
  )
}
