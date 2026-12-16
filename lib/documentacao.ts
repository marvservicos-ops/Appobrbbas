'use client'

// Controle de documentação dos funcionários: tipos com validade definida pelo
// usuário, exigência marcada por funcionário e a situação de cada documento.
// Tabelas: doc_tipos, doc_exigencias, doc_lotes, doc_registros (migração
// 2026_12_17_documentacao_funcionarios.sql). Arquivos no bucket funcionarios-docs.

import { createClient } from '@/lib/supabase/client'
import { dataLocal, diasEntre, formatarData, hojeLocal, parseData } from '@/lib/datas'
import { subirArquivoAssinado } from '@/lib/documentosAssinados'

export const BUCKET_DOCUMENTACAO = 'funcionarios-docs'

export type ValidadeModo = 'meses' | 'nao_vence' | 'mudanca_funcao'

export interface DocTipo {
  id: string
  nome: string
  descricao: string | null
  validade_modo: ValidadeModo
  validade_meses: number | null
  aviso_dias: number
  exige_anexo: boolean
  ativo: boolean
  // certificado de treinamento gerado pelo app
  cert_ativo?: boolean
  cert_norma?: string | null
  cert_subtitulo?: string | null
  cert_treinamento?: string | null
  cert_carga_horaria?: string | null
  cert_conteudo?: string | null
}

export interface DocRegistro {
  id: string
  funcionario_id: string
  tipo_id: string
  lote_id: string | null
  data_documento: string
  validade_manual: string | null
  cargo_funcao: string | null
  arquivo_path: string | null
  arquivo_nome: string | null
  arquivo_tipo: string | null
  observacoes: string | null
  created_at: string
  emitido_id: string | null
  pendente_assinatura?: boolean
  lote?: { arquivo_path: string | null; arquivo_nome: string | null; certificado?: boolean } | null
  // documento gerado em Documentos RH (modelos)
  emitido?: { status: 'pendente' | 'assinado' | 'entregue'; arquivo_assinado_path: string | null; emissao_id: string } | null
}

export interface FuncionarioDocs {
  id: string
  nome: string
  cargo: string | null
  funcao: string | null
}

export type Situacao = 'valido' | 'vence' | 'vencido' | 'desatualizado' | 'faltando' | 'aguardando'

export interface ItemDoc {
  funcionario: FuncionarioDocs
  tipo: DocTipo
  atual: DocRegistro | null
  historico: DocRegistro[] // anteriores ao atual, do mais novo ao mais velho
  exigido: boolean
  situacao: Situacao
  validade: string | null
  dias: number | null // até o vencimento (negativo = vencido há)
  semAnexo: boolean
  prazoUsado: number | null // 0–100
}

export const SITUACAO: Record<Situacao, { texto: string; cls: string; dot: string; ordem: number }> = {
  vencido: { texto: 'Vencido', cls: 'bg-red-50 text-red-700', dot: 'bg-red-100 text-red-700', ordem: 0 },
  desatualizado: { texto: 'Desatualizado', cls: 'bg-red-50 text-red-700', dot: 'bg-red-100 text-red-700', ordem: 1 },
  faltando: { texto: 'Faltando', cls: 'bg-slate-100 text-slate-600', dot: 'bg-slate-100 text-slate-500', ordem: 2 },
  aguardando: { texto: 'Aguardando assinatura', cls: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-100 text-indigo-700', ordem: 3 },
  vence: { texto: 'Vence em breve', cls: 'bg-amber-50 text-amber-700', dot: 'bg-amber-100 text-amber-700', ordem: 4 },
  valido: { texto: 'Válido', cls: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-100 text-emerald-700', ordem: 5 },
}

export const cargoFuncao = (f: { cargo: string | null; funcao: string | null }) =>
  [f.cargo, f.funcao].map(v => (v ?? '').trim()).filter(Boolean).join(' / ')

export function somarMeses(data: string, meses: number): string {
  const d = parseData(data)
  const dia = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + meses)
  // 31/01 + 1 mês → 28/02 (e não 03/03)
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(dia, ultimo))
  return dataLocal(d)
}

// Validade calculada pelo tipo (sem a correção manual)
export function validadeCalculada(tipo: DocTipo, dataDocumento: string): string | null {
  if (tipo.validade_modo !== 'meses' || !tipo.validade_meses) return null
  return somarMeses(dataDocumento, tipo.validade_meses)
}

export function validadeDoRegistro(tipo: DocTipo, r: DocRegistro): string | null {
  return r.validade_manual ?? validadeCalculada(tipo, r.data_documento)
}

export function textoValidade(tipo: Pick<DocTipo, 'validade_modo' | 'validade_meses'>): string {
  if (tipo.validade_modo === 'nao_vence') return 'Não vence'
  if (tipo.validade_modo === 'mudanca_funcao') return 'Vence ao mudar de função'
  const m = tipo.validade_meses ?? 0
  if (m % 12 === 0) return `${m / 12} ${m === 12 ? 'ano' : 'anos'}`
  return `${m} ${m === 1 ? 'mês' : 'meses'}`
}

