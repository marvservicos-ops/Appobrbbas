'use client'

// Resumo de um dia em números e gráficos. Serve à tela do app e ao relatório do cliente (papel).
import { useState } from 'react'
import { num1, comUnidade } from '@/lib/operacao/regras'
import { fraseDoDia, horaMs, horas, lista, type MaquinaDia, type Resumo } from '@/lib/operacao/resumo'

// Falha também se distingue pela listra: impressa em preto e branco, a cor não basta
const FALHA = 'repeating-linear-gradient(135deg,#B91C1C 0 4px,#F3B4AE 4px 7px)'
const TEMA = {
  app: { agua: { entrada: '#D9730D', saida: '#2F55D4' }, fundo: { ligado: '#0F7A48', desligado: '#DCE2EA', falha: FALHA } as Record<string, string>,
    titulo: 'text-[#0F172A]', texto: 'text-[#475569]', fraco: 'text-[#64748B]', forte: 'border-[#CBD5E1]', leve: 'border-[#E2E8F0]', grade: '#E2E8F0', eixo: '#64748B' },
  // Identidade MARV v1.0 (lib/propostas/marca.ts): marinho, azul sinal, azul aço, concreto e grafite
  papel: { agua: { entrada: '#3C8DDB', saida: '#0A1A2F' }, fundo: { ligado: '#2C5A8A', desligado: '#D5DAE0', falha: FALHA } as Record<string, string>,
    titulo: 'text-[#0A1A2F]', texto: 'text-[#5A6573]', fraco: 'text-[#5A6573]', forte: 'border-[#D5DAE0]', leve: 'border-[#D5DAE0]', grade: '#E6E9ED', eixo: '#5A6573' },
}
type Tema = typeof TEMA.app
const NOME: Record<string, string> = { ligado: 'Ligado', desligado: 'Desligado', falha: 'Em falha' }
const HORA = 3600000

function marcas(r: Resumo): number[] {
  const n = (r.fim - r.ini) / HORA, p = n > 16 ? 4 : n > 9 ? 2 : 1
  return Array.from({ length: Math.floor(n / p) + 1 }, (_, i) => r.ini + i * p * HORA)
}
const rotulo = (r: Resumo, t: number) => { const h = Number(horaMs(t).slice(0, 2)); return `${h === 0 && t > r.ini ? 24 : h}h` }

