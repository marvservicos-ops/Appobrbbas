'use client'

// Pasta de documentação do funcionário: o que ele é obrigado a ter, a situação
// de cada documento e o histórico. Também marca/desmarca o que é obrigatório.

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { FolderCheck, Loader2, Plus, SlidersHorizontal, Check } from 'lucide-react'
import { mensagemErro } from '@/lib/erros'
import {
  carregarDocumentacao, chaveExig, contar, definirExigencia, erroMigracao, montarItens, SITUACAO,
  type DadosDocumentacao, type DocRegistro,
} from '@/lib/documentacao'
import ModalLancarDocumento from '../documentacao/ModalLancarDocumento'
import { CabecalhoTabela, LinhasDocumento } from '../documentacao/componentes'

export default function DocumentacaoFuncionario({ funcionarioId }: { funcionarioId: string }) {
  const [dados, setDados] = useState<DadosDocumentacao | null>(null)
  const [erro, setErro] = useState('')
  const [lancar, setLancar] = useState<{ tipoId?: string; registro?: DocRegistro } | null>(null)
  const [editarExig, setEditarExig] = useState(false)

  const carregar = useCallback(async () => {
    try {
      setDados(await carregarDocumentacao(funcionarioId))
    } catch (e) {
      const msg = (e as Error).message ?? ''
      setErro(erroMigracao(msg) ? 'Falta rodar a migração 2026_12_17_documentacao_funcionarios.sql no Supabase.' : mensagemErro(e as Error, 'Erro ao carregar a documentação'))
    }
  }, [funcionarioId])

  useEffect(() => { carregar() }, [carregar])

  const itens = useMemo(() => (dados ? montarItens(dados, true) : [])
    .sort((a, b) => SITUACAO[a.situacao].ordem - SITUACAO[b.situacao].ordem || a.tipo.nome.localeCompare(b.tipo.nome)), [dados])
  const c = contar(itens)
  const exigidos = itens.filter(i => i.exigido).length
  const emDia = c.valido + c.vence
  const tiposAtivos = dados?.tipos.filter(t => t.ativo) ?? []

  async function alternar(tipoId: string) {
    if (!dados) return
    const k = chaveExig(funcionarioId, tipoId)
    const exigir = !dados.exigencias.has(k)
    const nova = new Set(dados.exigencias)
    if (exigir) nova.add(k); else nova.delete(k)
    setDados({ ...dados, exigencias: nova })
    try { await definirExigencia(funcionarioId, tipoId, exigir) }
    catch (e) { setErro(mensagemErro(e as Error, 'Falha ao gravar')); carregar() }
  }

  return (
    <div className="card mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <FolderCheck size={18} className="text-[#4F7CFF]" />
          <h2 className="font-syne font-bold text-[#0F172A]">Documentação</h2>
          {exigidos > 0 && (
            <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${emDia === exigidos ? SITUACAO.valido.cls : SITUACAO.vence.cls}`}>
              {emDia} de {exigidos} em dia
            </span>
          )}
        </div>
        {tiposAtivos.length > 0 && (
          <div className="flex items-center gap-2">
            <button onClick={() => setEditarExig(v => !v)}
              className={`flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg border font-medium ${editarExig ? 'bg-[#4F7CFF] border-[#4F7CFF] text-white' : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F1F5F9]'}`}>
              {editarExig ? <><Check size={13} /> Concluir</> : <><SlidersHorizontal size={13} /> Obrigatórios</>}
            </button>
            <button onClick={() => setLancar({})} className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-[#EEF2FF] text-[#4F7CFF] font-medium hover:bg-[#E0E7FF]">
              <Plus size={13} /> Lançar
            </button>
          </div>
        )}
      </div>

      {erro && <p className="text-sm text-[#EF4444] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3 py-2 mb-3">{erro}</p>}

      {!dados ? (
        !erro && <div className="flex justify-center py-6"><Loader2 className="animate-spin text-[#4F7CFF]" size={18} /></div>
      ) : tiposAtivos.length === 0 ? (
        <p className="text-sm text-[#64748B]">Nenhum tipo de documento cadastrado. <Link href="/funcionarios/documentacao/tipos" className="text-[#4F7CFF] hover:underline">Cadastrar tipos</Link></p>
      ) : editarExig ? (
        <div className="flex flex-wrap gap-2">
          {tiposAtivos.map(t => {
            const on = dados.exigencias.has(chaveExig(funcionarioId, t.id))
            return (
              <button key={t.id} onClick={() => alternar(t.id)}
                className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border ${on ? 'bg-[#EEF2FF] border-[#C7D2FE] text-[#4F7CFF] font-medium' : 'border-dashed border-[#CBD5E1] text-[#64748B]'}`}>
                {on && <Check size={12} />} {t.nome}
              </button>
            )
          })}
          <p className="w-full text-[11px] text-[#94A3B8] mt-1">Marque o que este funcionário é obrigado a ter. Desmarcar não apaga documentos já lançados.</p>
        </div>
      ) : itens.length === 0 ? (
        <p className="text-sm text-[#64748B]">Nenhum documento obrigatório. Use &quot;Obrigatórios&quot; para marcar o que ele precisa ter.</p>
      ) : (
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm min-w-[680px]">
            <CabecalhoTabela primeira="Documento" />
            <tbody>
              {itens.map(i => (
                <LinhasDocumento key={i.tipo.id} item={i}
                  primeiraColuna={<span className="font-medium text-[#0F172A]">{i.tipo.nome}</span>}
                  onLancar={it => setLancar({ tipoId: it.tipo.id })}
                  onEditar={r => setLancar({ registro: r })} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lancar && dados && (
        <ModalLancarDocumento dados={dados} tipoId={lancar.tipoId} funcionarioIds={[funcionarioId]} registro={lancar.registro}
          onClose={() => setLancar(null)} onSalvo={() => { setLancar(null); carregar() }} />
      )}
    </div>
  )
}
