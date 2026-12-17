'use client'

// Turma de treinamento (NR): escolhe o documento (tipo), os modelos (lista de
// presença, certificado...), os participantes e os campos (carga horária,
// conteúdo, instrutor). Gera tudo de uma vez e lança o documento na pasta de
// cada participante, aguardando a via assinada.

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Loader2, Search, Users, FileText, Printer, GraduationCap, TriangleAlert, CheckCircle2, Award, Eye } from 'lucide-react'
import Topbar from '@/components/Topbar'
import { createClient } from '@/lib/supabase/client'
import { useAccess } from '@/lib/useAccess'
import { hojeLocal } from '@/lib/datas'
import { mensagemErro } from '@/lib/erros'
import {
  EMPRESA_DOCS_PADRAO, camposUsados, pendenciasCadastro, type CampoExtra, type DadosEmpresa, type DocModelo, type FuncionarioDoc,
} from '@/lib/documentosFuncionario'
import { emitirDocumento } from '@/lib/emitirDocumento'
import {
  CERT_PADRAO, carregarConfigCertificado, carregarDocumentacao, chaveExig, definirExigencias, erroMigracao, montarItem, textoValidade,
  type ConfigCertificado, type DadosDocumentacao, type DocRegistro,
} from '@/lib/documentacao'
import { BadgeSituacao } from '../componentes'

type Lote = { id: string; tipo_id: string; valores_extras: Record<string, string> | null; modelos: string[] | null; certificado: boolean; created_at: string }

const GRUPO_LISTA_PRESENCA = '7d0c1a10-0011-4000-8000-000000000011'

const campoLongo = (c: CampoExtra) => /conteudo|observ|descri/i.test(c.chave) || c.padrao.length > 80 || c.padrao.includes('\n')

