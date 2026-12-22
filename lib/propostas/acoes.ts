'use client'

import { createClient } from '@/lib/supabase/client'
import { hojeLocal } from '@/lib/datas'
import { numeroCompleto, normalizarProposta, paraGravar, sugerirNumero, type ModeloProposta, type Proposta, type StatusProposta } from './modelo'
import type { StatusObra } from '@/lib/types'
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
  if (error && /obra_id/.test(error.message ?? '')) {
    // Migration 2026_12_23_propostas_obras.sql ainda não rodou: salva sem a ligação com a obra
    const { obra_id: _semObra, ...semObra } = dados
    void _semObra
    const r = p.id
      ? await supabase.from('propostas').update(semObra).eq('id', p.id).select('*').single()
      : await supabase.from('propostas').insert(semObra).select('*').single()
    if (r.error) throw r.error
    return { ...normalizarProposta(r.data), obra_id: null }
  }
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

// Proposta nova (próximo número, Rev. 00) com o mesmo conteúdo; a obra é outra (abre ao salvar)
export function duplicarProposta(id: string) {
  return copiar(id, async () => ({ numero: await proximoNumero(), revisao: 0, obra_id: null }))
}

// ─── Obra ligada à proposta ──────────────────────────────────────────────────

export type ObraOpcao = { id: string; titulo: string; status: StatusObra; gestor_id: string | null; comprador_id: string | null; cliente_id: string | null }

export async function listarObras(): Promise<ObraOpcao[]> {
  const { data } = await createClient().from('obras').select('id,titulo,status,gestor_id,comprador_id,cliente_id').order('created_at', { ascending: false })
  return (data ?? []) as ObraOpcao[]
}

export async function listarTiposServico(): Promise<string[]> {
  const { data } = await createClient().from('tipos_servico').select('nome').order('ordem')
  return (data ?? []).map(t => t.nome as string)
}

// Tipo de serviço sugerido: o primeiro da lista cadastrada (ex.: HVAC), salvo um tipo
// curto que bata claramente com o modelo (ex.: "PMOC", "Corretiva")
export function tipoSugerido(modelo: ModeloProposta, tipos: string[]): string {
  const chaves: Partial<Record<ModeloProposta, RegExp>> = {
    emergencial: /emerg|corretiv/i,
    pmoc: /pmoc|preventiv/i,
  }
  const re = chaves[modelo]
  return (re && tipos.find(t => t.length <= 30 && re.test(t))) || tipos[0] || ''
}

const statusObraInicial = (s: StatusProposta): StatusObra => (s === 'aprovada' ? 'Aprovada' : s === 'recusada' ? 'Não aprovada' : 'Em Orçamento')

/** Abre uma obra a partir da proposta e devolve o id. Tudo nela continua editável na tela de obras. */
export async function criarObraDaProposta(p: Proposta, tipoServico: string): Promise<string> {
  const supabase = createClient()
  let gestor: string | null = null
  let comprador: string | null = null
  if (p.cliente_id) {
    const { data } = await supabase.from('clientes').select('tipo').eq('id', p.cliente_id).maybeSingle()
    if (data?.tipo === 'Comprador') comprador = p.cliente_id
    else gestor = p.cliente_id
  }
  const status = statusObraInicial(p.status)
  const { data, error } = await supabase.from('obras').insert({
    titulo: p.assunto.trim() || `Proposta ${p.numero}`,
    tipo_servico: tipoServico,
    status,
    endereco: p.endereco_local.trim() || null,
    descricao: `Aberta pela proposta ${numeroCompleto(p)}${p.cliente_nome ? ` — ${p.cliente_nome}` : ''}.`,
    gestor_id: gestor,
    comprador_id: comprador,
    cliente_id: p.cliente_id || null,
    data_aprovacao_contrato: status === 'Aprovada' ? hojeLocal() : null,
  }).select('id').single()
  if (error) throw error
  return data.id as string
}

export async function excluirObraRecemCriada(id: string) {
  await createClient().from('obras').delete().eq('id', id)
}

/**
 * Leva o status da proposta para a obra. Só mexe em obra que ainda não começou:
 * aprovada → "Aprovada"; recusada → "Não aprovada" (se nenhuma outra revisão
 * ainda estiver em aberto); de volta a rascunho/enviada → reabre "Em Orçamento".
 * Devolve o novo status da obra, ou null se nada mudou.
 */
export async function sincronizarObra(obraId: string, propostaId: string, status: StatusProposta): Promise<StatusObra | null> {
  const supabase = createClient()
  const [{ data: obra }, { data: outras }] = await Promise.all([
    supabase.from('obras').select('status,data_aprovacao_contrato').eq('id', obraId).maybeSingle(),
    supabase.from('propostas').select('status').eq('obra_id', obraId).neq('id', propostaId),
  ])
  if (!obra) return null
  const atual = obra.status as StatusObra
  const sOutras = (outras ?? []).map(o => o.status as StatusProposta)
  let novo: StatusObra | null = null
  if (status === 'aprovada') {
    if (atual === 'Em Orçamento' || atual === 'Não aprovada') novo = 'Aprovada'
  } else if (status === 'recusada') {
    // Outra revisão ainda em aberto mantém a obra em orçamento; nenhuma → não aprovada
    if ((atual === 'Em Orçamento' || atual === 'Aprovada') && !sOutras.includes('aprovada')) {
      const alvo: StatusObra = sOutras.some(s => s !== 'recusada') ? 'Em Orçamento' : 'Não aprovada'
      if (alvo !== atual) novo = alvo
    }
  } else {
    if (atual === 'Não aprovada') novo = 'Em Orçamento'
    else if (atual === 'Aprovada' && !sOutras.includes('aprovada')) novo = 'Em Orçamento'
  }
  if (!novo) return null
  // Aprovou: carimba a data (se vazia). Desfez a aprovação: a data deixa de valer
  const extra = novo === 'Aprovada'
    ? (!obra.data_aprovacao_contrato ? { data_aprovacao_contrato: hojeLocal() } : {})
    : atual === 'Aprovada' ? { data_aprovacao_contrato: null } : {}
  const { error } = await supabase.from('obras').update({ status: novo, ...extra }).eq('id', obraId)
  if (error) throw error
  return novo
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
