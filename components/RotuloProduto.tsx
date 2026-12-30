'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import localFont from 'next/font/local'
import { linhas, type DadosRotulo } from '@/lib/rotulos'

const archivo = localFont({
  src: [
    { path: '../public/propostas/fontes/archivo-latin-400-normal.woff', weight: '400' },
    { path: '../public/propostas/fontes/archivo-latin-500-normal.woff', weight: '500' },
    { path: '../public/propostas/fontes/archivo-latin-600-normal.woff', weight: '600' },
    { path: '../public/propostas/fontes/archivo-latin-700-normal.woff', weight: '700' },
  ],
})

// Rótulo para colar em borrifador, galão ou pote: identidade v1.0 só em preto, sem fundo
// cheio nem cinza, para gastar pouco toner. Todo tamanho de texto é multiplicado por --k,
// que o componente ajusta até o conteúdo caber na medida pedida.
const CSS = `
  .rot { background: #fff; color: #000; display: flex; overflow: hidden; padding: 4.5mm; box-sizing: border-box; line-height: 1.26; font-size: calc(var(--k) * 2.3mm); text-align: left; }
  .rot * { margin: 0; padding: 0; box-sizing: border-box; }
  .rot p, .rot h3, .rot h4, .rot li { font-family: inherit; color: #000; }
  .rot section { display: flex; flex-direction: column; justify-content: space-between; gap: calc(var(--k) * 1mm); min-width: 0; }
  .rot-frente { width: max(47.5mm, 40%); flex: none; }
  .rot-verso { flex: 1; margin-left: 4mm; padding-left: 4mm !important; border-left: .2mm solid #000; }
  .rot-pilha { flex-direction: column; }
  .rot-pilha .rot-frente { width: 100%; }
  .rot-pilha .rot-verso { flex: 1 0 auto; margin: 2.5mm 0 0; padding: 2.5mm 0 0 !important; border-left: 0; border-top: .2mm solid #000; }
  .rot img { width: 42mm; height: 10mm; max-width: none; display: block; }
  .rot h3 { font-size: calc(var(--k) * 5.6mm); line-height: 1.04; font-weight: 600; letter-spacing: -.01em; }
  .rot .rot-desc { font-size: calc(var(--k) * 2.85mm); font-weight: 600; margin-top: calc(var(--k) * 1.4mm); }
  .rot .rot-dest { font-size: calc(var(--k) * 2.5mm); line-height: 1.38; margin-top: calc(var(--k) * 1mm); }
  .rot .rot-campo { display: flex; align-items: flex-end; height: 5mm; font-size: 2.4mm; font-weight: 500; }
  .rot .rot-campo span { width: 16mm; }
  .rot .rot-campo i { flex: 1; border-bottom: .2mm solid #000; }
  .rot h4 { font-size: calc(var(--k) * 2.6mm); font-weight: 700; margin-bottom: calc(var(--k) * .5mm); }
  .rot ol { list-style: decimal; padding-left: calc(var(--k) * 3mm); }
  .rot li::marker { font-weight: 700; }
  .rot b { font-weight: 600; }
  .rot .rot-cuidado { border: .3mm solid #000; border-radius: 1mm; padding: calc(var(--k) * 1.1mm) calc(var(--k) * 1.5mm); }
  .rot .rot-fone { font-size: calc(var(--k) * 3.1mm); font-weight: 700; margin-top: calc(var(--k) * .5mm); }
  .rot .rot-rodape { font-size: calc(var(--k) * 2.1mm); line-height: 1.22; }
`

const K_MIN = 0.7
/** Abaixo disto o texto corrido fica menor que 2 mm e é ruim de ler no frasco. */
const K_LEGIVEL = 0.87

export type AjusteRotulo = 'ok' | 'pequeno' | 'nao_cabe'

