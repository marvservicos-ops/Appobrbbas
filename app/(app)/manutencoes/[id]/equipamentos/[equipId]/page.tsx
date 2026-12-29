'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Image from 'next/image'
import { ArrowLeft, Upload, Plus, Trash2, Wrench, Pencil, X, Check, QrCode, FileText, ChevronLeft, ChevronRight, Star } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { converterSeForHeic } from '@/lib/utils/heic'
import { validarPdf } from '@/lib/utils/pdf'
import { sanitizarNomeArquivo } from '@/lib/utils/nomeArquivo'
import { mensagemErro } from '@/lib/erros'
import { urlPublica, qrImagemUrl } from '@/app/pub/qr'
import { corTipo } from '@/components/manutencao/tiposEquipamento'
import FormEquipamento, { fmtCapacidade, type EquipamentoComGrupo, type Grupo } from '@/components/manutencao/FormEquipamento'
import { BUCKET_3D, fotoPrivada } from '@/lib/manutencao/areas'
import { formatarData } from '@/lib/datas'


function QrModal({ equipId }: { equipId: string }) {
  const [open, setOpen] = useState(false)
  // Mesma origem da etiqueta impressa (/pub/etiqueta): NEXT_PUBLIC_SITE_URL, senão a origem atual
  const url = typeof window !== 'undefined'
    ? urlPublica(`/pub/equipamento/${equipId}`, window.location.origin)
    : ''
  const qrSrc = qrImagemUrl(url, 220, 10)

  return (
    <>
      <div className="flex justify-end">
        <button onClick={() => setOpen(true)}
          className="flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#0F172A] border border-[#E2E8F0] px-3 py-1.5 rounded-xl hover:bg-white transition-colors">
          <QrCode size={13} /> QR Code da ficha
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl p-6 flex flex-col items-center gap-4 max-w-xs w-full" onClick={e => e.stopPropagation()}>
            <h3 className="font-syne font-semibold text-[#0F172A]">QR Code da Ficha</h3>
            <img src={qrSrc} alt="QR Code" className="w-56 h-56 rounded-xl" />
            <p className="text-xs text-[#94A3B8] text-center">Escaneie para ver a ficha técnica e histórico deste equipamento</p>
            <div className="flex gap-2 w-full">
              <a href={url} target="_blank" rel="noopener noreferrer"
                className="flex-1 text-center text-xs text-[#4F7CFF] border border-[#C7D2FE] px-3 py-2 rounded-lg hover:bg-[#EEF2FF] transition-colors">
                Abrir ficha
              </a>
              <a href={`/pub/etiqueta/${equipId}`} target="_blank" rel="noopener noreferrer"
                className="flex-1 text-center text-xs bg-[#4F7CFF] text-white px-3 py-2 rounded-lg hover:bg-[#3D68F0] transition-colors">
                Imprimir etiqueta
              </a>
            </div>
            <button onClick={() => setOpen(false)} className="text-xs text-[#94A3B8] hover:text-[#64748B]">Fechar</button>
          </div>
        </div>
      )}
    </>
  )
}

interface Campo { id: string; nome: string; unidade: string | null; ordem: number }
interface Dado { id: string; campo_id: string; valor: string; campo: Campo }

