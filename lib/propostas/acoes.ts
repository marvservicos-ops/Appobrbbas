'use client'

import { createClient } from '@/lib/supabase/client'
import { hojeLocal } from '@/lib/datas'
import { normalizarProposta, paraGravar, sugerirNumero, type Proposta } from './modelo'
import { BUCKET_PROPOSTAS } from './exportar'

export async function proximoNumero(ano = new Date().getFullYear()): Promise<string> {
  const { data } = await createClient().from('propostas').select('numero').like('numero', `MARV-${ano}-%`)
  return sugerirNumero((data ?? []).map(r => r.numero as string), ano)
}

export async function salvarProposta(p: Proposta): Promise<Proposta> {
  const supabase = createClient()
  const dados = paraGravar(p)
  const q = p.id
    ? supabase.from('propostas').update(dados).eq('id', p.id).select('*').single()
    : supabase.from('propostas').insert(dados).select('*').single()
  const { data, error } = await q
  if (error) throw error
  return normalizarProposta(data)
}

async function copiar(id: string, ajustar: (p: Proposta) => Promise<Partial<Proposta>>): Promise<string> {
  const supabase = createClient()
  const { data, error } = await supabase.from('propostas').select('*').eq('id', id).single()
  if (error || !data) throw error ?? new Error('Proposta não encontrada')
  const p = normalizarProposta(data)
  const nova: Proposta = { ...p, ...(await ajustar(p)), id: undefined, created_at: undefined, updated_at: undefined, status: 'rascunho', data_emissao: hojeLocal() }
  const salva = await salvarProposta(nova)
  return salva.id!
}

// Mesmo número, revisão seguinte (Rev. 01, 02...)
export function criarRevisao(id: string) {
  return copiar(id, async p => {
    const { data } = await createClient().from('propostas').select('revisao').eq('numero', p.numero).order('revisao', { ascending: false }).limit(1)
    return { revisao: (Number(data?.[0]?.revisao) || 0) + 1 }
  })
}

// Proposta nova (próximo número, Rev. 00) com o mesmo conteúdo
export function duplicarProposta(id: string) {
  return copiar(id, async () => ({ numero: await proximoNumero(), revisao: 0 }))
}

export async function excluirProposta(id: string) {
  const { error } = await createClient().from('propostas').delete().eq('id', id)
  if (error) throw error
}

export async function enviarAnexo(arquivo: File, campo: string): Promise<string> {
  const ext = (arquivo.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}-${campo}.${ext}`
  const { error } = await createClient().storage.from(BUCKET_PROPOSTAS).upload(path, arquivo, { contentType: arquivo.type || undefined, upsert: false })
  if (error) throw error
  return path
}

export async function urlAssinada(path: string, segundos = 3600): Promise<string | null> {
  const { data } = await createClient().storage.from(BUCKET_PROPOSTAS).createSignedUrl(path, segundos)
  return data?.signedUrl ?? null
}
