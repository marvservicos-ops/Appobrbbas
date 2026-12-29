'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export type Estados3D = Record<string, { nome: string; estado?: string; texto?: string }>

/** Desenho 3D (arquivo privado, numa moldura isolada) com o estado de cada máquina, pela chave dela no desenho. `estados` precisa vir memorizado. */
export default function Quadro3D({ path, estados, sel, area, rodape, onEscolher, onAreas, onArea }: { path: string; estados: Estados3D; sel: string | null; /** no desenho do site inteiro, a área que o app está mostrando */ area?: string | null; /** aparece embaixo do desenho só em tela cheia */ rodape?: React.ReactNode; onEscolher: (chave: string | null, fotos: string[]) => void; /** o desenho do site inteiro avisa quais áreas ele mostra por dentro */ onAreas?: (chaves: string[]) => void; /** entrou em outra área pelo próprio desenho */ onArea?: (chave: string) => void }) {
  const quadro = useRef<HTMLIFrameElement>(null)
  const [html, setHtml] = useState('')
  const [erro, setErro] = useState('')
  const [pronto, setPronto] = useState(0)
  const [cheia, setCheia] = useState(false)
  const escolher = useRef(onEscolher); escolher.current = onEscolher
  const avisarAreas = useRef(onAreas); avisarAreas.current = onAreas
  const mudarArea = useRef(onArea); mudarArea.current = onArea

  useEffect(() => {
    let vivo = true
    setHtml(''); setErro(''); setPronto(0); setCheia(false)
    createClient().storage.from('operacao').download(path).then(async ({ data, error }) => {
      if (!vivo) return
      if (error || !data) { setErro('Não foi possível abrir o 3D. Recarregue a página.'); return }
      const t = await data.text()
      if (vivo) setHtml(t.replace('<head>', '<head><script>window.PLANTA_NO_APP=1</script>'))
    })
    return () => { vivo = false }
  }, [path])

  useEffect(() => {
    const ouve = (e: MessageEvent) => {
      if (!quadro.current || e.source !== quadro.current.contentWindow) return
      if (e.data?.cag === 'pronto') { setPronto(n => n + 1); if (Array.isArray(e.data.areas)) avisarAreas.current?.(e.data.areas.filter((a: unknown) => typeof a === 'string')) }
      if (e.data?.cag === 'area' && typeof e.data.area === 'string') mudarArea.current?.(e.data.area)
      if (e.data?.cag === 'tela') setCheia(e.data.cheia === true)
      if (e.data?.cag === 'escolhe' && (typeof e.data.id === 'string' || e.data.id === null)) {
        const fotos = Array.isArray(e.data.fotos) ? e.data.fotos.filter((f: unknown) => typeof f === 'string' && f.startsWith('data:image/jpeg;base64,')) : []
        escolher.current(e.data.id, fotos)
      }
    }
    window.addEventListener('message', ouve)
    return () => window.removeEventListener('message', ouve)
  }, [])

  useEffect(() => {
    if (pronto) quadro.current?.contentWindow?.postMessage({ cag: 'estado', equip: estados, sel, area: area ?? null }, '*')
  }, [pronto, estados, sel, area])

  // tela cheia: a página de trás não rola e Esc fecha
  useEffect(() => {
    if (!cheia) return
    const antes = document.body.style.overflow, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setCheia(false) }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', esc)
    return () => { document.body.style.overflow = antes; window.removeEventListener('keydown', esc) }
  }, [cheia])

  if (erro) return <p className="text-sm text-[#B91C1C]">{erro}</p>
  const abrindo = !html || !pronto
  return (
    <div className={`flex flex-col bg-[#E9EDF0] overflow-hidden ${cheia ? 'fixed inset-0 !m-0 z-[310]' : 'relative h-[56vh] min-h-[340px] rounded-xl border border-[#E2E8F0]'}`}>
      {html && <iframe ref={quadro} title="Planta em 3D" sandbox="allow-scripts" srcDoc={html} className={`block w-full flex-1 min-h-0 transition-opacity duration-300 ${abrindo ? 'opacity-0' : 'opacity-100'}`} />}
      {abrindo && <p role="status" className="absolute inset-0 flex items-center justify-center text-sm text-[#475569]">Abrindo o 3D…</p>}
      {cheia && rodape && <div className="shrink-0 border-t border-[#CBD5E1] bg-white">{rodape}</div>}
      {!abrindo && <button type="button" onClick={() => setCheia(c => !c)} className={cheia ? 'shrink-0 min-h-12 pb-[env(safe-area-inset-bottom)] border-t border-[#CBD5E1] bg-white font-semibold text-[#1E293B] hover:bg-[#F1F5F9]' : 'absolute right-3 bottom-3 min-h-11 px-4 rounded-lg border border-[#CBD5E1] bg-white text-sm font-semibold text-[#1E293B] hover:bg-[#F1F5F9]'}>{cheia ? 'Fechar tela cheia' : 'Tela cheia'}</button>}
    </div>
  )
}
