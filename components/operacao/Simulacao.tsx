'use client'

// Simulação: liga e desliga máquinas numa cópia da operação e mostra se a planta dá conta. Nada é gravado.
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { formatarMoeda, parseNumeroBR } from '@/lib/numero'
import { formatarData } from '@/lib/datas'
import { ESTADOS, GRUPOS, horaDe, nomeEstado, num1, type Equip, type Estado, type Leituras, type Planta, type Ronda } from '@/lib/operacao/regras'
import { KW_POR_TR, capacidadeTR, cargaMedida, cenarioDe, comoLeituras, ligar, maiorCarga, melhorCombinacao, parar, seParar, simular, type CargaMedida, type Cenario, type RondaCurta } from '@/lib/operacao/simulacao'
import Avisos from './Avisos'
import Planta3D from './Planta3D'

const COR: Record<Estado, string> = { ligado: 'bg-[#D7F2E3] text-[#0B5E37]', desligado: 'bg-[#E2E8F0] text-[#334155]', falha: 'bg-[#FEE2E2] text-[#8F1A12]' }
const tr = (n: number) => `${Math.round(n)} TR`
const lista = (l: string[]) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`
const nomes = (l: Equip[]) => lista(l.map(e => e.nome))
const positivo = (t: string) => { const n = parseNumeroBR(t); return n > 0 ? n : null }
const texto = (n: number | null | undefined) => n == null ? '' : String(n).replace('.', ',')
const tempo = (horas: number) => { const m = Math.max(1, Math.round(horas * 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` }

const MESES = 12, PAGINA = 1000
/** Leituras dos chillers nos últimos meses, em páginas (o banco devolve até mil por vez). */
async function historico(plantaId: string, equips: Equip[]): Promise<RondaCurta[]> {
  const cs = equips.filter(e => e.grupo === 'chiller').map(e => e.chave), desde = new Date()
  desde.setMonth(desde.getMonth() - MESES)
  const out: RondaCurta[] = []
  for (let de = 0; cs.length; de += PAGINA) {
    const { data, error } = await createClient().from('operacao_rondas').select(`feita_em, ${cs.map(c => `${c}:leituras->${c}`).join(', ')}`)
      .eq('planta_id', plantaId).gte('feita_em', desde.toISOString()).order('feita_em', { ascending: false }).order('id').range(de, de + PAGINA - 1)
    if (error) throw error
    const l = data as unknown as ({ feita_em: string } & Leituras)[]
    for (const { feita_em, ...leituras } of l) out.push({ feita_em, leituras: leituras as Leituras })
    if (l.length < PAGINA) break
  }
  return out
}
type Origem = 'leitura' | 'maior' | 'chute' | 'digitada'

/** O que a medição não garante, em uma frase. */
function ressalva(m: CargaMedida): string {
  const p: string[] = []
  if (m.suspeita) p.push('Este valor passa da capacidade de placa: confira as temperaturas da leitura ou a vazão cadastrada.')
  if (m.acima.length) p.push(`A água de ${nomes(m.acima)} saía acima do ajuste, então o prédio provavelmente pedia mais do que isto.`)
  else if (m.semAjuste.length) p.push(`Sem a temperatura de ajuste de ${nomes(m.semAjuste)} no cadastro, não dá para saber se o prédio pedia mais.`)
  else if (!m.fora.length && !m.suspeita) p.push('A água saía no ajuste, então o prédio pedia perto disto.')
  if (m.fora.length) p.push(`${nomes(m.fora)} não ${m.fora.length > 1 ? 'entraram' : 'entrou'} na conta, por falta de vazão ou de temperatura.`)
  return p.join(' ')
}

function Seletor({ e, estado, onMudar }: { e: Equip; estado: Estado; onMudar: (s: Estado) => void }) {
  return (
    <div role="group" aria-label={`Estado de ${e.nome}`} className="inline-flex rounded-lg border border-[#CBD5E1] overflow-hidden shrink-0">
      {ESTADOS.map(s => <button key={s.id} type="button" aria-pressed={estado === s.id} onClick={() => onMudar(s.id)}
        className={`min-h-11 px-2.5 text-sm border-l first:border-l-0 border-[#CBD5E1] whitespace-nowrap ${estado === s.id ? `font-semibold ${COR[s.id]}` : 'bg-white text-[#475569] hover:bg-[#F8FAFC]'}`}>{nomeEstado(s.id, e.grupo)}</button>)}
    </div>
  )
}

