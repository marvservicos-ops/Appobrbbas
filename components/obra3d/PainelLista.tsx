'use client'

import Link from 'next/link'
import { memo, type ReactNode } from 'react'
import { ST, SERVICO, TIPOS, situacao, type Modelo, type Peca, type Servico, type Situacao } from '@/lib/obra3d/etapas'

interface Props {
  obraId: string
  obraNome: string
  modelos: Modelo[]
  modelo: Modelo
  pecas: Peca[]
  servico: Servico | ''
  stat: Situacao | ''
  aberto: Record<string, boolean>
  isAdmin: boolean
  aviso: ReactNode
  onModelo: (id: string) => void
  onServico: (s: Servico | '') => void
  onStat: (s: Situacao | '') => void
  onAberto: (g: string, a: boolean) => void
  onPeca: (chave: string) => void
  onDesenho: () => void
  onResumo: () => void
}

const SITUACOES = Object.keys(ST) as Situacao[]

function PainelLista(p: Props) {
  const ativas = p.pecas.filter(x => x.ativa), fora = p.isAdmin ? p.pecas.filter(x => !x.ativa) : []
  const base = ativas.filter(x => !p.servico || x.servico === p.servico)
  const conta = (s: Situacao) => base.filter(x => situacao(x) === s).length
  const total = base.reduce((s, x) => s + x.etapas.length, 0), feitas = base.reduce((s, x) => s + x.feitas, 0)
  const visiveis = base.filter(x => !p.stat || situacao(x) === p.stat)
  const tipos = [...Object.keys(TIPOS), ...Array.from(new Set(visiveis.map(x => x.tipo))).filter(t => !TIPOS[t])]
  const linha = (x: Peca) => (
    <button key={x.id} className="lin" onClick={() => p.onPeca(x.chave)}>
      <i className={`pt s-${situacao(x)}`} />
      <span>{x.nome}<small>{x.codigo} · {SERVICO[x.servico].verbo.toLowerCase()}</small></span>
      <em>{x.feitas}/{x.etapas.length}</em>
    </button>
  )
  const grupo = (g: string, titulo: string, lista: Peca[], resumo: string) => (
    <details key={g} data-g={g} open={!!p.aberto[g]} onToggle={e => p.onAberto(g, e.currentTarget.open)}>
      <summary>{titulo}<span>{resumo}</span></summary>
      {p.aberto[g] && lista.map(linha)}
    </details>
  )
  return (
    <>
      <Link href={`/obras/${p.obraId}`} className="volta">‹ Voltar para a obra</Link>
      <header>
        <h1>{p.obraNome}</h1>
        {p.modelos.length > 1
          ? <select value={p.modelo.id} onChange={e => p.onModelo(e.target.value)} aria-label="Desenho" style={{ marginTop: 8 }}>
              {p.modelos.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          : <p>{p.modelo.nome}</p>}
        {p.modelo.descricao && <p>{p.modelo.descricao}</p>}
      </header>
      {p.aviso}
      <div className="seg" role="group" aria-label="Tipo de serviço">
        {([['', 'Tudo'], ['instalar', 'Instalar'], ['remanejar', 'Remanejar'], ['retirar', 'Retirar']] as [Servico | '', string][]).map(([k, t]) => (
          <button key={k} aria-pressed={p.servico === k} onClick={() => p.onServico(k)}>{t} <span>{ativas.filter(x => !k || x.servico === k).length}</span></button>
        ))}
      </div>
      <section>
        <div className="avt"><b>{total ? Math.floor(feitas / total * 100) : 0}%</b><span>das etapas feitas</span></div>
        <div className="barra">{(['pronto', 'andamento', 'interf', 'fazer'] as Situacao[]).map(s => conta(s) ? <i key={s} className={`s-${s}`} style={{ flex: conta(s) }} /> : null)}</div>
        <div className="leg">
          {SITUACOES.map(s => (
            <button key={s} aria-pressed={p.stat === s} onClick={() => p.onStat(p.stat === s ? '' : s)}><i className={`pt s-${s}`} />{ST[s].n}<b>{conta(s)}</b></button>
          ))}
        </div>
      </section>
      <button className="b2 cheio" onClick={p.onResumo}>Resumo do dia para o RDO</button>
      <section className="grupos">
        {tipos.map(t => {
          const l = visiveis.filter(x => x.tipo === t)
          return l.length ? grupo(t, TIPOS[t] ?? t, l, `${l.filter(x => situacao(x) === 'pronto').length} de ${l.length}`) : null
        })}
        {!visiveis.length && <p className="vazio">Nenhuma peça com este filtro.</p>}
        {!!fora.length && grupo('__fora', 'Fora da obra', fora, String(fora.length))}
      </section>
      <footer>
        {p.isAdmin && <button className="b2" onClick={p.onDesenho}>Gerenciar desenho</button>}
        <p>O que cada um marca aparece para todos em alguns segundos.</p>
      </footer>
    </>
  )
}
export default memo(PainelLista)
