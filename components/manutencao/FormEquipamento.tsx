'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { parseNumeroBR } from '@/lib/numero'
import type { Equipamento } from '@/lib/types'
import { TIPOS_EQUIP } from '@/components/manutencao/tiposEquipamento'

export interface Grupo { id: string; nome: string; ordem: number; desenho_path?: string | null }
export interface EquipamentoComGrupo extends Equipamento { grupo_id: string | null }

const UNIDADES_CAPACIDADE = ['BTU', 'BTU/h', 'TR', 'CV', 'HP', 'kW', 'kcal/h', 'm³/h', 'L/s']

export function fmtCapacidade(eq: Equipamento) {
  if (eq.capacidade_btu == null) return null
  return `${Number(eq.capacidade_btu).toLocaleString('pt-BR')} ${eq.capacidade_unidade ?? 'BTU'}`
}

let _formEquipId = 0

/** Cadastro e edição de equipamento: usado na lista do contrato e na ficha. */
export default function FormEquipamento({ contratoId, grupos, grupoIdInicial, equipamento, onSaved, onCancel }: {
  contratoId: string; grupos: Grupo[]; grupoIdInicial?: string | null
  equipamento?: EquipamentoComGrupo | null
  onSaved: () => void; onCancel: () => void
}) {
  const datalistId = useState(() => `tipos-equip-${++_formEquipId}`)[0]
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  function emptyForm() {
    return {
      nome: '', tipo: 'Split',
      marca: '', modelo: '', capacidade_btu: '', capacidade_unidade: 'BTU',
      numero_serie: '', localizacao: '', data_instalacao: '',
      grupo_id: grupoIdInicial ?? '',
    }
  }

  const [form, setForm] = useState(() => equipamento ? {
    nome: equipamento.nome, tipo: equipamento.tipo ?? 'Split',
    marca: equipamento.marca ?? '', modelo: equipamento.modelo ?? '',
    capacidade_btu: equipamento.capacidade_btu != null ? String(equipamento.capacidade_btu) : '',
    capacidade_unidade: equipamento.capacidade_unidade ?? 'BTU',
    numero_serie: equipamento.numero_serie ?? '', localizacao: equipamento.localizacao ?? '',
    data_instalacao: equipamento.data_instalacao ?? '',
    grupo_id: equipamento.grupo_id ?? grupoIdInicial ?? '',
  } : emptyForm())

  async function salvar() {
    if (!form.nome.trim()) { setErro('Preencha o nome / identificação.'); return }
    const payload = {
      nome: form.nome, tipo: form.tipo || 'Outro',
      marca: form.marca || null, modelo: form.modelo || null,
      capacidade_btu: form.capacidade_btu ? (Number.isNaN(parseNumeroBR(form.capacidade_btu)) ? null : parseNumeroBR(form.capacidade_btu)) : null,
      capacidade_unidade: form.capacidade_btu ? (form.capacidade_unidade.trim() || null) : null,
      numero_serie: form.numero_serie || null,
      localizacao: form.localizacao || null,
      data_instalacao: form.data_instalacao || null,
      grupo_id: form.grupo_id || null,
    }
    setErro('')
    setSalvando(true)
    const sb = createClient()
    const { error } = equipamento
      ? await sb.from('equipamentos').update(payload).eq('id', equipamento.id)
      : await sb.from('equipamentos').insert({ ...payload, contrato_id: contratoId, ativo: true })
    setSalvando(false)
    if (error) {
      setErro(error.message.includes('capacidade_unidade')
        ? 'Rode a migração equipamentos_capacidade_unidade.sql no Supabase para salvar a unidade.'
        : mensagemErro(error, 'Erro ao salvar equipamento'))
      return
    }
    if (!equipamento) setForm(emptyForm())
    onSaved()
  }

  return (
    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="text-xs font-medium text-[#64748B] block mb-1">Nome / Identificação *</label>
          <input autoFocus className="field text-sm" placeholder="Ex: Split Sala de Reuniões" value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} />
        </div>
        <div>
          <label className="text-xs font-medium text-[#64748B] block mb-1">Tipo</label>
          <input list={datalistId} className="field text-sm" placeholder="Ex: Split, VRF, Chiller..." value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))} />
          <datalist id={datalistId}>
            {TIPOS_EQUIP.map(t => <option key={t} value={t} />)}
          </datalist>
        </div>
        <div>
          <label className="text-xs font-medium text-[#64748B] block mb-1">Capacidade</label>
          <div className="flex gap-2">
            <input type="text" inputMode="decimal" className="field text-sm flex-1 min-w-0" placeholder="Ex: 12000" value={form.capacidade_btu} onChange={e => setForm(f => ({ ...f, capacidade_btu: e.target.value }))} />
            <input list={`${datalistId}-un`} className="field text-sm w-28 shrink-0" placeholder="Unidade" value={form.capacidade_unidade} onChange={e => setForm(f => ({ ...f, capacidade_unidade: e.target.value }))} />
            <datalist id={`${datalistId}-un`}>
              {UNIDADES_CAPACIDADE.map(u => <option key={u} value={u} />)}
            </datalist>
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-[#64748B] block mb-1">Marca</label>
          <input className="field text-sm" placeholder="Ex: Daikin" value={form.marca} onChange={e => setForm(f => ({ ...f, marca: e.target.value }))} />
        </div>
        <div>
          <label className="text-xs font-medium text-[#64748B] block mb-1">Modelo</label>
          <input className="field text-sm" placeholder="Ex: FTXS12LVMA" value={form.modelo} onChange={e => setForm(f => ({ ...f, modelo: e.target.value }))} />
        </div>
        <div>
          <label className="text-xs font-medium text-[#64748B] block mb-1">Nº de Série</label>
          <input className="field text-sm" value={form.numero_serie} onChange={e => setForm(f => ({ ...f, numero_serie: e.target.value }))} />
        </div>
        <div>
          <label className="text-xs font-medium text-[#64748B] block mb-1">Data de Instalação</label>
          <input type="date" className="field text-sm" value={form.data_instalacao} onChange={e => setForm(f => ({ ...f, data_instalacao: e.target.value }))} />
        </div>
        <div className="col-span-2">
          <label className="text-xs font-medium text-[#64748B] block mb-1">Localização</label>
          <input className="field text-sm" placeholder="Ex: Sala de reuniões, parede da janela" value={form.localizacao} onChange={e => setForm(f => ({ ...f, localizacao: e.target.value }))} />
        </div>
        <div className="col-span-2">
          <label className="text-xs font-medium text-[#64748B] block mb-1">Grupo</label>
          <select className="field text-sm" value={form.grupo_id} onChange={e => setForm(f => ({ ...f, grupo_id: e.target.value }))}>
            <option value="">Sem grupo</option>
            {grupos.map(g => <option key={g.id} value={g.id}>{g.nome}</option>)}
          </select>
        </div>
      </div>
      {erro && <p className="text-xs text-red-500">{erro}</p>}
      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="text-xs text-[#64748B] px-3 py-1.5 hover:bg-white rounded-lg">Cancelar</button>
        <button onClick={salvar} disabled={salvando} className="text-xs bg-[#4F7CFF] text-white px-3 py-1.5 rounded-lg hover:bg-[#3D68F0] disabled:opacity-50">{salvando ? 'Salvando…' : equipamento ? 'Salvar' : 'Adicionar'}</button>
      </div>
    </div>
  )
}
