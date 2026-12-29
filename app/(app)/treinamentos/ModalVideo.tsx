'use client'

import { useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { BUCKET_TREINAMENTOS, lerVideo, type VideoTreinamento } from '@/lib/treinamentos'

// Publicar um vídeo novo ou editar um já publicado (inclusive trocar o arquivo)
export default function ModalVideo({ video, assuntos, onClose, onSaved }: {
  video: VideoTreinamento | null
  assuntos: string[]
  onClose: () => void
  onSaved: () => void
}) {
  const [titulo, setTitulo] = useState(video?.titulo ?? '')
  const [assunto, setAssunto] = useState(video?.assunto ?? '')
  const [descricao, setDescricao] = useState(video?.descricao ?? '')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState('')

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!titulo.trim()) { setErro('Escreva o título do vídeo.'); return }
    if (!video && !arquivo) { setErro('Escolha o arquivo do vídeo.'); return }
    setErro('')
    setSaving(true)
    const sb = createClient()
    const bucket = sb.storage.from(BUCKET_TREINAMENTOS)
    const dados: Partial<VideoTreinamento> = {
      titulo: titulo.trim(),
      assunto: assunto.trim() || 'Geral',
      descricao: descricao.trim() || null,
    }
    const enviados: string[] = []

    if (arquivo) {
      const { duracao, capa } = await lerVideo(arquivo)
      const base = crypto.randomUUID()
      const ext = arquivo.name.match(/\.(\w{2,4})$/)?.[1].toLowerCase() ?? 'mp4'
      const { error } = await bucket.upload(`${base}.${ext}`, arquivo, { contentType: arquivo.type || 'video/mp4' })
      if (error) {
        const grande = /maximum allowed size|too large/i.test(error.message)
        setErro(grande
          ? `O arquivo tem ${Math.round(arquivo.size / 1048576)} MB e passa do limite do armazenamento. Reduza o vídeo e tente de novo.`
          : mensagemErro(error, 'Não foi possível enviar o vídeo'))
        setSaving(false)
        return
      }
      enviados.push(`${base}.${ext}`)
      dados.arquivo_path = `${base}.${ext}`
      dados.duracao_seg = duracao
      dados.capa_path = null
      if (capa) {
        // A capa é só enfeite: se falhar, o vídeo é publicado sem ela
        const { error: erroCapa } = await bucket.upload(`${base}.jpg`, capa, { contentType: 'image/jpeg' })
        if (!erroCapa) { enviados.push(`${base}.jpg`); dados.capa_path = `${base}.jpg` }
      }
    }

    const { error } = video
      ? await sb.from('treinamento_videos').update(dados).eq('id', video.id)
      : await sb.from('treinamento_videos').insert(dados)
    if (error) {
      if (enviados.length) await bucket.remove(enviados)
      setErro(mensagemErro(error, 'Não foi possível salvar'))
      setSaving(false)
      return
    }
    // Trocou o arquivo: o antigo não serve para mais nada
    if (video && arquivo) await bucket.remove([video.arquivo_path, video.capa_path].filter((p): p is string => !!p))
    onSaved()
  }

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4">
      <form onSubmit={salvar} role="dialog" aria-modal="true" aria-labelledby="titulo-modal-video"
        className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full sm:max-w-md max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
          <h2 id="titulo-modal-video" className="font-syne font-semibold text-[#0F172A]">{video ? 'Editar vídeo' : 'Novo vídeo'}</h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Fechar" title="Fechar" className="p-2 -mr-2 disabled:opacity-40"><X size={16} className="text-[#64748B]" /></button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label htmlFor="tv-titulo" className="block text-xs font-medium text-[#374151] mb-1.5">Título *</label>
            <input id="tv-titulo" className="field" value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ex: Como preencher a leitura do dia" autoFocus />
          </div>
          <div>
            <label htmlFor="tv-assunto" className="block text-xs font-medium text-[#374151] mb-1.5">Assunto</label>
            <input id="tv-assunto" className="field" list="tv-assuntos" value={assunto} onChange={e => setAssunto(e.target.value)} placeholder="Ex: Operação" />
            <datalist id="tv-assuntos">{assuntos.map(a => <option key={a} value={a} />)}</datalist>
            <p className="text-xs text-[#64748B] mt-1">Os vídeos do mesmo assunto aparecem juntos. Em branco, fica em Geral.</p>
          </div>
          <div>
            <label htmlFor="tv-descricao" className="block text-xs font-medium text-[#374151] mb-1.5">O que o vídeo ensina</label>
            <textarea id="tv-descricao" className="field min-h-[80px]" value={descricao} onChange={e => setDescricao(e.target.value)} />
          </div>
          <div>
            <label htmlFor="tv-arquivo" className="block text-xs font-medium text-[#374151] mb-1.5">{video ? 'Trocar o arquivo do vídeo' : 'Arquivo do vídeo *'}</label>
            <input id="tv-arquivo" type="file" accept="video/mp4,video/quicktime,video/webm" onChange={e => setArquivo(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-[#374151] file:mr-3 file:min-h-11 file:px-4 file:rounded-lg file:border file:border-solid file:border-[#E2E8F0] file:bg-white file:text-sm file:font-medium file:text-[#374151]" />
            {video && <p className="text-xs text-[#64748B] mt-1">Se não escolher nada, o vídeo atual continua.</p>}
          </div>
          {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
          {saving && arquivo && <p role="status" className="text-sm text-[#64748B]">Enviando {Math.max(1, Math.round(arquivo.size / 1048576))} MB. Pode levar alguns minutos; não feche esta tela.</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} disabled={saving} className="btn-secondary flex-1 disabled:opacity-40">Cancelar</button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving && <Loader2 size={15} className="animate-spin" />}
              {saving ? 'Salvando...' : video ? 'Salvar' : 'Publicar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