function Agua({ m, r, faixa, t: tm, baixo }: { m: MaquinaDia; r: Resumo; faixa: [number, number]; t: Tema; baixo: boolean }) {
  const [foco, setFoco] = useState<number | null>(null)
  const L = 330, A = baixo ? 88 : 118, esq = 26, dir = 8, topo = 8, base = 18
  const x = (t: number) => esq + (t - r.ini) / (r.fim - r.ini) * (L - esq - dir), y = (v: number) => topo + (faixa[1] - v) / (faixa[1] - faixa[0]) * (A - topo - base)
  const pts = m.serie.filter(s => s.ligado && (s.valores.entrada != null || s.valores.saida != null))
  const ajuste = m.equip.campos.find(c => c.id === 'saida')?.ajuste ?? null, saida = m.faixas.find(f => f.campo.id === 'saida'), p = foco != null ? pts[foco] : null
  const passoY = faixa[1] - faixa[0] > (baixo ? 8 : 12) ? 5 : 2, ys = Array.from({ length: Math.floor(faixa[1] / passoY) - Math.ceil(faixa[0] / passoY) + 1 }, (_, i) => (Math.ceil(faixa[0] / passoY) + i) * passoY)
  // Linha só entre leituras seguidas com o chiller ligado: buraco não vira reta
  const grupos = (k: 'entrada' | 'saida') => {
    const out: { t: number; v: number }[][] = []
    let ant: { t: number; ok: boolean } | null = null
    for (const s of m.serie) {
      const v = s.valores[k], ok = s.ligado && v != null
      if (ok) { if (ant?.ok && s.t - ant.t <= r.passo) out[out.length - 1].push({ t: s.t, v }); else out.push([{ t: s.t, v }]) }
      ant = { t: s.t, ok }
    }
    return out
  }
  const mover = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), t = r.ini + ((e.clientX - b.x) / b.width * L - esq) / (L - esq - dir) * (r.fim - r.ini)
    let i = 0; pts.forEach((q, j) => { if (Math.abs(q.t - t) < Math.abs(pts[i].t - t)) i = j }); setFoco(i)
  }
  return (
    <figure className="min-w-0 break-inside-avoid">
      <figcaption className={`text-sm ${tm.texto} tabular-nums`}><span className={`block font-medium ${tm.titulo}`}>{m.equip.nome}</span>
        {p ? `Às ${horaMs(p.t)}: ${[p.valores.entrada != null && `entrada ${num1(p.valores.entrada)}`, p.valores.saida != null && `saída ${num1(p.valores.saida)} °C`].filter(Boolean).join(', ')}`
          : saida ? `Saída média ${num1(saida.media)} °C, de ${num1(saida.min)} a ${num1(saida.max)}` : m.serie.some(s => s.partida && s.valores.saida != null) ? 'Só leitura da partida' : 'Sem temperatura de saída'}</figcaption>
      <svg viewBox={`0 0 ${L} ${A}`} className="w-full h-auto mt-1 touch-pan-y" role="img" aria-label={`Temperatura da água no ${m.equip.nome}`} onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setFoco(null)}>
        {ys.map(v => <g key={v}><line x1={esq} x2={L - dir} y1={y(v)} y2={y(v)} stroke={tm.grade} /><text x={esq - 5} y={y(v) + 3.5} textAnchor="end" fontSize="10.5" fill={tm.eixo}>{v}</text></g>)}
        {marcas(r).map(t => <text key={t} x={x(t)} y={A - 4} textAnchor={t === r.fim ? 'end' : 'middle'} fontSize="10.5" fill={tm.eixo}>{rotulo(r, t)}</text>)}
        {ajuste != null && <line x1={esq} x2={L - dir} y1={y(ajuste)} y2={y(ajuste)} stroke={tm.eixo} strokeWidth="1.5" strokeDasharray="6 4" />}
        {ajuste != null && <text x={L - dir} y={y(ajuste) + 12} textAnchor="end" fontSize="10.5" fill={tm.eixo} stroke="#fff" strokeWidth="3" paintOrder="stroke">ajuste {num1(ajuste)}</text>}
        {(['entrada', 'saida'] as const).map(k => grupos(k).map((g, i) => g.length > 1
          ? <polyline key={k + i} points={g.map(q => `${x(q.t)},${y(q.v)}`).join(' ')} fill="none" stroke={tm.agua[k]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          : <circle key={k + i} cx={x(g[0].t)} cy={y(g[0].v)} r="4" fill={tm.agua[k]} stroke="#fff" strokeWidth="2" />))}
        {pts.filter(q => q.partida).map(q => (['entrada', 'saida'] as const).map(k => q.valores[k] != null && <circle key={k + q.t} cx={x(q.t)} cy={y(q.valores[k])} r="3.5" fill="#fff" stroke={tm.agua[k]} strokeWidth="2" />))}
        {p && <g><line x1={x(p.t)} x2={x(p.t)} y1={topo} y2={A - base} stroke="#94A3B8" />{(['entrada', 'saida'] as const).map(k => p.valores[k] != null && <circle key={k} cx={x(p.t)} cy={y(p.valores[k])} r="4.5" fill={tm.agua[k]} stroke="#fff" strokeWidth="2" />)}</g>}
      </svg>
    </figure>
  )
}

const Legenda = ({ itens, t: tm }: { itens: [string, React.CSSProperties][]; t: Tema }) => <ul className={`flex flex-wrap gap-x-4 gap-y-1 text-sm ${tm.texto}`}>{itens.map(([t, s]) => <li key={t} className="flex items-center gap-1.5"><span aria-hidden className="inline-block w-4 rounded-sm" style={{ height: 10, ...s }} />{t}</li>)}</ul>

