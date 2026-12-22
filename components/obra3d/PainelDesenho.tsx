'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { lerDesenho, pecaNova, type Desenho, type Modelo, type Peca } from '@/lib/obra3d/etapas'

interface Props {
  obraId: string
  modelo: Modelo | null
  pecas: Peca[]
  atual: Desenho | null
  onVoltar?: () => void
  onMudou: (modeloId: string | null) => Promise<void>
}

const BUCKET = 'obra-3d'

/** Só admin: carregar o desenho preparado, renomear, trocar por uma revisão ou excluir. */
export default function PainelDesenho({ obraId, modelo, pecas, atual, onVoltar, onMudou }: Props) {
  const [supabase] = useState(createClient)
  const [nome, setNome] = useState(modelo?.nome ?? '')
  const [descricao, setDescricao] = useState(modelo?.descricao ?? '')
  const [ocupado, setOcupado] = useState('')
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState('')

  async function rodar(rotulo: string, f: () => Promise<string | void>) {
    setErro(''); setOk(''); setOcupado(rotulo)
    try { setOk((await f()) || '') } catch (e) {
      setErro(e instanceof Error && !('code' in e) && !('statusCode' in e) ? e.message : mensagemErro(e as Error, 'Não deu certo'))
    } finally { setOcupado('') }
  }
  async function guardar(texto: string) {
    const path = `desenhos/${obraId}/${crypto.randomUUID()}.json`
    const { error } = await supabase.storage.from(BUCKET).upload(path, new Blob([texto], { type: 'application/json' }), { contentType: 'application/json' })
    if (error) throw error
    return path
  }
  async function incluirPecas(linhas: ReturnType<typeof pecaNova>[]) {
    for (let k = 0; k < linhas.length; k += 200) {
      const { error } = await supabase.from('obra_3d_pecas').insert(linhas.slice(k, k + 200))
      if (error) throw error
    }
  }

  const carregar = (a: File) => rodar('Carregando…', async () => {
    const t = await a.text(), d = lerDesenho(t), path = await guardar(t)
    const { data, error } = await supabase.from('obra_3d_modelos').insert({ obra_id: obraId, nome: d.nome, descricao: d.descricao ?? null, arquivo_path: path }).select('id').single()
    if (error) { await supabase.storage.from(BUCKET).remove([path]); throw error }
    try { await incluirPecas(d.itens.map((i, k) => pecaNova(i, data.id, k))) } catch (e) {
      // não deixa desenho pela metade
      await supabase.from('obra_3d_modelos').delete().eq('id', data.id)
      await supabase.storage.from(BUCKET).remove([path])
      throw e
    }
    await onMudou(data.id)
  })

  // Revisão do projeto: a peça é reconhecida pela identidade (chave) e mantém todo o andamento
  const trocar = (a: File) => rodar('Trocando…', async () => {
    if (!modelo) return
    const t = await a.text(), d = lerDesenho(t), novas = new Map(d.itens.map(i => [i.id, i]))
    const tem = new Set(pecas.map(p => p.chave))
    const entram = d.itens.map((i, k) => pecaNova(i, modelo.id, k)).filter(p => !tem.has(p.chave)), saem = pecas.filter(p => p.ativa && !novas.has(p.chave))
    const ficam = pecas.filter(p => novas.has(p.chave)).length
    if (!ficam && !confirm('Nenhuma peça deste arquivo é igual às do desenho atual. Parece ser de outro pavimento ou de outra obra. Trocar mesmo assim?')) return
    if (!confirm(`Trocar o desenho?\n\n${ficam} peças continuam com o andamento de hoje.\n${entram.length} peças novas entram.\n${saem.length} peças saem e ficam guardadas em "Fora da obra".`)) return
    const path = await guardar(t)
    try {
      await incluirPecas(entram)
      // a origem acompanha a revisão, menos onde ela foi corrigida à mão
      const antes = new Map((atual?.itens ?? []).map(i => [i.id, i.o]))
      for (const p of pecas) {
        const o = novas.get(p.chave)?.o
        if (o && JSON.stringify(o) !== JSON.stringify(p.origem) && JSON.stringify(antes.get(p.chave)) === JSON.stringify(p.origem)) {
          const { error } = await supabase.from('obra_3d_pecas').update({ origem: o }).eq('id', p.id)
          if (error) throw error
        }
      }
      const { error } = await supabase.from('obra_3d_modelos').update({ arquivo_path: path }).eq('id', modelo.id)
      if (error) throw error
    } catch (e) { await supabase.storage.from(BUCKET).remove([path]); throw e }
    for (let k = 0; k < saem.length; k += 80) {
      const { error } = await supabase.from('obra_3d_pecas').update({ ativa: false }).in('id', saem.slice(k, k + 80).map(p => p.id))
      if (error) throw error
    }
    await supabase.storage.from(BUCKET).remove([modelo.arquivo_path])
    await onMudou(modelo.id)
    return 'Desenho trocado.'
  })

  const renomear = (e: React.FormEvent) => {
    e.preventDefault()
    void rodar('Salvando…', async () => {
      if (!modelo) return
      if (!nome.trim()) throw new Error('Preencha o nome.')
      const { error } = await supabase.from('obra_3d_modelos').update({ nome: nome.trim(), descricao: descricao.trim() || null }).eq('id', modelo.id)
      if (error) throw error
      await onMudou(modelo.id)
      return 'Salvo.'
    })
  }

  const excluir = () => rodar('Excluindo…', async () => {
    if (!modelo) return
    const marcadas = pecas.reduce((s, p) => s + p.feitas, 0)
    if (!confirm(`Excluir o desenho "${modelo.nome}"? Apaga também as ${marcadas} etapas marcadas, as interferências e as fotos das peças. Não dá para desfazer.`)) return
    const arquivos = [modelo.arquivo_path]
    for (let k = 0; k < pecas.length; k += 80) {
      const { data, error } = await supabase.from('obra_3d_fotos').select('path').in('peca_id', pecas.slice(k, k + 80).map(p => p.id))
      if (error) throw error
      arquivos.push(...(data ?? []).map(f => f.path as string))
    }
    const { error } = await supabase.from('obra_3d_modelos').delete().eq('id', modelo.id)
    if (error) throw error
    await supabase.storage.from(BUCKET).remove(arquivos)
    await onMudou(null)
  })

  const arquivo = (rotulo: string, classe: string, f: (a: File) => void) => (
    <label className={`${classe} arq`}>{ocupado || rotulo}
      <input type="file" accept=".json,application/json" disabled={!!ocupado} onChange={e => { const a = e.target.files?.[0]; e.target.value = ''; if (a) f(a) }} />
    </label>
  )
  return (
    <>
      {onVoltar && <div className="topo"><button className="b0" onClick={onVoltar}>‹ Todas as peças</button></div>}
      {modelo ? (
        <>
          <header><h1>Desenho da obra</h1></header>
          <form className="xf" onSubmit={renomear} style={{ marginTop: 16 }}>
            <label>Nome<input value={nome} onChange={e => setNome(e.target.value)} /></label>
            <label>Descrição<textarea rows={2} value={descricao} onChange={e => setDescricao(e.target.value)} /></label>
            <div><button className="b1" disabled={!!ocupado}>Salvar</button></div>
          </form>
          <h2>Revisão do projeto</h2>
          <p className="mov" style={{ marginTop: 0 }}>As peças que continuam no projeto mantêm etapas, fotos e interferências.</p>
          <div className="acoes">{arquivo('Trocar por uma revisão', 'b2', trocar)}</div>
          <h2>Outro pavimento</h2>
          <div className="acoes" style={{ marginTop: 0 }}>{arquivo('Carregar outro desenho', 'b2', carregar)}</div>
          <h2>Excluir</h2>
          <button className="b2 erro" disabled={!!ocupado} onClick={excluir}>Excluir este desenho</button>
        </>
      ) : (
        <>
          <header><h1>Carregar o desenho 3D</h1><p>Escolha o arquivo do desenho já preparado (termina em .obra3d.json).</p></header>
          <div className="acoes">{arquivo('Escolher arquivo', 'b1', carregar)}</div>
        </>
      )}
      {erro && <p className="msg" role="alert">{erro}</p>}
      <p className="ok" role="status">{ok}</p>
    </>
  )
}
