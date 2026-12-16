'use client'

// Escaneia um documento em papel pela câmera: tira uma foto por página, realça
// (modo documento = preto e branco com contraste) e junta tudo num PDF.
// Sem acesso à câmera ao vivo (permissão negada, computador sem câmera), usa o
// app de câmera do aparelho ou fotos já tiradas.

import { useEffect, useRef, useState } from 'react'
import { X, Camera, Loader2, RotateCw, Trash2, Check, ImagePlus, Contrast } from 'lucide-react'
import { converterSeForHeic } from '@/lib/utils/heic'

interface Pagina { id: string; blob: Blob; url: string }

interface Props {
  titulo?: string
  onConcluir: (arquivo: File) => void | Promise<void>
  onClose: () => void
}

const LADO_MAX = 2200

function nomeArquivo() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `documento-escaneado-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.pdf`
}

// Cinza + "auto níveis": o papel vira branco e a tinta vira preta
function realcar(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const hist = new Uint32Array(256)
  for (let i = 0; i < d.length; i += 4) {
    const y = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0
    d[i] = y
    hist[y]++
  }
  const total = w * h
  let acc = 0, baixo = 0, alto = 255
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total * 0.02) { baixo = v; break } }
  acc = 0
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= total * 0.25) { alto = v; break } }
  if (alto - baixo < 30) { baixo = Math.max(0, alto - 120) }
  const faixa = Math.max(1, alto - baixo)
  const lut = new Uint8ClampedArray(256)
  for (let v = 0; v < 256; v++) {
    const t = Math.min(1, Math.max(0, (v - baixo) / faixa))
    lut[v] = Math.round(Math.pow(t, 1.4) * 255)
  }
  for (let i = 0; i < d.length; i += 4) {
    const v = lut[d[i]]
    d[i] = v; d[i + 1] = v; d[i + 2] = v
  }
  ctx.putImageData(img, 0, 0)
}

async function paraJpeg(fonte: CanvasImageSource, w: number, h: number, realce: boolean, girar = 0): Promise<Blob> {
  const escala = Math.min(1, LADO_MAX / Math.max(w, h))
  const sw = Math.round(w * escala), sh = Math.round(h * escala)
  const deitado = girar % 180 !== 0
  const canvas = document.createElement('canvas')
  canvas.width = deitado ? sh : sw
  canvas.height = deitado ? sw : sh
  const ctx = canvas.getContext('2d', { willReadFrequently: realce })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((girar * Math.PI) / 180)
  ctx.drawImage(fonte, -sw / 2, -sh / 2, sw, sh)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (realce) realcar(ctx, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', realce ? 0.8 : 0.85))
  if (!blob) throw new Error('Não foi possível processar a imagem.')
  return blob
}

async function montarPdf(paginas: Pagina[]): Promise<File> {
  const { PDFDocument } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  const A4 = { w: 595.28, h: 841.89 }
  for (const p of paginas) {
    const img = await pdf.embedJpg(await p.blob.arrayBuffer())
    const deitada = img.width > img.height
    const pw = deitada ? A4.h : A4.w
    const ph = deitada ? A4.w : A4.h
    const escala = Math.min(pw / img.width, ph / img.height)
    const w = img.width * escala, h = img.height * escala
    const page = pdf.addPage([pw, ph])
    page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h })
  }
  const bytes = await pdf.save()
  return new File([bytes as BlobPart], nomeArquivo(), { type: 'application/pdf' })
}