export default function ResumoPainel({ r, papel = false, children }: { r: Resumo; papel?: boolean; children?: React.ReactNode }) {
  const tm = papel ? TEMA.papel : TEMA.app
  if (!r.feitas) return <><p className={papel ? 'text-base' : tm.texto}>{fraseDoDia(r)}</p>{children}</>
  const chillers = r.maquinas.filter(m => m.equip.grupo === 'chiller')
  const usadas = r.maquinas.filter(m => m.equip.grupo === 'chiller' || m.ligado || m.falha || r.emFalha.some(e => e.chave === m.equip.chave) || m.serie.some(s => s.ligado)), paradas = r.maquinas.filter(m => !usadas.includes(m))
  const agua = (m: MaquinaDia) => m.serie.filter(s => s.ligado).flatMap(s => [s.valores.entrada, s.valores.saida]).filter(v => v != null)
  const comAgua = chillers.filter(m => agua(m).length), partidas = comAgua.flatMap(m => m.serie.filter(s => s.partida && (s.valores.entrada != null || s.valores.saida != null)).map(s => `${m.equip.nome} às ${horaMs(s.t)}`))
  const vs = comAgua.flatMap(m => [...agua(m), m.equip.campos.find(c => c.id === 'saida')?.ajuste ?? null]).filter((v): v is number => v != null)
  const faixa: [number, number] = [Math.floor(Math.min(...vs) - 1), Math.ceil(Math.max(...vs) + 1)]
  const outras = r.maquinas.flatMap(m => m.faixas.filter(f => !(m.equip.grupo === 'chiller' && (f.campo.id === 'entrada' || f.campo.id === 'saida'))).map(f => ({ m, f })))
  const pos = (t: number) => Math.min(100, Math.max(0, (t - r.ini) / (r.fim - r.ini) * 100))
  const parcial = r.ate < r.fim, h3 = `font-syne ${papel ? 'font-bold' : 'font-semibold'} ${tm.titulo}`
  const numeros: [string, string, string][] = [
    ['Chillers que operaram', `${r.operaram.length} de ${chillers.length}`, ''],
    ['Saída de água, média', r.saidaMedia != null ? `${num1(r.saidaMedia)} °C` : partidas.length ? 'só partida' : 'sem leitura', ''],
    ['Equipamentos em falha', String(r.emFalha.length), ''],
    ['Leituras feitas', r.feitas >= r.esperadas ? String(r.feitas) : `${r.feitas} de ${r.esperadas}`, parcial ? `até ${horaMs(r.ate)}` : ''],
  ]
  const linha = papel ? 'grid-cols-[15rem_1fr_3rem] items-center leading-[18px] py-px' : 'grid-cols-[1fr_auto] sm:grid-cols-[13rem_1fr_4.5rem] items-center py-1.5'
  return (
    <div className={papel ? 'space-y-3.5' : 'space-y-7'}>
      <p className={`${papel ? 'text-[15px] !leading-snug' : 'text-base max-w-prose'} ${tm.titulo} leading-relaxed`}>{fraseDoDia(r)}</p>
      <dl className={`grid gap-x-6 gap-y-4 border-y ${tm.forte} ${papel ? 'grid-cols-4 py-2' : 'grid-cols-2 md:grid-cols-4 py-4'}`}>
        {numeros.map(([k, v, n]) => <div key={k}><dt className={`text-sm ${tm.texto}`}>{k}</dt><dd className={`text-2xl font-semibold ${tm.titulo} mt-0.5`}>{v}</dd>{n && <dd className={`text-sm ${tm.fraco}`}>{n}</dd>}</div>)}
      </dl>
      {children}

      <section className="break-inside-avoid">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 mb-2"><h3 className={h3}>O que funcionou no dia</h3>
          <Legenda t={tm} itens={[...Object.keys(NOME).filter(k => k !== 'falha' || r.emFalha.length).map((k): [string, React.CSSProperties] => [NOME[k], { background: tm.fundo[k] }]), ...(r.buracos.length ? [['Sem leitura', { height: 0, borderTop: '2px dotted #94A3B8', borderRadius: 0 }] as [string, React.CSSProperties]] : [])]} /></div>
        <ul>{usadas.map((m, i) => (
          <li key={m.equip.chave} className={`grid gap-x-3 ${linha} ${i && usadas[i - 1].equip.grupo !== m.equip.grupo ? (papel ? 'mt-1' : 'mt-2') : ''}`}>
            <span className={`text-sm ${tm.titulo} min-w-0`}>{m.equip.nome}</span>
            <span className={`text-sm tabular-nums text-right text-[#334155] ${papel ? 'order-3' : 'sm:order-3'}`}>{horas(m.ligado)}</span>
            <span className={`relative block ${papel ? 'h-3 order-2' : 'h-4 col-span-2 mt-1 sm:mt-0 sm:col-span-1 sm:order-2'}`}>
              {m.trechos.filter(t => pos(t.ate) > pos(t.de)).map(t => { const s = { left: `${pos(t.de)}%`, width: `calc(${pos(t.ate) - pos(t.de)}% - 1.5px)` }
                return t.estado ? <span key={t.de} title={`${NOME[t.estado]}, das ${horaMs(t.de)} às ${horaMs(t.ate)}`} className="absolute inset-y-0 rounded-sm" style={{ ...s, background: tm.fundo[t.estado] }} />
                  : <span key={t.de} title={`Sem leitura, das ${horaMs(t.de)} às ${horaMs(t.ate)}`} className="absolute top-1/2 border-t-2 border-dotted border-[#94A3B8]" style={s} /> })}
            </span>
          </li>))}
          <li aria-hidden className={`grid gap-x-3 ${linha} !py-0`}><span className={papel ? '' : 'hidden sm:block'} />
            <span className={`relative block h-5 ${papel ? '' : 'col-span-2 sm:col-span-1'}`}>{marcas(r).map((t, i, l) => <span key={t} className={`absolute text-xs ${tm.fraco} ${i === 0 ? '' : i === l.length - 1 && t === r.fim ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: `${pos(t)}%` }}>{rotulo(r, t)}</span>)}</span></li></ul>
        <div className={`text-sm ${tm.texto} mt-1 ${papel ? '[&>p]:inline [&>p]:mr-1' : 'space-y-1'}`}>
          {paradas.length > 0 && <p>Desligados em todas as leituras: {lista(paradas.map(m => m.equip.nome))}.</p>}
          {r.buracos.length > 0 && <p>Sem leitura {lista(r.buracos.map(b => `das ${horaMs(b.de)} às ${horaMs(b.ate, r.fim)}`))}.</p>}
          <p>Horas ligado estimadas pelas leituras: cada uma vale até a seguinte.</p>
        </div>
      </section>

      {comAgua.length > 0 && <section className="agua">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 mb-2 break-after-avoid"><h3 className={h3}>Temperatura da água gelada (°C)</h3>
          <Legenda t={tm} itens={[['Entrada no chiller', { height: 3, background: tm.agua.entrada }], ['Saída do chiller', { height: 3, background: tm.agua.saida }]]} /></div>
        <div className={`grid gap-x-8 gap-y-4 ${papel ? 'grid-cols-2' : 'md:grid-cols-2'}`}>{comAgua.map(m => <Agua key={m.equip.chave} t={tm} baixo={papel && comAgua.length > 2} m={m} r={r} faixa={faixa} />)}</div>
        {partidas.length > 0 && <p className={`text-sm ${tm.texto} mt-1`}>Fora da média, com o chiller recém-ligado e a água ainda gelando (ponto vazado): {lista(partidas)}.</p>}
      </section>}

      {outras.length > 0 && <section className="break-inside-avoid">
        <h3 className={`${h3} mb-1`}>Outras leituras</h3>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className={`text-left ${tm.texto} border-b ${tm.forte}`}><th className="font-medium py-1.5 pr-3">Equipamento</th><th className="font-medium py-1.5 pr-3">Leitura</th><th className="font-medium py-1.5 pr-3 text-right">Menor</th><th className="font-medium py-1.5 pr-3 text-right">Média</th><th className="font-medium py-1.5 text-right">Maior</th></tr></thead>
          <tbody>{outras.map(({ m, f }) => <tr key={m.equip.chave + f.campo.id} className={`border-b ${tm.leve}`}><td className="py-1.5 pr-3">{m.equip.nome}</td><td className="py-1.5 pr-3">{f.campo.nome}</td>{[f.min, f.media, f.max].map((v, i) => <td key={i} className="py-1.5 pr-3 last:pr-0 text-right tabular-nums whitespace-nowrap">{comUnidade(v, f.campo.un)}</td>)}</tr>)}</tbody></table></div>
      </section>}
    </div>
  )
}
