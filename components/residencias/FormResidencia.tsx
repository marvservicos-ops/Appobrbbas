'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import type { Residencia } from '@/lib/residencias'

const CAMPOS = [
  { campo: 'nome', label: 'Nome que o cliente vê *', exemplo: 'Ex: Casa da Ana' },
  { campo: 'cliente_nome', label: 'Cliente' },
  { campo: 'cliente_telefone', label: 'WhatsApp do cliente', exemplo: '(21) 90000-0000' },
  { campo: 'endereco', label: 'Endereço' },
] as const

export default function FormResidencia({ residencia, onClose, onSaved }: { residencia?: Residencia; onClose: () => void; onSaved: (id: string) => void }) {
  const [form, setForm] = useState({
    nome: residencia?.nome ?? '', cliente_nome: residencia?.cliente_nome ?? '', cliente_telefone: residencia?.cliente_telefone ?? '',
    endereco: residencia?.endereco ?? '', observacoes: residencia?.observacoes ?? '', ativo: residencia?.ativo ?? true,
  })
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!form.nome.trim()) { setErro('Escreva o nome da residência.'); return }
    setErro(''); setSalvando(true)
    const dados = {
      nome: form.nome.trim(), cliente_nome: form.cliente_nome.trim() || null, cliente_telefone: form.cliente_telefone.trim() || null,
      endereco: form.endereco.trim() || null, observacoes: form.observacoes.trim() || null, ativo: form.ativo,
    }
    const t = createClient().from('residencias')
    const { data, error } = residencia
      ? await t.update(dados).eq('id', residencia.id).select('id').single()
      : await t.insert(dados).select('id').single()
    setSalvando(false)
    if (error) { setErro(mensagemErro(error, 'Não foi possível salvar')); return }
    onSaved(data.id)
  }

  const rotulo = 'block text-sm font-medium text-[#374151] mb-1.5'
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label={residencia ? 'Editar residência' : 'Nova residência'}>
      <form onSubmit={salvar} className="bg-white rounded-2xl w-full max-w-md max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between pl-5 pr-2 py-2 border-b border-[#E2E8F0]">
          <h2 className="font-semibold text-[#0F172A]">{residencia ? 'Editar residência' : 'Nova residência'}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-[#F1F5F9]"><X size={18} className="text-[#64748B]" /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          {CAMPOS.map(c => (
            <div key={c.campo}>
              <label htmlFor={`res-${c.campo}`} className={rotulo}>{c.label}</label>
              <input id={`res-${c.campo}`} className="field" placeholder={'exemplo' in c ? c.exemplo : undefined} value={form[c.campo]} onChange={e => setForm(f => ({ ...f, [c.campo]: e.target.value }))} />
            </div>
          ))}
          <div>
            <label htmlFor="res-obs" className={rotulo}>Observações internas</label>
            <textarea id="res-obs" rows={3} className="field" value={form.observacoes} onChange={e => setForm(f => ({ ...f, observacoes: e.target.value }))} />
            <p className="text-xs text-[#64748B] mt-1">O cliente não vê o endereço, o telefone nem as observações.</p>
          </div>
          {residencia && (
            <label className="flex items-center gap-3 min-h-11 text-sm text-[#0F172A]">
              <input type="checkbox" className="w-5 h-5 accent-[#4F7CFF]" checked={form.ativo} onChange={e => setForm(f => ({ ...f, ativo: e.target.checked }))} />
              Ativa (desmarcada, o link e os QRs param de abrir)
            </label>
          )}
          {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
        </div>
        <div className="flex gap-3 p-5 pt-3 border-t border-[#E2E8F0]">
          <button type="button" onClick={onClose} className="btn-secondary flex-1 justify-center">Cancelar</button>
          <button type="submit" disabled={salvando} className="btn-primary flex-1 justify-center">{salvando ? 'Salvando...' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  )
}
