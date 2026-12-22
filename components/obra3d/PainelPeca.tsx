'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { prepararImagem } from '@/lib/utils/imagem'
import { ST, SERVICO, MOTIVOS, situacao, quemFez, type FotoPeca, type Historico, type Interferencia, type Peca } from '@/lib/obra3d/etapas'

interface Props {
  peca: Peca
  isAdmin: boolean
  usuarioId: string | null
  distancia: number
  camadaRetirar: boolean
  /** Grava no banco; devolve false se não gravou (a tela já mostra o motivo) */
  mudar: (p: Peca, m: Partial<Pick<Peca, 'feitas' | 'interferencia' | 'observacao'>>) => Promise<boolean>
  onVoltar: () => void
  onEditar: () => void
  onMostrar: () => void
}

const BUCKET = 'obra-3d'
const num = (n: number) => String(n).replace('.', ',')
const dia = (d?: string) => (d ? d.split('-').reverse().join('/') : '')
const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })

function Observacao({ peca, mudar }: Pick<Props, 'peca' | 'mudar'>) {
  const [texto, setTexto] = useState(peca.observacao ?? '')
  const [aviso, setAviso] = useState('')
  const ref = useRef({ texto, salvo: texto, peca, mudar })
  ref.current.texto = texto; ref.current.peca = peca; ref.current.mudar = mudar
  // Outra pessoa mudou a observação e aqui não há nada digitado: mostra a nova
  useEffect(() => {
    const r = ref.current, novo = peca.observacao ?? ''
    if (r.texto === r.salvo && novo !== r.salvo) { r.salvo = novo; setTexto(novo) }
  }, [peca.observacao])
  async function salvar() {
    const r = ref.current, t = r.texto
    if (t.trim() === r.salvo.trim()) return
    const antes = r.salvo; r.salvo = t
    const ok = await r.mudar(r.peca, { observacao: t.trim() || null })
    if (!ok) r.salvo = antes
    setAviso(ok ? 'Observação salva.' : '')
  }
  const sair = useRef(salvar); sair.current = salvar
  // Trocou de peça ou saiu da tela sem tirar o foco do campo: salva mesmo assim
  useEffect(() => () => { void sair.current() }, [])
  return (
    <>
      <h2 id="o3-obs">Observação</h2>
      <textarea rows={2} aria-labelledby="o3-obs" value={texto} onChange={e => { setTexto(e.target.value); setAviso('') }} onBlur={salvar} />
      <span className="ok" role="status">{aviso}</span>
    </>
  )
}

