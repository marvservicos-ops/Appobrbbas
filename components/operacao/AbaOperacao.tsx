'use client'

// Acompanhamento da planta no escritório: como está agora, o 3D e as leituras do dia.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { CalendarCheck, ChevronLeft, ChevronRight, Settings, SlidersHorizontal, Stethoscope } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAccess } from '@/lib/useAccess'
import { hojeLocal, parseData, somarDias, formatarData } from '@/lib/datas'
import { mensagemErro } from '@/lib/erros'
import { GRUPOS, avisos, comUnidade, haQuanto, horaDe, nomeEstado, num1, rendimento, situacao, type Equip, type Estado, type Planta, type Ronda } from '@/lib/operacao/regras'
import Avisos from './Avisos'
import FormRonda, { type DadosRonda } from './FormRonda'
import ConfigurarOperacao, { ImportarPlanta } from './ConfigurarOperacao'

const Planta3D = dynamic(() => import('./Planta3D'), { ssr: false })
const Diagnostico = dynamic(() => import('./Diagnostico'), { ssr: false })
const Simulacao = dynamic(() => import('./Simulacao'), { ssr: false })
const ResumoDia = dynamic(() => import('./ResumoDia'), { ssr: false })
const CHIP: Record<Estado, string> = { ligado: 'bg-[#D7F2E3] text-[#0B5E37]', desligado: 'bg-[#E8ECF1] text-[#3F4B5A]', falha: 'bg-[#FEE2E2] text-[#8F1A12]' }
const Chip = ({ e, grupo }: { e: Estado; grupo?: Equip['grupo'] }) => <span className={`inline-block rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap ${CHIP[e]}`}>{nomeEstado(e, grupo)}</span>

