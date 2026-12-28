'use client'

// Tela da operação, aberta pelo link com PIN (sem login no app). Só enxerga a planta dele.
// O telefone pode ficar na casa de máquinas e servir à equipe toda: cada leitura começa pelo nome de quem faz.
import { useCallback, useEffect, useState } from 'react'
import FormRonda, { type DadosRonda } from './FormRonda'
import Avisos from './Avisos'
import { avisos, haQuanto, horaDe, situacao, type Equip, type Planta, type Ronda } from '@/lib/operacao/regras'

interface Pessoa { id: string; nome: string }
interface Dados { tecnico: Pessoa; tecnicos: Pessoa[]; planta: Planta; equipamentos: Equip[]; rondas: Ronda[] }
const SEM_REDE = 'Sem conexão. O que você preencheu está guardado neste telefone; tente de novo quando o sinal voltar.'

export default function OperacaoTecnico({ token }: { token: string }) {
  const api = `/api/operacao/${token}`
  const [d, setD] = useState<Dados | null>(null)
  const [fase, setFase] = useState<'carregando' | 'pin' | 'erro' | 'pronto'>('carregando')
  const [msg, setMsg] = useState('')
  const [pin, setPin] = useState('')
  const [entrando, setEntrando] = useState(false)
  const [form, setForm] = useState<'nova' | Ronda | null>(null)
  const [quem, setQuem] = useState<string | null>(null)
  const [salva, setSalva] = useState<Ronda | null>(null)
  const [, tique] = useState(0)

  const carregar = useCallback(async () => {
    try {
      const r = await fetch(api, { cache: 'no-store' }), j = await r.json().catch(() => ({}))
      if (r.status === 401) { setFase('pin'); return }
      if (!r.ok) { setMsg(j.error || 'Não foi possível carregar.'); setFase('erro'); return }
      setD(j); setFase('pronto')
    } catch { setMsg('Sem conexão. Verifique a internet.'); setFase(f => f === 'pronto' ? f : 'erro') }
  }, [api])
  useEffect(() => { carregar() }, [carregar])
  useEffect(() => {
    const t = setInterval(() => tique(n => n + 1), 30000)
    const volta = () => { if (document.visibilityState === 'visible') carregar() }
    document.addEventListener('visibilitychange', volta)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', volta) }
  }, [carregar])

  async function entrar(e: React.FormEvent) {
    e.preventDefault(); setEntrando(true); setMsg('')
    try {
      const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) })
      if (!r.ok) setMsg((await r.json().catch(() => ({}))).error || 'Não foi possível entrar.')
      else { setPin(''); await carregar() }
    } catch { setMsg('Sem conexão. Verifique a internet.') }
    setEntrando(false)
  }
  async function sair() {
    if (!confirm('Sair neste telefone? Para voltar, vai precisar de um PIN.')) return
    await fetch(api, { method: 'DELETE' }).catch(() => null)
    setD(null); setForm(null); setSalva(null); setFase('pin')
  }
  async function salvar(dados: DadosRonda): Promise<string | null> {
    if (!quem) return 'Toque no nome de quem está fazendo.'
    let r: Response
    try { r = await fetch(api, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...dados, tecnico: quem }) }) } catch { return SEM_REDE }
    const j = await r.json().catch(() => ({}))
    if (r.status === 401) { setForm(null); setMsg('A entrada neste telefone expirou. Digite o PIN: o que você preencheu continua guardado.'); setFase('pin'); return 'A entrada expirou.' }
    if (!r.ok) return j.error || 'Não foi possível salvar. Tente de novo.'
    setSalva(j.ronda); setForm(null); window.scrollTo(0, 0); carregar()
    return null
  }

  if (fase === 'carregando') return <p className="p-6 text-[#475569]">Carregando…</p>
  if (fase === 'erro') return (
    <main className="max-w-sm mx-auto p-6 space-y-4"><p className="text-[#334155]">{msg}</p>
      <button className="btn-primary" onClick={() => { setFase('carregando'); carregar() }}>Tentar de novo</button></main>
  )
  if (fase === 'pin' || !d) return (
    <main className="min-h-dvh bg-white flex justify-center px-5 pt-[14vh]">
      <form onSubmit={entrar} className="w-full max-w-xs">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marv-logo-app.png" alt="MARV" className="h-7 w-auto mb-8" />
        <h1 className="font-syne font-bold text-2xl text-[#0F172A] mb-6">Operação</h1>
        <label htmlFor="pin" className="block text-sm font-medium text-[#334155] mb-1">PIN</label>
        <input id="pin" className="field !text-2xl tracking-[0.3em] tabular-nums" inputMode="numeric" autoComplete="off" maxLength={6} autoFocus value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} />
        {msg && <p role="alert" className="text-sm text-[#B91C1C] mt-3">{msg}</p>}
        <button className="btn-primary w-full mt-5" disabled={entrando || pin.length !== 6}>{entrando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  )

  const equipe = d.tecnicos, varios = equipe.length > 1, rascunho = (id: string | null) => `operacao-rascunho-${d.planta.id}-${id}`
  const abrir = (id: string | null, f: 'nova' | Ronda) => { setSalva(null); setQuem(id); setForm(f); window.scrollTo(0, 0) }
  // O que já foi digitado acompanha a troca de nome; não pode sobrar uma cópia no nome errado
  const trocar = (id: string) => { if (id !== quem) try { localStorage.removeItem(rascunho(quem)) } catch { /* sem rascunho */ } setQuem(id) }
  const ultima = d.rondas[0] ?? null, s = situacao(d.planta, ultima?.feita_em ?? null)
  return (
    <div className="min-h-dvh bg-white">
      <header className="border-b border-[#E2E8F0]">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0"><h1 className="font-syne font-bold text-lg text-[#0F172A] truncate">{d.planta.nome}</h1>
            {!varios && <p className="text-sm text-[#64748B] truncate">{d.tecnico.nome}</p>}</div>
          <button onClick={sair} className="min-h-11 px-2 text-sm text-[#475569] underline underline-offset-4">Sair</button>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-4 py-5">
        {form ? (
          <>
            <h2 className="font-syne font-bold text-xl text-[#0F172A] mb-4">{form === 'nova' ? 'Nova leitura' : `Corrigir leitura das ${horaDe(form.feita_em)}`}</h2>
            {varios && <div role="group" aria-labelledby="op-quem" className="mb-5"><p id="op-quem" className="text-sm font-medium text-[#334155] mb-1">{form === 'nova' ? 'Quem está fazendo a leitura' : 'Quem está corrigindo'}</p>
              <div className="flex flex-wrap gap-2">{equipe.map(p => <button key={p.id} type="button" aria-pressed={quem === p.id} onClick={() => trocar(p.id)}
                className={`min-h-11 px-4 rounded-lg border text-sm font-medium ${quem === p.id ? 'bg-[#2F55D4] border-[#2F55D4] text-white' : 'bg-white border-[#CBD5E1] text-[#334155]'}`}>{p.nome}</button>)}</div></div>}
            <FormRonda key={form === 'nova' ? 'nova' : form.id} equips={d.equipamentos} ultima={ultima} editando={form === 'nova' ? null : form}
              chaveRascunho={rascunho(quem)} onSalvar={salvar} onCancelar={() => setForm(null)} />
          </>
        ) : (
          <div className="space-y-6">
            {salva && (
              <section role="status" className="space-y-3">
                <p className="font-medium text-[#0F7A48]">Leitura das {horaDe(salva.feita_em)} salva.</p>
                {avisos(d.equipamentos, salva.leituras).length > 0 && <><p className="text-sm text-[#334155]">Confira na planta:</p><Avisos lista={avisos(d.equipamentos, salva.leituras)} /></>}
              </section>
            )}
            <section>
              <p className={`text-lg font-medium ${s.tipo === 'atrasada' ? 'text-[#B45309]' : 'text-[#0F172A]'}`}>
                {s.minutos == null ? 'Nenhuma leitura ainda' : s.tipo === 'atrasada' ? `Leitura atrasada: a última foi ${haQuanto(s.minutos)}` : `Última leitura ${haQuanto(s.minutos)}`}{ultima?.autor_nome && `, por ${ultima.autor_nome}`}</p>
              {varios ? <div role="group" aria-labelledby="op-nova" className="mt-4"><p id="op-nova" className="text-[#334155] mb-2">Para fazer a leitura, toque no seu nome:</p>
                <div className="grid sm:grid-cols-2 gap-2">{equipe.map(p => <button key={p.id} className="btn-primary w-full !min-h-14 !text-base" onClick={() => abrir(p.id, 'nova')}>{p.nome}</button>)}</div></div>
                : <button className="btn-primary w-full sm:w-auto mt-3 !min-h-12 !text-base" onClick={() => abrir(d.tecnico.id, 'nova')}>Fazer leitura agora</button>}
            </section>
            {d.rondas.length > 0 && (
              <section>
                <h2 className="font-syne font-semibold text-base text-[#0F172A] mb-1">Últimas leituras</h2>
                <ul className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
                  {d.rondas.map(r => {
                    const lig = d.equipamentos.filter(e => e.grupo === 'chiller' && r.leituras[e.chave]?.estado === 'ligado').map(e => e.nome.replace(/^Chiller /, ''))
                    const corrige = r.tecnico_id && Date.now() - new Date(r.feita_em).getTime() < 24 * 3600000
                    return (
                      <li key={r.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0"><p className="font-medium text-[#0F172A] tabular-nums">{new Date(r.feita_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às {horaDe(r.feita_em)}
                          <span className="font-normal text-[#64748B]"> {r.autor_nome}</span></p>
                          <p className="text-sm text-[#475569]">{lig.length ? `Ligados: ${lig.join(', ')}` : 'Nenhum chiller ligado'}</p>
                          {r.observacao && <p className="text-sm text-[#475569] whitespace-pre-line">{r.observacao}</p>}</div>
                        {corrige && <button className="min-h-11 px-2 text-sm font-medium text-[#2F55D4] shrink-0" onClick={() => abrir(varios ? null : d.tecnico.id, r)}>Corrigir</button>}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
