'use client'

// Rótulos para colar em borrifador, galão ou pote quando o produto sai da embalagem
// original. O desenho é um só (components/RotuloProduto.tsx); aqui ficam os textos.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Copy, Loader2, Pencil, Plus, Printer, Tag, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { CAMPOS_ROTULO, medidaCm, ROTULO_NOVO, type DadosRotulo, type RotuloProduto } from '@/lib/rotulos'
import FormRotulo from './FormRotulo'

export default function RotulosPage() {
  const [rotulos, setRotulos] = useState<RotuloProduto[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [form, setForm] = useState<{ id: string | null; dados: DadosRotulo } | null>(null)

  useEffect(() => { load() }, [])

  async function load() {
    setErro('')
    const { data, error } = await createClient().from('rotulos_produtos').select(CAMPOS_ROTULO).order('nome')
    if (error) {
      const semTabela = error.code === '42P01' || error.code === 'PGRST205'
      setErro(semTabela ? 'Falta rodar a migração 2026_12_31_rotulos_produtos.sql no Supabase.' : mensagemErro(error, 'Não foi possível carregar os rótulos'))
    } else setRotulos((data ?? []) as RotuloProduto[])
    setLoading(false)
  }

  async function excluir(r: RotuloProduto) {
    if (!confirm(`Excluir o rótulo "${r.nome}"? Não dá para desfazer.`)) return
    const { error } = await createClient().from('rotulos_produtos').delete().eq('id', r.id)
    if (error) { alert(mensagemErro(error, 'Não foi possível excluir')); return }
    load()
  }

  const semId = (r: RotuloProduto): DadosRotulo => {
    const dados: DadosRotulo & { id?: string } = { ...r }
    delete dados.id
    return dados
  }

  if (form) {
    return <FormRotulo id={form.id} inicial={form.dados} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />
  }

  const botao = 'w-11 h-11 flex items-center justify-center rounded-lg'
  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <Link href="/estoque" className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-[#64748B] hover:text-[#0F172A]"><ArrowLeft size={15} /> Estoques</Link>
      <div className="flex flex-wrap items-start justify-between gap-3 mt-1 mb-6">
        <div>
          <h1 className="font-syne font-bold text-xl md:text-2xl text-[#0F172A]">Rótulos de produtos</h1>
          <p className="text-sm text-[#64748B] mt-1">Para borrifadores, galões e potes com produto fora da embalagem original.</p>
        </div>
        {!erro && <button onClick={() => setForm({ id: null, dados: ROTULO_NOVO })} className="btn-primary"><Plus size={16} /> Novo rótulo</button>}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48"><Loader2 size={24} className="animate-spin text-[#4F7CFF]" /></div>
      ) : erro ? (
        <div className="card flex flex-col items-center py-10 text-center">
          <p className="text-sm font-medium text-red-600">{erro}</p>
          <button onClick={() => { setLoading(true); load() }} className="btn-primary mt-4">Tentar de novo</button>
        </div>
      ) : rotulos.length === 0 ? (
        <div className="card py-12 text-center">
          <Tag size={24} className="mx-auto text-[#94A3B8]" />
          <p className="text-sm font-medium text-[#374151] mt-3">Nenhum rótulo cadastrado</p>
          <p className="text-sm text-[#64748B] mt-1">Use Novo rótulo para fazer o primeiro.</p>
        </div>
      ) : (
        <ul className="card !p-0 divide-y divide-[#F1F5F9]">
          {rotulos.map(r => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <button onClick={() => setForm({ id: r.id, dados: semId(r) })} className="flex-1 min-w-[180px] text-left group">
                <p className="text-sm font-semibold text-[#0F172A] group-hover:text-[#4F7CFF]">{r.nome}</p>
                <p className="text-sm text-[#64748B]">{[r.descricao, medidaCm(r)].filter(Boolean).join(' · ')}</p>
              </button>
              <div className="flex items-center gap-0.5">
                <Link href={`/print/rotulo/${r.id}`} target="_blank" className="btn-secondary mr-1"><Printer size={15} /> Imprimir</Link>
                <button onClick={() => setForm({ id: r.id, dados: semId(r) })} aria-label={`Editar ${r.nome}`} title="Editar" className={`${botao} hover:bg-[#F1F5F9]`}><Pencil size={15} className="text-[#64748B]" /></button>
                <button onClick={() => setForm({ id: null, dados: { ...semId(r), nome: `${r.nome} (cópia)` } })} aria-label={`Duplicar ${r.nome}`} title="Duplicar" className={`${botao} hover:bg-[#F1F5F9]`}><Copy size={15} className="text-[#64748B]" /></button>
                <button onClick={() => excluir(r)} aria-label={`Excluir ${r.nome}`} title="Excluir" className={`${botao} hover:bg-red-50`}><Trash2 size={15} className="text-red-500" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