export default function AbaOperacao({ contratoId }: { contratoId: string }) {
  const { isAdmin } = useAccess()
  const [sb] = useState(createClient)
  const [plantas, setPlantas] = useState<Planta[] | null>(null)
  const [plantaId, setPlantaId] = useState('')
  const [equips, setEquips] = useState<Equip[]>([])
  const [ultima, setUltima] = useState<Ronda | null>(null)
  const [dia, setDia] = useState(hojeLocal())
  const [rondas, setRondas] = useState<Ronda[] | null>(null)
  const [erro, setErro] = useState('')
  const [semMigracao, setSemMigracao] = useState(false)
  const [tela, setTela] = useState<'ver' | 'nova' | 'config' | 'diagnostico' | 'simulacao' | 'resumo' | Ronda>('ver')
  const [sel, setSel] = useState<string | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  const pedido = useRef(0)
  const ficha = useRef<HTMLElement>(null)
  useEffect(() => { if (sel) ficha.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [sel])
  const planta = plantas?.find(p => p.id === plantaId) ?? plantas?.[0] ?? null
  const pid = planta?.id

  const carregarPlantas = useCallback(async () => {
    const { data, error } = await sb.from('operacao_plantas').select('*').eq('contrato_id', contratoId).order('created_at')
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') setSemMigracao(true)
      else setErro(mensagemErro(error, 'Não foi possível abrir a operação'))
      return
    }
    setPlantas(data as Planta[])
  }, [sb, contratoId])
  useEffect(() => { carregarPlantas() }, [carregarPlantas])

  const carregar = useCallback(async () => {
    if (!pid) return
    const n = ++pedido.current, ini = parseData(dia); ini.setHours(0, 0, 0, 0)
    const fim = parseData(somarDias(dia, 1)); fim.setHours(0, 0, 0, 0)
    const [e, u, r] = await Promise.all([
      sb.from('operacao_equipamentos').select('*').eq('planta_id', pid).order('ordem'),
      sb.from('operacao_rondas').select('*').eq('planta_id', pid).order('feita_em', { ascending: false }).limit(1),
      sb.from('operacao_rondas').select('*').eq('planta_id', pid).gte('feita_em', ini.toISOString()).lt('feita_em', fim.toISOString()).order('feita_em', { ascending: false }),
    ])
    if (n !== pedido.current) return
    const falha = e.error ?? u.error ?? r.error
    if (falha) { setErro(mensagemErro(falha, 'Não foi possível atualizar')); return }
    setErro(''); setEquips(e.data as Equip[]); setUltima((u.data?.[0] as Ronda) ?? null); setRondas(r.data as Ronda[])
  }, [sb, pid, dia])
  useEffect(() => {
    carregar()
    // Tempo quase real: atualiza a cada 30 s com a página à vista e ao voltar para ela
    const f = () => { if (document.visibilityState === 'visible') carregar() }
    const t = setInterval(f, 30000)
    document.addEventListener('visibilitychange', f)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) }
  }, [carregar])

  const ativos = useMemo(() => equips.filter(e => e.ativo), [equips])
  const chillers = useMemo(() => ativos.filter(e => e.grupo === 'chiller'), [ativos])

  async function salvar(d: DadosRonda): Promise<string | null> {
    const dados = { feita_em: d.feita_em, leituras: d.leituras, observacao: d.observacao }
    const { error } = typeof tela === 'object'
      ? await sb.from('operacao_rondas').update(dados).eq('id', tela.id).select('id').single()
      : await sb.from('operacao_rondas').insert({ id: d.id, planta_id: pid, ...dados })
    // 23505 = a mesma leitura já tinha chegado (resposta perdida na rede)
    if (error && !(tela === 'nova' && error.code === '23505')) return mensagemErro(error, 'Não foi possível salvar')
    setTela('ver'); carregar()
    return null
  }
  async function excluir(r: Ronda) {
    if (!confirm(`Excluir a leitura de ${formatarData(r.feita_em)} às ${horaDe(r.feita_em)}? Não dá para desfazer.`)) return
    const { error } = await sb.from('operacao_rondas').delete().eq('id', r.id)
    if (error) { alert(mensagemErro(error, 'Não foi possível excluir')); return }
    carregar()
  }

  if (semMigracao) return <div className="card"><p className="text-sm text-[#475569]">A operação ainda não foi ativada no banco. Falta rodar a migração 2026_12_25_operacao_planta.sql no Supabase.</p></div>
  if (!plantas) return erro ? <p className="text-sm text-[#B91C1C]">{erro}</p> : <p className="text-sm text-[#475569]">Carregando…</p>
  if (!planta) return (
    <div className="card max-w-xl">
      <h2 className="font-syne font-bold text-lg text-[#0F172A]">Acompanhar a operação da planta</h2>
      <p className="text-sm text-[#475569] mt-1">Os técnicos lançam de hora em hora o que está ligado e as temperaturas, e você acompanha por aqui.</p>
      {isAdmin ? <div className="mt-4"><ImportarPlanta contratoId={contratoId} onPronto={async id => { await carregarPlantas(); setPlantaId(id) }} /></div>
        : <p className="text-sm text-[#475569] mt-3">Peça a um administrador para cadastrar a planta.</p>}
    </div>
  )
  if (tela === 'config') return <ConfigurarOperacao planta={planta} equips={equips} contratoId={contratoId} onVoltar={() => setTela('ver')}
    onMudou={async id => { await carregarPlantas(); if (id !== undefined) { setPlantaId(id); setTela('ver') } await carregar() }} />
  if (tela === 'diagnostico') return <Diagnostico key={planta.id} planta={planta} equips={equips} leituras={ultima?.leituras ?? null} onVoltar={() => setTela('ver')} />
  if (tela === 'simulacao') return <Simulacao key={planta.id} planta={planta} equips={equips} ultima={ultima} onVoltar={() => setTela('ver')} />
  if (tela === 'resumo') return <ResumoDia key={planta.id} plantaId={planta.id} onVoltar={() => setTela('ver')} />
  if (tela !== 'ver') return (
    <div className="card max-w-3xl">
      <h2 className="font-syne font-bold text-lg text-[#0F172A] mb-4">{tela === 'nova' ? 'Nova leitura' : `Corrigir leitura de ${formatarData(tela.feita_em)}, ${horaDe(tela.feita_em)}`}</h2>
      <FormRonda equips={equips} ultima={ultima} editando={tela === 'nova' ? null : tela} semPrazo onSalvar={salvar} onCancelar={() => setTela('ver')} />
    </div>
  )

  const s = situacao(planta, ultima?.feita_em ?? null), alertas = ultima ? avisos(ativos, ultima.leituras) : []
  const antiga = s.tipo === 'atrasada' || (s.minutos ?? 0) > planta.intervalo_min + 15
  const escolhido = ativos.find(e => e.chave === sel) ?? null, lsel = escolhido ? ultima?.leituras[escolhido.chave] : undefined, rend = escolhido ? rendimento(escolhido, lsel) : null

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {plantas.length > 1
            ? <select aria-label="Planta" className="field !w-auto font-semibold" value={planta.id} onChange={e => { setPlantaId(e.target.value); setSel(null); setUltima(null); setRondas(null); setEquips([]) }}>{plantas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
            : <h2 className="font-syne font-bold text-xl text-[#0F172A]">{planta.nome}</h2>}
          <p className={`text-sm mt-1 ${s.tipo === 'atrasada' || s.tipo === 'sem' ? 'text-[#B45309] font-medium' : 'text-[#475569]'}`}>
            {!ultima ? 'Nenhuma leitura ainda' : `${s.tipo === 'atrasada' ? 'Leitura atrasada: a última foi' : 'Última leitura'} ${haQuanto(s.minutos ?? 0)}, por ${ultima.autor_nome}`}{s.tipo === 'fora' ? ' (fora do horário de leitura)' : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => setTela('nova')} disabled={!ativos.length}>Lançar leitura</button>
          <button className="btn-secondary" onClick={() => setTela('resumo')} disabled={!ativos.length}><CalendarCheck size={16} aria-hidden /> Resumo do dia</button>
          <button className="btn-secondary" onClick={() => setTela('diagnostico')} disabled={!ativos.length}><Stethoscope size={16} aria-hidden /> Diagnosticar falha</button>
          <button className="btn-secondary" onClick={() => setTela('simulacao')} disabled={!ativos.length}><SlidersHorizontal size={16} aria-hidden /> Simular</button>
          {isAdmin && <button className="btn-secondary" onClick={() => setTela('config')}><Settings size={16} aria-hidden /> Configurar</button>}
        </div>
      </div>
      {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
      {alertas.length > 0 && <section><h3 className="font-syne font-semibold text-[#0F172A] mb-2">{antiga ? `Avisos da leitura de ${formatarData(ultima!.feita_em)} às ${horaDe(ultima!.feita_em)}` : 'Avisos'}</h3><Avisos lista={alertas} /></section>}

      {planta.desenho_path && <Planta3D path={planta.desenho_path} equips={equips} leituras={ultima?.leituras ?? null} sel={sel} onEscolher={setSel} />}

      {escolhido && (
        <section key={escolhido.chave} ref={ficha} className="card" aria-live="polite">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="font-syne font-semibold text-lg text-[#0F172A]">{escolhido.nome}</h3>{lsel && <Chip e={lsel.estado} grupo={escolhido.grupo} />}</div>
            <button className="min-h-11 -mt-2 px-2 text-sm text-[#475569] underline underline-offset-4" onClick={() => setSel(null)}>Fechar</button>
          </div>
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-5 gap-y-3 mt-3 text-sm">
            {[...escolhido.campos.filter(c => lsel?.valores?.[c.id] != null).map(c => [c.nome, comUnidade(lsel!.valores![c.id], c.un)]),
              rend && ['Diferença', `${num1(rend.queda)} °C`], rend?.tr != null && ['Rendimento estimado', `${rend.tr} TR`],
              ['Capacidade', escolhido.capacidade], ['Atende', escolhido.atende], ['Marca e modelo', [escolhido.marca, escolhido.modelo].filter(Boolean).join(' ')], ['Número de série', escolhido.serie],
            ].filter((x): x is string[] => Boolean(x && x[1])).map(([k, v]) => <div key={k}><dt className="text-[#64748B]">{k}</dt><dd className="font-medium text-[#0F172A]">{v}</dd></div>)}
          </dl>
          {rend?.tr != null && <p className="text-sm text-[#64748B] mt-3">Estimativa pela vazão de projeto ({comUnidade(escolhido.vazao!, 'm³/h')}); a vazão real pode ser outra.</p>}
          {escolhido.dados && <p className="text-sm text-[#475569] mt-3 whitespace-pre-line max-w-prose">{escolhido.dados}</p>}
        </section>
      )}

      {ultima && (
        <section>
          <h3 className="font-syne font-semibold text-[#0F172A] mb-2">Como estava na última leitura</h3>
          <div className="grid md:grid-cols-2 gap-x-8 gap-y-5">
            {GRUPOS.map(g => {
              const l = ativos.filter(e => e.grupo === g.id)
              return l.length ? (
                <div key={g.id}><h4 className="text-sm font-medium text-[#475569] pb-1 border-b border-[#CBD5E1]">{g.nome}</h4>
                  <ul>{l.map(e => {
                    const x = ultima.leituras[e.chave], r = rendimento(e, x)
                    return <li key={e.chave}><button onClick={() => setSel(e.chave)} className="w-full min-h-11 py-2 flex items-center justify-between gap-3 text-left border-b border-[#E2E8F0] hover:text-[#2F55D4]">
                      <span className="text-sm font-medium">{e.nome}</span>
                      <span className="flex items-center gap-3 text-sm tabular-nums text-[#334155]">{r && <span>{num1(x!.valores!.entrada)} → {num1(x!.valores!.saida)} °C</span>}{x ? <Chip e={x.estado} grupo={e.grupo} /> : <span className="text-[#64748B]">sem leitura</span>}</span></button></li>
                  })}</ul></div>
              ) : null
            })}
          </div>
        </section>
      )}

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h3 className="font-syne font-semibold text-[#0F172A]">Leituras do dia</h3>
          <div className="flex items-center gap-1">
            <button aria-label="Dia anterior" className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-[#E8ECF1]" onClick={() => setDia(d => somarDias(d, -1))}><ChevronLeft size={18} /></button>
            <input type="date" aria-label="Dia" className="field !w-auto" value={dia} max={hojeLocal()} onChange={e => e.target.value && setDia(e.target.value)} />
            <button aria-label="Dia seguinte" className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-[#E8ECF1] disabled:opacity-40" disabled={dia >= hojeLocal()} onClick={() => setDia(d => somarDias(d, 1))}><ChevronRight size={18} /></button>
          </div>
        </div>
        {!rondas ? <p className="text-sm text-[#475569]">Carregando…</p> : !rondas.length ? <p className="text-sm text-[#475569]">Nenhuma leitura neste dia.</p> : (
          <div className="overflow-x-auto bg-white border border-[#E2E8F0] rounded-xl">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[#475569] border-b border-[#CBD5E1]">
                <th className="font-medium px-3 py-2.5">Hora</th>{chillers.map(c => <th key={c.chave} className="font-medium px-3 py-2.5 whitespace-nowrap">{c.nome.replace(/^Chiller /, '')}</th>)}
                <th className="font-medium px-3 py-2.5">Bombas ligadas</th><th className="font-medium px-3 py-2.5">Quem</th><th aria-label="Detalhes" className="px-3 py-2.5" /></tr></thead>
              <tbody>{rondas.map(r => {
                const av = avisos(ativos, r.leituras), bombas = ativos.filter(e => e.grupo === 'primaria' || e.grupo === 'secundaria'), on = bombas.filter(b => r.leituras[b.chave]?.estado === 'ligado')
                return [
                  <tr key={r.id} className="border-b border-[#E2E8F0] align-top">
                    <td className="px-3 py-2.5 tabular-nums font-medium">{horaDe(r.feita_em)}</td>
                    {chillers.map(c => {
                      const l = r.leituras[c.chave], x = l?.valores ?? {}
                      return <td key={c.chave} className="px-3 py-2.5 tabular-nums whitespace-nowrap">{!l ? <span className="text-[#64748B]">sem leitura</span> : l.estado === 'desligado' ? <span className="text-[#64748B]">desligado</span> : l.estado === 'falha' ? <Chip e="falha" /> : x.entrada != null && x.saida != null ? `${num1(x.entrada)} → ${num1(x.saida)} °C` : x.saida != null ? `saída ${num1(x.saida)} °C` : 'ligado'}</td>
                    })}
                    <td className="px-3 py-2.5 whitespace-nowrap">{on.length} de {bombas.length}{av.length > 0 && <span className="text-[#B45309] font-medium">, {av.length} {av.length === 1 ? 'aviso' : 'avisos'}</span>}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{r.autor_nome}</td>
                    <td className="px-2 py-0"><button aria-expanded={aberta === r.id} className="min-h-11 px-2 font-medium text-[#2F55D4]" onClick={() => setAberta(a => a === r.id ? null : r.id)}>{aberta === r.id ? 'Fechar' : 'Ver'}</button></td>
                  </tr>,
                  aberta === r.id && <tr key={r.id + 'd'} className="border-b border-[#E2E8F0] bg-[#F8FAFC]"><td colSpan={chillers.length + 4} className="px-3 py-3">
                    <div className="space-y-3 max-w-2xl">
                      <Avisos lista={av} />
                      <p>Bombas ligadas: {on.map(b => b.nome).join(', ') || 'nenhuma'}.</p>
                      {r.observacao && <p className="whitespace-pre-line">Observação: {r.observacao}</p>}
                      {r.editada_em && <p className="text-[#475569]">Corrigida por {r.editada_por} em {formatarData(r.editada_em)} às {horaDe(r.editada_em)}.</p>}
                      <div className="flex gap-2"><button className="btn-secondary" onClick={() => setTela(r)}>Corrigir</button>
                        {isAdmin && <button className="min-h-11 px-3 text-sm font-medium text-[#B91C1C]" onClick={() => excluir(r)}>Excluir</button>}</div>
                    </div></td></tr>,
                ]
              })}</tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
