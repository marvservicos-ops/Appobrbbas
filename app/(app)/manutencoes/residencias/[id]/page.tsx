'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Copy, ExternalLink, KeyRound, Loader2, Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { formatarData, hojeLocal } from '@/lib/datas'
import { nomeServico, resumoAparelho, situacao, type Aparelho, type DadosServico, type Residencia, type Servico } from '@/lib/residencias'
import { VERSAO_TERMO } from '@/lib/termoResidencias'
import Selo from '@/components/residencias/Selo'
import FormResidencia from '@/components/residencias/FormResidencia'
import FormAparelho from '@/components/residencias/FormAparelho'
import FormServico from '@/components/residencias/FormServico'

export default function ResidenciaPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [casa, setCasa] = useState<Residencia | null>(null)
  const [aparelhos, setAparelhos] = useState<Aparelho[]>([])
  const [servicos, setServicos] = useState<Servico[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [editarCasa, setEditarCasa] = useState(false)
  const [formAp, setFormAp] = useState<Aparelho | 'novo' | null>(null)
  const [formServ, setFormServ] = useState<{ marcados: string[]; editando?: Servico } | null>(null)
  const [senha, setSenha] = useState('')
  const [termo, setTermo] = useState('')
  const [gerando, setGerando] = useState(false)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function load() {
    setErro('')
    const sb = createClient()
    const [c, a] = await Promise.all([
      sb.from('residencias').select('*').eq('id', id).maybeSingle(),
      sb.from('residencia_aparelhos').select('*').eq('residencia_id', id).order('nome'),
    ])
    const lista = (a.data ?? []) as Aparelho[]
    const s = lista.length
      ? await sb.from('residencia_servicos').select('id,aparelho_id,data,tipo,empresa,descricao,registrado_por').in('aparelho_id', lista.map(x => x.id)).order('data', { ascending: false }).order('created_at', { ascending: false })
      : { data: [], error: null }
    const error = c.error ?? a.error ?? s.error
    if (error) setErro(mensagemErro(error, 'Não foi possível carregar a residência'))
    else if (!c.data) setErro('Residência não encontrada.')
    else { setCasa(c.data as Residencia); setAparelhos(lista); setServicos((s.data ?? []) as Servico[]) }
    setLoading(false)
    const t = await sb.from('residencia_aceites').select('nome,versao,aceito_em').eq('residencia_id', id).order('versao', { ascending: false }).limit(1).maybeSingle()
    setTermo(t.error ? 'Não foi possível conferir o aceite do termo. Falta rodar a migração 2026_12_31_residencias_termo.sql?'
      : !t.data ? 'O cliente ainda não aceitou o termo. Sem o aceite, ele vê a página, mas não registra serviços.'
      : `Termo aceito por ${t.data.nome} em ${new Date(t.data.aceito_em).toLocaleDateString('pt-BR')}, versão ${t.data.versao}.${t.data.versao < VERSAO_TERMO ? ` A versão atual é a ${VERSAO_TERMO}, e falta aceitar.` : ''}`)
  }

  async function gerarSenha() {
    if (!confirm('Gerar uma senha nova? Se já existir uma, ela para de funcionar.')) return
    setGerando(true)
    const res = await fetch(`/api/residencias/${id}/senha`, { method: 'POST' }).catch(() => null)
    const corpo = await res?.json().catch(() => null)
    setGerando(false)
    if (!res?.ok) { alert(corpo?.error ?? 'Não foi possível gerar a senha. Tente de novo.'); return }
    setSenha(corpo.senha)
  }

  async function copiarLink(link: string) {
    try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000) }
    catch { prompt('Copie o link:', link) }
  }

  async function verNota(ap: Aparelho) {
    // A aba abre antes da resposta, senão o Safari bloqueia
    const aba = window.open('', '_blank')
    const { data, error } = await createClient().storage.from('residencias').createSignedUrl(ap.nota_path!, 300)
    if (error || !data) { aba?.close(); alert(mensagemErro(error, 'Não foi possível abrir a nota')); return }
    if (aba) aba.location.href = data.signedUrl; else window.location.href = data.signedUrl
  }

  async function excluirAparelho(ap: Aparelho) {
    const qtd = servicos.filter(s => s.aparelho_id === ap.id).length
    if (!confirm(`Excluir "${ap.nome}"${qtd ? ` e ${qtd === 1 ? 'o serviço registrado' : `os ${qtd} serviços registrados`} nele` : ''}? Não dá para desfazer. Se o aparelho foi trocado, prefira editar e desmarcar "Em uso".`)) return
    const sb = createClient()
    const { error } = await sb.from('residencia_aparelhos').delete().eq('id', ap.id)
    if (error) { alert(mensagemErro(error, 'Não foi possível excluir')); return }
    if (ap.nota_path) await sb.storage.from('residencias').remove([ap.nota_path])
    load()
  }

  async function excluirCasa() {
    if (!casa || !confirm(`Excluir "${casa.nome}" com ${aparelhos.length} aparelho(s) e ${servicos.length} serviço(s)? O link e os QRs param de abrir. Não dá para desfazer.`)) return
    const sb = createClient()
    const notas = aparelhos.map(a => a.nota_path).filter((x): x is string => !!x)
    const { error } = await sb.from('residencias').delete().eq('id', casa.id)
    if (error) { alert(mensagemErro(error, 'Não foi possível excluir')); return }
    if (notas.length) await sb.storage.from('residencias').remove(notas)
    router.push('/manutencoes/residencias')
  }

  async function salvarServico(dados: DadosServico, ids: string[]) {
    const t = createClient().from('residencia_servicos')
    const { error } = formServ?.editando ? await t.update(dados).eq('id', formServ.editando.id) : await t.insert(ids.map(aparelho_id => ({ ...dados, aparelho_id })))
    if (error) return mensagemErro(error, 'Não foi possível salvar')
    setFormServ(null); load()
  }
  async function excluirServico() {
    const { error } = await createClient().from('residencia_servicos').delete().eq('id', formServ!.editando!.id)
    if (error) return mensagemErro(error, 'Não foi possível excluir')
    setFormServ(null); load()
  }

  const voltar = <Link href="/manutencoes/residencias" className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-[#64748B] hover:text-[#0F172A]"><ArrowLeft size={15} /> Residências</Link>
  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 size={24} className="animate-spin text-[#4F7CFF]" /></div>
  if (erro || !casa) return <div className="p-4 md:p-8 max-w-4xl mx-auto">{voltar}<p className="card text-sm text-red-600 mt-2">{erro}</p></div>

  const hoje = hojeLocal()
  const link = `${window.location.origin}/pub/casa/${casa.token}`
  const emUso = aparelhos.filter(a => a.ativo)
  const nomeAp = (apId: string) => aparelhos.find(a => a.id === apId)?.nome ?? ''
  const botao = 'w-11 h-11 flex items-center justify-center rounded-lg'

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto space-y-5">
      <div>
        {voltar}
        <div className="flex flex-wrap items-start justify-between gap-3 mt-1">
          <div>
            <h1 className="font-syne font-bold text-xl md:text-2xl text-[#0F172A]">{casa.nome}{!casa.ativo && ' (desativada)'}</h1>
            <p className="text-sm text-[#64748B] mt-1">{[casa.cliente_nome, casa.cliente_telefone, casa.endereco].filter(Boolean).join(' · ')}</p>
            {casa.observacoes && <p className="text-sm text-[#64748B] mt-1 whitespace-pre-line">{casa.observacoes}</p>}
          </div>
          <div className="flex gap-1">
            <button onClick={() => setEditarCasa(true)} className="btn-secondary"><Pencil size={14} /> Editar</button>
            <button onClick={excluirCasa} aria-label="Excluir residência" title="Excluir residência" className={`${botao} hover:bg-red-50`}><Trash2 size={15} className="text-red-500" /></button>
          </div>
        </div>
      </div>

      <section className="card">
        <h2 className="font-semibold text-[#0F172A]">Acesso do cliente</h2>
        <p className="text-sm text-[#64748B] mt-1">O link mostra a casa toda e abre sem senha. A senha só é pedida para registrar serviço e ver nota fiscal.</p>
        <div className="flex flex-wrap gap-2 mt-3">
          <button onClick={() => copiarLink(link)} className="btn-secondary"><Copy size={14} /> {copiado ? 'Copiado' : 'Copiar link'}</button>
          <a href={link} target="_blank" rel="noopener noreferrer" className="btn-secondary"><ExternalLink size={14} /> Ver como o cliente</a>
          <button onClick={gerarSenha} disabled={gerando} className="btn-secondary"><KeyRound size={14} /> {gerando ? 'Gerando...' : 'Gerar senha'}</button>
        </div>
        {termo && <p className="mt-3 text-sm text-[#64748B]">{termo} <a href={`${link}/termo`} target="_blank" rel="noopener noreferrer" className="underline">Ler o termo</a></p>}
        {senha && <p role="status" className="mt-3 text-sm text-[#0F172A] bg-[#EEF2FF] rounded-lg px-4 py-3">Senha da casa: <strong className="text-lg tracking-widest">{senha}</strong><br />Anote agora e passe ao cliente. Ela não aparece de novo.</p>}
      </section>

      <section className="card !p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h2 className="font-semibold text-[#0F172A]">Aparelhos</h2>
          <button onClick={() => setFormAp('novo')} className="btn-primary"><Plus size={16} /> Novo aparelho</button>
        </div>
        {aparelhos.length === 0 && <p className="px-4 pb-6 text-sm text-[#64748B]">Nenhum aparelho cadastrado.</p>}
        <ul className="divide-y divide-[#F1F5F9]">
          {aparelhos.map(ap => (
            <li key={ap.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 ${ap.ativo ? '' : 'opacity-60'}`}>
              <div className="flex-1 min-w-[220px]">
                <p className="text-sm font-semibold text-[#0F172A]">{ap.nome}{!ap.ativo && ' (fora de uso)'}</p>
                <p className="text-sm text-[#64748B] mb-1.5">{resumoAparelho(ap)}</p>
                {ap.ativo && <Selo s={situacao(ap, servicos, hoje)} />}
                <p className="text-xs text-[#64748B] mt-1.5">
                  Preventiva a cada {ap.intervalo_meses} {ap.intervalo_meses === 1 ? 'mês' : 'meses'}{ap.garantia_ate && ` · Garantia até ${formatarData(ap.garantia_ate)}`}
                  {ap.nota_path && <> · <button onClick={() => verNota(ap)} className="underline">Nota fiscal</button></>}
                </p>
              </div>
              <div className="flex items-center gap-0.5">
                {ap.ativo && <Link href={`/print/etiqueta-residencia/${ap.id}`} target="_blank" className="btn-secondary mr-1"><Printer size={15} /> QR</Link>}
                <button onClick={() => setFormAp(ap)} aria-label={`Editar ${ap.nome}`} title="Editar" className={`${botao} hover:bg-[#F1F5F9]`}><Pencil size={15} className="text-[#64748B]" /></button>
                <button onClick={() => excluirAparelho(ap)} aria-label={`Excluir ${ap.nome}`} title="Excluir" className={`${botao} hover:bg-red-50`}><Trash2 size={15} className="text-red-500" /></button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card !p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h2 className="font-semibold text-[#0F172A]">Serviços feitos</h2>
          {emUso.length > 0 && <button onClick={() => setFormServ({ marcados: emUso.map(a => a.id) })} className="btn-primary"><Plus size={16} /> Registrar serviço</button>}
        </div>
        {servicos.length === 0 && <p className="px-4 pb-6 text-sm text-[#64748B]">Nenhum serviço registrado.</p>}
        <ul className="divide-y divide-[#F1F5F9]">
          {servicos.map(s => (
            <li key={s.id} className="flex items-start gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#0F172A]">{nomeServico(s.tipo)} · {nomeAp(s.aparelho_id)}</p>
                <p className="text-sm text-[#64748B]">{formatarData(s.data)} · {s.empresa}{s.registrado_por === 'cliente' && ' · registrado pelo cliente'}</p>
                {s.descricao && <p className="text-sm text-[#374151] mt-1 whitespace-pre-line">{s.descricao}</p>}
              </div>
              <button onClick={() => setFormServ({ marcados: [s.aparelho_id], editando: s })} aria-label="Editar serviço" title="Editar" className={`${botao} hover:bg-[#F1F5F9]`}><Pencil size={15} className="text-[#64748B]" /></button>
            </li>
          ))}
        </ul>
      </section>

      {editarCasa && <FormResidencia residencia={casa} onClose={() => setEditarCasa(false)} onSaved={() => { setEditarCasa(false); load() }} />}
      {formAp && <FormAparelho residenciaId={casa.id} aparelho={formAp === 'novo' ? undefined : formAp} onClose={() => { setFormAp(null); load() }} onSaved={() => { setFormAp(null); load() }} />}
      {formServ && <FormServico aparelhos={emUso} marcados={formServ.marcados} editando={formServ.editando} empresaPadrao="MARV" onSalvar={salvarServico} onExcluir={excluirServico} onClose={() => setFormServ(null)} />}
    </div>
  )
}
