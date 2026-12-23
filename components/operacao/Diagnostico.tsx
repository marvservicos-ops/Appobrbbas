'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Camera, MapPin, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { formatarData } from '@/lib/datas'
import { useAccess } from '@/lib/useAccess'
import { prepararImagem } from '@/lib/utils/imagem'
import { horaDe, type Equip, type Leituras, type Planta } from '@/lib/operacao/regras'
import { MAX_FOTOS, MAX_TEXTO, type Diagnostico as Caso, type Mensagem } from '@/lib/operacao/diagnostico'
import Planta3D from './Planta3D'
import TextoIA from './TextoIA'

const ROTA = '/api/manutencao/operacao/diagnostico'
async function chamar(corpo: FormData | Record<string, unknown>): Promise<string | null> {
  try {
    const form = corpo instanceof FormData
    const r = await fetch(ROTA, { method: 'POST', ...(form ? { body: corpo } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }) })
    if (r.ok) return null
    if (r.status === 504) return 'A análise demorou demais. Sua mensagem ficou guardada; peça a análise de novo.'
    if (r.status === 413) return 'As fotos ficaram grandes demais. Envie menos fotos por vez.'
    return (await r.json().catch(() => null))?.error ?? 'Não foi possível concluir. Tente de novo.'
  } catch { return 'Sem conexão. Verifique a internet e tente de novo.' }
}
const quando = (iso: string) => `${formatarData(iso)} às ${horaDe(iso)}`
const Situacao = ({ s }: { s: Caso['situacao'] }) => <span className={`inline-block rounded-md px-2 py-0.5 text-sm font-medium ${s === 'resolvido' ? 'bg-[#D7F2E3] text-[#0B5E37]' : 'bg-[#FEF3C7] text-[#713F12]'}`}>{s === 'resolvido' ? 'Resolvido' : 'Em aberto'}</span>

