'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { aplicarEtapas, type EtapaEditada, type Peca } from '@/lib/obra3d/etapas'

interface Props {
  peca: Peca
  todas: Peca[]
  distanciaDe: (origem: Peca) => number
  onSalvo: () => Promise<void>
  onFechar: () => void
}

const numero = (t: string) => { const s = t.trim().replace(',', '.'); return s ? Number(s) : null }
const texto = (n: number | null) => (n == null ? '' : String(n).replace('.', ','))

export default function EditarPeca({ peca, todas, distanciaDe, onSalvo, onFechar }: Props) {
  const [supabase] = useState(createClient)
  const [f, setF] = useState({ nome: peca.nome, codigo: peca.codigo, descricao: peca.descricao ?? '', comprimento: texto(peca.comprimento), vazao: texto(peca.vazao) })
  const [etapas, setEtapas] = useState<EtapaEditada[]>(peca.etapas.map((nome, de) => ({ nome, de })))
  const [emTodas, setEmTodas] = useState(false)
  const [troca, setTroca] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF(v => ({ ...v, [k]: e.target.value }))

  const chaveEtapas = JSON.stringify(peca.etapas)
  const iguais = todas.filter(x => x.id !== peca.id && x.servico === peca.servico && JSON.stringify(x.etapas) === chaveEtapas)
  const mudouEtapas = JSON.stringify(etapas.map(e => e.nome.trim())) !== chaveEtapas
  const pares = peca.servico === 'remanejar' && peca.origem
    ? todas.filter(x => x.id !== peca.id && x.servico === 'remanejar' && x.tipo === peca.tipo && x.ativa && x.origem).map(x => ({ x, d: distanciaDe(x) })).sort((a, b) => a.d - b.d)
    : []

  async function salvar(e: React.FormEvent) {
    e.preventDefault(); setErro('')
    const nomes = etapas.map(x => x.nome.trim()), comprimento = numero(f.comprimento), vazao = numero(f.vazao)
    if (!f.nome.trim() || !f.codigo.trim()) return setErro('Preencha o nome e o código.')
    if (Number.isNaN(comprimento) || Number.isNaN(vazao)) return setErro('Comprimento e vazão precisam ser números.')
    if (!nomes.length || nomes.some(n => !n)) return setErro('Toda etapa precisa de um nome, e a peça precisa de pelo menos uma etapa.')
    if (new Set(nomes.map(n => n.toLowerCase())).size !== nomes.length) return setErro('Há duas etapas com o mesmo nome.')
    setSalvando(true)
    try {
      // `feitas` na condição: se alguém marcou etapa enquanto isso, não passa por cima
      const cadastro = { nome: f.nome.trim(), codigo: f.codigo.trim(), descricao: f.descricao.trim() || null, comprimento, vazao }
      const { data, error } = await supabase.from('obra_3d_pecas')
        .update(mudouEtapas ? { ...cadastro, ...aplicarEtapas(peca, etapas) } : cadastro).eq('id', peca.id).eq('feitas', peca.feitas).select('id')
      if (error) return setErro(mensagemErro(error, 'A peça não foi salva'))
      if (!data?.length) { await onSalvo(); return setErro('Outra pessoa acabou de marcar uma etapa desta peça. Já atualizei; toque em Salvar de novo.') }
      if (mudouEtapas && emTodas) {
        for (let n = 0; n <= peca.etapas.length; n++) {
          const ids = iguais.filter(x => x.feitas === n).map(x => x.id)
          for (let k = 0; k < ids.length; k += 80) {
            const { error: e2 } = await supabase.from('obra_3d_pecas').update(aplicarEtapas({ feitas: n }, etapas)).in('id', ids.slice(k, k + 80)).eq('feitas', n)
            if (e2) { await onSalvo(); return setErro(mensagemErro(e2, 'Esta peça foi salva, mas nem todas as iguais mudaram')) }
          }
        }
      }
      if (troca) {
        const { error: e3 } = await supabase.rpc('obra_3d_trocar_origem', { a: peca.id, b: troca })
        if (e3) { await onSalvo(); return setErro(mensagemErro(e3, 'O cadastro foi salvo, mas a origem não foi trocada')) }
      }
      await onSalvo(); onFechar()
    } finally { setSalvando(false) }
  }

  async function ativar(ativa: boolean) {
    if (!ativa && !confirm(`Tirar "${peca.nome}" da obra? Ela some do desenho e do percentual. O andamento fica guardado e dá para trazer de volta em "Fora da obra".`)) return
    setSalvando(true); setErro('')
    const { error } = await supabase.from('obra_3d_pecas').update({ ativa }).eq('id', peca.id)
    if (error) setErro(mensagemErro(error, 'A peça não foi alterada'))
    else { await onSalvo(); onFechar() }
    setSalvando(false)
  }

  return (
    <form className="xf" onSubmit={salvar}>
      <div className="topo" style={{ marginBottom: 0 }}><button type="button" className="b0" onClick={onFechar}>‹ Voltar para a peça</button><span>{peca.codigo}</span></div>
      <header><h1>Corrigir cadastro da peça</h1></header>
      <label>Nome e medida<input value={f.nome} onChange={set('nome')} /></label>
      <label>Código<input value={f.codigo} onChange={set('codigo')} /></label>
      <label>Descrição<textarea rows={3} value={f.descricao} onChange={set('descricao')} /></label>
      <label>Comprimento (m)<input inputMode="decimal" value={f.comprimento} onChange={set('comprimento')} /></label>
      <label>Vazão (m³/h)<input inputMode="decimal" value={f.vazao} onChange={set('vazao')} /></label>
      <fieldset>
        <legend>Etapas</legend>
        <div className="etp">
          {etapas.map((x, k) => (
            <div key={k}>
              <input aria-label={`Etapa ${k + 1}`} value={x.nome} onChange={e => setEtapas(l => l.map((q, n) => (n === k ? { ...q, nome: e.target.value } : q)))} />
              <button type="button" aria-label={`Tirar a etapa ${x.nome || k + 1}`} onClick={() => setEtapas(l => l.filter((_, n) => n !== k))}>×</button>
            </div>
          ))}
        </div>
        <button type="button" className="b0" onClick={() => setEtapas(l => [...l, { nome: '', de: null }])}>+ Acrescentar etapa no fim</button>
        {mudouEtapas && !!iguais.length && (
          <label className="chk"><input type="checkbox" checked={emTodas} onChange={e => setEmTodas(e.target.checked)} />Mudar também nas outras {iguais.length} peças com estas mesmas etapas</label>
        )}
      </fieldset>
      {!!pares.length && (
        <label>De onde esta peça sai
          <select value={troca} onChange={e => setTroca(e.target.value)}>
            <option value="">Do lugar que está no desenho hoje</option>
            {pares.map(({ x, d }) => <option key={x.id} value={x.id}>Do lugar da {x.codigo} ({x.nome}), a {texto(Math.round(d * 10) / 10)} m</option>)}
          </select>
          {troca && <span className="mov" style={{ margin: 0, fontWeight: 400 }}>As duas trocam de origem entre si.</span>}
        </label>
      )}
      {erro && <p className="msg" role="alert" style={{ margin: 0 }}>{erro}</p>}
      <div><button className="b1" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button><button type="button" className="b0" onClick={onFechar}>Cancelar</button></div>
      <div className="acoes"><button type="button" className="b2" disabled={salvando} onClick={() => ativar(!peca.ativa)}>{peca.ativa ? 'Tirar da obra' : 'Trazer de volta para a obra'}</button></div>
    </form>
  )
}
