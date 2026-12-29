'use client'

// Controle interno: quais máquinas já tiveram a manutenção feita no mês. O mês novo começa vazio
// porque a marcação é por competência; os anteriores ficam guardados. O relatório ao cliente é outro (Diário de Obra).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { Check, ChevronLeft, ChevronRight, Undo2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useAccess } from '@/lib/useAccess'
import { dataLocal, mesLocal } from '@/lib/datas'
import { mensagemErro } from '@/lib/erros'
import { nomeCompetencia, somarMeses } from '@/lib/manutencaoRelatorios'
import { carregarArea, ehSite, lerArquivoArea } from '@/lib/manutencao/areas'
import type { Equipamento } from '@/lib/types'
import type { Estados3D } from '@/components/Quadro3D'

const Quadro3D = dynamic(() => import('@/components/Quadro3D'), { ssr: false })

type Maquina = Equipamento & { grupo_id: string | null; chave_3d: string | null; controle_mensal: boolean }
interface Area { id: string; nome: string; desenho_path: string | null; chave_3d?: string | null }
interface Marca { id: string; equipamento_id: string; competencia: string; observacao: string | null; marcada_por: string; marcada_em: string }

const SEM_AREA = 'sem'
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const detalhe = (m: Maquina) => [m.modelo, m.localizacao].filter(Boolean).join(' · ')
const semColuna = (e: { code?: string }) => ['PGRST205', '42P01', '42703', 'PGRST204'].includes(e.code ?? '')

