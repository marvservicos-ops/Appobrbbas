'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { TIPOS_EQUIP } from '@/components/manutencao/tiposEquipamento'
import type { Aparelho } from '@/lib/residencias'

type Campo = 'nome' | 'tipo' | 'marca' | 'capacidade_btu' | 'tensao' | 'refrigerante' | 'modelo_interna' | 'serie_interna' | 'modelo_externa' | 'serie_externa'
  | 'data_instalacao' | 'garantia_ate' | 'intervalo_meses' | 'primeira_preventiva'
const CAMPOS: { campo: Campo; label: string; exemplo?: string; tipo?: 'date' | 'numero'; larga?: boolean; dica?: string }[] = [
  { campo: 'nome', label: 'Onde fica *', exemplo: 'Ex: Quarto do casal', larga: true },
  { campo: 'tipo', label: 'Tipo *' },
  { campo: 'marca', label: 'Marca', exemplo: 'Ex: Springer Midea' },
  { campo: 'capacidade_btu', label: 'Capacidade (BTU/h)', tipo: 'numero', exemplo: '18000' },
  { campo: 'tensao', label: 'Tensão', exemplo: '220 V' },
  { campo: 'refrigerante', label: 'Fluido', exemplo: 'R-32' },
  { campo: 'data_instalacao', label: 'Instalado em', tipo: 'date' },
  { campo: 'modelo_interna', label: 'Modelo (interna)' },
  { campo: 'serie_interna', label: 'Nº de série (interna)' },
  { campo: 'modelo_externa', label: 'Modelo (externa)' },
  { campo: 'serie_externa', label: 'Nº de série (externa)' },
  { campo: 'intervalo_meses', label: 'Preventiva a cada (meses) *', tipo: 'numero' },
  { campo: 'primeira_preventiva', label: 'Primeira preventiva em', tipo: 'date', dica: 'Vale até a primeira ser registrada.' },
  { campo: 'garantia_ate', label: 'Garantia até', tipo: 'date' },
]

