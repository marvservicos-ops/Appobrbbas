import bcrypt from 'bcryptjs'
import { createServiceClient } from '@/lib/supabase/service'
import type { Aparelho, Servico } from '@/lib/residencias'
import { VERSAO_TERMO } from '@/lib/termoResidencias'

// Leitura das páginas que o cliente abre sem login. Endereço, telefone e observações
// internas não saem daqui; a nota fiscal só vira link depois da senha.

export interface CasaPublica {
  id: string; nome: string; token: string; aparelhos: Aparelho[]; servicos: Servico[]; whatsapp: string; temSenha: boolean
  /** Falta aceitar a versão atual do termo. */
  faltaTermo: boolean
}

// Antes de rodar 2026_12_31_residencias_termo.sql a tabela não existe: a página segue como era
const SEM_TABELA = ['42P01', 'PGRST205']

export async function carregarCasa(token: string, comForaDeUso = false): Promise<CasaPublica | null> {
  if (!/^[0-9a-f]{64}$/.test(token)) return null
  const sb = createServiceClient()
  const { data: casa, error } = await sb.from('residencias').select('id,nome,token').eq('token', token).eq('ativo', true).maybeSingle()
  if (error) throw new Error(`residencias: ${error.message}`)
  if (!casa) return null
  const todos = sb.from('residencia_aparelhos').select('*').eq('residencia_id', casa.id)
  const [aps, cfg, acesso, aceite] = await Promise.all([
    (comForaDeUso ? todos : todos.eq('ativo', true)).order('nome'),
    sb.from('residencias_config').select('whatsapp').maybeSingle(),
    sb.from('residencia_acessos').select('residencia_id').eq('residencia_id', casa.id).maybeSingle(),
    sb.from('residencia_aceites').select('id').eq('residencia_id', casa.id).eq('versao', VERSAO_TERMO).maybeSingle(),
  ])
  if (aps.error) throw new Error(`residencia_aparelhos: ${aps.error.message}`)
  // O caminho do arquivo não vai para o navegador; só se sabe que a nota existe
  const aparelhos = ((aps.data ?? []) as Aparelho[]).map(a => ({ ...a, nota_path: a.nota_path ? 'sim' : null }))
  const ids = aparelhos.map(a => a.id)
  const servs = ids.length
    ? await sb.from('residencia_servicos').select('id,aparelho_id,data,tipo,empresa,descricao,registrado_por').in('aparelho_id', ids).order('data', { ascending: false })
    : { data: [], error: null }
  if (servs.error) throw new Error(`residencia_servicos: ${servs.error.message}`)
  return { ...casa, aparelhos, servicos: (servs.data ?? []) as Servico[], whatsapp: cfg.data?.whatsapp ?? '', temSenha: !!acesso.data,
    faltaTermo: !aceite.data && !SEM_TABELA.includes(aceite.error?.code ?? '') }
}

const MAX_FALHAS = 5
const BLOQUEIO_MS = 15 * 60 * 1000

/** Confere a senha do cliente. Cinco erros seguidos bloqueiam por 15 minutos (contado no banco). */
export async function conferirSenha(residenciaId: string, senha: unknown): Promise<{ ok: true } | { ok: false; status: number; erro: string }> {
  const sb = createServiceClient()
  const { data: acesso, error } = await sb.from('residencia_acessos').select('senha_hash,falhas,bloqueado_ate').eq('residencia_id', residenciaId).maybeSingle()
  if (error) { console.error('[residencias] senha', error); return { ok: false, status: 500, erro: 'Não foi possível conferir a senha. Tente de novo.' } }
  if (!acesso) return { ok: false, status: 403, erro: 'Esta casa ainda não tem senha. Peça à MARV.' }
  if (acesso.bloqueado_ate && new Date(acesso.bloqueado_ate).getTime() > Date.now()) {
    return { ok: false, status: 429, erro: 'Muitas tentativas erradas. Aguarde 15 minutos e tente de novo.' }
  }
  if (await bcrypt.compare(String(senha ?? ''), acesso.senha_hash)) {
    if (acesso.falhas) await sb.from('residencia_acessos').update({ falhas: 0, bloqueado_ate: null }).eq('residencia_id', residenciaId)
    return { ok: true }
  }
  const falhas = acesso.falhas + 1
  const bloqueia = falhas >= MAX_FALHAS
  await sb.from('residencia_acessos').update({
    falhas: bloqueia ? 0 : falhas,
    bloqueado_ate: bloqueia ? new Date(Date.now() + BLOQUEIO_MS).toISOString() : null,
  }).eq('residencia_id', residenciaId)
  await new Promise(r => setTimeout(r, 1000))
  return { ok: false, status: 401, erro: 'Senha incorreta.' }
}
