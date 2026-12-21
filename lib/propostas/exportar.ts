'use client'

// Exportação no navegador: lê a proposta SALVA no banco, baixa logos e fotos,
// monta o documento e gera PDF, Word ou PowerPoint. As bibliotecas pesadas
// só carregam quando o usuário pede o arquivo.

import { createClient } from '@/lib/supabase/client'
import { ARQUIVOS_MARCA, FONTES_PDF } from './marca'
import { normalizarProposta, type Proposta } from './modelo'
import { montarDocumento, nomeArquivoProposta, chaveGaleria, type ChaveFoto } from './documento'
import type { Imagem, Recursos, RecursosMarca, ChaveMarca } from './recursos'

export type Formato = 'pdf' | 'docx' | 'pptx'
export const BUCKET_PROPOSTAS = 'propostas-anexos'

// Lê bytes + dimensões; o que não for JPEG/PNG (webp, gif...) vira JPEG,
// porque PDF/Word/PowerPoint só embutem esses dois com segurança.
async function lerImagem(blob: Blob): Promise<Imagem | null> {
  try {
    const bitmap = await createImageBitmap(blob)
    const { width: w, height: h } = bitmap
    const tipo = blob.type
    if (tipo === 'image/png' || tipo === 'image/jpeg') {
      bitmap.close()
      return { dados: new Uint8Array(await blob.arrayBuffer()), w, h, formato: tipo === 'image/png' ? 'png' : 'jpg' }
    }
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const jpg = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/jpeg', 0.9))
    return jpg ? { dados: new Uint8Array(await jpg.arrayBuffer()), w, h, formato: 'jpg' } : null
  } catch (e) {
    console.error('[propostas] imagem ilegível', e)
    return null
  }
}

let marcaCache: Promise<RecursosMarca> | null = null
function carregarMarca(): Promise<RecursosMarca> {
  if (!marcaCache) {
    marcaCache = (async () => {
      const entradas = await Promise.all((Object.keys(ARQUIVOS_MARCA) as ChaveMarca[]).map(async k => {
        const a = ARQUIVOS_MARCA[k]
        const resp = await fetch(a.caminho)
        if (!resp.ok) throw new Error(`Arquivo da marca não encontrado: ${a.caminho}`)
        return [k, { dados: new Uint8Array(await resp.arrayBuffer()), w: a.w, h: a.h, formato: 'png' } as Imagem] as const
      }))
      return Object.fromEntries(entradas) as RecursosMarca
    })()
    marcaCache.catch(() => { marcaCache = null })
  }
  return marcaCache
}

export async function baixarAnexo(path: string): Promise<Blob | null> {
  const supabase = createClient()
  const { data, error } = await supabase.storage.from(BUCKET_PROPOSTAS).download(path)
  if (error) { console.error('[propostas] anexo', path, error); return null }
  return data
}

async function carregarFotos(p: Proposta) {
  const mapa: [ChaveFoto, string | null][] = [
    ['local', p.foto_local_url],
    ['logoCliente', p.cliente_logo_url],
    ...p.fotos.map((f, i) => [chaveGaleria(i), f.url] as [ChaveFoto, string]),
  ]
  const fotos: Record<ChaveFoto, Imagem> = {}
  await Promise.all(mapa.map(async ([k, path]) => {
    if (!path) return
    const blob = await baixarAnexo(path)
    const img = blob ? await lerImagem(blob) : null
    if (img) fotos[k] = img
  }))
  return fotos
}

export async function carregarProposta(id: string): Promise<Proposta> {
  const supabase = createClient()
  const { data, error } = await supabase.from('propostas').select('*').eq('id', id).single()
  if (error || !data) throw error ?? new Error('Proposta não encontrada')
  return normalizarProposta(data)
}

export async function gerarArquivo(p: Proposta, formato: Formato): Promise<{ blob: Blob; nome: string }> {
  const [marca, fotos] = await Promise.all([carregarMarca(), carregarFotos(p)])
  const recursos: Recursos = {
    marca,
    fotos,
    fontes: FONTES_PDF.map(f => ({ src: new URL(f.arquivo, window.location.origin).toString(), peso: f.peso })),
  }
  const doc = montarDocumento(p, { temFoto: Object.fromEntries(Object.keys(fotos).map(k => [k, true])) })
  let blob: Blob
  if (formato === 'pdf') blob = await (await import('./exportarPdf')).gerarPdf(doc, recursos)
  else if (formato === 'docx') {
    // o ensaio de paginação do PDF diz quais seções cabem numa página: no Word elas ficam juntas
    const cabem = await (await import('./exportarPdf')).medirSecoes(doc, recursos)
    blob = await (await import('./exportarDocx')).gerarDocx(doc, recursos, cabem)
  }
  else blob = await (await import('./exportarPptx')).gerarPptx(doc, recursos)
  return { blob, nome: nomeArquivoProposta(p, formato) }
}

export function baixarBlob(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

// Sempre a partir do registro salvo (não do formulário em edição)
export async function exportarProposta(id: string, formato: Formato) {
  const p = await carregarProposta(id)
  const { blob, nome } = await gerarArquivo(p, formato)
  baixarBlob(blob, nome)
}