export default function RotuloProduto({ dados, onAjuste }: { dados: DadosRotulo; onAjuste?: (a: AjusteRotulo) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const avisar = useRef(onAjuste)
  avisar.current = onAjuste
  const [fontePronta, setFontePronta] = useState(false)
  const { largura_mm: w, altura_mm: h } = dados

  useLayoutEffect(() => {
    let ativo = true
    document.fonts.ready.then(() => { if (ativo) setFontePronta(true) })
    return () => { ativo = false }
  }, [])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const partes = [el, ...Array.from(el.querySelectorAll<HTMLElement>('section'))]
    const cabe = () => partes.every(p => p.scrollHeight <= p.clientHeight + 1 && p.scrollWidth <= p.clientWidth + 1)
    // Rótulo maior que o modelo (120 x 64) pode ter letra maior
    let k = Math.min(1.6, Math.max(1, Math.sqrt((w * h) / (120 * 64))))
    el.style.setProperty('--k', String(k))
    while (!cabe() && k > K_MIN) {
      k = Math.max(K_MIN, k - 0.02)
      el.style.setProperty('--k', k.toFixed(3))
    }
    avisar.current?.(!cabe() ? 'nao_cabe' : k < K_LEGIVEL ? 'pequeno' : 'ok')
  }, [dados, w, h, fontePronta])

  const passos = linhas(dados.modo_usar)
  const cuidado = linhas(dados.cuidado)
  const socorros = linhas(dados.primeiros_socorros)
  const destaques = linhas(dados.destaques)
  const temVerso = passos.length > 0 || cuidado.length > 0 || socorros.length > 0 || !!dados.telefone_emergencia || !!dados.rodape

  return (
    <div ref={ref} className={`rot ${w < 110 ? 'rot-pilha' : ''} ${archivo.className}`} style={{ width: `${w}mm`, height: `${h}mm`, ['--k' as string]: 1 }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <section className="rot-frente" style={temVerso ? undefined : { width: '100%' }}>
        <img src="/marv-assinatura-compacta-preto.svg" alt="MARV" />
        <div>
          <h3>{juntarCurtas(dados.nome || 'Nome do produto')}</h3>
          {dados.descricao && <p className="rot-desc">{dados.descricao}</p>}
          {destaques.length > 0 && <div className="rot-dest">{destaques.map((d, i) => <p key={i}>{d}</p>)}</div>}
        </div>
        <div>
          {['Envasado em', 'Lote', 'Validade'].map(c => <p key={c} className="rot-campo"><span>{c}</span><i /></p>)}
        </div>
      </section>
      {temVerso && (
        <section className="rot-verso">
          {passos.length > 0 && (
            <div>
              <h4>Modo de usar</h4>
              {passos.length === 1 ? <p>{passos[0]}</p> : <ol>{passos.map((p, i) => <li key={i}>{p}</li>)}</ol>}
            </div>
          )}
          {cuidado.length > 0 && (
            <div className="rot-cuidado">
              <h4>{dados.cuidado_titulo || 'Cuidado!'}</h4>
              {cuidado.map((c, i) => <p key={i}>{c}</p>)}
            </div>
          )}
          {(socorros.length > 0 || dados.telefone_emergencia) && (
            <div>
              <h4>{socorros.length > 0 ? 'Primeiros socorros' : 'Emergência'}</h4>
              {socorros.length > 0 && <p>{socorros.map((s, i) => <Socorro key={i} texto={s} />)}</p>}
              {dados.telefone_emergencia && <p className="rot-fone">{dados.telefone_emergencia}</p>}
            </div>
          )}
          {dados.rodape && <p className="rot-rodape">{dados.rodape}</p>}
        </section>
      )}
    </div>
  )
}

// Palavra curta não se separa da seguinte: "3 em 1" desce inteiro para a outra linha
const juntarCurtas = (nome: string) =>
  nome.split(' ').reduce((ate, p, i, todas) => ate + (todas[i - 1].length <= 2 ? '\u00a0' : ' ') + p)

// "Ingestão: não provoque vômito." sai com a situação em destaque
function Socorro({ texto }: { texto: string }) {
  const m = texto.match(/^([^:]{1,40}:)\s+(.+)$/)
  return m ? <><b>{m[1]}</b> {m[2]} </> : <>{texto} </>
}