export function textoDias(item: Pick<ItemDoc, 'situacao' | 'dias' | 'validade' | 'tipo'>): string {
  const { situacao, dias } = item
  if (situacao === 'faltando') return 'Nunca enviado'
  if (situacao === 'desatualizado') return 'Função mudou'
  if (situacao === 'aguardando') return 'Aguardando assinatura'
  if (dias == null) return item.tipo.validade_modo === 'mudanca_funcao' ? 'Até mudar de função' : 'Não vence'
  if (dias < 0) return `Vencido há ${-dias} ${dias === -1 ? 'dia' : 'dias'}`
  if (dias === 0) return 'Vence hoje'
  return `Faltam ${dias} ${dias === 1 ? 'dia' : 'dias'}`
}

export function montarItem(funcionario: FuncionarioDocs, tipo: DocTipo, registros: DocRegistro[], exigido: boolean, hoje = hojeLocal()): ItemDoc {
  const ordenados = [...registros].sort((a, b) => b.data_documento.localeCompare(a.data_documento) || b.created_at.localeCompare(a.created_at))
  const atual = ordenados[0] ?? null
  const base = { funcionario, tipo, atual, historico: ordenados.slice(1), exigido }
  if (!atual) return { ...base, situacao: 'faltando', validade: null, dias: null, semAnexo: false, prazoUsado: null }

  // Emitido em Documentos RH e ainda sem a via assinada
  const aguardando = !atual.arquivo_path && (
    (atual.emitido?.status === 'pendente' && !atual.emitido.arquivo_assinado_path)
    || (!!atual.pendente_assinatura && !atual.lote?.arquivo_path))
  const temArquivo = !!(atual.arquivo_path || atual.lote?.arquivo_path || atual.emitido?.arquivo_assinado_path)
    || (!!atual.emitido && atual.emitido.status !== 'pendente') // sem assinatura: o próprio documento emitido vale
  const semAnexo = tipo.exige_anexo && !temArquivo && !aguardando
  const validade = validadeDoRegistro(tipo, atual)

  if (aguardando) {
    const dias = validade ? diasEntre(hoje, validade) : null
    return { ...base, situacao: 'aguardando', validade, dias, semAnexo: false, prazoUsado: null }
  }

  if (tipo.validade_modo === 'mudanca_funcao') {
    const mudou = (atual.cargo_funcao ?? '') !== cargoFuncao(funcionario)
    return { ...base, situacao: mudou ? 'desatualizado' : 'valido', validade: null, dias: null, semAnexo, prazoUsado: null }
  }
  if (!validade) return { ...base, situacao: 'valido', validade: null, dias: null, semAnexo, prazoUsado: null }

  const dias = diasEntre(hoje, validade)
  const total = Math.max(1, diasEntre(atual.data_documento, validade))
  const prazoUsado = Math.min(100, Math.max(0, Math.round(((total - dias) / total) * 100)))
  const situacao: Situacao = dias < 0 ? 'vencido' : dias <= tipo.aviso_dias ? 'vence' : 'valido'
  return { ...base, situacao, validade, dias, semAnexo, prazoUsado }
}

export interface DadosDocumentacao {
  funcionarios: FuncionarioDocs[]
  tipos: DocTipo[]
  exigencias: Set<string> // `${funcionario_id}:${tipo_id}`
  registros: DocRegistro[]
}

export const chaveExig = (funcionarioId: string, tipoId: string) => `${funcionarioId}:${tipoId}`

export function erroMigracao(msg: string): boolean {
  return /relation|does not exist|schema cache|Could not find/i.test(msg)
}

export async function carregarDocumentacao(funcionarioId?: string): Promise<DadosDocumentacao> {
  const sb = createClient()
  let qFunc = sb.from('funcionarios').select('id, nome, cargo, funcao').eq('ativo', true).order('nome')
  let qExig = sb.from('doc_exigencias').select('funcionario_id, tipo_id')
  let qReg = sb.from('doc_registros').select('*, lote:lote_id(arquivo_path, arquivo_nome, certificado), emitido:emitido_id(status, arquivo_assinado_path, emissao_id)')
  if (funcionarioId) {
    qFunc = sb.from('funcionarios').select('id, nome, cargo, funcao').eq('id', funcionarioId)
    qExig = qExig.eq('funcionario_id', funcionarioId)
    qReg = qReg.eq('funcionario_id', funcionarioId)
  }
  const [f, t, e, r] = await Promise.all([qFunc, sb.from('doc_tipos').select('*').order('nome'), qExig, qReg])
  const erro = t.error ?? e.error ?? r.error ?? f.error
  if (erro) throw erro
  return {
    funcionarios: (f.data ?? []) as FuncionarioDocs[],
    tipos: (t.data ?? []) as DocTipo[],
    exigencias: new Set((e.data ?? []).map((x: { funcionario_id: string; tipo_id: string }) => chaveExig(x.funcionario_id, x.tipo_id))),
    registros: (r.data ?? []) as DocRegistro[],
  }
}

