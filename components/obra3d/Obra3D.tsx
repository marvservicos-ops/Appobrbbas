'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAccess } from '@/lib/useAccess'
import { mensagemErro } from '@/lib/erros'
import { criarCena, type Camada, type Cena, type Vista } from '@/lib/obra3d/cena'
import { ST, SERVICO, lerDesenho, situacao, type Desenho, type Modelo, type Peca, type Servico, type Situacao } from '@/lib/obra3d/etapas'
import PainelLista from './PainelLista'
import PainelPeca from './PainelPeca'
import EditarPeca from './EditarPeca'
import PainelDesenho from './PainelDesenho'
import PainelResumo from './PainelResumo'
import './obra3d.css'

const VISTAS: [Vista, string][] = [['andar', 'Andar'], ['3d', 'De cima'], ['planta', 'Planta']]
const CAMADAS: [Camada, string, string][] = [
  ['exist', 'Instalação existente', ''], ['paredes', 'Paredes e pilares', 'so-voo'], ['forro', 'Malha do forro', 'so-voo'],
  ['moveis', 'Móveis', 'so-andar'], ['malha', 'Malha do forro', 'so-andar'], ['placas', 'Forro fechado', 'so-andar'], ['retirar', 'Instalações a retirar', ''],
]
const INICIAIS: Record<Camada, boolean> = { exist: true, paredes: true, forro: false, moveis: true, malha: true, placas: false, retirar: false }
const PAGINA = 1000

