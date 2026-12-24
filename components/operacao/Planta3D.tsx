'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { nomeEstado, num1, type Equip, type Leituras } from '@/lib/operacao/regras'

/** Desenho 3D da planta (arquivo privado, numa moldura isolada) com o estado de cada máquina. */
export default function Planta3D({ path, equips, leituras, sel, onEscolher }: { path: string; equips: Equip[]; leituras: Leituras | null; sel: string | null; onEscolher: (chave: string) => void }) {
  const quadro = useRef<HTMLIFrameElement>(null)
  const [html, setHtml] = useState('')
  const [erro, setErro] = useState('')
  const [pronto, setPronto] = useState(0)
  const [cheia, setCheia] = useState(false)
  const escolher = useRef(onEscolher); escolher.current = onEscolher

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
      if (e.data?.cag === 'pronto') setPronto(n => n + 1)
      if (e.data?.cag === 'tela') setCheia(e.data.cheia === true)
      if (e.data?.cag === 'escolhe' && typeof e.data.id === 'string') escolher.current(e.data.id)
    }
    window.addEventListener('message', ouve)
    return () => window.removeEventListener('message', ouve)
  }, [])

  useEffect(() => {
    if (!pronto) return
    const equip: Record<string, { nome: string; estado?: string; texto?: string }> = {}
    for (const e of equips) {
      const l = leituras?.[e.chave], t = l?.valores?.saida
      equip[e.chave] = { nome: e.nome, ...(l && e.ativo ? { estado: l.estado, texto: l.estado === 'ligado' && t != null ? `${num1(t)} °C` : nomeEstado(l.estado, e.grupo).toLowerCase() } : {}) }
    }
    quadro.current?.contentWindow?.postMessage({ cag: 'estado', equip, sel }, '*')
  }, [pronto, equips, leituras, sel])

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
      {!abrindo && <button type="button" onClick={() => setCheia(c => !c)} className={cheia ? 'shrink-0 min-h-12 pb-[env(safe-area-inset-bottom)] border-t border-[#CBD5E1] bg-white font-semibold text-[#1E293B] hover:bg-[#F1F5F9]' : 'absolute right-3 bottom-3 min-h-11 px-4 rounded-lg border border-[#CBD5E1] bg-white text-sm font-semibold text-[#1E293B] hover:bg-[#F1F5F9]'}>{cheia ? 'Fechar tela cheia' : 'Tela cheia'}</button>}
    </div>
  )
}
