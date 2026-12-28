import { cookies } from 'next/headers'
import { createServiceClient } from '@/lib/supabase/service'

export const COOKIE_OPERACAO = 'operacao_sessao'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const ehUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

export async function plantaDoLink(token: string): Promise<string | null> {
  if (!/^[0-9a-f]{48}$/.test(token)) return null
  const { data } = await createServiceClient().from('operacao_links').select('planta_id').eq('token', token).maybeSingle()
  return data?.planta_id ?? null
}

/** Técnico da sessão, se ela vale para a planta deste link. */
export async function tecnicoDaSessao(token: string): Promise<{ id: string; nome: string; planta_id: string; sessao: string; expira: string } | null> {
  const sessao = cookies().get(COOKIE_OPERACAO)?.value
  if (!ehUuid(sessao)) return null
  const planta = await plantaDoLink(token)
  if (!planta) return null
  const sb = createServiceClient()
  const { data: s } = await sb.from('operacao_sessoes').select('tecnico_id, expires_at').eq('id', sessao).maybeSingle()
  if (!s || new Date(s.expires_at) < new Date()) return null
  const { data: t } = await sb.from('operacao_tecnicos').select('id, nome, planta_id, ativo').eq('id', s.tecnico_id).maybeSingle()
  return t && t.ativo && t.planta_id === planta ? { id: t.id, nome: t.nome, planta_id: planta, sessao, expira: s.expires_at } : null
}