export default function ControleMensal({ contratoId }: { contratoId: string }) {
  const { isAdmin } = useAccess()
  const [sb] = useState(createClient)
  const [areas, setAreas] = useState<Area[]>([])
  const [maquinas, setMaquinas] = useState<Maquina[] | null>(null)
  const [marcas, setMarcas] = useState<{ mes: string; lista: Marca[] } | null>(null)
  const [mesEscolhido, setMes] = useState<string | null>(null) // vazio = mês atual, que vira sozinho
  const [hoje, setHoje] = useState(mesLocal())
  const [areaId, setAreaId] = useState('')
  const [noDesenho, setNoDesenho] = useState<string[]>([]) // áreas que o desenho do site mostra por dentro
  const [sel, setSel] = useState<string | null>(null)
  const [fotos, setFotos] = useState<{ id: string; lista: string[] } | null>(null)
  const [ampliada, setAmpliada] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')
  const [erroCarga, setErroCarga] = useState('') // separado: a atualização de 30 s limpa o outro
  const [aviso, setAviso] = useState('')
  const [semMigracao, setSemMigracao] = useState(false)
  const pedido = useRef(0), arquivo = useRef<HTMLInputElement>(null), ficha = useRef<HTMLElement>(null)
  const mes = mesEscolhido ?? hoje

  const carregar = useCallback(async () => {
    const n = ++pedido.current
    const [g, e, m] = await Promise.all([
      sb.from('grupos_equipamentos').select('*').eq('contrato_id', contratoId).order('ordem').order('created_at'),
      sb.from('equipamentos').select('*').eq('contrato_id', contratoId).order('created_at').order('nome'),
      sb.from('manutencao_mensal').select('id, equipamento_id, competencia, observacao, marcada_por, marcada_em, equipamentos!inner(contrato_id)').eq('equipamentos.contrato_id', contratoId).eq('competencia', mes),
    ])
    if (n !== pedido.current) return
    const falha = g.error ?? e.error ?? m.error
    if (falha) { if (semColuna(falha)) setSemMigracao(true); else setErro(mensagemErro(falha, 'Não foi possível atualizar')); return }
    setErro(''); setAreas(g.data as Area[]); setMaquinas(e.data as Maquina[]); setMarcas({ mes, lista: m.data as unknown as Marca[] })
  }, [sb, contratoId, mes])
  useEffect(() => {
    carregar()
    // Duas pessoas podem marcar ao mesmo tempo, e o mês pode virar com a tela aberta
    const f = () => { if (document.visibilityState === 'visible') { setHoje(mesLocal()); carregar() } }
    const t = setInterval(f, 30000)
    document.addEventListener('visibilitychange', f)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) }
  }, [carregar])

  const feitas = useMemo(() => new Map((marcas?.mes === mes ? marcas.lista : []).map(m => [m.equipamento_id, m])), [marcas, mes])
  // Em mês passado só entram as máquinas que já existiam (ou que foram marcadas nele)
  const doMes = useMemo(() => (maquinas ?? []).filter(m => m.ativo !== false && (dataLocal(new Date(m.created_at)).slice(0, 7) <= mes || feitas.has(m.id))), [maquinas, mes, feitas])
  const conta = useCallback((l: Maquina[]) => { const c = l.filter(m => m.controle_mensal || feitas.has(m.id)); return { total: c.length, feitas: c.filter(m => feitas.has(m.id)).length } }, [feitas])

  const opcoes = useMemo(() => {
    const l: Area[] = areas.filter(a => a.desenho_path || (maquinas ?? []).some(m => m.grupo_id === a.id))
    l.sort((a, b) => Number(ehSite(b.desenho_path)) - Number(ehSite(a.desenho_path))) // o site inteiro vem primeiro
    return (maquinas ?? []).some(m => !m.grupo_id) ? [...l, { id: SEM_AREA, nome: 'Sem grupo', desenho_path: null }] : l
  }, [areas, maquinas])
  const area = opcoes.find(a => a.id === areaId) ?? opcoes[0] ?? null
  // O site inteiro reúne as máquinas de todas as áreas, e a área que está nele abre no mesmo desenho
  const site = opcoes.find(a => ehSite(a.desenho_path)) ?? null, noSite = !!site && area?.id === site.id
  const dentroDoSite = !!area?.chave_3d && (!area.desenho_path || noDesenho.includes(area.chave_3d))
  const desenho = (site && dentroDoSite ? site.desenho_path : area?.desenho_path) ?? null, desenhoSite = ehSite(desenho)
  const daArea = useMemo(() => noSite ? doMes : doMes.filter(m => (m.grupo_id ?? SEM_AREA) === area?.id), [doMes, area?.id, noSite])
  const nomeArea = useMemo(() => new Map(areas.map(a => [a.id, a.nome])), [areas])
  const resumo = (m: Maquina) => [noSite && m.grupo_id && m.grupo_id !== site?.id ? nomeArea.get(m.grupo_id) : null, detalhe(m)].filter(Boolean).join(' · ')
  const faltam = daArea.filter(m => m.controle_mensal && !feitas.has(m.id)), prontas = daArea.filter(m => feitas.has(m.id)), fora = daArea.filter(m => !m.controle_mensal && !feitas.has(m.id))
  const estados = useMemo(() => {
    const r: Estados3D = {}
    for (const m of desenhoSite ? doMes : daArea) if (m.chave_3d) r[m.chave_3d] = { nome: m.nome, estado: feitas.has(m.id) ? 'feita' : m.controle_mensal ? 'falta' : 'fora' }
    return r
  }, [daArea, doMes, desenhoSite, feitas])
  const escolhida = daArea.find(m => m.id === sel) ?? null, marca = escolhida ? feitas.get(escolhida.id) : undefined
  useEffect(() => { setObs(marca?.observacao ?? '') }, [marca?.id, marca?.observacao, sel])
  useEffect(() => { if (sel) ficha.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [sel])

  async function grava(m: Maquina, acao: () => PromiseLike<{ error: { code?: string; message?: string } | null }>, ctx: string) {
    if (ocupado) return
    setOcupado(m.id); setErro(''); setAviso('')
    const { error } = await acao()
    // 23505 = outra pessoa marcou a mesma máquina primeiro
    if (error && error.code !== '23505') setErro(mensagemErro(error as Error, ctx)); else await carregar()
    setOcupado(null)
  }
  const marcar = (m: Maquina) => grava(m, () => sb.from('manutencao_mensal').insert({ equipamento_id: m.id, competencia: mes }), 'Não foi possível marcar')
  const desfazer = (m: Maquina) => {
    const r = feitas.get(m.id)
    if (!r || !confirm(`Voltar ${m.nome} para "falta" em ${nomeCompetencia(mes, 'longo')}? A marcação de ${r.marcada_por || 'quem marcou'}${r.observacao ? ' e a observação' : ''} será apagada.`)) return
    grava(m, () => sb.from('manutencao_mensal').delete().eq('id', r.id), 'Não foi possível desfazer')
  }
  const salvarObs = (m: Maquina, r: Marca) => grava(m, () => sb.from('manutencao_mensal').update({ observacao: obs.trim() || null }).eq('id', r.id), 'Não foi possível salvar a observação')
  const mudarControle = (m: Maquina) => grava(m, () => sb.from('equipamentos').update({ controle_mensal: !m.controle_mensal }).eq('id', m.id), 'Não foi possível alterar')

  async function importar(f: File) {
    setOcupado('arquivo'); setErroCarga(''); setAviso('')
    try {
      const r = await carregarArea(sb, contratoId, lerArquivoArea(await f.text()))
      await carregar(); setAreaId(r.grupoId); setSel(null)
      setAviso(r.novas || r.ligadas || r.corrigidas ? `3D carregado. Máquinas novas: ${r.novas}. Já estavam no cadastro: ${r.ligadas}.${r.corrigidas ? ` Categoria ou área corrigida: ${r.corrigidas}.` : ''}` : '3D atualizado. O cadastro das máquinas não mudou.')
    } catch (e) { setErroCarga(e instanceof Error ? e.message : 'Não foi possível carregar o 3D.'); await carregar() }
    setOcupado(null)
  }

  if (semMigracao) return <div className="card"><p className="text-sm text-[#475569]">O controle do mês ainda não foi ativado no banco. Falta rodar a migração 2026_12_30_manutencao_mensal.sql no Supabase.</p></div>
  if (!maquinas) return erro ? <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p> : <p className="text-sm text-[#475569]">Carregando…</p>

  const total = conta(doMes), pronto = marcas?.mes === mes, primeiro = maquinas.reduce((p, m) => { const c = dataLocal(new Date(m.created_at)).slice(0, 7); return c < p ? c : p }, hoje)
  const botao3d = isAdmin && <>
    <input ref={arquivo} type="file" accept=".json,application/json" className="hidden" aria-label="Arquivo da área em 3D" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importar(f) }} />
    <button className="btn-secondary" disabled={!!ocupado} onClick={() => arquivo.current?.click()}>{ocupado === 'arquivo' ? 'Enviando…' : 'Carregar área em 3D'}</button>
  </>
  const linha = (m: Maquina, direita: React.ReactNode, texto?: string) => (
    <li key={m.id} className={`flex items-center gap-3 px-4 py-2 ${sel === m.id ? 'bg-[#EEF2FF]' : ''}`}>
      <button type="button" onClick={() => setSel(m.id)} aria-pressed={sel === m.id} className="flex-1 min-w-0 min-h-11 text-left">
        <span className="block text-sm font-medium text-[#0F172A]">{m.nome}</span>
        <span className="block text-xs text-[#64748B] truncate">{texto ?? resumo(m)}</span>
      </button>
      {direita}
    </li>
  )

  return (
    <div className="space-y-5 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button className="w-11 h-11 -ml-3 flex items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-30" aria-label="Mês anterior" disabled={mes <= primeiro} onClick={() => { setMes(somarMeses(mes, -1)); setAviso('') }}><ChevronLeft size={20} /></button>
          <h2 className="font-syne font-bold text-xl text-[#0F172A]" aria-live="polite">{nomeCompetencia(mes, 'longo')}</h2>
          <button className="w-11 h-11 flex items-center justify-center rounded-lg text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-30" aria-label="Próximo mês" disabled={mes >= hoje} onClick={() => { const p = somarMeses(mes, 1); setMes(p >= hoje ? null : p); setAviso('') }}><ChevronRight size={20} /></button>
          {mes !== hoje && <button className="min-h-11 px-2 text-sm font-semibold text-[#3D5BD9] hover:underline" onClick={() => setMes(null)}>Mês atual</button>}
        </div>
        {botao3d}
      </div>
      {mes < hoje && <p className="text-sm text-[#92400E] bg-[#FEF3C7] rounded-lg px-3 py-2">Você está vendo um mês que já fechou. O que marcar aqui entra em {nomeCompetencia(mes, 'longo')}.</p>}
      {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
      {erroCarga && <p role="alert" className="text-sm text-[#B91C1C] break-words">{erroCarga}</p>}
      {aviso && <p role="status" className="text-sm text-[#166534]">{aviso}</p>}

      {!opcoes.length ? <div className="card"><p className="text-sm text-[#475569]">Nenhuma máquina neste contrato. Cadastre na aba Equipamentos{isAdmin ? ' ou carregue uma área em 3D' : ''}.</p></div>
        : !pronto ? <p className="text-sm text-[#475569]">Carregando…</p> : <>
        <div>
          <p className="text-[#0F172A]"><strong className="text-lg">{total.feitas} de {total.total}</strong> máquinas feitas{total.total > 0 && (total.feitas === total.total ? '. Mês completo.' : `, ${total.total - total.feitas === 1 ? 'falta 1' : `faltam ${total.total - total.feitas}`}.`)}</p>
          <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden mt-2" aria-hidden><div className="h-full bg-[#15803D] transition-[width]" style={{ width: `${total.total ? total.feitas / total.total * 100 : 0}%` }} /></div>
        </div>

        {opcoes.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Áreas">
            {opcoes.map(a => { const c = conta(ehSite(a.desenho_path) ? doMes : doMes.filter(m => (m.grupo_id ?? SEM_AREA) === a.id)); return (
              <button key={a.id} aria-pressed={a.id === area?.id} onClick={() => { setAreaId(a.id); setSel(null) }}
                className={`min-h-11 px-4 rounded-lg border text-sm font-medium ${a.id === area?.id ? 'border-[#4F7CFF] bg-[#EEF2FF] text-[#2B4BC0]' : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'}`}>{a.nome} <span className="tabular-nums">{c.feitas}/{c.total}</span></button>) })}
          </div>
        )}

        {desenho && <div>
          <Quadro3D path={desenho} estados={estados} sel={escolhida?.chave_3d ?? null} area={area?.chave_3d} onAreas={setNoDesenho} onArea={c => { const a = opcoes.find(x => x.chave_3d === c); if (a) setAreaId(a.id) }} rodape={escolhida && <div className="flex items-center justify-between gap-3 px-4 py-2">
            <span className="min-w-0"><span className="block font-semibold text-[#0F172A] truncate">{escolhida.nome}</span><span className="block text-sm text-[#475569] truncate">{erro || (marca ? `Feita por ${marca.marcada_por || 'usuário'}` : detalhe(escolhida))}</span></span>
            {!marca && escolhida.controle_mensal && <button className="btn-primary shrink-0" disabled={!!ocupado} onClick={() => marcar(escolhida)}>{ocupado === escolhida.id ? 'Salvando…' : 'Marcar como feita'}</button>}
          </div>} onEscolher={(chave, f) => {
            const m = chave ? daArea.find(x => x.chave_3d === chave) ?? (desenhoSite ? doMes.find(x => x.chave_3d === chave) : null) : null
            if (m && site && !daArea.includes(m)) setAreaId(site.id) // tocou em máquina de outro prédio
            setSel(m?.id ?? null); setFotos(m ? { id: m.id, lista: f } : null)
          }} />
          <p className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-sm text-[#475569]">
            {[['#15803D', 'Feita'], ['#C2410C', 'Falta'], ...(fora.length ? [['#64748B', 'Fora do controle']] : [])].map(([c, t]) => <span key={t} className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: c }} aria-hidden />{t}</span>)}
          </p>
        </div>}

        {escolhida && (
          <section ref={ficha} className="card scroll-mt-4" aria-live="polite">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-syne font-semibold text-lg text-[#0F172A]">{escolhida.nome}</h3>
                <p className="text-sm text-[#475569]">{[escolhida.marca, escolhida.modelo, escolhida.numero_serie && `série ${escolhida.numero_serie}`].filter(Boolean).join(' · ')}</p>
                {escolhida.localizacao && <p className="text-sm text-[#475569]">{escolhida.localizacao}</p>}
              </div>
              {marca ? <button className="btn-secondary" disabled={!!ocupado} onClick={() => desfazer(escolhida)}><Undo2 size={16} aria-hidden /> Desfazer</button>
                : escolhida.controle_mensal ? <button className="btn-primary" disabled={!!ocupado} onClick={() => marcar(escolhida)}><Check size={16} aria-hidden /> {ocupado === escolhida.id ? 'Salvando…' : 'Marcar como feita'}</button>
                : <button className="btn-secondary" disabled={!!ocupado} onClick={() => mudarControle(escolhida)}>Incluir no controle</button>}
            </div>
            {fotos?.id === escolhida.id && fotos.lista.length > 0 && <div className="flex gap-2 mt-3">{fotos.lista.map((f, i) => (
              <button key={i} onClick={() => setAmpliada(f)} aria-label={`Ampliar foto ${i + 1} de ${escolhida.nome}`} className="rounded-lg overflow-hidden border border-[#E2E8F0] hover:border-[#4F7CFF]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f} alt="" className="w-20 h-24 object-cover" /></button>))}</div>}
            {marca ? <form className="mt-4" onSubmit={e => { e.preventDefault(); salvarObs(escolhida, marca) }}>
              <p className="text-sm font-medium text-[#166534]">Feita. Marcada por {marca.marcada_por || 'usuário'} em {quando(marca.marcada_em)}.</p>
              <label htmlFor="cm-obs" className="block text-sm text-[#334155] mt-3 mb-1">Observação interna</label>
              <div className="flex gap-2"><input id="cm-obs" className="field" maxLength={500} placeholder="Ex.: filtro gasto, trocar no próximo mês" value={obs} onChange={e => setObs(e.target.value)} />
                <button className="btn-secondary shrink-0 disabled:opacity-50" disabled={!!ocupado || obs.trim() === (marca.observacao ?? '')}>Salvar</button></div>
            </form> : !escolhida.controle_mensal && <p className="text-sm text-[#475569] mt-3">Esta máquina não conta no mês.</p>}
            <p className="flex flex-wrap gap-x-5 mt-3 text-sm">
              <Link href={`/manutencoes/${contratoId}/equipamentos/${escolhida.id}`} className="min-h-11 inline-flex items-center font-medium text-[#3D5BD9] hover:underline">Abrir a ficha</Link>
              {!marca && escolhida.controle_mensal && <button className="min-h-11 font-medium text-[#64748B] hover:underline" disabled={!!ocupado} onClick={() => mudarControle(escolhida)}>Tirar do controle do mês</button>}
            </p>
          </section>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          <section><h3 className="font-syne font-semibold text-[#0F172A] mb-2">Faltam {faltam.length}</h3>
            {faltam.length ? <ul className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#F1F5F9] overflow-hidden">{faltam.map(m => linha(m,
              <button className="btn-secondary shrink-0" disabled={!!ocupado} aria-label={`Marcar ${m.nome} como feita`} onClick={() => marcar(m)}>{ocupado === m.id ? 'Salvando…' : 'Marcar feita'}</button>))}</ul>
              : <p className="text-sm text-[#475569]">Nenhuma máquina pendente nesta área.</p>}</section>
          <section><h3 className="font-syne font-semibold text-[#0F172A] mb-2">Feitas {prontas.length}</h3>
            {prontas.length ? <ul className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#F1F5F9] overflow-hidden">{prontas.map(m => { const r = feitas.get(m.id)!; return linha(m,
              <Check size={18} className="text-[#15803D] shrink-0" aria-hidden />, [`${quando(r.marcada_em)}, ${r.marcada_por || 'usuário'}`, r.observacao].filter(Boolean).join(' · ')) })}</ul>
              : <p className="text-sm text-[#475569]">Nenhuma ainda neste mês.</p>}
            {fora.length > 0 && <div className="mt-5"><h3 className="font-syne font-semibold text-[#0F172A] mb-2">Fora do controle {fora.length}</h3>
              <ul className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#F1F5F9] overflow-hidden">{fora.map(m => linha(m,
                <button className="btn-secondary shrink-0" disabled={!!ocupado} aria-label={`Incluir ${m.nome} no controle`} onClick={() => mudarControle(m)}>Incluir</button>))}</ul></div>}
          </section>
        </div>
      </>}

      {ampliada && <div className="fixed inset-0 z-[320] bg-black/70 flex flex-col items-center justify-center gap-3 p-4" role="dialog" aria-modal="true" aria-label="Foto ampliada" onClick={() => setAmpliada(null)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ampliada} alt={escolhida ? `Foto de ${escolhida.nome}` : ''} className="max-w-full max-h-[82vh] rounded-lg" />
        <button autoFocus className="btn-secondary" onClick={() => setAmpliada(null)}>Fechar</button>
      </div>}
    </div>
  )
}
