'use client'

// Biblioteca de vídeos que ensinam a usar o app. Todo mundo logado assiste;
// só admin publica, edita e exclui (a trava está no banco, migração
// 2026_12_29_treinamentos.sql).

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Loader2, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import Topbar from '@/components/Topbar'
import { createClient } from '@/lib/supabase/client'
import { useAccess } from '@/lib/useAccess'
import { mensagemErro } from '@/lib/erros'
import { BUCKET_TREINAMENTOS, formatarDuracao, type VideoTreinamento } from '@/lib/treinamentos'
import ModalVideo from './ModalVideo'

export default function TreinamentosPage() {
  const { isAdmin } = useAccess()
  const [videos, setVideos] = useState<VideoTreinamento[]>([])
  const [capas, setCapas] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [aberto, setAberto] = useState<{ video: VideoTreinamento; url: string } | null>(null)
  const [abrindo, setAbrindo] = useState<string | null>(null)
  const [form, setForm] = useState<{ video: VideoTreinamento | null } | null>(null)

  useEffect(() => { load() }, [])

  async function load() {
    setErro('')
    const sb = createClient()
    const { data, error } = await sb.from('treinamento_videos')
      .select('id,titulo,assunto,descricao,arquivo_path,capa_path,duracao_seg')
      .order('assunto').order('created_at')
    if (error) {
      setErro(mensagemErro(error, 'Não foi possível carregar os vídeos'))
      setLoading(false)
      return
    }
    const lista = (data ?? []) as VideoTreinamento[]
    setVideos(lista)
    setLoading(false)
    const caminhos = lista.map(v => v.capa_path).filter((p): p is string => !!p)
    if (caminhos.length) {
      const { data: links } = await sb.storage.from(BUCKET_TREINAMENTOS).createSignedUrls(caminhos, 3600)
      setCapas(Object.fromEntries((links ?? []).flatMap(l => l.path && l.signedUrl ? [[l.path, l.signedUrl]] : [])))
    }
  }

  async function assistir(video: VideoTreinamento) {
    setAbrindo(video.id)
    const { data, error } = await createClient().storage.from(BUCKET_TREINAMENTOS).createSignedUrl(video.arquivo_path, 4 * 3600)
    setAbrindo(null)
    if (error || !data) { alert(mensagemErro(error, 'Não foi possível abrir o vídeo')); return }
    setAberto({ video, url: data.signedUrl })
    window.scrollTo({ top: 0 })
  }

  async function excluir(v: VideoTreinamento) {
    if (!confirm(`Excluir o vídeo "${v.titulo}"? Não dá para desfazer.`)) return
    const sb = createClient()
    const { error } = await sb.from('treinamento_videos').delete().eq('id', v.id)
    if (error) { alert(mensagemErro(error, 'Não foi possível excluir')); return }
    await sb.storage.from(BUCKET_TREINAMENTOS).remove([v.arquivo_path, v.capa_path].filter((p): p is string => !!p))
    load()
  }

  const assuntos = useMemo(() => Array.from(new Set(videos.map(v => v.assunto))), [videos])

  return (
    <div className="flex flex-col h-full">
      <Topbar />
      <div className="p-4 md:p-6 flex-1 overflow-y-auto w-full max-w-6xl">
        {aberto ? (
          <div className="max-w-5xl">
            <button onClick={() => setAberto(null)} className="flex items-center gap-1.5 min-h-11 text-sm font-medium text-[#64748B] hover:text-[#0F172A]">
              <ArrowLeft size={15} /> Voltar para os vídeos
            </button>
            <video key={aberto.url} src={aberto.url} controls autoPlay playsInline
              onError={() => { setAberto(null); alert('Não foi possível tocar o vídeo. Verifique a internet e tente de novo.') }}
              className="w-full max-h-[58vh] md:max-h-[72vh] rounded-xl bg-black mt-2" />
            <h1 className="font-syne text-xl font-bold text-[#0F172A] mt-4">{aberto.video.titulo}</h1>
            {aberto.video.descricao && <p className="text-sm text-[#374151] mt-1 whitespace-pre-line max-w-3xl">{aberto.video.descricao}</p>}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h1 className="font-syne text-xl font-bold text-[#0F172A]">Vídeos de treinamento</h1>
                <p className="text-sm text-[#64748B] mt-0.5">Vídeos curtos que mostram como usar o app.</p>
              </div>
              {isAdmin && <button onClick={() => setForm({ video: null })} className="btn-primary shrink-0"><Plus size={15} /> Novo vídeo</button>}
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-[#4F7CFF]" /></div>
            ) : erro ? (
              <div className="card flex flex-col items-center py-10 text-center">
                <p className="text-sm font-medium text-red-600">{erro}</p>
                <button onClick={() => { setLoading(true); load() }} className="btn-primary mt-4">Tentar de novo</button>
              </div>
            ) : videos.length === 0 ? (
              <div className="card py-12 text-center">
                <p className="text-sm font-medium text-[#374151]">Nenhum vídeo publicado</p>
                <p className="text-sm text-[#64748B] mt-1">{isAdmin ? 'Use Novo vídeo para publicar o primeiro.' : 'Quando o administrador publicar, os vídeos aparecem aqui.'}</p>
              </div>
            ) : assuntos.map(a => (
              <section key={a} className="mb-8">
                <h2 className="text-sm font-semibold text-[#0F172A] mb-3">{a}</h2>
                <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {videos.filter(v => v.assunto === a).map(v => (
                    <li key={v.id} className="flex flex-col">
                      <button onClick={() => assistir(v)} aria-label={`Assistir: ${v.titulo}`}
                        className="relative aspect-video w-full rounded-xl overflow-hidden bg-[#0A1A2F] group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4F7CFF]">
                        {v.capa_path && capas[v.capa_path] && <img src={capas[v.capa_path]} alt="" className="absolute inset-0 w-full h-full object-contain" />}
                        <span className="absolute left-2 bottom-2 w-10 h-10 rounded-full bg-black/75 group-hover:bg-[#4F7CFF] transition-colors flex items-center justify-center">
                          {abrindo === v.id ? <Loader2 size={20} className="text-white animate-spin" /> : <Play size={18} className="text-white fill-white ml-0.5" />}
                        </span>
                        {v.duracao_seg != null && <span className="absolute right-2 bottom-2 px-1.5 py-0.5 rounded bg-black/75 text-white text-xs font-medium tabular-nums">{formatarDuracao(v.duracao_seg)}</span>}
                      </button>
                      <div className="flex items-start gap-1 mt-2.5">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A]">{v.titulo}</p>
                          {v.descricao && <p className="text-sm text-[#64748B] mt-0.5 line-clamp-3">{v.descricao}</p>}
                        </div>
                        {isAdmin && (
                          <div className="flex shrink-0 -mt-2">
                            <button onClick={() => setForm({ video: v })} aria-label={`Editar ${v.titulo}`} title="Editar" className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-[#F1F5F9]"><Pencil size={15} className="text-[#64748B]" /></button>
                            <button onClick={() => excluir(v)} aria-label={`Excluir ${v.titulo}`} title="Excluir" className="w-10 h-10 flex items-center justify-center rounded-lg hover:bg-red-50"><Trash2 size={15} className="text-red-500" /></button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>

      {form && (
        <ModalVideo video={form.video} assuntos={assuntos} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />
      )}
    </div>
  )
}
