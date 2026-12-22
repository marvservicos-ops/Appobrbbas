'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { sanitizarNomeArquivo } from '@/lib/utils/nomeArquivo'
import { resumoDoDia, type HistoricoPeca } from '@/lib/obra3d/resumo'
import type { FotoPeca, Modelo, Peca } from '@/lib/obra3d/etapas'

const BUCKET = 'obra-3d', PAGINA = 1000
type Foto = FotoPeca & { nome: string }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function outroDia(data: string, n: number) { const d = new Date(`${data}T12:00`); d.setDate(d.getDate() + n); return iso(d) }

/** Texto e fotos do dia para levar ao Diário de Obra, onde o RDO é feito. */
export default function PainelResumo({ modelos, onVoltar }: { modelos: Modelo[]; onVoltar: () => void }) {
  const [supabase] = useState(createClient)
  const [hoje] = useState(() => iso(new Date()))
  const [data, setData] = useState(hoje)
  const [texto, setTexto] = useState('')
  const [desfeitas, setDesfeitas] = useState(0)
  const [fotos, setFotos] = useState<Foto[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const campo = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    let atual = true
    const de = new Date(`${data}T00:00`).toISOString(), ate = new Date(`${outroDia(data, 1)}T00:00`).toISOString()
    async function tudo<T>(pagina: (a: number, b: number) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>) {
      const l: T[] = []
      for (let k = 0; ; k += PAGINA) {
        const { data: d, error } = await pagina(k, k + PAGINA - 1)
        if (error) throw error
        l.push(...(d as T[]))
        if ((d as T[]).length < PAGINA) return l
      }
    }
    async function carregar() {
      setCarregando(true); setErro(''); setAviso('')
      try {
        // busca de novo no banco: outra pessoa pode ter marcado há poucos segundos
        const [pecas, historico, fs] = await Promise.all([
          tudo<Peca>((a, b) => supabase.from('obra_3d_pecas').select('*').in('modelo_id', modelos.map(m => m.id)).order('id').range(a, b)),
          tudo<HistoricoPeca>((a, b) => supabase.from('obra_3d_historico').select('*').gte('created_at', de).lt('created_at', ate).order('id').range(a, b)),
          tudo<FotoPeca>((a, b) => supabase.from('obra_3d_fotos').select('*').gte('created_at', de).lt('created_at', ate).order('created_at').range(a, b)),
        ])
        const nomes = new Map(pecas.map(p => [p.id, p.nome]))
        const daObra: Foto[] = fs.filter(f => nomes.has(f.peca_id)).map(f => ({ ...f, nome: nomes.get(f.peca_id)! }))
        if (daObra.length) {
          const { data: links, error } = await supabase.storage.from(BUCKET).createSignedUrls(daObra.map(f => f.path), 3600)
          if (error) throw error
          daObra.forEach(f => { f.url = links?.find(l => l.path === f.path)?.signedUrl ?? undefined })
        }
        if (!atual) return
        const r = resumoDoDia(data, modelos, pecas, historico)
        setTexto(r.texto); setDesfeitas(r.desfeitas); setFotos(daObra)
      } catch (e) {
        if (atual) { setTexto(''); setDesfeitas(0); setFotos([]); setErro(mensagemErro(e as Error, 'Não consegui montar o resumo')) }
      } finally { if (atual) setCarregando(false) }
    }
    void carregar()
    return () => { atual = false }
  }, [supabase, data, modelos])

  // o campo mostra o texto inteiro, sem rolagem dentro da rolagem
  useEffect(() => { const c = campo.current; if (c) { c.style.height = 'auto'; c.style.height = c.scrollHeight + 2 + 'px' } }, [texto, carregando])

  async function copiar() {
    try { await navigator.clipboard.writeText(texto); setAviso('Copiado. Agora é só colar no Diário de Obra.') }
    catch { campo.current?.focus(); campo.current?.select(); setAviso('Não consegui copiar sozinho. O texto está selecionado: use o Copiar do aparelho.') }
  }
  const baixar = (f: Foto, k: number) => f.url && `${f.url}&download=${encodeURIComponent(sanitizarNomeArquivo(`${data} ${f.nome} ${k + 1}.${f.path.split('.').pop()}`))}`

  return (
    <>
      <div className="topo"><button className="b0" onClick={onVoltar}>‹ Todas as peças</button></div>
      <header><h1>Resumo do dia</h1><p>Texto pronto para colar no RDO, a partir do que foi marcado aqui.</p></header>
      <div className="dia">
        <button aria-label="Dia anterior" onClick={() => setData(outroDia(data, -1))}>‹</button>
        <input type="date" aria-label="Dia" value={data} max={hoje} onChange={e => { if (e.target.value) setData(e.target.value) }} />
        <button aria-label="Dia seguinte" disabled={data >= hoje} onClick={() => setData(outroDia(data, 1))}>›</button>
      </div>
      {erro && <p className="msg" role="alert">{erro}</p>}
      {carregando ? <p className="vazio">Montando o resumo…</p> : !erro && (
        <>
          {texto ? (
            <>
              <textarea ref={campo} className="res" aria-label="Texto do resumo" value={texto} onChange={e => { setTexto(e.target.value); setAviso('') }} />
              <div className="acoes"><button className="b1" onClick={copiar}>Copiar texto</button></div>
              <p className="ok" role="status">{aviso}</p>
            </>
          ) : <p className="vazio">Nada foi marcado neste dia.</p>}
          {desfeitas > 0 && <p className="mov">{desfeitas === 1 ? 'Uma etapa de outro dia foi desmarcada' : `${desfeitas} etapas de outros dias foram desmarcadas`} neste dia. Isso não entra no texto.</p>}
          {!!fotos.length && (
            <>
              <h2>Fotos do dia</h2>
              <p className="mov" style={{ margin: '0 0 8px' }}>Toque na foto para baixar.</p>
              <div className="fotos">
                {fotos.map((f, k) => (
                  <figure key={f.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <a href={baixar(f, k)} aria-label={`Baixar foto de ${f.nome}`} title={f.nome}><img src={f.url} alt={`${f.nome}, foto ${k + 1}`} /></a>
                  </figure>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </>
  )
}
