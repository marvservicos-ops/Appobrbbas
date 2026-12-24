// Busca de um dia da operação, igual para a tela e para o relatório do cliente.
import type { SupabaseClient } from '@supabase/supabase-js'
import { somarDias } from '@/lib/datas'
import { TOLERANCIA_MIN, type Equip, type Planta, type Ronda } from './regras'
import { meiaNoite, resumoDoDia, type Escolhas, type Resumo } from './resumo'

export interface Dia { planta: Planta; resumo: Resumo; escolhas: Escolhas; semTabela: boolean }

export async function carregarDia(sb: SupabaseClient, plantaId: string, dia: string): Promise<Dia> {
  const ini = meiaNoite(dia), fim = meiaNoite(somarDias(dia, 1))
  const p = await sb.from('operacao_plantas').select('*').eq('id', plantaId).single()
  if (p.error) throw p.error
  const planta = p.data as Planta, antes = ini - (planta.intervalo_min + TOLERANCIA_MIN) * 60000
  const [e, r, s] = await Promise.all([
    sb.from('operacao_equipamentos').select('*').eq('planta_id', plantaId).order('ordem'),
    sb.from('operacao_rondas').select('*').eq('planta_id', plantaId).gte('feita_em', new Date(antes).toISOString()).lt('feita_em', new Date(fim).toISOString()).order('feita_em'),
    sb.from('operacao_resumos').select('comentario, marcas').eq('planta_id', plantaId).eq('dia', dia).maybeSingle(),
  ])
  // A tabela só existe depois da migração 2026_12_28; sem ela, o resumo funciona sem recado e sem escolhas
  const semTabela = s.error?.code === 'PGRST205' || s.error?.code === '42P01'
  const falha = e.error ?? r.error ?? (semTabela ? null : s.error)
  if (falha) throw falha
  return {
    planta, semTabela, resumo: resumoDoDia(planta, e.data as Equip[], r.data as Ronda[], ini, fim),
    escolhas: { comentario: s.data?.comentario ?? '', marcas: (s.data?.marcas as Record<string, boolean>) ?? {} },
  }
}