function DadosTecnicos({ equipId }: { equipId: string }) {
  const [todos, setTodos] = useState<Campo[]>([])
  const [dados, setDados] = useState<Dado[]>([])
  const [showPicker, setShowPicker] = useState(false)
  const [novoCampo, setNovoCampo] = useState('')
  const [editando, setEditando] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState<string | null>(null)
  const [erro, setErro] = useState('')

  async function load() {
    const sb = createClient()
    const [{ data: c }, { data: d }] = await Promise.all([
      sb.from('campos_tecnicos').select('*').order('ordem').order('nome'),
      sb.from('equipamento_dados').select('*, campo:campos_tecnicos(*)').eq('equipamento_id', equipId),
    ])
    setTodos((c ?? []) as Campo[])
    setDados((d ?? []) as Dado[])
  }

  useEffect(() => { load() }, [equipId])

  const dadosCampoIds = new Set(dados.map(d => d.campo_id))
  const disponiveis = todos.filter(c => !dadosCampoIds.has(c.id))

  async function adicionarCampo(campo: Campo): Promise<boolean> {
    setErro('')
    const { data, error } = await createClient().from('equipamento_dados').insert({
      equipamento_id: equipId, campo_id: campo.id, valor: '',
    }).select('*, campo:campos_tecnicos(*)').single()
    if (error) { setErro(mensagemErro(error, 'Erro ao adicionar campo')); return false }
    if (data) setDados(prev => [...prev, data as Dado])
    setShowPicker(false)
    return true
  }

  async function criarEAdicionar() {
    if (!novoCampo.trim()) return
    setErro('')
    const sb = createClient()
    const { data: campo, error } = await sb.from('campos_tecnicos').insert({
      nome: novoCampo.trim(), ordem: todos.length,
    }).select().single()
    if (error || !campo) { setErro(mensagemErro(error, 'Erro ao criar campo')); return }
    setTodos(prev => [...prev, campo as Campo])
    if (await adicionarCampo(campo as Campo)) setNovoCampo('')
  }

  async function salvarValor(dado: Dado) {
    const valor = editando[dado.id] ?? dado.valor
    setSalvando(dado.id)
    setErro('')
    const { error } = await createClient().from('equipamento_dados').update({ valor }).eq('id', dado.id)
    setSalvando(null)
    // Se falhou, mantém o campo em edição com o valor digitado
    if (error) { setErro(mensagemErro(error, 'Erro ao salvar valor')); return }
    setDados(prev => prev.map(d => d.id === dado.id ? { ...d, valor } : d))
    setEditando(prev => { const n = { ...prev }; delete n[dado.id]; return n })
  }

  async function removerDado(dado: Dado) {
    if (!confirm(`Remover o campo "${dado.campo?.nome ?? ''}"${dado.valor ? ` (valor: ${dado.valor})` : ''} deste equipamento?`)) return
    setErro('')
    const { error } = await createClient().from('equipamento_dados').delete().eq('id', dado.id)
    if (error) { setErro(mensagemErro(error, 'Erro ao remover campo')); return }
    setDados(prev => prev.filter(d => d.id !== dado.id))
  }

  return (
    <div className="card md:col-span-3">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-syne font-semibold text-[#0F172A] text-sm">Dados Técnicos</h3>
        <button onClick={() => setShowPicker(v => !v)}
          className="flex items-center gap-1 text-xs text-[#4F7CFF] hover:text-[#3D68F0] font-medium px-2 py-1 rounded-lg hover:bg-[#EEF2FF] transition-colors">
          <Plus size={12} /> Adicionar campo
        </button>
      </div>

      {/* Picker de campos */}
      {showPicker && (
        <div className="mb-4 border border-[#E2E8F0] rounded-xl overflow-hidden">
          {disponiveis.length > 0 && (
            <div className="divide-y divide-[#F1F5F9] max-h-48 overflow-y-auto">
              {disponiveis.map(c => (
                <button key={c.id} onClick={() => adicionarCampo(c)}
                  className="w-full text-left px-4 py-2.5 text-sm text-[#0F172A] hover:bg-[#F8FAFC] flex items-center justify-between group transition-colors">
                  <span>{c.nome}{c.unidade ? ` (${c.unidade})` : ''}</span>
                  <Plus size={13} className="text-[#4F7CFF] opacity-0 group-hover:opacity-100" />
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2 p-3 bg-[#F8FAFC] border-t border-[#E2E8F0]">
            <input
              autoFocus
              className="field text-sm py-1.5 flex-1"
              placeholder="Criar novo campo..."
              value={novoCampo}
              onChange={e => setNovoCampo(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') criarEAdicionar(); if (e.key === 'Escape') setShowPicker(false) }}
            />
            <button onClick={criarEAdicionar} disabled={!novoCampo.trim()}
              className="px-3 py-1.5 text-xs bg-[#4F7CFF] text-white rounded-lg hover:bg-[#3D68F0] disabled:opacity-50 shrink-0">
              Criar e adicionar
            </button>
          </div>
        </div>
      )}

      {erro && <p className="text-xs text-red-500 mb-3">{erro}</p>}

      {dados.length === 0 && !showPicker ? (
        <p className="text-sm text-[#94A3B8] text-center py-6">Nenhum dado técnico adicionado ainda</p>
      ) : (
        <div className="space-y-2">
          {dados.map(d => {
            const isEditing = d.id in editando
            const valor = isEditing ? editando[d.id] : d.valor
            return (
              <div key={d.id} className="flex items-center gap-3 group">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-[#94A3B8] mb-0.5">
                    {d.campo?.nome}{d.campo?.unidade ? ` (${d.campo.unidade})` : ''}
                  </p>
                  {isEditing ? (
                    <input
                      autoFocus
                      className="field text-sm py-1"
                      value={valor}
                      onChange={e => setEditando(prev => ({ ...prev, [d.id]: e.target.value }))}
                      onKeyDown={e => { if (e.key === 'Enter') salvarValor(d); if (e.key === 'Escape') setEditando(prev => { const n = { ...prev }; delete n[d.id]; return n }) }}
                    />
                  ) : (
                    <p className="text-sm font-medium text-[#0F172A]">{d.valor || <span className="text-[#94A3B8] italic">—</span>}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {isEditing ? (
                    <>
                      <button onClick={() => salvarValor(d)} disabled={salvando === d.id}
                        aria-label="Salvar valor" title="Salvar valor"
                        className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#D1FAE5] text-[#059669] disabled:opacity-50">
                        <Check size={14} />
                      </button>
                      <button onClick={() => setEditando(prev => { const n = { ...prev }; delete n[d.id]; return n })}
                        aria-label="Cancelar edição" title="Cancelar edição"
                        className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-[#F1F5F9] text-[#94A3B8]">
                        <X size={14} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => setEditando(prev => ({ ...prev, [d.id]: d.valor }))}
                        aria-label={`Editar ${d.campo?.nome ?? 'valor'}`} title="Editar valor"
                        className="w-9 h-9 flex items-center justify-center rounded-lg opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 hover:bg-[#EEF2FF] text-[#94A3B8] hover:text-[#4F7CFF] transition-all">
                        <Pencil size={13} />
                      </button>
                      <button onClick={() => removerDado(d)}
                        aria-label={`Remover ${d.campo?.nome ?? 'campo'}`} title="Remover campo"
                        className="w-9 h-9 flex items-center justify-center rounded-lg opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 hover:bg-red-50 text-[#94A3B8] hover:text-red-400 transition-all">
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

interface Foto { id: string; url: string; path: string | null; ordem: number }
const bucketDe = (f: Foto) => fotoPrivada(f.path) ? BUCKET_3D : 'marv-manutencao'

function FotosEquipamento({ equipId, nome, fotoCapa }: { equipId: string; nome: string; fotoCapa: string | null | undefined }) {
  const [fotos, setFotos] = useState<Foto[]>([])
  const [sel, setSel] = useState(0)
  const [lightbox, setLightbox] = useState<number | null>(null)
  const [uploading, setUploading] = useState('')
  const [erro, setErro] = useState('')

  async function load() {
    const { data, error } = await createClient().from('equipamento_fotos').select('*')
      .eq('equipamento_id', equipId).order('ordem').order('created_at')
    if (error) {
      // Tabela ainda não criada: mostra a foto única antiga
      setFotos(fotoCapa ? [{ id: 'capa', url: fotoCapa, path: null, ordem: 0 }] : [])
      setErro('Galeria indisponível: rode a migração equipamento_fotos.sql no Supabase.')
      return
    }
    // Foto que veio do 3D fica em pasta privada: o endereço dela é temporário
    const lista = (data ?? []) as Foto[], privadas = lista.flatMap(f => fotoPrivada(f.path) ? [f.path!] : [])
    if (privadas.length) {
      const { data: links } = await createClient().storage.from(BUCKET_3D).createSignedUrls(privadas, 6 * 3600)
      const url = new Map((links ?? []).map(l => [l.path, l.signedUrl]))
      for (const f of lista) if (fotoPrivada(f.path)) f.url = url.get(f.path) ?? ''
      if (lista.some(f => !f.url)) setErro('Algumas fotos não abriram. Recarregue a página.')
    }
    setFotos(lista.filter(f => f.url))
  }

  useEffect(() => { load() }, [equipId])

  useEffect(() => {
    if (lightbox === null) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setLightbox(null)
      if (e.key === 'ArrowRight') setLightbox(i => i === null ? i : (i + 1) % fotos.length)
      if (e.key === 'ArrowLeft') setLightbox(i => i === null ? i : (i - 1 + fotos.length) % fotos.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox, fotos.length])

  // A primeira foto da galeria é a capa (equipamentos.foto_url), usada na ficha pública. Foto privada nunca vai para lá
  async function sincronizarCapa(lista: Foto[]) {
    const { error } = await createClient().from('equipamentos').update({ foto_url: lista.find(f => !fotoPrivada(f.path))?.url ?? null }).eq('id', equipId)
    if (error) setErro(mensagemErro(error, 'Erro ao atualizar a capa da ficha pública'))
  }

  async function enviar(files: FileList) {
    setErro('')
    const sb = createClient()
    let ordem = fotos.reduce((m, f) => Math.max(m, f.ordem), -1) + 1
    const novas: Foto[] = []
    for (let i = 0; i < files.length; i++) {
      setUploading(files.length > 1 ? `Enviando ${i + 1}/${files.length}...` : 'Enviando...')
      const file = await converterSeForHeic(files[i])
      const ext = file.name.split('.').pop()
      const path = `equipamentos/${equipId}/${Date.now()}_${i}.${ext}`
      const { error: errUp } = await sb.storage.from('marv-manutencao').upload(path, file)
      if (errUp) { setErro(mensagemErro(errUp, 'Erro ao enviar foto')); continue }
      const { data: pub } = sb.storage.from('marv-manutencao').getPublicUrl(path)
      const { data, error } = await sb.from('equipamento_fotos')
        .insert({ equipamento_id: equipId, url: pub.publicUrl, path, ordem: ordem++ }).select().single()
      if (error) {
        setErro(mensagemErro(error, 'Erro ao salvar foto'))
        await sb.storage.from('marv-manutencao').remove([path])
        continue
      }
      novas.push(data as Foto)
    }
    try {
      if (!novas.length) return
      const lista = [...fotos, ...novas]
      setFotos(lista)
      setSel(fotos.length)
      await sincronizarCapa(lista)
    } finally {
      setUploading('')
    }
  }

  async function excluir(foto: Foto) {
    if (!confirm('Excluir esta foto?')) return
    const sb = createClient()
    const { error } = await sb.from('equipamento_fotos').delete().eq('id', foto.id)
    if (error) { setErro(mensagemErro(error, 'Erro ao excluir foto')); return }
    if (foto.path) await sb.storage.from(bucketDe(foto)).remove([foto.path])
    const lista = fotos.filter(f => f.id !== foto.id)
    setFotos(lista)
    setSel(s => Math.min(s, Math.max(lista.length - 1, 0)))
    setLightbox(null)
    await sincronizarCapa(lista)
  }

  async function definirCapa(foto: Foto) {
    const lista = [foto, ...fotos.filter(f => f.id !== foto.id)].map((f, i) => ({ ...f, ordem: i }))
    const sb = createClient()
    const res = await Promise.all(lista.map(f => sb.from('equipamento_fotos').update({ ordem: f.ordem }).eq('id', f.id)))
    const falha = res.find(r => r.error)
    if (falha) { setErro(mensagemErro(falha.error, 'Erro ao definir capa')); load(); return }
    setFotos(lista)
    setSel(0)
    await sincronizarCapa(lista)
  }

  const atual = fotos[sel]
  const semTabela = fotos[0]?.id === 'capa'

  return (
    <div className="card p-0 overflow-hidden flex flex-col">
      <div className="relative min-h-[220px] flex-1">
        {atual ? (
          <button onClick={() => setLightbox(sel)} className="absolute inset-0 cursor-zoom-in">
            <Image src={atual.url} alt={nome} unoptimized={fotoPrivada(atual.path)} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover" />
          </button>
        ) : (
          <div className="absolute inset-0 bg-[#F1F5F9] flex items-center justify-center">
            <Wrench size={32} className="text-[#CBD5E1]" />
          </div>
        )}
        {fotos.length > 1 && (
          <span className="absolute top-2 left-2 text-[11px] font-medium text-white bg-black/50 px-2 py-0.5 rounded-full">
            {sel + 1}/{fotos.length}
          </span>
        )}
        {!semTabela && (
          <label className="absolute bottom-2 right-2 flex items-center gap-1.5 text-xs text-[#4F7CFF] bg-white/90 backdrop-blur-sm px-2 py-1 rounded-lg shadow cursor-pointer hover:bg-white transition-colors">
            {uploading || <><Upload size={12} /> {fotos.length ? 'Adicionar fotos' : 'Adicionar foto'}</>}
            <input type="file" className="hidden" multiple accept="image/*,.heic,.heif" disabled={!!uploading}
              onChange={e => { const fs = e.target.files; if (fs?.length) enviar(fs); e.target.value = '' }} />
          </label>
        )}
      </div>

      {fotos.length > 1 && (
        <div className="flex gap-1.5 p-2 overflow-x-auto border-t border-[#E2E8F0]">
          {fotos.map((f, i) => (
            <button key={f.id} onClick={() => setSel(i)}
              className={`relative w-12 h-12 shrink-0 rounded-lg overflow-hidden border-2 transition-colors ${i === sel ? 'border-[#4F7CFF]' : 'border-transparent hover:border-[#CBD5E1]'}`}>
              <Image src={f.url} alt="" unoptimized={fotoPrivada(f.path)} fill sizes="48px" className="object-cover" />
              {i === 0 && <Star size={10} className="absolute top-0.5 left-0.5 text-yellow-300 fill-yellow-300 drop-shadow" />}
            </button>
          ))}
        </div>
      )}

      {erro && <p className="text-xs text-red-500 px-3 py-2">{erro}</p>}

      {lightbox !== null && fotos[lightbox] && (
        <div className="fixed inset-0 bg-black/90 z-50 flex flex-col" onClick={() => setLightbox(null)}>
          <div className="flex items-center justify-between p-4 text-white" onClick={e => e.stopPropagation()}>
            <span className="text-sm">{lightbox + 1} / {fotos.length}</span>
            <div className="flex items-center gap-2">
              {!semTabela && lightbox > 0 && (
                <button onClick={() => { definirCapa(fotos[lightbox]); setLightbox(null) }}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20">
                  <Star size={12} /> Definir como capa
                </button>
              )}
              {!semTabela && (
                <button onClick={() => excluir(fotos[lightbox])}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white/10 hover:bg-red-500/80">
                  <Trash2 size={12} /> Excluir
                </button>
              )}
              <button onClick={() => setLightbox(null)} aria-label="Fechar" title="Fechar" className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-white/10">
                <X size={18} />
              </button>
            </div>
          </div>
          <div className="relative flex-1 m-4 mt-0">
            <Image src={fotos[lightbox].url} alt={nome} unoptimized={fotoPrivada(fotos[lightbox].path)} fill sizes="100vw" className="object-contain" />
          </div>
          {fotos.length > 1 && (
            <>
              <button onClick={e => { e.stopPropagation(); setLightbox((lightbox - 1 + fotos.length) % fotos.length) }}
                aria-label="Foto anterior" title="Foto anterior"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white">
                <ChevronLeft size={22} />
              </button>
              <button onClick={e => { e.stopPropagation(); setLightbox((lightbox + 1) % fotos.length) }}
                aria-label="Próxima foto" title="Próxima foto"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white">
                <ChevronRight size={22} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

export default function EquipamentoPage() {
  const { id: contratoId, equipId } = useParams<{ id: string; equipId: string }>()
  const router = useRouter()
  const [equip, setEquip] = useState<EquipamentoComGrupo | null>(null)
  const [grupos, setGrupos] = useState<Grupo[]>([])
  const [editando, setEditando] = useState(false)
  const [loading, setLoading] = useState(true)
  const [uploadingManual, setUploadingManual] = useState(false)
  const [erroManual, setErroManual] = useState('')


  async function load() {
    const sb = createClient()
    const [{ data: e }, { data: g }] = await Promise.all([
      sb.from('equipamentos').select('*').eq('id', equipId).single(),
      sb.from('grupos_equipamentos').select('*').eq('contrato_id', contratoId).order('ordem').order('created_at'),
    ])
    setEquip(e as EquipamentoComGrupo)
    setGrupos((g ?? []) as Grupo[])
    setLoading(false)
  }

  useEffect(() => { load() }, [equipId])

  async function uploadManual(file: File) {
    const erro = validarPdf(file)
    if (erro) { setErroManual(erro); return }
    setUploadingManual(true)
    setErroManual('')
    try {
      const path = `equipamentos/${equipId}_manual_${Date.now()}_${sanitizarNomeArquivo(file.name)}`
      const sb = createClient()
      const { error: err } = await sb.storage.from('marv-manutencao').upload(path, file, { upsert: true })
      if (err) { setErroManual(mensagemErro(err, 'Erro ao enviar o manual')); return }
      const { data } = sb.storage.from('marv-manutencao').getPublicUrl(path)
      const { error } = await sb.from('equipamentos').update({ manual_url: data.publicUrl, manual_nome: file.name }).eq('id', equipId)
      if (error) { setErroManual(mensagemErro(error, 'Erro ao salvar o manual')); return }
      load()
    } finally {
      setUploadingManual(false)
    }
  }

  if (loading) return <div className="flex items-center justify-center min-h-screen"><div className="w-6 h-6 border-2 border-[#4F7CFF] border-t-transparent rounded-full animate-spin" /></div>
  if (!equip) return <div className="p-8 text-center text-[#94A3B8]">Equipamento não encontrado.</div>

  const cadastro: [string, string | null | undefined][] = [
    ['Marca', equip.marca], ['Modelo', equip.modelo], ['Nº de série', equip.numero_serie], ['Capacidade', fmtCapacidade(equip)],
    ['Localização', equip.localizacao], ['Grupo', grupos.find(g => g.id === equip.grupo_id)?.nome], ['Data de instalação', equip.data_instalacao ? formatarData(equip.data_instalacao) : null],
  ]

  return (
    <div className="flex flex-col min-h-screen bg-[#F8FAFC]">
      <div className="bg-white border-b border-[#E2E8F0] px-4 md:px-6 py-4">
        <div className="max-w-4xl mx-auto">
          <button onClick={() => router.push(`/manutencoes/${contratoId}?tab=equipamentos`)} className="flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#0F172A] mb-3 transition-colors">
            <ArrowLeft size={15} /> Equipamentos
          </button>
          <div className="flex items-center gap-2">
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${corTipo(equip.tipo).classe}`}>{equip.tipo}</span>
            <h1 className="font-syne font-bold text-xl text-[#0F172A]">{equip.nome}</h1>
          </div>
        </div>
      </div>

      <main className="flex-1 p-4 md:p-6 max-w-4xl mx-auto w-full space-y-6">

        <QrModal equipId={equipId} />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Fotos */}
          <FotosEquipamento equipId={equipId} nome={equip.nome} fotoCapa={equip.foto_url} />

          {/* Manual de instruções */}
          <div className="card md:col-span-2 flex flex-col justify-between">
            <div>
              <h3 className="font-syne font-semibold text-[#0F172A] text-sm mb-3">Manual de Instruções</h3>
              {equip.manual_url ? (
                <a href={equip.manual_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm text-[#4F7CFF] bg-[#EEF2FF] px-3 py-2 rounded-lg hover:bg-[#E0E7FF] transition-colors">
                  <FileText size={15} className="shrink-0" /> <span className="truncate">{equip.manual_nome || 'Ver manual (PDF)'}</span>
                </a>
              ) : (
                <p className="text-sm text-[#94A3B8]">Nenhum manual anexado</p>
              )}
              {erroManual && <p className="text-xs text-red-500 mt-2">{erroManual}</p>}
            </div>
            <label className="mt-3 flex items-center justify-center gap-1.5 text-xs text-[#64748B] border border-[#E2E8F0] px-3 py-2 rounded-lg cursor-pointer hover:bg-[#F8FAFC] transition-colors">
              {uploadingManual ? 'Enviando...' : <><Upload size={12} /> {equip.manual_url ? 'Trocar PDF' : 'Adicionar PDF'}</>}
              <input type="file" className="hidden" accept="application/pdf,.pdf" disabled={uploadingManual}
                onChange={e => { const f = e.target.files?.[0]; if (f) uploadManual(f) }} />
            </label>
          </div>

          {/* Dados do cadastro */}
          <div className="card md:col-span-3">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-syne font-semibold text-[#0F172A] text-sm">Dados do equipamento</h3>
              {!editando && <button onClick={() => setEditando(true)}
                className="flex items-center gap-1 text-xs text-[#4F7CFF] hover:text-[#3D68F0] font-medium min-h-9 px-2 rounded-lg hover:bg-[#EEF2FF] transition-colors">
                <Pencil size={12} /> Editar
              </button>}
            </div>
            {editando ? (
              <FormEquipamento contratoId={contratoId} grupos={grupos} equipamento={equip}
                onSaved={() => { setEditando(false); load() }} onCancel={() => setEditando(false)} />
            ) : (
              <dl className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3">
                {cadastro.map(([rotulo, valor]) => (
                  <div key={rotulo} className="min-w-0">
                    <dt className="text-xs text-[#64748B] mb-0.5">{rotulo}</dt>
                    <dd className={`text-sm break-words ${valor ? 'font-medium text-[#0F172A]' : 'text-[#94A3B8]'}`}>{valor || 'Não informado'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          {/* Dados técnicos dinâmicos */}
          <DadosTecnicos equipId={equipId} />
        </div>

      </main>
    </div>
  )
}