export default function ScannerDocumentoModal({ titulo = 'Escanear documento', onConcluir, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fotoRef = useRef<HTMLInputElement>(null)
  const galeriaRef = useRef<HTMLInputElement>(null)
  const [paginas, setPaginas] = useState<Pagina[]>([])
  const [realce, setRealce] = useState(true)
  const [camera, setCamera] = useState<'abrindo' | 'ok' | 'indisponivel'>('abrindo')
  const [processando, setProcessando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [flash, setFlash] = useState(false)

  useEffect(() => {
    let ativo = true
    async function abrir() {
      if (!navigator.mediaDevices?.getUserMedia) { setCamera('indisponivel'); return }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
          audio: false,
        })
        if (!ativo) { stream.getTracks().forEach(t => t.stop()); return }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => {})
        }
        setCamera('ok')
      } catch {
        if (ativo) setCamera('indisponivel')
      }
    }
    abrir()
    return () => {
      ativo = false
      streamRef.current?.getTracks().forEach(t => t.stop())
      streamRef.current = null
    }
  }, [])

  // Libera as miniaturas ao fechar
  const paginasRef = useRef(paginas)
  paginasRef.current = paginas
  useEffect(() => () => paginasRef.current.forEach(p => URL.revokeObjectURL(p.url)), [])

  function adicionar(blob: Blob) {
    setPaginas(prev => [...prev, { id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) }])
  }

  async function capturar() {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    setProcessando(true)
    setFlash(true)
    setTimeout(() => setFlash(false), 150)
    try {
      adicionar(await paraJpeg(v, v.videoWidth, v.videoHeight, realce))
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao capturar a página.')
    } finally {
      setProcessando(false)
    }
  }

  async function adicionarArquivos(files: FileList | null) {
    if (!files?.length) return
    setProcessando(true)
    setErro('')
    try {
      for (const f of Array.from(files)) {
        const img = await converterSeForHeic(f)
        const bmp = await createImageBitmap(img)
        adicionar(await paraJpeg(bmp, bmp.width, bmp.height, realce))
        bmp.close()
      }
    } catch {
      setErro('Não foi possível ler uma das fotos.')
    } finally {
      setProcessando(false)
    }
  }

  async function girar(id: string) {
    const p = paginas.find(x => x.id === id)
    if (!p) return
    setProcessando(true)
    try {
      const bmp = await createImageBitmap(p.blob)
      const blob = await paraJpeg(bmp, bmp.width, bmp.height, false, 90)
      bmp.close()
      URL.revokeObjectURL(p.url)
      setPaginas(prev => prev.map(x => x.id === id ? { ...x, blob, url: URL.createObjectURL(blob) } : x))
    } finally {
      setProcessando(false)
    }
  }

  function remover(id: string) {
    setPaginas(prev => {
      const p = prev.find(x => x.id === id)
      if (p) URL.revokeObjectURL(p.url)
      return prev.filter(x => x.id !== id)
    })
  }

  async function concluir() {
    if (paginas.length === 0) return
    setSalvando(true)
    setErro('')
    try {
      const arquivo = await montarPdf(paginas)
      streamRef.current?.getTracks().forEach(t => t.stop())
      await onConcluir(arquivo)
      onClose()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao gerar o PDF.')
      setSalvando(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[70] p-0 sm:p-4">
      <div className="bg-white sm:rounded-2xl shadow-xl w-full sm:max-w-[640px] h-full sm:h-auto sm:max-h-[94vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <Camera size={16} className="text-[#4F7CFF]" />
            <h2 className="font-syne font-semibold text-[#0F172A]">{titulo}</h2>
          </div>
          <button onClick={onClose} disabled={salvando} aria-label="Fechar" className="p-2 -m-2 rounded-lg hover:bg-[#F1F5F9]"><X size={16} className="text-[#64748B]" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {camera !== 'indisponivel' ? (
            <div className="relative bg-black rounded-xl overflow-hidden aspect-[3/4] sm:aspect-[4/3] max-h-[56vh] mx-auto">
              <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-contain" />
              {camera === 'abrindo' && (
                <div className="absolute inset-0 flex items-center justify-center text-white/80 text-sm gap-2">
                  <Loader2 size={16} className="animate-spin" /> Abrindo câmera...
                </div>
              )}
              {camera === 'ok' && <div className="absolute inset-[6%] border-2 border-white/60 border-dashed rounded-lg pointer-events-none" />}
              {flash && <div className="absolute inset-0 bg-white/70 pointer-events-none" />}
              {paginas.length > 0 && (
                <span className="absolute top-2 left-2 text-xs font-semibold bg-black/60 text-white px-2 py-0.5 rounded-full">
                  {paginas.length} {paginas.length === 1 ? 'página' : 'páginas'}
                </span>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-center">
              <Camera size={24} className="mx-auto text-[#94A3B8] mb-2" />
              <p className="text-sm text-[#374151] font-medium">Câmera ao vivo indisponível</p>
              <p className="text-xs text-[#64748B] mt-1">Tire as fotos com a câmera do aparelho ou escolha fotos já tiradas — elas viram um PDF.</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {camera === 'ok' && (
              <button onClick={capturar} disabled={processando || salvando}
                className="flex-1 min-w-[160px] flex items-center justify-center gap-2 bg-[#4F7CFF] text-white font-semibold text-sm px-4 py-3 rounded-xl hover:bg-[#3D6AEE] disabled:opacity-50">
                {processando ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
                {paginas.length === 0 ? 'Capturar página' : 'Capturar próxima página'}
              </button>
            )}
            <button onClick={() => fotoRef.current?.click()} disabled={processando || salvando}
              className={`flex items-center justify-center gap-1.5 text-sm font-medium px-3 py-2.5 rounded-xl border disabled:opacity-50 ${camera === 'ok' ? 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC]' : 'flex-1 border-[#4F7CFF] bg-[#4F7CFF] text-white hover:bg-[#3D6AEE]'}`}>
              <Camera size={15} /> {camera === 'ok' ? 'App da câmera' : 'Tirar foto'}
            </button>
            <button onClick={() => galeriaRef.current?.click()} disabled={processando || salvando}
              className="flex items-center justify-center gap-1.5 text-sm font-medium px-3 py-2.5 rounded-xl border border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC] disabled:opacity-50">
              <ImagePlus size={15} /> Fotos
            </button>
            <input ref={fotoRef} type="file" accept="image/*" capture="environment" className="hidden"
              onChange={e => { adicionarArquivos(e.target.files); e.target.value = '' }} />
            <input ref={galeriaRef} type="file" accept="image/*,.heic,.heif" multiple className="hidden"
              onChange={e => { adicionarArquivos(e.target.files); e.target.value = '' }} />
          </div>

          <label className="flex items-center gap-2 text-xs text-[#374151] cursor-pointer select-none">
            <input type="checkbox" checked={realce} onChange={e => setRealce(e.target.checked)} className="accent-[#4F7CFF]" />
            <Contrast size={13} className="text-[#64748B]" /> Modo documento (preto e branco, mais nítido) — vale para as próximas páginas
          </label>

          {paginas.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {paginas.map((p, i) => (
                <div key={p.id} className="relative border border-[#E2E8F0] rounded-lg overflow-hidden bg-[#F8FAFC]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`Página ${i + 1}`} className="w-full aspect-[3/4] object-contain" />
                  <span className="absolute top-1 left-1 text-[10px] font-semibold bg-black/60 text-white px-1.5 rounded">{i + 1}</span>
                  <div className="absolute bottom-1 right-1 flex gap-1">
                    <button onClick={() => girar(p.id)} disabled={processando || salvando} title="Girar" aria-label={`Girar página ${i + 1}`}
                      className="p-1.5 rounded-md bg-white/90 text-[#374151] shadow hover:bg-white"><RotateCw size={12} /></button>
                    <button onClick={() => remover(p.id)} disabled={salvando} title="Remover" aria-label={`Remover página ${i + 1}`}
                      className="p-1.5 rounded-md bg-white/90 text-red-600 shadow hover:bg-white"><Trash2 size={12} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {erro && <p className="text-xs text-red-600">{erro}</p>}
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-[#F1F5F9]">
          <p className="text-xs text-[#94A3B8]">{paginas.length === 0 ? 'Nenhuma página ainda' : `Vai salvar um PDF com ${paginas.length} ${paginas.length === 1 ? 'página' : 'páginas'}`}</p>
          <div className="flex gap-2">
            <button onClick={onClose} disabled={salvando} className="px-4 py-2 text-sm text-[#64748B] hover:bg-[#F1F5F9] rounded-lg">Cancelar</button>
            <button onClick={concluir} disabled={paginas.length === 0 || salvando || processando}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#4F7CFF] text-white rounded-lg hover:bg-[#3D6AEE] disabled:opacity-50">
              {salvando ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {salvando ? 'Salvando...' : 'Concluir e salvar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