export default function FormAparelho({ residenciaId, aparelho, onClose, onSaved }: { residenciaId: string; aparelho?: Aparelho; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState(() => Object.fromEntries(CAMPOS.map(c => [c.campo, String(aparelho?.[c.campo] ?? (c.campo === 'tipo' ? 'Split' : c.campo === 'intervalo_meses' ? 6 : ''))])) as Record<Campo, string>)
  const [ativo, setAtivo] = useState(aparelho?.ativo ?? true)
  const [nota, setNota] = useState<File | null>(null)
  const [tirarNota, setTirarNota] = useState(false)
  const [idSalvo, setIdSalvo] = useState(aparelho?.id ?? null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!form.nome.trim()) { setErro('Escreva onde o aparelho fica.'); return }
    const btu = form.capacidade_btu.replace(/\D/g, ''), meses = Number(form.intervalo_meses)
    if (!Number.isInteger(meses) || meses < 1 || meses > 36) { setErro('O intervalo da preventiva vai de 1 a 36 meses.'); return }
    if (nota && nota.size > 15 * 1024 * 1024) { setErro('A nota fiscal pode ter até 15 MB.'); return }
    setErro(''); setSalvando(true)
    const sb = createClient()
    const dados: Record<string, unknown> = { residencia_id: residenciaId, ativo }
    for (const c of CAMPOS) dados[c.campo] = form[c.campo].trim() || null
    dados.capacidade_btu = btu ? Number(btu) : null
    dados.intervalo_meses = meses
    dados.tipo = form.tipo.trim() || 'Split'
    const falhar = (err: Parameters<typeof mensagemErro>[0], contexto: string) => { setErro(mensagemErro(err, contexto)); setSalvando(false) }

    // Se o aparelho salvou e só a nota falhou, tentar de novo não pode criar outro
    const { data, error } = idSalvo
      ? await sb.from('residencia_aparelhos').update(dados).eq('id', idSalvo).select('id').single()
      : await sb.from('residencia_aparelhos').insert(dados).select('id').single()
    if (error) { falhar(error, 'Não foi possível salvar'); return }
    setIdSalvo(data.id)

    if (nota || tirarNota) {
      let novo: { nota_path: string | null; nota_nome: string | null } = { nota_path: null, nota_nome: null }
      if (nota) {
        const ext = (nota.name.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? 'pdf').toLowerCase()
        const caminho = `${residenciaId}/${data.id}/${Date.now()}.${ext}`
        const up = await sb.storage.from('residencias').upload(caminho, nota, { contentType: nota.type || undefined })
        if (up.error) { falhar(up.error, 'O aparelho foi salvo, mas a nota fiscal não'); return }
        novo = { nota_path: caminho, nota_nome: nota.name }
      }
      const troca = await sb.from('residencia_aparelhos').update(novo).eq('id', data.id)
      if (troca.error) { falhar(troca.error, 'O aparelho foi salvo, mas a nota fiscal não'); return }
      if (aparelho?.nota_path) await sb.storage.from('residencias').remove([aparelho.nota_path])
    }
    onSaved()
  }

  const rotulo = 'block text-sm font-medium text-[#374151] mb-1.5'
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true" aria-label={aparelho ? 'Editar aparelho' : 'Novo aparelho'}>
      <form onSubmit={salvar} className="bg-white rounded-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between pl-5 pr-2 py-2 border-b border-[#E2E8F0]">
          <h2 className="font-semibold text-[#0F172A]">{aparelho ? 'Editar aparelho' : 'Novo aparelho'}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-[#F1F5F9]"><X size={18} className="text-[#64748B]" /></button>
        </div>
        <div className="p-5 grid sm:grid-cols-2 gap-4 overflow-y-auto">
          {CAMPOS.map(c => (
            <div key={c.campo} className={c.larga ? 'sm:col-span-2' : ''}>
              <label htmlFor={`ap-${c.campo}`} className={rotulo}>{c.label}</label>
              <input id={`ap-${c.campo}`} className="field" type={c.tipo === 'date' ? 'date' : 'text'} inputMode={c.tipo === 'numero' ? 'numeric' : undefined}
                list={c.campo === 'tipo' ? 'ap-tipos' : undefined} placeholder={c.exemplo}
                value={form[c.campo]} onChange={e => setForm(f => ({ ...f, [c.campo]: e.target.value }))} />
              {c.dica && <p className="text-xs text-[#64748B] mt-1">{c.dica}</p>}
            </div>
          ))}
          <datalist id="ap-tipos">{TIPOS_EQUIP.filter(t => t !== 'Outro').map(t => <option key={t} value={t} />)}</datalist>
          <div>
            <label htmlFor="ap-nota" className={rotulo}>Nota fiscal (PDF ou foto)</label>
            <input id="ap-nota" type="file" accept="application/pdf,image/*" className="block w-full text-sm text-[#64748B]" onChange={e => { setNota(e.target.files?.[0] ?? null); setTirarNota(false) }} />
            {aparelho?.nota_path && !nota && (
              <label className="flex items-center gap-2 text-sm text-[#64748B] mt-2">
                <input type="checkbox" checked={tirarNota} onChange={e => setTirarNota(e.target.checked)} /> Remover {aparelho.nota_nome ?? 'a nota atual'}
              </label>
            )}
          </div>
          {aparelho && (
            <label className="sm:col-span-2 flex items-center gap-3 min-h-11 text-sm text-[#0F172A]">
              <input type="checkbox" className="w-5 h-5 accent-[#4F7CFF]" checked={ativo} onChange={e => setAtivo(e.target.checked)} />
              Em uso (desmarque quando o aparelho for trocado; o histórico fica guardado)
            </label>
          )}
          {erro && <p role="alert" className="sm:col-span-2 text-sm text-red-600">{erro}</p>}
        </div>
        <div className="flex gap-3 p-5 pt-3 border-t border-[#E2E8F0]">
          <button type="button" onClick={onClose} className="btn-secondary flex-1 justify-center">Cancelar</button>
          <button type="submit" disabled={salvando} className="btn-primary flex-1 justify-center">{salvando ? 'Salvando...' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  )
}