export default function PainelPeca({ peca, isAdmin, usuarioId, distancia, camadaRetirar, mudar, onVoltar, onEditar, onMostrar }: Props) {
  const [supabase] = useState(createClient)
  const [historico, setHistorico] = useState<Historico[]>([])
  const [fotos, setFotos] = useState<FotoPeca[]>([])
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [editandoX, setEditandoX] = useState(false)
  const vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])

  useEffect(() => {
    let atual = true
    supabase.from('obra_3d_historico').select('*').eq('peca_id', peca.id).order('id', { ascending: false }).limit(60)
      .then(({ data }) => { if (atual && data) setHistorico(data as Historico[]) })
    return () => { atual = false }
  }, [supabase, peca.id, peca.updated_at])

  async function carregarFotos() {
    const { data, error } = await supabase.from('obra_3d_fotos').select('*').eq('peca_id', peca.id).order('created_at')
    if (error) { if (vivo.current) setErro(mensagemErro(error, 'Não consegui abrir as fotos')); return }
    const lista = (data ?? []) as FotoPeca[]
    if (lista.length) {
      const { data: links } = await supabase.storage.from(BUCKET).createSignedUrls(lista.map(f => f.path), 3600)
      lista.forEach(f => { f.url = links?.find(l => l.path === f.path)?.signedUrl ?? undefined })
    }
    if (vivo.current) setFotos(lista)
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void carregarFotos() }, [peca.id])

  async function enviarFotos(arquivos: File[]) {
    setErro(''); setEnviando(true)
    try {
      for (const a of arquivos) {
        const foto = await prepararImagem(a, 1600)
        if (!foto.type.startsWith('image/')) { setErro('Não consegui abrir esta imagem. Tente uma foto JPG ou PNG.'); continue }
        const path = `fotos/${peca.modelo_id}/${peca.id}/${crypto.randomUUID()}.${foto.type === 'image/png' ? 'png' : 'jpg'}`
        const { error } = await supabase.storage.from(BUCKET).upload(path, foto, { contentType: foto.type })
        if (error) { setErro(mensagemErro(error, 'A foto não foi enviada')); continue }
        const { error: e2 } = await supabase.from('obra_3d_fotos').insert({ peca_id: peca.id, path })
        if (e2) { await supabase.storage.from(BUCKET).remove([path]); setErro(mensagemErro(e2, 'A foto não foi salva')) }
      }
    } catch (e) {
      setErro(mensagemErro(e as Error, 'A foto não foi enviada'))
    } finally {
      await carregarFotos()
      if (vivo.current) setEnviando(false)
    }
  }
  async function removerFoto(f: FotoPeca) {
    if (!confirm('Remover esta foto? Não dá para desfazer.')) return
    setErro('')
    const { data, error } = await supabase.from('obra_3d_fotos').delete().eq('id', f.id).select('id')
    if (error || !data?.length) { setErro(error ? mensagemErro(error, 'A foto não foi removida') : 'Só quem enviou a foto ou o administrador pode remover.'); return }
    await supabase.storage.from(BUCKET).remove([f.path])
    setFotos(l => l.filter(x => x.id !== f.id))
  }

  async function marcar(k: number) {
    setGravando(true)
    await mudar(peca, { feitas: k < peca.feitas ? k : k + 1 })
    if (vivo.current) setGravando(false)
  }
  async function salvarX(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const o = Object.fromEntries(new FormData(e.currentTarget)) as unknown as Interferencia
    setGravando(true)
    const ok = await mudar(peca, { interferencia: o })
    if (vivo.current) { setGravando(false); if (ok) setEditandoX(false) }
  }

  const s = situacao(peca), x = peca.interferencia, quem = quemFez(peca, historico)
  const ultimo = historico[0]
  return (
    <>
      <div className="topo"><button className="b0" onClick={onVoltar}>‹ Todas as peças</button><span>{peca.codigo}</span></div>
      <header><h1>{peca.nome}</h1>{peca.descricao && <p>{peca.descricao}</p>}</header>
      <div className="tags">
        <span className={`tag s-${s}`}>{ST[s].n}</span>
        <span className="tag n">{SERVICO[peca.servico].tag}</span>
        {!peca.ativa && <span className="tag n">Fora da obra</span>}
        {peca.comprimento != null && <span className="tag n">{num(peca.comprimento)} m aprox.</span>}
        {peca.vazao != null && <span className="tag n">{num(peca.vazao)} m³/h</span>}
      </div>
      {peca.servico === 'retirar' && !camadaRetirar && (
        <>
          <p className="mov">Aparece no desenho só com a camada <b>Instalações a retirar</b> ligada.</p>
          <button className="b2" style={{ marginTop: 10 }} onClick={onMostrar}>Mostrar no desenho</button>
        </>
      )}
      {peca.servico === 'remanejar' && (
        <p className="mov">{distancia < 0.15
          ? 'Está no mesmo lugar nas duas plantas. Vale confirmar se precisa mesmo sair.'
          : <>Muda <b>{num(Math.round(distancia * 10) / 10)} m</b> de lugar.</>}</p>
      )}

      <h2>Etapas</h2>
      <div className="fases">
        {peca.etapas.map((t, k) => (
          <button key={t} disabled={gravando || !peca.ativa} aria-pressed={k < peca.feitas} className={k === peca.feitas ? 'prox' : ''} onClick={() => marcar(k)}>
            <i>{k < peca.feitas ? '✓' : k + 1}</i>
            <span>{t}{quem[k] && <small>{quem[k]!.usuario_nome ?? 'Usuário removido'}, {quando(quem[k]!.created_at)}</small>}</span>
          </button>
        ))}
      </div>

      <h2>Interferência</h2>
      {editandoX ? (
        <form className="xf" onSubmit={salvarX}>
          <label>O que impede
            <select name="motivo" defaultValue={x?.motivo ?? MOTIVOS[0]} autoFocus>
              {(x && !MOTIVOS.includes(x.motivo) ? [x.motivo, ...MOTIVOS] : MOTIVOS).map(m => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label>Detalhe<textarea name="detalhe" rows={2} defaultValue={x?.detalhe} /></label>
          <label>Quem resolve<input name="responsavel" defaultValue={x?.responsavel} /></label>
          <label>Prazo<input type="date" name="prazo" defaultValue={x?.prazo} /></label>
          <div><button className="b1 perigo" disabled={gravando}>Salvar interferência</button><button type="button" className="b0" onClick={() => setEditandoX(false)}>Cancelar</button></div>
        </form>
      ) : x ? (
        <div className="xc">
          <b>{x.motivo}</b>{x.detalhe && <p>{x.detalhe}</p>}
          <p>{x.responsavel ? `Quem resolve: ${x.responsavel}` : 'Sem responsável'}{x.prazo ? `, até ${dia(x.prazo)}` : ''}</p>
          <div><button className="b2" disabled={gravando} onClick={() => mudar(peca, { interferencia: null })}>Marcar como resolvida</button><button className="b0" onClick={() => setEditandoX(true)}>Editar</button></div>
        </div>
      ) : <button className="b2" onClick={() => setEditandoX(true)}>Marcar interferência</button>}

      <h2>Fotos</h2>
      <div className="fotos">
        {fotos.map((f, k) => (
          <figure key={f.id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <a href={f.url} target="_blank" rel="noreferrer" title={`${f.enviado_por_nome ?? ''} ${quando(f.created_at)}`}><img src={f.url} alt={`Foto ${k + 1} de ${peca.nome}`} /></a>
            {(isAdmin || f.enviado_por === usuarioId) && <button onClick={() => removerFoto(f)} aria-label={`Remover foto ${k + 1}`}>×</button>}
          </figure>
        ))}
        <label className="addf">
          <input type="file" accept="image/*" multiple disabled={enviando} onChange={e => { const l = Array.from(e.target.files ?? []); e.target.value = ''; if (l.length) void enviarFotos(l) }} />
          {enviando ? 'Enviando…' : 'Adicionar foto'}
        </label>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}

      <Observacao peca={peca} mudar={mudar} />

      {ultimo && (
        <details className="grupos" data-g="hist">
          <summary>Histórico<span>{historico.length}</span></summary>
          <ul className="hist">
            {historico.map(h => (
              <li key={h.id}>{h.tipo === 'etapa' ? `${(h.para ?? 0) > (h.de ?? 0) ? 'Marcou' : 'Desmarcou'}: ${h.detalhe}` : h.tipo === 'interferencia' ? `Interferência. ${h.detalhe}` : h.detalhe}
                <small>{h.usuario_nome ?? 'Usuário removido'}, {quando(h.created_at)}</small></li>
            ))}
          </ul>
        </details>
      )}
      {isAdmin && <div className="acoes"><button className="b2" onClick={onEditar}>Corrigir cadastro da peça</button></div>}
    </>
  )
}