export default function Simulacao({ planta, equips, ultima, onVoltar }: { planta: Planta; equips: Equip[]; ultima: Ronda | null; onVoltar: () => void }) {
  // A tela de trás se atualiza sozinha a cada 30 s; a simulação parte de um retrato e não pode mudar no meio
  const [{ ativos, partida, medida, instalada, leitura }] = useState(() => {
    const ativos = equips.filter(e => e.ativo)
    return { ativos, leitura: ultima, partida: cenarioDe(ativos, ultima?.leituras ?? null), medida: cargaMedida(ativos, ultima?.leituras ?? null), instalada: ativos.reduce((s, e) => s + (capacidadeTR(e) ?? 0), 0) }
  })
  const [c, setC] = useState<Cenario>(partida)
  const [carga, setCarga] = useState(() => String(Math.round(medida?.tr ?? instalada / 2)))
  const [origem, setOrigem] = useState<Origem>(medida ? 'leitura' : 'chute')
  const [hist, setHist] = useState<ReturnType<typeof maiorCarga> | 'erro' | null>(null)
  const [volume, setVolume] = useState(texto(planta.volume_agua)), [tarifa, setTarifa] = useState(texto(planta.tarifa)), [horas, setHoras] = useState('10')
  const [sel, setSel] = useState<string | null>(null), [recado, setRecado] = useState('')

  useEffect(() => {
    let vivo = true
    historico(planta.id, ativos).then(l => { if (vivo) setHist(maiorCarga(ativos, l)) }, () => { if (vivo) setHist('erro') })
    return () => { vivo = false }
  }, [planta.id, ativos])
  const h = hist === 'erro' ? null : hist, maior = h?.maior ?? null
  // Sem medição na última leitura, o maior valor já medido é melhor ponto de partida que um chute
  useEffect(() => { if (maior && origem === 'chute') { setCarga(String(Math.round(maior.tr))); setOrigem('maior') } }, [maior, origem])
  const pedeMais = Boolean((origem === 'leitura' ? medida : origem === 'maior' ? maior : null)?.acima.length)
  const digitar = (v: string) => { setCarga(v); setOrigem('digitada') }

  const nCarga = Math.max(0, parseNumeroBR(carga) || 0), nVolume = positivo(volume), nTarifa = positivo(tarifa), nHoras = Math.min(24, positivo(horas) ?? 0)
  const p = useMemo(() => ({ carga: nCarga, volume: nVolume }), [nCarga, nVolume])
  const r = useMemo(() => simular(ativos, c, p), [ativos, c, p])
  const antes = useMemo(() => simular(ativos, partida, p), [ativos, partida, p])
  const noPico = maior && Math.round(maior.tr) !== Math.round(nCarga) ? r.capacidade - maior.tr : null
  const paradas = useMemo(() => seParar(ativos, c, p), [ativos, c, p])
  const leituras = useMemo(() => comoLeituras(c), [c])

  const mudar = (e: Equip, s: Estado) => { setRecado(''); setC(a => s === 'ligado' ? ligar(ativos, a, e.chave) : parar(ativos, a, e.chave, s)) }
  function sugerir() {
    const m = melhorCombinacao(ativos, c, p)
    if (!m) { setRecado('Nenhum chiller disponível para sugerir.'); return }
    setC(m.cenario)
    const l = ativos.filter(e => e.grupo === 'chiller' && m.cenario[e.chave] === 'ligado')
    setRecado(!m.atende ? 'Nem com todos os chillers disponíveis dá para cobrir esta carga. Liguei todos.' : l.length ? `Menor consumo para ${tr(nCarga)}: ${nomes(l)}.` : 'Sem carga, nenhum chiller precisa ficar ligado.')
  }

  const mudou = ativos.some(e => c[e.chave] !== partida[e.chave]), escolhido = ativos.find(e => e.chave === sel) ?? null
  const falta = r.folga < 0, topo = Math.max(instalada, nCarga, 1), dif = r.kw - antes.kw, estimaChiller = r.estimados.some(e => e.grupo === 'chiller')
  const semTR = ativos.filter(e => e.grupo === 'chiller' && capacidadeTR(e) == null)

  if (!instalada) return (
    <div className="space-y-4 pb-20">
      <button onClick={onVoltar} className="flex items-center gap-1.5 min-h-11 text-sm text-[#475569] hover:text-[#0F172A]"><ArrowLeft size={16} aria-hidden /> Voltar para a operação</button>
      <p className="card text-sm text-[#475569]">Para simular, preencha a capacidade dos chillers em TR (por exemplo, 100 TR) em Configurar, na lista de equipamentos.</p>
    </div>
  )
  return (
    <div className="space-y-6 pb-20">
      <button onClick={onVoltar} className="flex items-center gap-1.5 min-h-11 text-sm text-[#475569] hover:text-[#0F172A]"><ArrowLeft size={16} aria-hidden /> Voltar para a operação</button>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-prose"><h2 className="font-syne font-bold text-xl text-[#0F172A]">Simular operação</h2>
          <p className="text-sm text-[#475569] mt-1">{leitura ? `Parte da leitura de ${formatarData(leitura.feita_em)} às ${horaDe(leitura.feita_em)}.` : 'Ainda não há leitura, então tudo começa desligado.'} Nada muda na planta nem nas leituras.</p></div>
        <div className="flex flex-wrap gap-2"><button className="btn-primary" onClick={sugerir}>Sugerir combinação</button>
          {mudou && <button className="btn-secondary" onClick={() => { setC(partida); setRecado('') }}>Voltar ao início</button>}</div>
      </div>
      {recado && <p role="status" className="text-sm bg-[#EEF2FF] text-[#1E3A8A] rounded-lg px-3 py-2.5">{recado}</p>}

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <section className="card space-y-5 min-w-0">
          <div>
            <label htmlFor="sim-carga" className="block text-sm font-medium text-[#334155]">Carga térmica informada</label>
            <div className="flex items-center gap-3 mt-1">
              <input type="range" aria-label="Carga térmica em TR" className="flex-1 min-w-0 h-11 accent-[#4F7CFF]" min={0} max={Math.ceil(instalada * 1.2)} value={Math.min(nCarga, Math.ceil(instalada * 1.2))} onChange={e => digitar(e.target.value)} />
              <span className="flex items-center gap-1.5 text-sm text-[#475569]"><input id="sim-carga" className="field !w-20 text-right" inputMode="decimal" value={carga} onChange={e => digitar(e.target.value)} /> TR</span>
            </div>
            {(medida || maior) && <div className="flex flex-wrap gap-2 mt-2">
              {([['leitura', 'Última leitura', medida], ['maior', 'Maior medida', maior]] as const).map(([o, t, m]) => m && <button key={o} type="button" aria-pressed={origem === o} onClick={() => { setCarga(String(Math.round(m.tr))); setOrigem(o) }}
                className={`min-h-11 px-3 rounded-lg border text-sm ${origem === o ? 'border-[#4F7CFF] bg-[#EEF2FF] text-[#1E3A8A] font-semibold' : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F8FAFC]'}`}>{t}: {tr(m.tr)}</button>)}
            </div>}
            <p className={`text-sm mt-2 ${origem === 'chute' ? 'text-[#92400E]' : 'text-[#475569]'}`}><span className="font-semibold">{
              origem === 'leitura' ? 'Medida na última leitura.' : origem === 'maior' ? `Medida em ${formatarData(maior!.em)} às ${horaDe(maior!.em)}, a maior dos últimos ${MESES} meses.` : origem === 'digitada' ? 'Digitada por você, não medida.' : 'Chute, não medida.'}</span>{' '}
              {origem === 'leitura' ? ressalva(medida!) : origem === 'maior' ? ressalva(maior!) : origem === 'chute' ? (hist ? 'Nenhuma leitura permite calcular a carga, então comecei com metade da capacidade instalada. Ajuste.' : 'Procurando medições no histórico…') : ''}</p>
            {hist === 'erro' && <p className="text-sm text-[#92400E] mt-1">Não consegui buscar o histórico de leituras. Volte e abra a simulação de novo.</p>}
            {h && h.suspeitas > 0 && <p className="text-sm text-[#64748B] mt-1">{h.suspeitas === 1 ? '1 leitura ficou' : `${h.suspeitas} leituras ficaram`} fora do histórico por passar da capacidade de placa. Confira as temperaturas digitadas.</p>}
          </div>

          <div role="status" aria-live="polite">
            <p className={`font-syne font-bold text-2xl ${falta ? 'text-[#B42318]' : pedeMais ? 'text-[#92400E]' : 'text-[#0B5E37]'}`}>{!r.capacidade ? (nCarga ? 'Sem água gelada' : 'Chillers parados') : falta ? `Faltam ${tr(-r.folga)} para a carga informada` : `Cobre a carga informada${pedeMais ? ', mas o prédio pode pedir mais' : ''}`}</p>
            <p className="text-sm text-[#475569] mt-1">{!falta && r.capacidade > 0 && <span className="font-semibold text-[#0F172A]">Folga de {tr(r.folga)}. </span>}Produzindo até {tr(r.capacidade)} de {tr(instalada)} instaladas.{r.chillers.some(m => m.tr) && ` Chillers a ${Math.round(r.chillers.find(m => m.tr)!.uso * 100)}% da capacidade.`}</p>
            <div className="relative h-4 mt-3 rounded bg-[#E2E8F0]" aria-hidden>
              <div className={`h-full rounded ${falta ? 'bg-[#F0887E]' : 'bg-[#5CC48D]'}`} style={{ width: `${r.capacidade / topo * 100}%` }} />
              <div className="absolute -top-1 -bottom-1 w-0.5 bg-[#0F172A]" style={{ left: `min(calc(100% - 2px), ${nCarga / topo * 100}%)` }} />
            </div>
            <p className="text-sm text-[#64748B] mt-2">A cor é o que os chillers ligados conseguem. O traço é a carga.</p>
            {noPico != null && r.capacidade > 0 && <p className="text-sm text-[#0F172A] mt-2">Na maior carga já medida ({tr(maior!.tr)}), {noPico >= 0 ? `ainda sobrariam ${tr(noPico)}` : `faltariam ${tr(-noPico)}`}.</p>}
            {falta && <p className="text-sm text-[#0F172A] mt-2">{r.aquece ? `Neste ritmo, a água esquenta cerca de ${num1(r.aquece)} °C por hora: 5 °C a mais em ${tempo(5 / r.aquece)}.` : 'Informe o volume de água do circuito, abaixo, para ver em quanto tempo ela esquenta.'}</p>}
          </div>

          <dl className="border-t border-[#E2E8F0] pt-4 grid grid-cols-2 gap-4">
            <div><dt className="text-sm text-[#64748B]">Consumo {r.estimados.length > 0 && '(estimado)'}</dt><dd className="font-syne font-semibold text-lg text-[#0F172A]">{Math.round(r.kw)} kW</dd>
              {mudou && <dd className="text-sm text-[#475569]">{Math.abs(dif) < 0.5 ? 'igual ao início' : `${Math.round(Math.abs(dif))} kW a ${dif > 0 ? 'mais' : 'menos'} que no início`}</dd>}</div>
            <div><dt className="text-sm text-[#64748B]">Custo por dia</dt><dd className="font-syne font-semibold text-lg text-[#0F172A]">{nTarifa && nHoras ? formatarMoeda(r.kw * nHoras * nTarifa) : '—'}</dd>
              {!nTarifa && <dd className="text-sm text-[#475569]">informe a tarifa</dd>}</div>
          </dl>
          {r.semConsumo.length > 0 && <p className="text-sm text-[#92400E]">Fora da conta, por falta de consumo no cadastro: {nomes(r.semConsumo)}.</p>}
          <div className="grid grid-cols-3 gap-3 items-end">
            {([['Água no circuito (m³)', volume, setVolume], ['Tarifa (R$/kWh)', tarifa, setTarifa], ['Horas por dia', horas, setHoras]] as const).map(([t, v, f]) =>
              <label key={t} className="block"><span className="block text-sm text-[#334155] mb-1">{t}</span><input className="field" inputMode="decimal" value={v} onChange={e => f(e.target.value)} /></label>)}
          </div>
        </section>

        <div className="space-y-3 min-w-0">
          {planta.desenho_path && <Planta3D path={planta.desenho_path} equips={ativos} leituras={leituras} sel={sel} onEscolher={setSel} />}
          {escolhido ? <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-[#0F172A]">{escolhido.nome}</p><Seletor e={escolhido} estado={c[escolhido.chave]} onMudar={s => mudar(escolhido, s)} /></div>
            : planta.desenho_path && <p className="text-sm text-[#64748B]">Toque numa máquina do 3D para ligar, desligar ou pôr em falha.</p>}
          <Avisos lista={r.avisos} />
        </div>
      </div>

      {paradas.length > 0 && <section>
        <h3 className="font-syne font-semibold text-lg text-[#0F172A]">Se um chiller parar</h3>
        <ul className="mt-2 border-y border-[#E2E8F0] divide-y divide-[#E2E8F0]">{paradas.map(x => (
          <li key={x.equip.chave} className="py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-sm text-[#334155] max-w-prose"><span className="font-semibold text-[#0F172A]">{x.equip.nome}:</span>{' '}
              {!x.falta ? 'os outros ligados cobrem a carga informada.' : <>faltam {tr(x.falta)}.{x.aquece ? ` A água sobe 5 °C em ${tempo(5 / x.aquece)}.` : ''}{' '}
                {!x.ligar.length ? 'Não há outro chiller para ligar.' : x.cobre ? `Ligar ${nomes(x.ligar)} cobre.` : `Mesmo ligando ${nomes(x.ligar)}, ainda falta.`}</>}</p>
            <span className="flex flex-wrap">
              <button className="min-h-11 px-2 text-sm font-medium text-[#2F55D4]" onClick={() => { setC(x.cenario); setSel(x.equip.chave); setRecado(`Simulando ${x.equip.nome} em falha.`) }}>Simular a parada</button>
              {x.ligar.length > 0 && <button className="min-h-11 px-2 text-sm font-medium text-[#2F55D4]" onClick={() => { setC(x.socorro); setSel(x.equip.chave); setRecado(`Simulando ${x.equip.nome} em falha, com ${nomes(x.ligar)} no lugar.`) }}>Simular com a reserva</button>}
            </span>
          </li>))}</ul>
      </section>}

      <section>
        <h3 className="font-syne font-semibold text-lg text-[#0F172A]">Máquinas</h3>
        <p className="text-sm text-[#64748B]">Ligar um chiller liga junto uma bomba primária e uma secundária, se estiverem paradas.</p>
        <div className="grid gap-x-10 lg:grid-cols-2">{GRUPOS.map(g => { const l = ativos.filter(e => e.grupo === g.id); return l.length > 0 && (
          <div key={g.id} className="mt-4"><h4 className="text-sm font-medium text-[#475569] pb-1 border-b border-[#CBD5E1]">{g.nome}</h4>
            <ul>{l.map(e => { const m = r.chillers.find(x => x.equip === e); return (
              <li key={e.chave} className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 border-b border-[#E2E8F0] ${sel === e.chave ? 'bg-[#EEF2FF]' : ''}`}>
                <span className="text-sm min-w-0"><span className="font-medium text-[#0F172A]">{e.nome}</span>{e.capacidade && <span className="text-[#64748B]"> {e.capacidade}</span>}
                  {m && <span className={`block ${m.motivo ? 'text-[#B42318]' : 'text-[#475569]'}`}>{m.motivo ? `Não produz: ${m.motivo}` : `${tr(m.carga)}${m.queda != null ? `, água sai ${num1(m.queda)} °C mais fria` : ''}`}</span>}</span>
                <Seletor e={e} estado={c[e.chave]} onMudar={s => mudar(e, s)} />
              </li>) })}</ul></div>) })}</div>
      </section>

      <details className="text-sm text-[#475569] max-w-prose">
        <summary className="min-h-11 flex items-center cursor-pointer font-medium text-[#334155]">Como a conta é feita</summary>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>A carga medida é o que os chillers produziam na hora da leitura, pela vazão de projeto. Só é o que o prédio pedia se a água saía no ajuste. Se a vazão real for outra, a carga muda na mesma proporção.</li>
          <li>A capacidade é a de placa. Em dia muito quente ou com condensador sujo, o chiller entrega menos.</li>
          <li>A carga se divide entre os chillers ligados na proporção da capacidade, e o consumo do chiller acompanha a carga.</li>
          {estimaChiller && <li>Sem consumo de placa, o chiller conta {num1(KW_POR_TR)} kW por TR. Vale para: {nomes(r.estimados.filter(e => e.grupo === 'chiller'))}.</li>}
          <li>Bombas sem consumo no cadastro são estimadas pela potência em cv. VRFs contam o consumo cheio e não entram na água gelada.</li>
          <li>O aquecimento supõe que a carga não muda. Na prática ela cai um pouco quando a água esquenta, e o tempo real tende a ser maior.</li>
          <li>Não calcula vazão nem pressão das bombas secundárias: não diz quantas são necessárias.</li>
          {semTR.length > 0 && <li>Sem capacidade em TR no cadastro: {nomes(semTR)}. Não contam na simulação.</li>}
        </ul>
      </details>
    </div>
  )
}
