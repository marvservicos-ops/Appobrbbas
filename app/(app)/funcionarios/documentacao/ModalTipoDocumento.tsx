'use client'

// Criar/editar um tipo de documento: nome, prazo de validade (definido pelo
// usuário), aviso, se exige anexo e de quais funcionários é obrigatório.

import { useEffect, useMemo, useState } from 'react'
import { X, Loader2, Search } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { definirExigencias, type DocTipo, type FuncionarioDocs, type ValidadeModo } from '@/lib/documentacao'

export default function ModalTipoDocumento({ tipo, funcionarios, exigidos, onClose, onSalvo }: {
  tipo: DocTipo | null
  funcionarios: FuncionarioDocs[]
  exigidos: Set<string> // ids dos funcionários que já têm a exigência
  onClose: () => void
  onSalvo: () => void
}) {
  const [nome, setNome] = useState(tipo?.nome ?? '')
  const [descricao, setDescricao] = useState(tipo?.descricao ?? '')
  const [modo, setModo] = useState<ValidadeModo>(tipo?.validade_modo ?? 'meses')
  const mesesIni = tipo?.validade_meses ?? 12
  const [unidade, setUnidade] = useState<'meses' | 'anos'>(mesesIni % 12 === 0 ? 'anos' : 'meses')
  const [qtd, setQtd] = useState(String(mesesIni % 12 === 0 ? mesesIni / 12 : mesesIni))
  const [aviso, setAviso] = useState(String(tipo?.aviso_dias ?? 30))
  const [exigeAnexo, setExigeAnexo] = useState(tipo?.exige_anexo ?? true)
  const [ativo, setAtivo] = useState(tipo?.ativo ?? true)
  const [cert, setCert] = useState({
    ativo: tipo?.cert_ativo ?? false,
    norma: tipo?.cert_norma ?? '',
    subtitulo: tipo?.cert_subtitulo ?? '',
    treinamento: tipo?.cert_treinamento ?? '',
    carga: tipo?.cert_carga_horaria ?? '',
    conteudo: tipo?.cert_conteudo ?? '',
  })
  const setC = (k: keyof typeof cert, v: string | boolean) => setCert(c => ({ ...c, [k]: v }))
  const [marcados, setMarcados] = useState<Set<string>>(new Set(exigidos))
  const [busca, setBusca] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => { setMarcados(new Set(exigidos)) }, [exigidos])

  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return b ? funcionarios.filter(f => f.nome.toLowerCase().includes(b)) : funcionarios
  }, [funcionarios, busca])

  function alternar(id: string) {
    setMarcados(prev => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }

  async function salvar() {
    setErro('')
    if (!nome.trim()) { setErro('Informe o nome do documento.'); return }
    const n = Number(qtd)
    if (modo === 'meses' && (!Number.isInteger(n) || n <= 0)) { setErro('Informe o prazo de validade (número inteiro maior que zero).'); return }
    if (cert.ativo && (!cert.treinamento.trim() || !cert.carga.trim())) { setErro('Para o certificado, informe o nome do treinamento e a carga horária.'); return }
    const avisoN = Number(aviso)
    if (!Number.isInteger(avisoN) || avisoN < 0) { setErro('Informe os dias de aviso (0 ou mais).'); return }

    setSalvando(true)
    const sb = createClient()
    const dados = {
      nome: nome.trim(),
      descricao: descricao.trim() || null,
      validade_modo: modo,
      validade_meses: modo === 'meses' ? (unidade === 'anos' ? n * 12 : n) : null,
      aviso_dias: avisoN,
      exige_anexo: exigeAnexo,
      ativo,
      cert_ativo: cert.ativo,
      cert_norma: cert.norma.trim() || null,
      cert_subtitulo: cert.subtitulo.trim() || null,
      cert_treinamento: cert.treinamento.trim() || null,
      cert_carga_horaria: cert.carga.trim() || null,
      cert_conteudo: cert.conteudo.trim() || null,
      updated_at: new Date().toISOString(),
    }
    const res = tipo
      ? await sb.from('doc_tipos').update(dados).eq('id', tipo.id).select('id').single()
      : await sb.from('doc_tipos').insert(dados).select('id').single()
    if (res.error || !res.data) {
      setErro(mensagemErro(res.error, 'Falha ao salvar o tipo de documento'))
      setSalvando(false)
      return
    }
    const tipoId = res.data.id as string
    try {
      const adicionar = Array.from(marcados).filter(id => !exigidos.has(id)).map(id => ({ funcionario_id: id, tipo_id: tipoId }))
      const remover = Array.from(exigidos).filter(id => !marcados.has(id)).map(id => ({ funcionario_id: id, tipo_id: tipoId }))
      await definirExigencias(adicionar, true)
      await definirExigencias(remover, false)
    } catch (e) {
      setErro(mensagemErro(e as Error, 'O tipo foi salvo, mas falhou ao gravar quem é obrigado'))
      setSalvando(false)
      return
    }
    onSalvo()
  }

  const todosVisiveisMarcados = lista.length > 0 && lista.every(f => marcados.has(f.id))

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center z-[60] p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] sticky top-0 bg-white z-10">
          <h2 className="font-syne font-bold text-[#0F172A]">{tipo ? 'Editar tipo de documento' : 'Novo tipo de documento'}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#64748B]" aria-label="Fechar"><X size={18} /></button>
        </div>

        <div className="p-5 grid md:grid-cols-2 gap-5">
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-[#64748B]">Nome do documento</label>
              <input className="field mt-1" value={nome} onChange={e => setNome(e.target.value)} placeholder="Comprovante de residência" autoFocus />
            </div>
            <div>
              <label className="text-xs font-medium text-[#64748B]">Vence?</label>
              <select className="field mt-1" value={modo} onChange={e => setModo(e.target.value as ValidadeModo)}>
                <option value="meses">Sim, depois de um prazo</option>
                <option value="nao_vence">Não vence (só precisa existir)</option>
                <option value="mudanca_funcao">Vence quando muda o cargo/função</option>
              </select>
            </div>
            {modo === 'meses' && (
              <div>
                <label className="text-xs font-medium text-[#64748B]">Vale por</label>
                <div className="flex gap-2 mt-1">
                  <input className="field w-24" inputMode="numeric" value={qtd} onChange={e => setQtd(e.target.value.replace(/\D/g, ''))} />
                  <select className="field" value={unidade} onChange={e => setUnidade(e.target.value as 'meses' | 'anos')}>
                    <option value="anos">ano(s)</option>
                    <option value="meses">mês(es)</option>
                  </select>
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-1">Contado a partir da data do documento. Dá para corrigir a validade em cada lançamento.</p>
              </div>
            )}
            {modo === 'meses' && (
              <div>
                <label className="text-xs font-medium text-[#64748B]">Mostrar como &quot;vence em breve&quot; com quantos dias de antecedência</label>
                <input className="field mt-1 w-24" inputMode="numeric" value={aviso} onChange={e => setAviso(e.target.value.replace(/\D/g, ''))} />
              </div>
            )}
            <label className="flex items-center gap-2 text-sm text-[#374151]">
              <input type="checkbox" checked={exigeAnexo} onChange={e => setExigeAnexo(e.target.checked)} />
              Precisa do arquivo anexado
            </label>
            <div>
              <label className="text-xs font-medium text-[#64748B]">Observações (opcional)</label>
              <textarea className="field mt-1" rows={2} value={descricao} onChange={e => setDescricao(e.target.value)} />
            </div>
            <div className="rounded-lg border border-[#E2E8F0] p-3 space-y-2">
              <label className="flex items-center gap-2 text-sm text-[#374151] font-medium">
                <input type="checkbox" checked={cert.ativo} onChange={e => setC('ativo', e.target.checked)} />
                Gerar certificado de treinamento pelo app
              </label>
              {cert.ativo && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-[#64748B]">Norma</label>
                      <input className="field mt-0.5" value={cert.norma} placeholder="NR-06" onChange={e => setC('norma', e.target.value)} />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#64748B]">Carga horária</label>
                      <input className="field mt-0.5" value={cert.carga} placeholder="04 horas" onChange={e => setC('carga', e.target.value)} />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] text-[#64748B]">Subtítulo (abaixo de CERTIFICADO)</label>
                    <input className="field mt-0.5" value={cert.subtitulo} placeholder="NORMA REGULAMENTADORA - 06" onChange={e => setC('subtitulo', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#64748B]">Nome do treinamento (no texto)</label>
                    <input className="field mt-0.5" value={cert.treinamento} placeholder="NR 06 - EQUIPAMENTO DE PROTEÇÃO INDIVIDUAL - E.P.I" onChange={e => setC('treinamento', e.target.value)} />
                  </div>
                  <div>
                    <label className="text-[11px] text-[#64748B]">Conteúdo programático (um item por linha)</label>
                    <textarea className="field mt-0.5 text-xs" rows={7} value={cert.conteudo} onChange={e => setC('conteudo', e.target.value)} />
                  </div>
                  {tipo?.cert_ativo && (
                    <a href={`/print/certificado/exemplo?tipo=${tipo.id}`} target="_blank" rel="noreferrer" className="text-xs text-[#4F7CFF] hover:underline">Ver exemplo (salve antes para ver as mudanças)</a>
                  )}
                </>
              )}
            </div>
            {tipo && (
              <label className="flex items-center gap-2 text-sm text-[#374151]">
                <input type="checkbox" checked={ativo} onChange={e => setAtivo(e.target.checked)} />
                Ativo (desmarque para parar de controlar sem apagar o histórico)
              </label>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#64748B]">Obrigatório para ({marcados.size})</label>
              <button type="button" className="text-xs text-[#4F7CFF] hover:underline"
                onClick={() => setMarcados(prev => {
                  const n = new Set(prev)
                  lista.forEach(f => { if (todosVisiveisMarcados) n.delete(f.id); else n.add(f.id) })
                  return n
                })}>
                {todosVisiveisMarcados ? 'Desmarcar todos' : 'Marcar todos'}
              </button>
            </div>
            <div className="relative mt-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
              <input className="field pl-8" placeholder="Buscar funcionário" value={busca} onChange={e => setBusca(e.target.value)} />
            </div>
            <div className="mt-2 border border-[#E2E8F0] rounded-lg max-h-72 overflow-y-auto divide-y divide-[#F1F5F9]">
              {lista.map(f => (
                <label key={f.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-[#F8FAFC]">
                  <input type="checkbox" checked={marcados.has(f.id)} onChange={() => alternar(f.id)} />
                  <span className="text-[#0F172A]">{f.nome}</span>
                  <span className="ml-auto text-xs text-[#94A3B8] truncate">{f.cargo ?? ''}</span>
                </label>
              ))}
              {lista.length === 0 && <p className="text-xs text-[#94A3B8] px-3 py-4 text-center">Nenhum funcionário.</p>}
            </div>
            <p className="text-[11px] text-[#94A3B8] mt-1">Desmarcar não apaga documentos já lançados: eles só deixam de contar como pendência.</p>
          </div>
        </div>

        {erro && <p className="mx-5 mb-3 text-sm text-[#EF4444] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2">{erro}</p>}

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-[#E2E8F0] sticky bottom-0 bg-white">
          <button onClick={onClose} className="btn-secondary">Cancelar</button>
          <button onClick={salvar} disabled={salvando} className="btn-primary">
            {salvando && <Loader2 size={15} className="animate-spin" />} Salvar
          </button>
        </div>
      </div>
    </div>
  )
}
