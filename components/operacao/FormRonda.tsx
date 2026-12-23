'use client'

import { useEffect, useMemo, useState } from 'react'
import { ESTADOS, GRUPOS, conferirRonda, nomeEstado, rendimento, num1, valorImpossivel, type Equip, type Estado, type Leituras, type Ronda } from '@/lib/operacao/regras'
import { parseNumeroBR } from '@/lib/numero'

export interface DadosRonda { id: string; feita_em: string; leituras: Leituras; observacao: string | null }
interface Rascunho { id: string; quando: string; estados: Record<string, Estado>; valores: Record<string, string>; obs: string }

const COR: Record<Estado, string> = {
  desligado: 'bg-[#475569] text-white border-[#475569]',
  ligado: 'bg-[#0F7A48] text-white border-[#0F7A48]',
  falha: 'bg-[#B91C1C] text-white border-[#B91C1C]',
}
const paraCampo = (iso: string) => {
  const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const texto = (n: number) => String(n).replace('.', ',')

interface Props {
  equips: Equip[]
  /** Última leitura: já vem com ligado/desligado marcado. As temperaturas ficam vazias de propósito. */
  ultima: Ronda | null
  editando?: Ronda | null
  /** Guarda o que foi digitado se a página fechar ou a internet cair */
  chaveRascunho?: string
  semPrazo?: boolean
  onSalvar: (d: DadosRonda) => Promise<string | null>
  onCancelar: () => void
}

function inicial({ ultima, editando, chaveRascunho }: Props): Rascunho & { recuperado?: boolean } {
  if (!editando && chaveRascunho) {
    try {
      const r = JSON.parse(localStorage.getItem(chaveRascunho) ?? 'null') as Rascunho | null
      if (r?.id && Date.now() - new Date(r.quando).getTime() < 12 * 3600000) return { ...r, recuperado: true }
    } catch { /* rascunho ilegível: começa do zero */ }
  }
  const base = editando ?? ultima, estados: Rascunho['estados'] = {}, valores: Rascunho['valores'] = {}
  for (const [k, l] of Object.entries(base?.leituras ?? {})) {
    estados[k] = l.estado
    if (editando) for (const [c, v] of Object.entries(l.valores ?? {})) valores[`${k}.${c}`] = texto(v)
  }
  return { id: editando?.id ?? crypto.randomUUID(), quando: paraCampo(editando?.feita_em ?? new Date().toISOString()), estados, valores, obs: editando?.observacao ?? '' }
}

export default function FormRonda(props: Props) {
  const { equips, ultima, editando, chaveRascunho, semPrazo, onSalvar, onCancelar } = props
  const [r, setR] = useState<Rascunho & { recuperado?: boolean }>(() => inicial(props))
  const [mexeu, setMexeu] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [faltam, setFaltam] = useState<string[] | null>(null)
  const ativos = useMemo(() => equips.filter(e => e.ativo), [equips])

  useEffect(() => {
    if (!mexeu || !chaveRascunho || editando) return
    try { localStorage.setItem(chaveRascunho, JSON.stringify(r)) } catch { /* sem espaço: segue sem rascunho */ }
  }, [r, mexeu, chaveRascunho, editando])

  function muda(f: (a: Rascunho) => Rascunho) { setMexeu(true); setErro(''); setFaltam(null); setR(f) }

  function limpar() { if (chaveRascunho && !editando) try { localStorage.removeItem(chaveRascunho) } catch { /* nada a limpar */ } }

  async function salvar(mesmoFaltando: boolean) {
    const leituras: Leituras = {}, vazios: string[] = []
    for (const e of ativos) {
      const estado = r.estados[e.chave]
      if (!estado) { setErro(`Diga se ${e.nome} está ligado ou desligado.`); return }
      const valores: Record<string, number> = {}
      if (estado !== 'desligado') for (const c of e.campos) {
        const t = (r.valores[`${e.chave}.${c.id}`] ?? '').trim()
        if (!t) { if (estado === 'ligado') vazios.push(`${e.nome}: ${c.nome.toLowerCase()}`); continue }
        const v = parseNumeroBR(t)
        if (Number.isNaN(v) || valorImpossivel(c, v)) { setErro(`${e.nome}: confira ${c.nome.toLowerCase()} (${t}).`); return }
        valores[c.id] = v
      }
      leituras[e.chave] = { estado, valores }
    }
    const quando = new Date(r.quando)
    if (Number.isNaN(quando.getTime())) { setErro('Informe a data e a hora da leitura.'); return }
    const dados: DadosRonda = { id: r.id, feita_em: quando.toISOString(), leituras, observacao: r.obs.trim() || null }
    const c = conferirRonda(ativos, dados, { semPrazo })
    if (!c.ok) { setErro(c.erro); return }
    if (vazios.length && !mesmoFaltando) { setFaltam(vazios); return }
    setSalvando(true); setErro('')
    const falha = await onSalvar(dados)
    setSalvando(false)
    if (falha) { setErro(falha); return }
    limpar()
  }

  return (
    <form onSubmit={e => { e.preventDefault(); salvar(false) }} className="space-y-6">
      <div>
        <label htmlFor="op-quando" className="block text-sm font-medium text-[#334155] mb-1">Hora da leitura</label>
        <input id="op-quando" type="datetime-local" className="field max-w-xs" value={r.quando} onChange={e => muda(a => ({ ...a, quando: e.target.value }))} />
        {r.recuperado ? <p className="text-sm text-[#334155] mt-2">Recuperei o que você tinha preenchido e não salvou. Confira a hora.</p> : !editando && ultima && <p className="text-sm text-[#64748B] mt-2">Ligado e desligado já vêm como na última leitura. Confira e mude o que for diferente.</p>}
      </div>

      {GRUPOS.map(g => {
        const lista = ativos.filter(e => e.grupo === g.id)
        if (!lista.length) return null
        return (
          <section key={g.id}>
            <h2 className="font-syne font-semibold text-base text-[#0F172A] mb-1">{g.nome}</h2>
            <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {lista.map(e => {
                const est = r.estados[e.chave]
                const v = (id: string) => { const n = parseNumeroBR(r.valores[`${e.chave}.${id}`]); return Number.isNaN(n) ? undefined : n }
                const rend = est === 'ligado' ? rendimento(e, { estado: est, valores: { entrada: v('entrada')!, saida: v('saida')! } }) : null
                return (
                  <div key={e.chave} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                      <p className="font-medium text-[#0F172A]" id={`op-${e.chave}`}>{e.nome}
                        {e.atende && <span className="font-normal text-sm text-[#64748B]"> ({e.atende})</span>}</p>
                      <div role="group" aria-labelledby={`op-${e.chave}`} className="flex gap-1.5 w-full sm:w-auto">
                        {ESTADOS.map(s => (
                          <button key={s.id} type="button" aria-pressed={est === s.id} onClick={() => muda(a => ({ ...a, estados: { ...a.estados, [e.chave]: s.id } }))}
                            className={`flex-1 sm:flex-none min-h-11 px-3 rounded-lg border text-sm font-medium ${est === s.id ? COR[s.id] : 'bg-white border-[#CBD5E1] text-[#334155]'}`}>{nomeEstado(s.id, e.grupo)}</button>
                        ))}
                      </div>
                    </div>
                    {est && est !== 'desligado' && e.campos.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                        {e.campos.map(c => (
                          <div key={c.id}>
                            <label htmlFor={`op-${e.chave}-${c.id}`} className="block text-sm text-[#475569] mb-1">{c.nome}{c.un && ` (${c.un})`}</label>
                            <input id={`op-${e.chave}-${c.id}`} className="field" inputMode="decimal" autoComplete="off" placeholder="0,0" value={r.valores[`${e.chave}.${c.id}`] ?? ''}
                              onChange={ev => { const t = ev.target.value; muda(a => ({ ...a, valores: { ...a.valores, [`${e.chave}.${c.id}`]: t } })) }} />
                          </div>
                        ))}
                        {rend && <p className="self-end pb-3 text-sm text-[#475569] col-span-2">Diferença de {num1(rend.queda)} °C</p>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}

      <div>
        <label htmlFor="op-obs" className="block text-sm font-medium text-[#334155] mb-1">Observação</label>
        <textarea id="op-obs" rows={3} className="field" value={r.obs} maxLength={2000} placeholder="Ex.: ruído na bomba, alarme no painel" onChange={e => muda(a => ({ ...a, obs: e.target.value }))} />
      </div>

      <div className="sticky bottom-0 bg-white border-t border-[#E2E8F0] -mx-4 px-4 py-3 space-y-2">
        {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
        {faltam ? (
          <div role="alert">
            <p className="text-sm text-[#334155]">Falta preencher: {faltam.slice(0, 4).join('; ')}{faltam.length > 4 ? ` e mais ${faltam.length - 4}` : ''}.</p>
            <div className="flex gap-2 mt-2">
              <button type="button" className="btn-primary flex-1 sm:flex-none" onClick={() => setFaltam(null)}>Voltar e preencher</button>
              <button type="button" className="btn-secondary flex-1 sm:flex-none" disabled={salvando} onClick={() => salvar(true)}>{salvando ? 'Salvando…' : 'Salvar sem isso'}</button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={salvando}>{salvando ? 'Salvando…' : editando ? 'Salvar correção' : 'Salvar leitura'}</button>
            <button type="button" className="btn-secondary" onClick={() => { limpar(); onCancelar() }} disabled={salvando}>Cancelar</button>
          </div>
        )}
      </div>
    </form>
  )
}
