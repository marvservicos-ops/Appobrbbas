'use client'

import { useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { hojeLocal } from '@/lib/datas'
import { conferirServico, TIPOS_SERVICO, type DadosServico, type Servico } from '@/lib/residencias'

// Registro de serviço, usado pela MARV e pelo cliente (que confirma com a senha).
// Ao criar, dá para marcar vários aparelhos de uma vez; ao editar, é um serviço só.
export default function FormServico({ aparelhos, marcados, editando, empresaPadrao = '', tipoPadrao = 'preventiva', pedeSenha = false, onSalvar, onExcluir, onClose }: {
  aparelhos: { id: string; nome: string }[]
  marcados: string[]
  editando?: Servico | null
  empresaPadrao?: string
  tipoPadrao?: Servico['tipo']
  pedeSenha?: boolean
  /** Devolve a mensagem de erro, ou nada se deu certo. */
  onSalvar: (dados: DadosServico, aparelhoIds: string[], senha: string) => Promise<string | void>
  onExcluir?: (senha: string) => Promise<string | void>
  onClose: () => void
}) {
  const [form, setForm] = useState({
    data: editando?.data ?? hojeLocal(),
    tipo: editando?.tipo ?? tipoPadrao,
    empresa: editando?.empresa ?? empresaPadrao,
    descricao: editando?.descricao ?? '',
  })
  const [ids, setIds] = useState<string[]>(marcados)
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  async function rodar(acao: () => Promise<string | void>) {
    if (pedeSenha && senha.length !== 6) { setErro('Digite a senha de 6 números.'); return }
    setErro(''); setOcupado(true)
    const falha = await acao().catch(() => 'Sem conexão. Verifique a internet e tente de novo.')
    setOcupado(false)
    if (falha) setErro(falha)
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault()
    const r = conferirServico(form, hojeLocal())
    if ('erro' in r) { setErro(r.erro); return }
    if (!ids.length) { setErro('Marque pelo menos um aparelho.'); return }
    rodar(() => onSalvar(r.dados, ids, senha))
  }

  const rotulo = 'block text-sm font-medium text-[#374151] mb-1.5'
  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4" role="dialog" aria-modal="true" aria-label={editando ? 'Editar serviço' : 'Registrar serviço'}>
      <form onSubmit={salvar} className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between pl-5 pr-2 py-2 border-b border-[#E2E8F0]">
          <h2 className="font-semibold text-[#0F172A]">{editando ? 'Editar serviço' : 'Registrar serviço'}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-[#F1F5F9]"><X size={18} className="text-[#64748B]" /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid sm:grid-cols-2 gap-4 sm:gap-3">
            <div>
              <label htmlFor="sv-data" className={rotulo}>Data</label>
              <input id="sv-data" type="date" className="field" max={hojeLocal()} value={form.data} onChange={e => setForm(f => ({ ...f, data: e.target.value }))} />
            </div>
            <div>
              <label htmlFor="sv-tipo" className={rotulo}>Serviço</label>
              <select id="sv-tipo" className="field" value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value as Servico['tipo'] }))}>
                {TIPOS_SERVICO.map(t => <option key={t.valor} value={t.valor}>{t.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="sv-empresa" className={rotulo}>Quem fez</label>
            <input id="sv-empresa" className="field" maxLength={120} value={form.empresa} onChange={e => setForm(f => ({ ...f, empresa: e.target.value }))} />
          </div>
          <div>
            <label htmlFor="sv-desc" className={rotulo}>O que foi feito (opcional)</label>
            <textarea id="sv-desc" rows={3} maxLength={1000} className="field" value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))} />
          </div>
          {!editando && aparelhos.length > 1 && (
            <fieldset>
              <legend className={rotulo}>Aparelhos atendidos</legend>
              <button type="button" className="text-sm font-medium text-[#2C5A8A] min-h-9"
                onClick={() => setIds(ids.length === aparelhos.length ? [] : aparelhos.map(a => a.id))}>
                {ids.length === aparelhos.length ? 'Desmarcar todos' : 'Marcar todos'}
              </button>
              {aparelhos.map(a => (
                <label key={a.id} className="flex items-center gap-3 min-h-11 text-sm text-[#0F172A]">
                  <input type="checkbox" className="w-5 h-5 accent-[#2C5A8A]" checked={ids.includes(a.id)}
                    onChange={e => setIds(v => e.target.checked ? [...v, a.id] : v.filter(x => x !== a.id))} />
                  {a.nome}
                </label>
              ))}
            </fieldset>
          )}
          {pedeSenha && (
            <div>
              <label htmlFor="sv-senha" className={rotulo}>Senha da casa (6 números)</label>
              <input id="sv-senha" className="field tracking-[0.3em]" inputMode="numeric" autoComplete="off" maxLength={6} value={senha} onChange={e => setSenha(e.target.value.replace(/\D/g, ''))} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-3 p-5 pt-3 border-t border-[#E2E8F0]">
          {erro && <p role="alert" className="w-full text-sm text-red-600">{erro}</p>}
          {editando && onExcluir && (
            <button type="button" disabled={ocupado} className="btn-secondary !text-red-600"
              onClick={() => { if (confirm('Excluir este serviço do histórico?')) rodar(() => onExcluir(senha)) }}>Excluir</button>
          )}
          <button type="submit" disabled={ocupado} className={`btn-primary flex-1 ${pedeSenha ? '!bg-[#0A1A2F] hover:!bg-[#11243E]' : ''}`}>
            {ocupado && <Loader2 size={15} className="animate-spin" />}{ocupado ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </div>
  )
}
