'use client'

// Clientes sem contrato que receberam o controle de manutenção (link e QR).
// A lista começa por quem está atrasado ou perto de vencer, para a MARV chamar antes.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, House, Loader2, Pencil, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { formatarData, hojeLocal } from '@/lib/datas'
import { linkWhats, numeroWhats, PESO_NIVEL, situacao, type Aparelho, type Residencia, type Servico } from '@/lib/residencias'
import Selo from '@/components/residencias/Selo'
import FormResidencia from '@/components/residencias/FormResidencia'

export default function ResidenciasPage() {
  const router = useRouter()
  const [casas, setCasas] = useState<Residencia[]>([])
  const [aparelhos, setAparelhos] = useState<Aparelho[]>([])
  const [servicos, setServicos] = useState<Servico[]>([])
  const [whatsapp, setWhatsapp] = useState('')
  const [editandoWhats, setEditandoWhats] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [nova, setNova] = useState(false)

  useEffect(() => { load() }, [])

  async function load() {
    setErro('')
    const sb = createClient()
    const [c, a, s, w] = await Promise.all([
      sb.from('residencias').select('*').order('nome'),
      sb.from('residencia_aparelhos').select('*').eq('ativo', true),
      sb.from('residencia_servicos').select('id,aparelho_id,data,tipo,empresa,descricao,registrado_por').order('data', { ascending: false }),
      sb.from('residencias_config').select('whatsapp').maybeSingle(),
    ])
    const error = c.error ?? a.error ?? s.error ?? w.error
    if (error) {
      const semTabela = error.code === '42P01' || error.code === 'PGRST205'
      setErro(semTabela ? 'Falta rodar a migração 2026_12_31_residencias.sql no Supabase.' : mensagemErro(error, 'Não foi possível carregar as residências'))
    } else {
      setCasas((c.data ?? []) as Residencia[]); setAparelhos((a.data ?? []) as Aparelho[]); setServicos((s.data ?? []) as Servico[])
      setWhatsapp(w.data?.whatsapp ?? '')
    }
    setLoading(false)
  }

  async function salvarWhats(e: React.FormEvent) {
    e.preventDefault()
    const v = (editandoWhats ?? '').trim()
    if (v && ![12, 13].includes(numeroWhats(v).length)) { alert('Escreva o número com DDD, como (21) 90000-0000.'); return }
    const { error } = await createClient().from('residencias_config').upsert({ id: true, whatsapp: v || null })
    if (error) { alert(mensagemErro(error, 'Não foi possível salvar')); return }
    setWhatsapp(v); setEditandoWhats(null)
  }

  const linhas = useMemo(() => {
    const hoje = hojeLocal()
    return casas.map(casa => {
      const meus = aparelhos.filter(a => a.residencia_id === casa.id).map(a => ({ a, s: situacao(a, servicos, hoje) }))
        .sort((x, y) => PESO_NIVEL[x.s.nivel] - PESO_NIVEL[y.s.nivel] || (x.s.proxima ?? '').localeCompare(y.s.proxima ?? ''))
      const vencendo = meus.filter(x => x.s.nivel === 'atrasada' || x.s.nivel === 'perto')
      return { casa, meus, vencendo, pior: meus[0]?.s ?? null }
    }).sort((x, y) => Number(y.casa.ativo) - Number(x.casa.ativo) || (x.pior ? PESO_NIVEL[x.pior.nivel] : 9) - (y.pior ? PESO_NIVEL[y.pior.nivel] : 9))
  }, [casas, aparelhos, servicos])

  const lembrete = (casa: Residencia, itens: { a: Aparelho; s: ReturnType<typeof situacao> }[]) =>
    `Olá${casa.cliente_nome ? `, ${casa.cliente_nome.split(' ')[0]}` : ''}! Aqui é da MARV. Chegou a época da manutenção preventiva do seu ar-condicionado:\n\n`
    + itens.map(x => `- ${x.a.nome}: ${formatarData(x.s.proxima)}`).join('\n')
    + `\n\nQuer que a gente agende? Seu controle: ${window.location.origin}/pub/casa/${casa.token}`

  return (
    <div className="p-4 md:p-8 max-w-4xl mx-auto">
      <Link href="/manutencoes" className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-[#64748B] hover:text-[#0F172A]"><ArrowLeft size={15} /> Manutenções</Link>
      <div className="flex flex-wrap items-start justify-between gap-3 mt-1 mb-6">
        <div>
          <h1 className="font-syne font-bold text-xl md:text-2xl text-[#0F172A]">Residências</h1>
          <p className="text-sm text-[#64748B] mt-1">Controle de manutenção para clientes sem contrato, com link e QR.</p>
        </div>
        {!erro && !loading && <button onClick={() => setNova(true)} className="btn-primary"><Plus size={16} /> Nova residência</button>}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48"><Loader2 size={24} className="animate-spin text-[#4F7CFF]" /></div>
      ) : erro ? (
        <div className="card flex flex-col items-center py-10 text-center">
          <p className="text-sm font-medium text-red-600">{erro}</p>
          <button onClick={() => { setLoading(true); load() }} className="btn-primary mt-4">Tentar de novo</button>
        </div>
      ) : (
        <>
          <div className="card mb-4">
            {editandoWhats === null ? (
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-[#374151]">
                  {whatsapp ? <>Os clientes chamam a MARV pelo WhatsApp <strong>{whatsapp}</strong>.</> : 'Falta o WhatsApp da MARV. Sem ele, o cliente precisa escolher o contato na hora de enviar.'}
                </p>
                <button onClick={() => setEditandoWhats(whatsapp)} className="btn-secondary shrink-0"><Pencil size={14} /> {whatsapp ? 'Editar' : 'Informar'}</button>
              </div>
            ) : (
              <form onSubmit={salvarWhats} className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[200px]">
                  <label htmlFor="cfg-whats" className="block text-sm font-medium text-[#374151] mb-1.5">WhatsApp da MARV</label>
                  <input id="cfg-whats" autoFocus className="field" inputMode="tel" placeholder="(21) 90000-0000" value={editandoWhats} onChange={e => setEditandoWhats(e.target.value)} />
                </div>
                <button type="button" onClick={() => setEditandoWhats(null)} className="btn-secondary">Cancelar</button>
                <button type="submit" className="btn-primary">Salvar</button>
              </form>
            )}
          </div>

          {linhas.length === 0 ? (
            <div className="card py-12 text-center">
              <House size={24} className="mx-auto text-[#94A3B8]" />
              <p className="text-sm font-medium text-[#374151] mt-3">Nenhuma residência cadastrada</p>
              <p className="text-sm text-[#64748B] mt-1">Cadastre a casa, depois os aparelhos dela.</p>
            </div>
          ) : (
            <ul className="card !p-0 divide-y divide-[#F1F5F9]">
              {linhas.map(({ casa, meus, vencendo, pior }) => (
                <li key={casa.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${casa.ativo ? '' : 'opacity-60'}`}>
                  <Link href={`/manutencoes/residencias/${casa.id}`} className="flex-1 min-w-[200px] group">
                    <p className="text-sm font-semibold text-[#0F172A] group-hover:text-[#4F7CFF]">{casa.nome}{!casa.ativo && ' (desativada)'}</p>
                    <p className="text-sm text-[#64748B] mb-1.5">{[casa.cliente_nome, `${meus.length} ${meus.length === 1 ? 'aparelho' : 'aparelhos'}`].filter(Boolean).join(' · ')}</p>
                    {pior && <Selo s={pior} />}
                  </Link>
                  {casa.ativo && vencendo.length > 0 && numeroWhats(casa.cliente_telefone).length >= 12 && (
                    <a href={linkWhats(casa.cliente_telefone, lembrete(casa, vencendo))} target="_blank" rel="noopener noreferrer" className="btn-secondary">Lembrar no WhatsApp</a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {nova && <FormResidencia onClose={() => setNova(false)} onSaved={id => router.push(`/manutencoes/residencias/${id}`)} />}
    </div>
  )
}
