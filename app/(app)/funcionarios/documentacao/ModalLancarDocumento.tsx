'use client'

// Lançar um documento para um ou vários funcionários (lote: mesmo documento,
// mesma data, ex.: turma de NR-35) ou editar um lançamento existente.

import { useMemo, useState } from 'react'
import { X, Loader2, Search, FileText, Trash2, Eye } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { hojeLocal } from '@/lib/datas'
import { abrirArquivoPrivado } from '@/lib/documentosAssinados'
import { BotoesAnexarEscanear } from '@/components/DocumentoAssinado'
import {
  BUCKET_DOCUMENTACAO, cargoFuncao, chaveExig, dataBR, definirExigencias, removerArquivoDocumentacao,
  subirArquivoDocumentacao, textoValidade, validadeCalculada,
  type DadosDocumentacao, type DocRegistro,
} from '@/lib/documentacao'

export default function ModalLancarDocumento({ dados, tipoId, funcionarioIds, registro, onClose, onSalvo }: {
  dados: DadosDocumentacao
  tipoId?: string
  funcionarioIds?: string[]
  registro?: DocRegistro // editar
  onClose: () => void
  onSalvo: () => void
}) {
  const editando = !!registro
  const tiposAtivos = dados.tipos.filter(t => t.ativo || t.id === registro?.tipo_id)
  const [tid, setTid] = useState(registro?.tipo_id ?? tipoId ?? tiposAtivos[0]?.id ?? '')
  const tipo = dados.tipos.find(t => t.id === tid) ?? null

  const exigidosDoTipo = (id: string) => dados.funcionarios.filter(f => dados.exigencias.has(chaveExig(f.id, id))).map(f => f.id)
  const [selecionados, setSelecionados] = useState<Set<string>>(
    new Set(registro ? [registro.funcionario_id] : funcionarioIds?.length ? funcionarioIds : tid ? exigidosDoTipo(tid) : []),
  )
  const [data, setData] = useState(registro?.data_documento ?? hojeLocal())
  const [corrigir, setCorrigir] = useState(!!registro?.validade_manual)
  const [validadeManual, setValidadeManual] = useState(registro?.validade_manual ?? '')
  const [obs, setObs] = useState(registro?.observacoes ?? '')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [removerAtual, setRemoverAtual] = useState(false)
  const [busca, setBusca] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const calculada = tipo && data ? validadeCalculada(tipo, data) : null
  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return b ? dados.funcionarios.filter(f => f.nome.toLowerCase().includes(b)) : dados.funcionarios
  }, [dados.funcionarios, busca])
  const funcRegistro = registro ? dados.funcionarios.find(f => f.id === registro.funcionario_id) : null

  function trocarTipo(id: string) {
    setTid(id)
    if (!funcionarioIds?.length) setSelecionados(new Set(exigidosDoTipo(id)))
  }

  function alternar(id: string) {
    setSelecionados(prev => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }

  async function salvar() {
    setErro('')
    if (!tipo) { setErro('Escolha o tipo de documento.'); return }
    if (!data) { setErro('Informe a data do documento.'); return }
    if (corrigir && !validadeManual) { setErro('Informe a validade corrigida ou desmarque a correção.'); return }
    if (corrigir && validadeManual < data) { setErro('A validade não pode ser antes da data do documento.'); return }
    if (!editando && selecionados.size === 0) { setErro('Escolha pelo menos um funcionário.'); return }

    setSalvando(true)
    const sb = createClient()
    const validade_manual = corrigir && tipo.validade_modo === 'meses' ? validadeManual : null
    let enviado: { path: string; arquivo: File } | null = null
    try {
      if (editando && registro) {
        if (arquivo) enviado = await subirArquivoDocumentacao(registro.funcionario_id, arquivo)
        const upd: Record<string, unknown> = {
          data_documento: data, validade_manual, observacoes: obs.trim() || null, updated_at: new Date().toISOString(),
        }
        if (enviado) Object.assign(upd, { arquivo_path: enviado.path, arquivo_nome: enviado.arquivo.name, arquivo_tipo: enviado.arquivo.type || null })
        else if (removerAtual) Object.assign(upd, { arquivo_path: null, arquivo_nome: null, arquivo_tipo: null })
        const { error } = await sb.from('doc_registros').update(upd).eq('id', registro.id)
        if (error) throw error
        if ((enviado || removerAtual) && registro.arquivo_path) await removerArquivoDocumentacao(registro.arquivo_path)
        onSalvo()
        return
      }

      const ids = Array.from(selecionados)
      const funcs = dados.funcionarios.filter(f => selecionados.has(f.id))
      let loteId: string | null = null
      if (ids.length > 1) {
        if (arquivo) enviado = await subirArquivoDocumentacao(`lotes/${tipo.id}`, arquivo)
        const { data: lote, error } = await sb.from('doc_lotes').insert({
          tipo_id: tipo.id, data_documento: data, observacoes: obs.trim() || null,
          arquivo_path: enviado?.path ?? null, arquivo_nome: enviado?.arquivo.name ?? null,
        }).select('id').single()
        if (error) throw error
        loteId = lote.id
      } else if (arquivo) {
        enviado = await subirArquivoDocumentacao(ids[0], arquivo)
      }
      const linhas = funcs.map(f => ({
        funcionario_id: f.id, tipo_id: tipo.id, lote_id: loteId, data_documento: data, validade_manual,
        cargo_funcao: cargoFuncao(f), observacoes: loteId ? null : obs.trim() || null,
        ...(loteId || !enviado ? {} : { arquivo_path: enviado.path, arquivo_nome: enviado.arquivo.name, arquivo_tipo: enviado.arquivo.type || null }),
      }))
      const { error } = await sb.from('doc_registros').insert(linhas)
      if (error) {
        if (loteId) await sb.from('doc_lotes').delete().eq('id', loteId)
        throw error
      }
      // Quem recebeu o documento passa a ser cobrado dele
      await definirExigencias(ids.filter(id => !dados.exigencias.has(chaveExig(id, tipo.id))).map(id => ({ funcionario_id: id, tipo_id: tipo.id })), true)
      onSalvo()
    } catch (e) {
      if (enviado) await removerArquivoDocumentacao(enviado.path)
      setErro(mensagemErro(e as Error, 'Falha ao salvar'))
      setSalvando(false)
    }
  }

  async function excluir() {
    if (!registro) return
    if (!confirm('Excluir este lançamento? O arquivo dele também será apagado. Não dá para desfazer.')) return
    setSalvando(true)
    const { error } = await createClient().from('doc_registros').delete().eq('id', registro.id)
    if (error) { setErro(mensagemErro(error, 'Falha ao excluir')); setSalvando(false); return }
    await removerArquivoDocumentacao(registro.arquivo_path)
    onSalvo()
  }

  const varios = !editando && selecionados.size > 1
  const temArquivoAtual = !!registro?.arquivo_path && !removerAtual

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center z-[60] p-0 sm:p-4">
      <div className={`bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full ${editando ? 'sm:max-w-md' : 'sm:max-w-2xl'} max-h-[92vh] overflow-y-auto`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] sticky top-0 bg-white z-10">
          <div>
            <h2 className="font-syne font-bold text-[#0F172A]">{editando ? 'Editar lançamento' : 'Lançar documento'}</h2>
            {editando && <p className="text-xs text-[#64748B]">{funcRegistro?.nome ?? ''} · {tipo?.nome}</p>}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#64748B]" aria-label="Fechar"><X size={18} /></button>
        </div>

        <div className={`p-5 grid gap-5 ${editando ? '' : 'md:grid-cols-2'}`}>
          <div className="space-y-3">
            {!editando && (
              <div>
                <label className="text-xs font-medium text-[#64748B]">Tipo de documento</label>
                <select className="field mt-1" value={tid} onChange={e => trocarTipo(e.target.value)}>
                  {tiposAtivos.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
                </select>
                {tipo && <p className="text-[11px] text-[#94A3B8] mt-1">Validade: {textoValidade(tipo)}</p>}
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-[#64748B]">Data do documento (emissão / realização)</label>
              <input type="date" className="field mt-1" value={data} onChange={e => setData(e.target.value)} />
            </div>
            {tipo?.validade_modo === 'meses' && (
              <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2.5 space-y-2">
                <p className="text-xs text-[#64748B]">Validade calculada: <span className="font-semibold text-[#0F172A]">{calculada ? dataBR(calculada) : '—'}</span></p>
                <label className="flex items-center gap-2 text-xs text-[#374151]">
                  <input type="checkbox" checked={corrigir} onChange={e => { setCorrigir(e.target.checked); if (e.target.checked && !validadeManual && calculada) setValidadeManual(calculada) }} />
                  Corrigir a validade deste documento
                </label>
                {corrigir && <input type="date" className="field" value={validadeManual} onChange={e => setValidadeManual(e.target.value)} />}
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-[#64748B]">
                {varios ? 'Arquivo para todos (lista de presença, certificados juntos...)' : 'Arquivo'}
                {tipo?.exige_anexo ? '' : ' (opcional)'}
              </label>
              <div className="mt-1 space-y-2">
                {temArquivoAtual && !arquivo && (
                  <div className="flex items-center gap-2 text-xs rounded-lg border border-[#E2E8F0] px-3 py-2">
                    <FileText size={14} className="text-emerald-600 shrink-0" />
                    <span className="truncate flex-1">{registro?.arquivo_nome ?? 'Arquivo'}</span>
                    <button type="button" onClick={() => abrirArquivoPrivado(BUCKET_DOCUMENTACAO, registro!.arquivo_path!)} className="text-[#4F7CFF]" aria-label="Ver arquivo"><Eye size={14} /></button>
                    <button type="button" onClick={() => setRemoverAtual(true)} className="text-[#EF4444]" aria-label="Remover arquivo"><Trash2 size={14} /></button>
                  </div>
                )}
                {arquivo && (
                  <div className="flex items-center gap-2 text-xs rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-2">
                    <FileText size={14} className="text-[#4F7CFF] shrink-0" />
                    <span className="truncate flex-1">{arquivo.name}</span>
                    <button type="button" onClick={() => setArquivo(null)} className="text-[#64748B]" aria-label="Tirar arquivo"><X size={14} /></button>
                  </div>
                )}
                {!arquivo && <BotoesAnexarEscanear tamanho="pequeno" onArquivos={fs => { setArquivo(fs[0]); setRemoverAtual(false) }} tituloScanner={tipo?.nome} />}
                {varios && <p className="text-[11px] text-[#94A3B8]">Depois dá para anexar o arquivo individual de cada um (ex.: certificado) editando o lançamento.</p>}
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-[#64748B]">Observações (opcional)</label>
              <textarea className="field mt-1" rows={2} value={obs} onChange={e => setObs(e.target.value)} />
            </div>
          </div>

          {!editando && (
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#64748B]">Funcionários ({selecionados.size})</label>
                <button type="button" className="text-xs text-[#4F7CFF] hover:underline"
                  onClick={() => setSelecionados(prev => (prev.size ? new Set() : new Set(lista.map(f => f.id))))}>
                  {selecionados.size ? 'Desmarcar todos' : 'Marcar todos'}
                </button>
              </div>
              <div className="relative mt-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
                <input className="field pl-8" placeholder="Buscar funcionário" value={busca} onChange={e => setBusca(e.target.value)} />
              </div>
              <div className="mt-2 border border-[#E2E8F0] rounded-lg max-h-80 overflow-y-auto divide-y divide-[#F1F5F9]">
                {lista.map(f => {
                  const exig = tid && dados.exigencias.has(chaveExig(f.id, tid))
                  return (
                    <label key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-[#F8FAFC]">
                      <input type="checkbox" checked={selecionados.has(f.id)} onChange={() => alternar(f.id)} />
                      <span className="text-[#0F172A]">{f.nome}</span>
                      <span className="ml-auto text-[11px] text-[#94A3B8]">{exig ? 'obrigatório' : ''}</span>
                    </label>
                  )
                })}
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-1">Já vêm marcados os funcionários obrigados a ter este documento. Quem não era passa a ser.</p>
            </div>
          )}
        </div>

        {erro && <p className="mx-5 mb-3 text-sm text-[#EF4444] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">{erro}</p>}

        <div className="flex items-center gap-2 px-5 py-4 border-t border-[#E2E8F0] sticky bottom-0 bg-white">
          {editando && (
            <button onClick={excluir} disabled={salvando} className="text-sm text-[#EF4444] hover:underline mr-auto">Excluir</button>
          )}
          <div className="flex gap-2 ml-auto">
            <button onClick={onClose} className="btn-secondary">Cancelar</button>
            <button onClick={salvar} disabled={salvando} className="btn-primary">
              {salvando && <Loader2 size={15} className="animate-spin" />}
              {editando ? 'Salvar' : selecionados.size > 1 ? `Lançar para ${selecionados.size}` : 'Lançar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