function Turma() {
  const router = useRouter()
  const params = useSearchParams()
  const { isAdmin, loading: accessLoading, profile } = useAccess()
  const [dados, setDados] = useState<DadosDocumentacao | null>(null)
  const [modelos, setModelos] = useState<DocModelo[]>([])
  const [funcs, setFuncs] = useState<FuncionarioDoc[]>([])
  const [empresa, setEmpresa] = useState<DadosEmpresa>(EMPRESA_DOCS_PADRAO)
  const [lotes, setLotes] = useState<Lote[]>([])
  const [tipoId, setTipoId] = useState(params.get('tipo') ?? '')
  const [modelosSel, setModelosSel] = useState<Set<string>>(new Set())
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [data, setData] = useState(hojeLocal())
  const [extras, setExtras] = useState<Record<string, string>>({})
  const [busca, setBusca] = useState('')
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState('')
  const [resultado, setResultado] = useState<{ nome: string; href: string }[] | null>(null)
  const [cfgCert, setCfgCert] = useState<ConfigCertificado>(CERT_PADRAO)
  const [comCertificado, setComCertificado] = useState(true)
  const [local, setLocal] = useState('')
  const [carga, setCarga] = useState('')

  useEffect(() => {
    if (!accessLoading && !isAdmin) router.replace('/obras')
  }, [isAdmin, accessLoading, router])

  useEffect(() => {
    async function load() {
      const sb = createClient()
      try {
        const [d, { data: mods }, { data: fs }, { data: emp }, { data: ls }, cfg] = await Promise.all([
          carregarDocumentacao(),
          sb.from('doc_modelos').select('*').eq('atual', true).eq('ativo', true).order('nome'),
          sb.from('funcionarios').select('id, nome, cpf, cargo, funcao, telefone, email, data_admissao').eq('ativo', true).order('nome'),
          sb.from('configuracoes_empresa').select('valor').eq('chave', 'dados_empresa').maybeSingle(),
          sb.from('doc_lotes').select('id, tipo_id, valores_extras, modelos, certificado, created_at').eq('turma', true).order('created_at', { ascending: false }).limit(200),
          carregarConfigCertificado().catch(() => CERT_PADRAO),
        ])
        setCfgCert(cfg)
        setDados(d)
        setModelos((mods ?? []) as DocModelo[])
        setFuncs((fs ?? []) as FuncionarioDoc[])
        if (emp?.valor) setEmpresa(e => ({ ...e, ...(emp.valor as object) }))
        setLotes((ls ?? []) as Lote[])
        if (!tipoId) setTipoId(d.tipos.find(t => t.ativo)?.id ?? '')
      } catch (e) {
        const msg = (e as Error).message ?? ''
        setErro(erroMigracao(msg) ? 'Falta rodar as migrações 2026_12_17_documentacao_*.sql no Supabase.' : mensagemErro(e as Error, 'Erro ao carregar'))
        setDados({ funcionarios: [], tipos: [], exigencias: new Set(), registros: [] })
      }
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tipo = dados?.tipos.find(t => t.id === tipoId) ?? null
  const ultimaTurma = lotes.find(l => l.tipo_id === tipoId) ?? null

  // Situação de cada funcionário neste documento
  const itens = useMemo(() => {
    if (!dados || !tipo) return new Map()
    return new Map(dados.funcionarios.map(f => {
      const regs = dados.registros.filter((r: DocRegistro) => r.funcionario_id === f.id && r.tipo_id === tipo.id)
      return [f.id, montarItem(f, tipo, regs, dados.exigencias.has(chaveExig(f.id, tipo.id)))]
    }))
  }, [dados, tipo])

  // Troca de documento → modelos sugeridos, participantes e campos da última turma
  useEffect(() => {
    if (!dados || !tipo) return
    const cert = !!tipo.cert_ativo
    setComCertificado(cert)
    // Com o certificado do app, sugere só a lista de presença; sem, os modelos ligados ao documento
    const ligados = modelos.filter(m => m.doc_tipo_id === tipo.id && (!cert || m.coletivo)).map(m => m.id)
    const lista = modelos.filter(m => m.grupo_id === GRUPO_LISTA_PRESENCA).map(m => m.id)
    const daUltima = (ultimaTurma?.modelos ?? []).filter(id => modelos.some(m => m.id === id))
    setModelosSel(new Set(ultimaTurma ? daUltima : ligados.length ? ligados : cert ? lista : []))
    setLocal(ultimaTurma?.valores_extras?.local || cfgCert.local)
    setCarga(ultimaTurma?.valores_extras?.carga_horaria || tipo.cert_carga_horaria || '')
    const ids = (params.get('funcionarios') ?? '').split(',').filter(Boolean)
    setSelecionados(new Set(ids.length ? ids : dados.funcionarios
      .filter(f => { const it = itens.get(f.id); return it?.exigido && it.situacao !== 'valido' })
      .map(f => f.id)))
    // Lista de presença e afins: já vêm com o texto do certificado da NR e o instrutor
    const base: Record<string, string> = {}
    if (cert) {
      if (tipo.cert_treinamento) base.treinamento = tipo.cert_treinamento
      if (tipo.cert_conteudo) base.conteudo_programatico = tipo.cert_conteudo
      if (tipo.cert_carga_horaria) base.carga_horaria = tipo.cert_carga_horaria
      base.instrutor_nome = cfgCert.instrutor_nome
      base.instrutor_qualificacao = cfgCert.instrutor_qualificacao
    }
    setExtras({ ...base, ...(ultimaTurma?.valores_extras ?? {}) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoId, dados, modelos.length])

  const escolhidosModelos = modelos.filter(m => modelosSel.has(m.id))
  // Campos de todos os modelos escolhidos (sem repetir a chave)
  const campos = useMemo(() => {
    const vistos = new Map<string, CampoExtra>()
    for (const m of escolhidosModelos) {
      const usados = new Set(camposUsados(m.conteudo_html))
      for (const c of m.campos_extras ?? []) if (usados.has(`campo.${c.chave}`) && !vistos.has(c.chave)) vistos.set(c.chave, c)
    }
    return Array.from(vistos.values())
  }, [escolhidosModelos])
  const valor = (c: CampoExtra) => extras[c.chave] ?? c.padrao

  const participantes = funcs.filter(f => selecionados.has(f.id))
  const faltasCadastro = useMemo(
    () => escolhidosModelos.filter(m => !m.coletivo).flatMap(m => pendenciasCadastro(m.conteudo_html, participantes)),
    [escolhidosModelos, participantes],
  )
  const lista = funcs.filter(f => !busca || f.nome.toLowerCase().includes(busca.toLowerCase()))

  function alternar(set: Set<string>, id: string, fn: (s: Set<string>) => void) {
    const n = new Set(set)
    if (n.has(id)) n.delete(id); else n.add(id)
    fn(n)
  }

  async function gerar() {
    setErro('')
    if (!tipo) { setErro('Escolha o documento.'); return }
    const certificado = comCertificado && !!tipo.cert_ativo
    if (escolhidosModelos.length === 0 && !certificado) { setErro('Escolha pelo menos um modelo (lista de presença, certificado...).'); return }
    if (certificado && (!local.trim() || !carga.trim())) { setErro('Informe o local e a carga horária do certificado.'); return }
    if (participantes.length === 0) { setErro('Escolha os participantes.'); return }
    if (!data) { setErro('Informe a data.'); return }

    setGerando(true)
    const sb = createClient()
    const valores: Record<string, string> = Object.fromEntries(campos.map(c => [c.chave, valor(c)]))
    if (certificado) { valores.local = local.trim(); valores.carga_horaria = carga.trim() }
    const autor = profile?.nome || profile?.email || null
    try {
      const { data: lote, error } = await sb.from('doc_lotes').insert({
        tipo_id: tipo.id, data_documento: data, turma: true, certificado, valores_extras: valores, modelos: escolhidosModelos.map(m => m.id),
      }).select('id').single()
      if (error) throw error

      // Individuais primeiro: o certificado é o documento que vai para a pasta
      const ordem = [...escolhidosModelos].sort((a, b) => Number(a.coletivo) - Number(b.coletivo))
      const feitos: { nome: string; href: string }[] = []
      if (certificado) feitos.push({ nome: `certificados (${participantes.length})`, href: `/print/certificado/${lote.id}` })
      let principal: { id: string; funcionario_id: string }[] | null = null
      for (const m of ordem) {
        const extrasModelo = Object.fromEntries((m.campos_extras ?? []).map(c => [c.chave, valores[c.chave] ?? c.padrao]))
        const r = await emitirDocumento({ modelo: m, funcionarios: participantes, data, extras: extrasModelo, empresa, emitidoPorNome: autor })
        feitos.push({ nome: m.coletivo ? m.nome : `${m.nome} (${participantes.length})`, href: `/print/documento/${r.emissaoId}` })
        if (!principal && !certificado) principal = r.emitidos
      }

      // Lança na pasta de cada participante, ligado ao documento emitido (se o
      // modelo já é ligado a este tipo, o banco já lançou: só marca a turma)
      if (certificado) {
        // Certificado do app: lança direto, aguardando a via assinada pelo funcionário
        const { error: e3 } = await sb.from('doc_registros').insert(participantes.map(f => ({
          funcionario_id: f.id, tipo_id: tipo.id, lote_id: lote.id, data_documento: data, pendente_assinatura: true,
          cargo_funcao: [f.cargo, f.funcao].map(v => (v ?? '').trim()).filter(Boolean).join(' / '),
        })))
        if (e3) throw e3
        await definirExigencias(participantes.filter(f => !dados!.exigencias.has(chaveExig(f.id, tipo.id))).map(f => ({ funcionario_id: f.id, tipo_id: tipo.id })), true)
      } else if (principal?.length) {
        const ids = principal.map(e => e.id)
        await sb.from('doc_registros').update({ lote_id: lote.id }).in('emitido_id', ids)
        const { data: ja } = await sb.from('doc_registros').select('emitido_id').in('emitido_id', ids)
        const existentes = new Set((ja ?? []).map((x: { emitido_id: string }) => x.emitido_id))
        const porFunc = new Map(participantes.map(f => [f.id, f]))
        const novos = principal.filter(e => !existentes.has(e.id)).map(e => {
          const f = porFunc.get(e.funcionario_id)!
          return {
            funcionario_id: e.funcionario_id, tipo_id: tipo.id, lote_id: lote.id, data_documento: data, emitido_id: e.id,
            cargo_funcao: [f.cargo, f.funcao].map(v => (v ?? '').trim()).filter(Boolean).join(' / '),
          }
        })
        if (novos.length) {
          const { error: e3 } = await sb.from('doc_registros').insert(novos)
          if (e3) throw e3
        }
        await definirExigencias(participantes.filter(f => !dados!.exigencias.has(chaveExig(f.id, tipo.id))).map(f => ({ funcionario_id: f.id, tipo_id: tipo.id })), true)
      }
      setResultado(feitos)
    } catch (e) {
      setErro(mensagemErro(e as Error, 'Erro ao gerar a turma'))
    }
    setGerando(false)
  }

  if (!dados) return <div><Topbar /><div className="flex justify-center py-20"><Loader2 className="animate-spin text-[#4F7CFF]" /></div></div>

  if (resultado) {
    return (
      <div>
        <Topbar />
        <div className="p-4 md:p-6 max-w-2xl">
          <div className="card text-center">
            <CheckCircle2 size={32} className="mx-auto text-emerald-500 mb-2" />
            <h1 className="font-syne text-lg font-bold text-[#0F172A]">Turma gerada</h1>
            <p className="text-sm text-[#64748B] mt-1">
              {tipo?.nome} lançado na pasta de {participantes.length} funcionário(s), aguardando a via assinada.
              Depois de assinado, anexe o arquivo na Documentação (editar o lançamento) ou na ficha de cada funcionário.
            </p>
            <div className="flex flex-col gap-2 mt-5">
              {resultado.map(r => (
                <a key={r.href} href={r.href} target="_blank" rel="noreferrer" className="btn-secondary justify-start">
                  <Printer size={15} /> Imprimir {r.nome}
                </a>
              ))}
            </div>
            <div className="flex justify-center gap-2 mt-5">
              <Link href="/funcionarios/documentacao" className="btn-primary text-sm">Voltar à documentação</Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const tiposAtivos = dados.tipos.filter(t => t.ativo)

  return (
    <div>
      <Topbar />
      <div className="p-4 md:p-6 pb-28 max-w-4xl space-y-4">
        <Link href="/funcionarios/documentacao" className="inline-flex items-center gap-1.5 text-sm text-[#64748B] hover:text-[#0F172A]">
          <ArrowLeft size={15} /> Documentação
        </Link>
        <div>
          <h1 className="font-syne text-xl md:text-2xl font-bold text-[#0F172A] flex items-center gap-2"><GraduationCap size={22} className="text-[#4F7CFF]" /> Turma de treinamento</h1>
          <p className="text-xs md:text-sm text-[#64748B] mt-0.5">Gera a lista de presença e os certificados e lança o treinamento na pasta de cada participante</p>
        </div>
        {erro && <p className="text-sm text-[#EF4444] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">{erro}</p>}

        {/* 1. Documento */}
        <div className="card space-y-3">
          <h2 className="font-syne font-semibold text-[#0F172A] text-sm">1. Treinamento</h2>
          <select className="field" value={tipoId} onChange={e => setTipoId(e.target.value)}>
            {tiposAtivos.length === 0 && <option value="">Cadastre os tipos de documento primeiro</option>}
            {tiposAtivos.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
          </select>
          {tipo && <p className="text-xs text-[#64748B]">Validade: {textoValidade(tipo)}{ultimaTurma ? ' · campos preenchidos com os da última turma' : ''}</p>}

          {tipo?.cert_ativo && (
            <label className="flex items-center gap-2 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-2.5 text-sm text-[#3730A3] cursor-pointer">
              <input type="checkbox" checked={comCertificado} onChange={e => setComCertificado(e.target.checked)} />
              <Award size={15} /> Certificado {tipo.cert_norma || tipo.nome} gerado pelo app (um por participante, fica na pasta)
            </label>
          )}
          <div>
            <p className="text-xs font-medium text-[#64748B] mb-1.5">{tipo?.cert_ativo && comCertificado ? 'Outros documentos (ex.: lista de presença)' : 'Documentos a gerar'}</p>
            <div className="border border-[#E2E8F0] rounded-lg divide-y divide-[#F1F5F9] max-h-60 overflow-y-auto">
              {[...modelos].sort((a, b) => Number(b.doc_tipo_id === tipoId) - Number(a.doc_tipo_id === tipoId) || a.nome.localeCompare(b.nome)).map(m => (
                <label key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-[#F8FAFC]">
                  <input type="checkbox" checked={modelosSel.has(m.id)} onChange={() => alternar(modelosSel, m.id, setModelosSel)} />
                  {m.coletivo ? <Users size={14} className="text-[#94A3B8]" /> : <FileText size={14} className="text-[#94A3B8]" />}
                  <span className="text-[#0F172A]">{m.nome}</span>
                  <span className="ml-auto text-[11px] text-[#94A3B8]">{m.coletivo ? 'um só, com a lista' : 'um por participante'}{m.doc_tipo_id === tipoId ? ' · ligado a este documento' : ''}</span>
                </label>
              ))}
            </div>
            <p className="text-[11px] text-[#94A3B8] mt-1">
              O primeiro documento individual marcado (ex.: certificado) é o que fica na pasta, aguardando a via assinada.
              Para ajustar o texto, edite o modelo em <Link href="/funcionarios/documentos" className="text-[#4F7CFF] hover:underline">Documentos RH</Link>.
            </p>
          </div>
        </div>

        {/* 2. Participantes */}
        <div className="card">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-syne font-semibold text-[#0F172A] text-sm">2. Participantes <span className="text-[#64748B] font-normal">({participantes.length})</span></h2>
            <div className="flex gap-3 text-xs">
              <button className="text-[#4F7CFF] font-medium" onClick={() => setSelecionados(new Set(funcs.filter(f => { const it = itens.get(f.id); return it?.exigido && it.situacao !== 'valido' }).map(f => f.id)))}>Quem precisa renovar</button>
              <button className="text-[#4F7CFF] font-medium" onClick={() => setSelecionados(new Set(funcs.filter(f => itens.get(f.id)?.exigido).map(f => f.id)))}>Todos os obrigados</button>
              <button className="text-[#64748B]" onClick={() => setSelecionados(new Set())}>Limpar</button>
            </div>
          </div>
          <div className="relative mb-2">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input className="field pl-8" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar funcionário" />
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9] border border-[#F1F5F9] rounded-xl">
            {lista.map(f => {
              const it = itens.get(f.id)
              return (
                <label key={f.id} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-[#F8FAFC]">
                  <input type="checkbox" checked={selecionados.has(f.id)} onChange={() => alternar(selecionados, f.id, setSelecionados)} />
                  <span className="flex-1 min-w-0 truncate text-[#0F172A]">{f.nome}</span>
                  {it?.exigido ? <BadgeSituacao item={it} /> : <span className="text-[11px] text-[#94A3B8]">não obrigatório</span>}
                </label>
              )
            })}
          </div>
        </div>

        {/* 3. Dados da turma */}
        <div className="card space-y-3">
          <h2 className="font-syne font-semibold text-[#0F172A] text-sm">3. Dados da turma</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-[#374151] mb-1.5">Data do treinamento (vale a partir dela)</label>
              <input type="date" className="field" value={data} onChange={e => setData(e.target.value)} />
            </div>
            {tipo?.cert_ativo && comCertificado && (
              <>
                <div>
                  <label className="block text-sm font-medium text-[#374151] mb-1.5">Local do treinamento</label>
                  <input className="field" value={local} onChange={e => setLocal(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#374151] mb-1.5">Carga horária</label>
                  <input className="field" value={carga} onChange={e => setCarga(e.target.value)} />
                </div>
              </>
            )}
            {campos.filter(c => !campoLongo(c) && !(tipo?.cert_ativo && comCertificado && (c.chave === 'local' || c.chave === 'carga_horaria'))).map(c => (
              <div key={c.chave}>
                <label className="block text-sm font-medium text-[#374151] mb-1.5">{c.rotulo}</label>
                <input className="field" value={valor(c)} onChange={e => setExtras(x => ({ ...x, [c.chave]: e.target.value }))} />
              </div>
            ))}
          </div>
          {campos.filter(campoLongo).map(c => (
            <div key={c.chave}>
              <label className="block text-sm font-medium text-[#374151] mb-1.5">{c.rotulo}</label>
              <textarea className="field" rows={6} value={valor(c)} onChange={e => setExtras(x => ({ ...x, [c.chave]: e.target.value }))} />
            </div>
          ))}
          {campos.length === 0 && escolhidosModelos.length > 0 && <p className="text-xs text-[#94A3B8]">Os modelos escolhidos não têm campos editáveis.</p>}
        </div>

        {faltasCadastro.length > 0 && (
          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-sm text-[#92400E]">
            <p className="font-semibold flex items-center gap-1.5"><TriangleAlert size={15} /> Cadastro incompleto (sai em branco no certificado):</p>
            <ul className="mt-1 space-y-0.5">
              {Array.from(new Map(faltasCadastro.map(p => [p.funcionario.id, p])).values()).map(p => (
                <li key={p.funcionario.id}><strong>{p.funcionario.nome}</strong>: sem {p.faltando.join(', ')} · <Link href={`/funcionarios/${p.funcionario.id}`} target="_blank" className="underline">corrigir</Link></li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex justify-end gap-2">
          {tipo?.cert_ativo && comCertificado && (
            <a target="_blank" rel="noreferrer" className="btn-secondary"
              href={`/print/certificado/exemplo?${new URLSearchParams({ tipo: tipo.id, data, local, carga, f: participantes.map(f => f.id).join(',') })}`}>
              <Eye size={15} /> Pré-visualizar certificado{participantes.length > 1 ? `s (${participantes.length})` : ''}
            </a>
          )}
          <button onClick={gerar} disabled={gerando} className="btn-primary">
            {gerando && <Loader2 size={15} className="animate-spin" />}
            Gerar turma ({participantes.length})
          </button>
        </div>
      </div>
    </div>
  )
}

export default function TurmaPage() {
  return <Suspense><Turma /></Suspense>
}