// Todos os itens (funcionário × tipo ativo) que são exigidos ou têm algum lançamento
export function montarItens(d: DadosDocumentacao, incluirNaoExigidos = false): ItemDoc[] {
  const porChave = new Map<string, DocRegistro[]>()
  for (const r of d.registros) {
    const k = chaveExig(r.funcionario_id, r.tipo_id)
    porChave.set(k, [...(porChave.get(k) ?? []), r])
  }
  const hoje = hojeLocal()
  const itens: ItemDoc[] = []
  for (const f of d.funcionarios) {
    for (const t of d.tipos) {
      if (!t.ativo) continue
      const k = chaveExig(f.id, t.id)
      const exigido = d.exigencias.has(k)
      const regs = porChave.get(k) ?? []
      if (!exigido && !(incluirNaoExigidos && regs.length)) continue
      itens.push(montarItem(f, t, regs, exigido, hoje))
    }
  }
  return itens
}

export function contar(itens: ItemDoc[]) {
  const c = { valido: 0, vence: 0, vencido: 0, desatualizado: 0, faltando: 0, aguardando: 0, semAnexo: 0 }
  for (const i of itens) {
    if (!i.exigido) continue
    c[i.situacao]++
    if (i.semAnexo) c.semAnexo++
  }
  return c
}

export const dataBR = formatarData

// Caminho do arquivo do lançamento (próprio, do lote ou a via assinada do documento emitido)
export function arquivoDoRegistro(r: DocRegistro): string | null {
  return r.arquivo_path ?? r.lote?.arquivo_path ?? r.emitido?.arquivo_assinado_path ?? null
}

// ── Gravação ──

export async function definirExigencia(funcionarioId: string, tipoId: string, exigir: boolean) {
  const sb = createClient()
  const { error } = exigir
    ? await sb.from('doc_exigencias').upsert({ funcionario_id: funcionarioId, tipo_id: tipoId }, { onConflict: 'funcionario_id,tipo_id', ignoreDuplicates: true })
    : await sb.from('doc_exigencias').delete().eq('funcionario_id', funcionarioId).eq('tipo_id', tipoId)
  if (error) throw error
}

export async function definirExigencias(pares: { funcionario_id: string; tipo_id: string }[], exigir: boolean) {
  if (!pares.length) return
  const sb = createClient()
  if (exigir) {
    const { error } = await sb.from('doc_exigencias').upsert(pares, { onConflict: 'funcionario_id,tipo_id', ignoreDuplicates: true })
    if (error) throw error
    return
  }
  for (const p of pares) {
    const { error } = await sb.from('doc_exigencias').delete().eq('funcionario_id', p.funcionario_id).eq('tipo_id', p.tipo_id)
    if (error) throw error
  }
}

export async function subirArquivoDocumentacao(pasta: string, file: File) {
  return subirArquivoAssinado(BUCKET_DOCUMENTACAO, `documentacao/${pasta}`, file)
}

export async function removerArquivoDocumentacao(path: string | null | undefined) {
  if (!path) return
  await createClient().storage.from(BUCKET_DOCUMENTACAO).remove([path])
}

// ── Certificado de treinamento (NR) ──

export interface ConfigCertificado {
  instrutor_nome: string
  instrutor_qualificacao: string
  instrutor_registro: string
  empresa_nome: string
  local: string
  cidade: string
  assinatura_path: string | null
  usar_assinatura: boolean
}

export const CERT_PADRAO: ConfigCertificado = {
  instrutor_nome: 'João Victor Leal Sameiro',
  instrutor_qualificacao: 'engenheiro de segurança do trabalho',
  instrutor_registro: 'CREA 2021108801',
  empresa_nome: 'MARV MANUTENÇÃO E SERVIÇOS',
  local: 'Rua Cândido Benício, nº 2326',
  cidade: 'Rio de Janeiro',
  assinatura_path: null,
  usar_assinatura: true,
}

export const CERT_FUNDO = '/certificado/fundo.jpg'
export const CERT_LOGO = '/certificado/logo.png'

export async function carregarConfigCertificado(): Promise<ConfigCertificado> {
  const { data } = await createClient().from('configuracoes_empresa').select('valor').eq('chave', 'certificado_nr').maybeSingle()
  return { ...CERT_PADRAO, ...((data?.valor as Partial<ConfigCertificado>) ?? {}) }
}

export async function salvarConfigCertificado(cfg: ConfigCertificado) {
  const sb = createClient()
  const { data } = await sb.from('configuracoes_empresa').select('chave').eq('chave', 'certificado_nr').maybeSingle()
  const { error } = data
    ? await sb.from('configuracoes_empresa').update({ valor: cfg }).eq('chave', 'certificado_nr')
    : await sb.from('configuracoes_empresa').insert({ chave: 'certificado_nr', descricao: 'Certificados de treinamento (NR)', valor: cfg })
  if (error) throw error
}