export default function Diagnostico({ planta, equips, leituras, onVoltar }: { planta: Planta; equips: Equip[]; leituras: Leituras | null; onVoltar: () => void }) {
  const { isAdmin } = useAccess()
  const [sb] = useState(createClient)
  const [casos, setCasos] = useState<Caso[] | null>(null)
  const [semMigracao, setSemMigracao] = useState(false)
  const [casoId, setCasoId] = useState<string | null>(null)
  const [msgs, setMsgs] = useState<Mensagem[] | null>(null)
  const [links, setLinks] = useState<Record<string, string>>({})
  const [pensando, setPensando] = useState<string | null>(null) // caso que a IA está analisando
  const [erro, setErro] = useState('')
  const [editar, setEditar] = useState<'titulo' | 'solucao' | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const aberto = useRef<string | null>(null); aberto.current = casoId
  const desenho = useRef<HTMLDivElement>(null), fim = useRef<HTMLDivElement>(null)
  const caso = casos?.find(c => c.id === casoId) ?? null

  const carregarCasos = useCallback(async () => {
    const { data, error } = await sb.from('operacao_diagnosticos').select('*').eq('planta_id', planta.id).order('created_at', { ascending: false })
    if (error) {
      if (error.code === 'PGRST205' || error.code === '42P01') setSemMigracao(true)
      else setErro(mensagemErro(error, 'Não foi possível abrir os diagnósticos'))
      return
    }
    setCasos(data as Caso[])
  }, [sb, planta.id])
  useEffect(() => { carregarCasos() }, [carregarCasos])

  const carregarMsgs = useCallback(async (id: string) => {
    const { data, error } = await sb.from('operacao_diagnostico_mensagens').select('*').eq('diagnostico_id', id).order('created_at')
    if (aberto.current !== id) return
    if (error) { setErro(mensagemErro(error, 'Não foi possível abrir a conversa')); return }
    const l = data as Mensagem[], fotos = l.flatMap(m => m.fotos)
    setMsgs(l)
    if (fotos.length) {
      const { data: s } = await sb.storage.from('operacao').createSignedUrls(fotos, 3600)
      if (s && aberto.current === id) setLinks(Object.fromEntries(s.flatMap(x => x.path && x.signedUrl ? [[x.path, x.signedUrl]] : [])))
    }
  }, [sb])

  const abrir = (id: string | null) => { aberto.current = id; setCasoId(id); setMsgs(null); setLinks({}); setErro(''); setEditar(null); setSel(null); if (id) carregarMsgs(id) }
  const rolar = () => setTimeout(() => fim.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50)

  async function analisar(id: string) {
    setErro(''); setPensando(id); rolar()
    const e = await chamar({ acao: 'responder', caso: id })
    setPensando(null)
    if (aberto.current !== id) return
    if (e) setErro(e)
    await carregarMsgs(id)
  }
  /** Devolve o erro, se houver; o formulário só se limpa quando a mensagem foi guardada. */
  async function enviar(f: { mensagem: string; caso: string; texto: string; fotos: File[] }): Promise<string | null> {
    const d = new FormData()
    d.set('planta', planta.id); d.set('caso', casoId ?? f.caso); d.set('mensagem', f.mensagem); d.set('texto', f.texto)
    if (!casoId) d.set('novo', '1')
    f.fotos.forEach(x => d.append('fotos', x))
    const e = await chamar(d)
    if (e) return e
    const id = casoId ?? f.caso
    if (!casoId) { await carregarCasos(); aberto.current = id; setCasoId(id) }
    await carregarMsgs(id)
    analisar(id)
    return null
  }
  async function mudar(dados: Record<string, unknown>): Promise<string | null> {
    const e = await chamar({ acao: 'editar', caso: casoId, ...dados })
    if (!e) { await carregarCasos(); setEditar(null) }
    return e
  }
  async function excluir() {
    if (!caso || !confirm(`Excluir o diagnóstico "${caso.titulo}", com a conversa e as fotos? Não dá para desfazer.`)) return
    const e = await chamar({ acao: 'excluir', caso: caso.id })
    if (e) { setErro(e); return }
    abrir(null); carregarCasos()
  }
  const mostrar = (chave: string) => { setSel(chave); desenho.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }

  const voltar = <button onClick={casoId ? () => abrir(null) : onVoltar} className="flex items-center gap-1.5 min-h-11 text-sm text-[#475569] hover:text-[#0F172A]"><ArrowLeft size={16} aria-hidden /> {casoId ? 'Voltar para os diagnósticos' : 'Voltar para a operação'}</button>
  if (semMigracao) return <div className="space-y-3">{voltar}<div className="card"><p className="text-sm text-[#475569]">O diagnóstico ainda não foi ativado no banco. Falta rodar a migração 2026_12_26_operacao_diagnostico.sql no Supabase.</p></div></div>
  const analisando = pensando != null && pensando === casoId, semResposta = msgs?.length ? msgs[msgs.length - 1].de === 'pessoa' : false

  return (
    <div className="space-y-4 pb-20">
      {voltar}
      {!casoId ? (
        <div className="max-w-3xl space-y-8">
          <section className="card">
            <h2 className="font-syne font-bold text-lg text-[#0F172A]">O que está acontecendo?</h2>
            <p className="text-sm text-[#475569] mt-1 mb-4">Conte o problema do seu jeito e mande foto do painel, se tiver. A IA já recebe as leituras, as placas e as ligações das bombas.</p>
            <Compor novo rotulo="Diagnosticar" exemplo="Ex.: o chiller da Lagoa desarma toda tarde, por volta das 15 h" ocupado={false} onEnviar={enviar} />
          </section>
          {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
          <section>
            <h3 className="font-syne font-semibold text-[#0F172A] mb-2">Diagnósticos</h3>
            {!casos ? <p className="text-sm text-[#475569]">Carregando…</p> : !casos.length ? <p className="text-sm text-[#475569]">Nenhum diagnóstico ainda.</p> : (
              <ul className="border-t border-[#CBD5E1]">{casos.map(c => (
                <li key={c.id}><button onClick={() => abrir(c.id)} className="w-full min-h-14 py-3 flex items-start justify-between gap-3 text-left border-b border-[#E2E8F0] hover:text-[#2F55D4]">
                  <span className="min-w-0"><span className="block font-medium break-words">{c.titulo}</span><span className="block text-sm text-[#475569]">{quando(c.created_at)}, por {c.autor_nome}</span></span>
                  <Situacao s={c.situacao} /></button></li>))}</ul>
            )}
          </section>
        </div>
      ) : !caso ? <p className="text-sm text-[#475569]">Carregando…</p> : (
        <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 items-start">
          <div className="space-y-5 min-w-0">
            <header>
              {editar === 'titulo'
                ? <Campo rotulo="Título" inicial={caso.titulo} max={120} salvar="Salvar" onSalvar={titulo => mudar({ titulo })} onCancelar={() => setEditar(null)} />
                : <><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h2 className="font-syne font-bold text-xl text-[#0F172A] break-words min-w-0">{caso.titulo}</h2><Situacao s={caso.situacao} /></div>
                  <p className="text-sm text-[#475569] mt-1">Aberto em {quando(caso.created_at)}, por {caso.autor_nome}</p>
                  <div className="flex flex-wrap gap-x-4 text-sm font-medium text-[#2F55D4]"><button className="min-h-11" onClick={() => setEditar('titulo')}>Editar título</button>{isAdmin && <button className="min-h-11 text-[#B91C1C]" onClick={excluir}>Excluir</button>}</div></>}
            </header>

            {editar === 'solucao'
              ? <div className="card"><Campo longo rotulo="O que era e como foi resolvido?" ajuda="Fica guardado e ajuda nos próximos diagnósticos desta planta." inicial={caso.solucao ?? ''} max={2000} salvar={caso.situacao === 'aberto' ? 'Marcar como resolvido' : 'Salvar'} onSalvar={solucao => mudar({ solucao, ...(caso.situacao === 'aberto' ? { situacao: 'resolvido' } : {}) })} onCancelar={() => setEditar(null)} /></div>
              : caso.situacao === 'resolvido' && (
                <section className="rounded-xl bg-[#E6F6ED] px-4 py-3">
                  <h3 className="font-semibold text-[#0B5E37]">O que era</h3>
                  <p className="text-[15px] text-[#1E293B] whitespace-pre-line break-words mt-1">{caso.solucao}</p>
                  {caso.resolvido_em && <p className="text-sm text-[#3F5B4C] mt-2">Resolvido em {quando(caso.resolvido_em)}, por {caso.resolvido_por}</p>}
                  <div className="flex gap-4 text-sm font-medium text-[#0B5E37]"><button className="min-h-11 underline underline-offset-4" onClick={() => setEditar('solucao')}>Editar</button><button className="min-h-11 underline underline-offset-4" onClick={async () => { const e = await mudar({ situacao: 'aberto' }); if (e) setErro(e) }}>Reabrir</button></div>
                </section>)}

            {!msgs ? <p className="text-sm text-[#475569]">Carregando…</p> : <ol className="space-y-5">{msgs.map(m => m.de === 'pessoa' ? (
              <li key={m.id} className="rounded-xl bg-[#E8EDFB] px-4 py-3">
                <p className="text-sm text-[#475569]">{m.autor_nome}, {quando(m.created_at)}</p>
                {m.texto && <p className="text-[15px] text-[#1E293B] whitespace-pre-line break-words mt-1">{m.texto}</p>}
                {m.fotos.length > 0 && <div className="flex flex-wrap gap-2 mt-2">{m.fotos.map((f, i) => links[f]
                  ? <a key={f} href={links[f]} target="_blank" rel="noopener noreferrer"><img src={links[f]} alt={`Foto ${i + 1}`} className="h-28 w-28 object-cover rounded-lg" /></a>
                  : <span key={f} className="h-28 w-28 rounded-lg bg-[#D5DDF3]" />)}</div>}
              </li>
            ) : (
              <li key={m.id}>
                <p className="text-sm text-[#475569] mb-1">Análise da IA, {quando(m.created_at)}</p>
                <TextoIA texto={m.texto} />
                {planta.desenho_path && m.equipamentos.length > 0 && <div className="flex flex-wrap items-center gap-2 mt-3">
                  <span className="text-sm text-[#475569]">Ver no 3D:</span>
                  {m.equipamentos.map(c => equips.find(e => e.chave === c)).filter((e): e is Equip => Boolean(e)).map(e => <button key={e.chave} aria-pressed={sel === e.chave} onClick={() => mostrar(e.chave)} className={`inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg border text-sm font-medium ${sel === e.chave ? 'bg-[#2F55D4] border-[#2F55D4] text-white' : 'bg-white border-[#CBD5E1] text-[#2F55D4]'}`}><MapPin size={15} aria-hidden /> {e.nome}</button>)}
                </div>}
              </li>
            ))}</ol>}
            <div ref={fim}>
              {analisando && <p role="status" className="text-[15px] text-[#334155] animate-pulse motion-reduce:animate-none">Analisando as leituras e as fotos. Pode levar até um minuto.</p>}
              {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
              {!analisando && semResposta && <button className="btn-secondary mt-2" onClick={() => analisar(caso.id)}>Pedir a análise</button>}
            </div>

            {caso.situacao === 'aberto' && msgs && editar !== 'solucao' && <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
              <Compor key={caso.id} rotulo="Enviar" exemplo="Conte o que verificou, uma nova medida ou uma dúvida" ocupado={analisando} onEnviar={enviar} />
              <button className="min-h-11 text-sm font-medium text-[#0B5E37] underline underline-offset-4" onClick={() => setEditar('solucao')}>Já resolvi: registrar o que era</button>
            </div>}
            <p className="text-sm text-[#64748B] max-w-prose">Análise feita por IA (Gemini, do Google) com as leituras anotadas. Pode errar: confirme no local antes de mexer na máquina.</p>
          </div>
          {planta.desenho_path && <div ref={desenho} className="xl:sticky xl:top-4 scroll-mt-20"><Planta3D path={planta.desenho_path} equips={equips} leituras={leituras} sel={sel} onEscolher={setSel} />
            {sel && <p className="text-sm text-[#334155] mt-2">Marcado no 3D: <strong className="font-semibold">{equips.find(e => e.chave === sel)?.nome}</strong></p>}</div>}
        </div>
      )}
    </div>
  )
}

function Compor({ novo, rotulo, exemplo, ocupado, onEnviar }: { novo?: boolean; rotulo: string; exemplo: string; ocupado: boolean; onEnviar: (f: { mensagem: string; caso: string; texto: string; fotos: File[] }) => Promise<string | null> }) {
  // Os números de identificação só mudam depois de guardar: tentar de novo não duplica
  const ids = useRef({ mensagem: crypto.randomUUID(), caso: crypto.randomUUID() })
  const [texto, setTexto] = useState('')
  const [fotos, setFotos] = useState<{ file: File; url: string }[]>([])
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const input = useRef<HTMLInputElement>(null), vivo = useRef(true), urls = useRef<string[]>([])
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; urls.current.forEach(URL.revokeObjectURL) } }, [])

  async function juntar(l: FileList | null) {
    const novas = Array.from(l ?? []); if (!novas.length) return
    setErro(fotos.length + novas.length > MAX_FOTOS ? `Envie até ${MAX_FOTOS} fotos por vez.` : '')
    const prontas = await Promise.all(novas.slice(0, MAX_FOTOS - fotos.length).map(async f => { const file = await prepararImagem(f, 1600), url = URL.createObjectURL(file); urls.current.push(url); return { file, url } }))
    if (vivo.current) setFotos(x => [...x, ...prontas].slice(0, MAX_FOTOS))
  }
  async function mandar(e: React.FormEvent) {
    e.preventDefault()
    if (enviando || ocupado) return
    if (!texto.trim() && !fotos.length) { setErro('Conte o que está acontecendo ou envie uma foto.'); return }
    if (fotos.reduce((s, f) => s + f.file.size, 0) > 4_000_000) { setErro('As fotos ficaram grandes demais. Envie menos fotos por vez.'); return }
    setErro(''); setEnviando(true)
    const r = await onEnviar({ ...ids.current, texto: texto.trim(), fotos: fotos.map(f => f.file) })
    if (!vivo.current) return
    setEnviando(false)
    if (r) { setErro(r); return }
    ids.current = { mensagem: crypto.randomUUID(), caso: crypto.randomUUID() }; setTexto(''); setFotos([])
  }
  return (
    <form onSubmit={mandar} className="space-y-3">
      <textarea aria-label={novo ? 'O que está acontecendo' : 'Mensagem'} className="field" rows={novo ? 4 : 3} maxLength={MAX_TEXTO} placeholder={exemplo} value={texto} onChange={e => setTexto(e.target.value)} />
      {fotos.length > 0 && <div className="flex flex-wrap gap-2">{fotos.map((f, i) => (
        <div key={f.url} className="relative"><img src={f.url} alt={`Foto ${i + 1} para enviar`} className="h-24 w-24 object-cover rounded-lg" />
          <button type="button" aria-label={`Tirar foto ${i + 1}`} onClick={() => setFotos(x => x.filter(y => y !== f))} className="absolute top-0 right-0 w-11 h-11 flex items-start justify-end p-1"><span className="rounded-full bg-[#0F172A] text-white p-1"><X size={14} aria-hidden /></span></button></div>))}</div>}
      {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={enviando || ocupado}>{enviando ? 'Enviando…' : rotulo}</button>
        <button type="button" className="btn-secondary" disabled={fotos.length >= MAX_FOTOS} onClick={() => input.current?.click()}><Camera size={16} aria-hidden /> Foto</button>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => { juntar(e.target.files); e.target.value = '' }} />
      </div>
    </form>
  )
}

function Campo({ rotulo, ajuda, inicial, max, longo, salvar, onSalvar, onCancelar }: { rotulo: string; ajuda?: string; inicial: string; max: number; longo?: boolean; salvar: string; onSalvar: (v: string) => Promise<string | null>; onCancelar: () => void }) {
  const [v, setV] = useState(inicial), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false)
  return (
    <form className="space-y-3" onSubmit={async e => { e.preventDefault(); if (salvando) return; setErro(''); setSalvando(true); const r = await onSalvar(v); if (r) { setErro(r); setSalvando(false) } }}>
      <label className="block text-sm font-medium text-[#334155]">{rotulo}
        {longo ? <textarea autoFocus className="field mt-1 font-normal" rows={4} maxLength={max} value={v} onChange={e => setV(e.target.value)} /> : <input autoFocus className="field mt-1 font-normal" maxLength={max} value={v} onChange={e => setV(e.target.value)} />}</label>
      {ajuda && <p className="text-sm text-[#475569]">{ajuda}</p>}
      {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
      <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={salvando}>{salvando ? 'Salvando…' : salvar}</button><button type="button" className="btn-secondary" onClick={onCancelar}>Cancelar</button></div>
    </form>
  )
}