export default function Obra3D({ obraId }: { obraId: string }) {
  const [supabase] = useState(createClient)
  const { isAdmin, profile, loading: carregandoAcesso } = useAccess()
  const [obraNome, setObraNome] = useState('')
  const [modelos, setModelos] = useState<Modelo[] | null>(null)
  const [modeloId, setModeloId] = useState<string | null>(null)
  const [desenho, setDesenho] = useState<Desenho | null>(null)
  const [pecas, setPecas] = useState<Record<string, Peca>>({})
  const [falha, setFalha] = useState('')
  const [msg, setMsg] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  const [painel, setPainel] = useState<'normal' | 'editar' | 'desenho' | 'resumo'>('normal')
  const [servico, setServico] = useState<Servico | ''>('')
  const [stat, setStat] = useState<Situacao | ''>('')
  const [aberto, setAberto] = useState<Record<string, boolean>>({})
  const [vista, setVista] = useState<Vista>('3d')
  const [momento, setMomento] = useState<'final' | 'hoje'>('final')
  const [camadas, setCamadas] = useState(INICIAIS)
  const [mira, setMira] = useState<string | null>(null)
  const [ajuda, setAjuda] = useState(false)

  const caixa = useRef<HTMLDivElement>(null), mapa = useRef<HTMLCanvasElement>(null), joy = useRef<HTMLDivElement>(null), veu = useRef<HTMLDivElement>(null)
  const dica = useRef<HTMLDivElement>(null), lateral = useRef<HTMLElement>(null), menu = useRef<HTMLDetailsElement>(null), rolagem = useRef(0)
  const cena = useRef<Cena | null>(null), pecasRef = useRef(pecas), gravando = useRef(new Set<string>())
  pecasRef.current = pecas

  const modelo = modelos?.find(m => m.id === modeloId) ?? null
  const lista = useMemo(() => Object.values(pecas).sort((a, b) => a.ordem - b.ordem), [pecas])
  const peca = sel ? pecas[sel] : undefined

  // ---------- carregar
  const carregarModelos = useCallback(async (preferido?: string | null) => {
    const { data, error } = await supabase.from('obra_3d_modelos').select('*').eq('obra_id', obraId).order('created_at')
    if (error) {
      setFalha(error.code === 'PGRST205' || error.code === '42P01'
        ? 'A obra em 3D ainda não foi ativada no banco. Falta rodar a migração 2026_12_24_obra_3d.sql.'
        : mensagemErro(error, 'Não consegui abrir a obra em 3D'))
      return
    }
    const l = data as Modelo[]
    setModelos(l)
    setModeloId(m => (l.some(x => x.id === preferido) ? preferido! : l.some(x => x.id === m) ? m : l[0]?.id ?? null))
  }, [supabase, obraId])

  useEffect(() => {
    void carregarModelos()
    supabase.from('obras').select('titulo').eq('id', obraId).maybeSingle().then(({ data }) => setObraNome(data?.titulo ?? 'Obra'))
  }, [supabase, obraId, carregarModelos])

  const buscarPecas = useCallback(async (mid: string, desde?: string) => {
    const tudo: Peca[] = []
    for (let k = 0; ; k += PAGINA) {
      let q = supabase.from('obra_3d_pecas').select('*').eq('modelo_id', mid)
      if (desde) q = q.gt('updated_at', desde)
      const { data, error } = await q.order('id').range(k, k + PAGINA - 1)
      if (error) throw error
      tudo.push(...(data as Peca[]))
      if (data.length < PAGINA) return tudo
    }
  }, [supabase])

  const receber = useCallback((l: Peca[]) => {
    setPecas(p => {
      const novas = l.filter(x => p[x.chave]?.updated_at !== x.updated_at && !gravando.current.has(x.id))
      return novas.length ? { ...p, ...Object.fromEntries(novas.map(x => [x.chave, x])) } : p
    })
  }, [])

  const caminho = modelo?.arquivo_path
  useEffect(() => {
    setDesenho(null); setPecas({}); setSel(null); setFalha('')
    if (!modeloId || !caminho) return
    let atual = true
    Promise.all([
      buscarPecas(modeloId),
      supabase.storage.from('obra-3d').download(caminho).then(async ({ data, error }) => { if (error) throw error; return lerDesenho(await data.text()) }),
    ]).then(([l, d]) => {
      if (!atual) return
      setPecas(Object.fromEntries(l.map(x => [x.chave, x]))); setDesenho(d)
    }).catch(e => { if (atual) setFalha(mensagemErro(e, 'Não consegui abrir o desenho')) })
    return () => { atual = false }
  }, [supabase, modeloId, caminho, buscarPecas])

  // o que os outros marcaram chega sozinho
  useEffect(() => {
    if (!modeloId || !desenho) return
    const busca = () => {
      if (document.hidden) return
      const ultima = Object.values(pecasRef.current).reduce((m, x) => (x.updated_at > m ? x.updated_at : m), '')
      buscarPecas(modeloId, ultima ? new Date(Date.parse(ultima) - 10_000).toISOString() : undefined).then(receber).catch(() => { /* tenta de novo na próxima */ })
    }
    const t = setInterval(busca, 15_000)
    document.addEventListener('visibilitychange', busca)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', busca) }
  }, [modeloId, desenho, buscarPecas, receber])

  // ---------- cena
  const escolher = useCallback((chave: string | null, voar = false) => {
    setSel(s => { if (!s && chave && lateral.current) rolagem.current = lateral.current.scrollTop; return chave })
    setPainel('normal'); setMsg('')
    cena.current?.seleciona(chave, voar)
  }, [])

  useEffect(() => {
    if (!desenho || !caixa.current || !mapa.current || !joy.current || !veu.current) return
    let c: Cena
    try {
      c = criarCena({
        box: caixa.current, mapa: mapa.current, joy: joy.current, veu: veu.current, D: desenho, pecas: pecasRef.current,
        quando: {
          sel: escolher, mira: setMira, ajuda: setAjuda,
          dica: d => {
            const el = dica.current, p = d && pecasRef.current[d.id]
            if (!el) return
            el.hidden = !p
            if (p) { el.textContent = `${p.nome} · ${ST[situacao(p)].n}`; el.style.left = d.x + 'px'; el.style.top = d.y + 'px' }
          },
        },
      })
    } catch (e) { console.error(e); setFalha('Este aparelho não conseguiu abrir o 3D. Atualize o navegador ou tente em outro aparelho.'); return }
    cena.current = c
    if (process.env.NODE_ENV === 'development') (window as unknown as { __obra3d: Cena }).__obra3d = c
    // desenho só de retiradas (ex.: cobertura): sem esta camada a tela abriria vazia
    const soRetirar = desenho.itens.every(i => i.a === 'X')
    if (soRetirar) c.camada('retirar', true)
    setVista('3d'); setMomento('final'); setCamadas({ ...INICIAIS, retirar: soRetirar }); setMira(null); setAjuda(false)
    return () => { cena.current = null; c.destroi() }
  }, [desenho, escolher])

  useEffect(() => { cena.current?.atualiza(pecas) }, [pecas])
  useEffect(() => { cena.current?.filtra(servico ? SERVICO[servico].letra : '', stat) }, [servico, stat, desenho])
  // lista volta para onde estava; ficha abre no começo
  useEffect(() => { if (lateral.current) lateral.current.scrollTop = !sel && painel === 'normal' ? rolagem.current : 0 }, [sel, painel])

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) escolher(null) }
    const fora = (e: PointerEvent) => { if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false }
    window.addEventListener('keydown', tecla); document.addEventListener('pointerdown', fora)
    return () => { window.removeEventListener('keydown', tecla); document.removeEventListener('pointerdown', fora) }
  }, [escolher])

  function trocarVista(v: Vista) { setVista(v); setMira(null); cena.current?.vista(v) }
  function ligar(k: Camada, liga: boolean) { setCamadas(c => ({ ...c, [k]: liga })); cena.current?.camada(k, liga) }
  const onAberto = useCallback((g: string, a: boolean) => setAberto(o => (!!o[g] === a ? o : { ...o, [g]: a })), [])
  const onPeca = useCallback((c: string) => escolher(c, true), [escolher])
  const abrir = useCallback((q: 'desenho' | 'resumo') => { if (lateral.current) rolagem.current = lateral.current.scrollTop; setPainel(q) }, [])
  const onDesenho = useCallback(() => abrir('desenho'), [abrir]), onResumo = useCallback(() => abrir('resumo'), [abrir])
  const onModelo = useCallback((id: string) => { rolagem.current = 0; setModeloId(id) }, [])

  // ---------- gravar
  const mudar = useCallback(async (p: Peca, m: Partial<Pick<Peca, 'feitas' | 'interferencia' | 'observacao'>>) => {
    const poe = (x: Peca) => setPecas(t => (t[x.chave] ? { ...t, [x.chave]: x } : t))
    const antes = pecasRef.current[p.chave] ?? p
    setMsg(''); gravando.current.add(p.id); poe({ ...antes, ...m })
    try {
      let q = supabase.from('obra_3d_pecas').update(m).eq('id', p.id)
      if (m.feitas !== undefined) q = q.eq('feitas', p.feitas) // não passa por cima de quem marcou antes
      const { data, error } = await q.select('*').maybeSingle()
      if (error) throw error
      if (data) { poe(data as Peca); return true }
      const { data: atual, error: e2 } = await supabase.from('obra_3d_pecas').select('*').eq('id', p.id).maybeSingle()
      if (e2) throw e2
      poe((atual as Peca | null) ?? antes)
      setMsg('Outra pessoa acabou de mexer nesta peça. Já atualizei a tela: confira e marque de novo.')
      return false
    } catch (e) {
      poe(antes); setMsg(mensagemErro(e as Error, 'Não foi salvo')); return false
    } finally { gravando.current.delete(p.id) }
  }, [supabase])

  async function recarregarPecas() { if (modeloId) receber(await buscarPecas(modeloId).catch(e => { setMsg(mensagemErro(e, 'Não consegui atualizar')); return [] })) }

  // ---------- telas sem desenho
  const volta = <Link href={`/obras/${obraId}`} className="volta">‹ Voltar para a obra</Link>
  if (falha || (modelos && !modelo)) {
    return (
      <div className="o3" style={{ display: 'block', overflow: 'auto', background: '#fff' }}>
        <div style={{ maxWidth: 480, padding: 24 }}>
          {volta}
          {falha ? <p className="msg" role="alert">{falha}</p>
            : carregandoAcesso ? null
            : isAdmin ? <PainelDesenho obraId={obraId} modelo={null} pecas={[]} atual={null} onMudou={carregarModelos} />
            : <header><h1>Esta obra ainda não tem desenho 3D</h1><p>O administrador carrega o desenho depois que ele é preparado.</p></header>}
        </div>
      </div>
    )
  }

  const pMira = mira ? pecas[mira] : undefined
  const aviso = msg ? <p className="msg" role="alert">{msg}</p> : null
  return (
    <div className={`o3 ${vista === 'andar' ? 'andar' : ''} ${sel || painel === 'desenho' || painel === 'resumo' ? 'tem' : ''}`}>
      <section className="o3-painel" ref={lateral} aria-label="Peças da obra">
        {!desenho || !modelo ? <>{volta}<header><h1>{obraNome}</h1><p>Abrindo o desenho…</p></header></>
          : painel === 'desenho' ? <PainelDesenho key={modelo.id} obraId={obraId} modelo={modelo} pecas={lista} atual={desenho} onVoltar={() => setPainel('normal')} onMudou={async id => { await carregarModelos(id); if (id !== modelo.id) setPainel('normal') }} />
          : painel === 'resumo' ? <PainelResumo modelos={modelos!} onVoltar={() => setPainel('normal')} />
          : peca && painel === 'editar' ? <EditarPeca key={peca.id} peca={peca} todas={lista}
              distanciaDe={x => { const o = x.origem!, d = desenho.itens.find(i => i.id === peca.chave)?.d ?? o; return Math.hypot((o[0] + o[2] - d[0] - d[2]) / 2, (o[1] + o[3] - d[1] - d[3]) / 2) }}
              onSalvo={recarregarPecas} onFechar={() => setPainel('normal')} />
          : peca ? <>{aviso}<PainelPeca key={peca.id} peca={peca} isAdmin={isAdmin} usuarioId={profile?.id ?? null} distancia={distanciaAtual(peca, desenho)} camadaRetirar={camadas.retirar} mudar={mudar}
              onVoltar={() => escolher(null)} onEditar={() => setPainel('editar')} onMostrar={() => { ligar('retirar', true); cena.current?.foca(peca.chave) }} /></>
          : <PainelLista obraId={obraId} obraNome={obraNome} modelos={modelos!} modelo={modelo} pecas={lista} servico={servico} stat={stat} aberto={aberto} isAdmin={isAdmin} aviso={aviso}
              onModelo={onModelo} onServico={setServico} onStat={setStat} onAberto={onAberto} onPeca={onPeca} onDesenho={onDesenho} onResumo={onResumo} />}
      </section>
      <div className="o3-cena" ref={caixa}>
        <div className="o3-ctl" hidden={!desenho}>
          <div className="seg" role="group" aria-label="Vista">
            {VISTAS.map(([v, t]) => <button key={v} aria-pressed={vista === v} onClick={() => trocarVista(v)}>{t}</button>)}
          </div>
          <div className="seg" role="group" aria-label="Momento da obra">
            {([['final', 'Projeto pronto'], ['hoje', 'Como está hoje']] as const).map(([m, t]) => <button key={m} aria-pressed={momento === m} onClick={() => { setMomento(m); cena.current?.momento(m) }}>{t}</button>)}
          </div>
          <details className="cx" ref={menu}><summary>Camadas</summary>
            <div>{CAMADAS.map(([k, t, c]) => <label key={k} className={c}><input type="checkbox" checked={camadas[k]} onChange={e => ligar(k, e.target.checked)} />{t}</label>)}</div>
          </details>
          <button className="sol so-voo" onClick={() => cena.current?.verTudo()}>Ver tudo</button>
          {!!desenho?.ambientes?.length && (
            <select className="o3-ir sol so-andar" aria-label="Ir para um ambiente" value="" onChange={e => { const a = desenho.ambientes![+e.target.value]; cena.current?.irPara(a[1], a[2]) }}>
              <option value="">Ir para…</option>
              {desenho.ambientes.map((a, k) => <option key={k} value={k}>{a[0]}</option>)}
            </select>
          )}
        </div>
        <canvas ref={mapa} className="o3-mapa so-andar" aria-label="Mapa: toque para ir a um ponto" />
        <div ref={joy} className="o3-joy so-andar" aria-hidden="true"><i /></div>
        <i className="o3-ponto so-andar" />
        {pMira && vista === 'andar' && mira !== sel && <button className="o3-mira" onClick={() => escolher(mira)}><i className={`pt s-${situacao(pMira)}`} />{pMira.nome}<span>{ST[situacao(pMira)].n}</span></button>}
        <p className="o3-ajuda so-andar" hidden={!ajuda}>Arraste para olhar em volta e para cima. <b>Clique</b><em>Toque</em> no piso para ir até lá.<span> No teclado: W A S D ou setas, Shift para andar mais rápido.</span></p>
        <div ref={veu} className="o3-veu" />
        <div ref={dica} className="o3-dica" hidden />
        {!desenho && <p className="carregando">Abrindo o desenho…</p>}
      </div>
    </div>
  )
}

function distanciaAtual(p: Peca, d: Desenho) {
  const fim = d.itens.find(i => i.id === p.chave)?.d, o = p.origem
  return fim && o ? Math.hypot((o[0] + o[2] - fim[0] - fim[2]) / 2, (o[1] + o[3] - fim[1] - fim[3]) / 2) : 0
}
