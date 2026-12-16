'use client'

// Vias assinadas (escaneadas ou anexadas) dos termos e contratos que o sistema gera.
// Tabela documentos_assinados + bucket privado documentos-assinados.

import { createClient } from '@/lib/supabase/client'
import { prepararImagem } from '@/lib/utils/imagem'
import { sanitizarNomeArquivo } from '@/lib/utils/nomeArquivo'

export const BUCKET_ASSINADOS = 'documentos-assinados'

// PDF ou imagem (inclui HEIC do iPhone)
export const ACEITA_DOC_ASSINADO = 'application/pdf,.pdf,image/*,.heic,.heif'

export type OrigemDocAssinado = 'estoque_registro' | 'estoque_lote' | 'emprestimo' | 'mala'

export interface DocAssinado {
  id: string
  origem: OrigemDocAssinado
  ref_id: string
  path: string
  nome: string | null
  tipo: string | null
  tamanho: number | null
  created_at: string
}

export async function listarDocsAssinados(origem: OrigemDocAssinado, refId: string) {
  return createClient().from('documentos_assinados')
    .select('*').eq('origem', origem).eq('ref_id', refId)
    .order('created_at', { ascending: true })
}

// Quais dos ids já têm via assinada (para marcar listas)
export async function idsComDocAssinado(origem: OrigemDocAssinado, refIds: string[]): Promise<Set<string>> {
  if (refIds.length === 0) return new Set()
  const { data } = await createClient().from('documentos_assinados')
    .select('ref_id').eq('origem', origem).in('ref_id', refIds)
  return new Set((data ?? []).map((d: { ref_id: string }) => d.ref_id))
}

// Converte HEIC, reduz foto grande e sobe no bucket informado. Devolve o path.
export async function subirArquivoAssinado(bucket: string, pasta: string, file: File): Promise<{ path: string; arquivo: File }> {
  const arquivo = await prepararImagem(file)
  const path = `${pasta}/${crypto.randomUUID()}-${sanitizarNomeArquivo(arquivo.name)}`
  const { error } = await createClient().storage.from(bucket)
    .upload(path, arquivo, { contentType: arquivo.type || undefined })
  if (error) throw error
  return { path, arquivo }
}

export async function enviarDocAssinado(origem: OrigemDocAssinado, refId: string, file: File) {
  const { path, arquivo } = await subirArquivoAssinado(BUCKET_ASSINADOS, `${origem}/${refId}`, file)
  const sb = createClient()
  const { data, error } = await sb.from('documentos_assinados')
    .insert({ origem, ref_id: refId, path, nome: arquivo.name, tipo: arquivo.type || null, tamanho: arquivo.size })
    .select('*').single()
  if (error) {
    await sb.storage.from(BUCKET_ASSINADOS).remove([path])
    throw error
  }
  return data as DocAssinado
}

export async function removerDocAssinado(doc: DocAssinado) {
  const sb = createClient()
  const { error } = await sb.from('documentos_assinados').delete().eq('id', doc.id)
  if (error) throw error
  await sb.storage.from(BUCKET_ASSINADOS).remove([doc.path])
}

// Abre o arquivo do bucket privado numa nova aba. A aba é aberta antes do await
// para o Safari/celular não bloquear como pop-up.
export async function abrirArquivoPrivado(bucket: string, path: string): Promise<boolean> {
  const aba = window.open('', '_blank')
  const { data, error } = await createClient().storage.from(bucket).createSignedUrl(path, 600)
  if (error || !data?.signedUrl) { aba?.close(); return false }
  if (aba) aba.location.href = data.signedUrl
  else window.location.href = data.signedUrl
  return true
}
