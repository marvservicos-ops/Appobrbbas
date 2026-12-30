'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import RotuloProduto from '@/components/RotuloProduto'
import { CAMPOS_ROTULO, folhaA4, medidaCm, type RotuloProduto as Rotulo } from '@/lib/rotulos'
import { PrintCarregando, PrintNaoEncontrado } from '../../Estados'

const MAX = 60

export default function RotuloPrintPage() {
  const { id } = useParams<{ id: string }>()
  const [rotulo, setRotulo] = useState<Rotulo | null>(null)
  const [loading, setLoading] = useState(true)
  const [texto, setTexto] = useState('1')

  useEffect(() => {
    createClient().from('rotulos_produtos').select(CAMPOS_ROTULO).eq('id', id).maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error('Erro ao carregar rótulo', error)
        setRotulo(data as Rotulo | null)
        setLoading(false)
      })
  }, [id])

  if (loading) return <PrintCarregando texto="Preparando rótulo..." />
  if (!rotulo) return <PrintNaoEncontrado texto="Rótulo não encontrado." voltarHref="/estoque/rotulos" voltarTexto="Voltar aos rótulos" />

  const { largura_mm: w, altura_mm: h } = rotulo
  const folha = folhaA4(w, h)
  const quantidade = Math.min(MAX, Math.max(1, Math.floor(Number(texto)) || 1))
  const paginas = Array.from({ length: Math.ceil(quantidade / folha.porFolha) }, (_, i) => Math.min(folha.porFolha, quantidade - i * folha.porFolha))
  const esquerda = (folha.w - folha.colunas * w) / 2
  const topo = Math.min(15, (folha.h - folha.fileiras * h) / 2)

  return (
    <>
      <style>{`
        @page { size: ${folha.w}mm ${folha.h}mm; margin: 0; }
        .barra { position: sticky; top: 0; z-index: 10; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 12px 16px; background: #fff; border-bottom: 1px solid #E2E8F0; font-size: 14px; color: #374151; }
        .barra input { width: 72px; min-height: 44px; padding: 0 10px; border: 1px solid #CBD5E1; border-radius: 8px; font-size: 16px; }
        .barra button { min-height: 44px; padding: 0 16px; border-radius: 8px; border: 1px solid #CBD5E1; background: #fff; font-weight: 600; cursor: pointer; }
        .barra .imprimir { background: #4F7CFF; border-color: #4F7CFF; color: #fff; }
        .area { background: #E2E8F0; padding: 16px; overflow-x: auto; min-height: 100vh; }
        .a4 { position: relative; overflow: hidden; background: #fff; width: ${folha.w}mm; height: ${folha.h - 0.2}mm; margin: 0 auto 16px; }
        .grade { position: absolute; display: grid; }
        .regua { position: absolute; font: 3mm/1.5 Arial, sans-serif; color: #000; }
        .regua i { display: inline-block; width: 50mm; height: 2mm; border: .2mm solid #000; border-top: 0; margin-right: 2mm; box-sizing: border-box; }
        @media screen and (max-width: 900px) { .a4 { zoom: .45; } }
        @media print {
          html, body { background: #fff; }
          .barra { display: none; }
          .area { padding: 0; background: #fff; overflow: visible; min-height: 0; }
          .a4 { margin: 0; break-after: page; }
          .a4:last-child { break-after: auto; }
        }
      `}</style>
      <div className="barra">
        <label htmlFor="qtd">Quantos rótulos</label>
        <input id="qtd" type="number" min={1} max={MAX} value={texto} onChange={e => setTexto(e.target.value)} />
        {folha.porFolha > 1 && <button type="button" onClick={() => setTexto(String(folha.porFolha))}>Folha cheia ({folha.porFolha})</button>}
        <button type="button" className="imprimir" onClick={() => window.print()}>Imprimir / Salvar PDF</button>
        <span>Imprima em tamanho real (100%), folha A4 {folha.w > folha.h ? 'deitada' : 'em pé'}. O rótulo mede {medidaCm(rotulo)}.</span>
      </div>
      <div className="area">
        {paginas.map((n, p) => {
          const fileiras = Math.ceil(n / folha.colunas)
          const sobra = folha.h - topo - fileiras * h
          return (
            <div key={p} className="a4">
              <div className="grade" style={{ left: `${esquerda}mm`, top: `${topo}mm`, gridTemplateColumns: `repeat(${folha.colunas}, ${w}mm)` }}>
                {Array.from({ length: n }, (_, i) => <RotuloProduto key={i} dados={rotulo} />)}
                <Corte n={n} colunas={folha.colunas} w={w} h={h} />
              </div>
              {sobra >= 20 && (
                <p className="regua" style={{ left: `${esquerda}mm`, top: `${topo + fileiras * h + 5}mm`, margin: 0 }}><i />deve medir 5 cm</p>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

// Linhas de corte finas, uma só entre rótulos vizinhos
function Corte({ n, colunas, w, h }: { n: number; colunas: number; w: number; h: number }) {
  const segmentos = new Set<string>()
  for (let i = 0; i < n; i++) {
    const x = (i % colunas) * w, y = Math.floor(i / colunas) * h
    segmentos.add(`M${x} ${y}h${w}`).add(`M${x} ${y + h}h${w}`).add(`M${x} ${y}v${h}`).add(`M${x + w} ${y}v${h}`)
  }
  const cols = Math.min(n, colunas), fil = Math.ceil(n / colunas)
  return (
    <svg viewBox={`0 0 ${cols * w} ${fil * h}`} style={{ position: 'absolute', left: 0, top: 0, width: `${cols * w}mm`, height: `${fil * h}mm`, overflow: 'visible' }}>
      <path d={Array.from(segmentos).join('')} fill="none" stroke="#000" strokeWidth=".12" strokeDasharray="1 1.5" />
    </svg>
  )
}
