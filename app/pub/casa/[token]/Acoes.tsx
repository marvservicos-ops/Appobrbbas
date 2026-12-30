'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarCheck, CalendarPlus, Copy, Droplets, FileText, MessageCircle, PackageCheck, Pencil, Plus, TriangleAlert, Wrench, X } from 'lucide-react'
import { formatarData } from '@/lib/datas'
import { linkWhats, nomeServico, textoPedido, type Aparelho, type DadosServico, type Servico } from '@/lib/residencias'
import FormServico from '@/components/residencias/FormServico'

const BOTAO = 'w-full inline-flex items-center justify-center gap-2 min-h-12 px-4 rounded-lg text-sm font-semibold'
const PRIMARIO = `${BOTAO} bg-[#0A1A2F] text-white hover:bg-[#11243E]`
const CLARO = `${BOTAO} bg-white border border-[#D5DAE0] text-[#0A1A2F] hover:bg-[#F3F4F6]`

async function enviar(url: string, corpo: unknown): Promise<{ erro?: string; url?: string }> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
  const r = await res.json().catch(() => ({}))
  return res.ok ? r : { erro: r.error ?? 'Não foi possível concluir. Tente de novo.' }
}

// Monta o texto do pedido com os dados dos aparelhos e manda para a MARV ou copia para outra empresa
function Pedido({ pedido, aparelhos, servicos, inicial, whatsapp, onClose }: {
  pedido: 'preventiva' | 'corretiva'; aparelhos: Aparelho[]; servicos: Servico[]; inicial: string[]; whatsapp: string; onClose: () => void
}) {
  const [ids, setIds] = useState(inicial)
  const [defeito, setDefeito] = useState('')
  const [comUltimo, setComUltimo] = useState(false) // o cliente decide se conta quem atendeu antes
  const [copiado, setCopiado] = useState(false)
  const escolhidos = aparelhos.filter(a => ids.includes(a.id))
  const texto = textoPedido({ pedido, aparelhos: escolhidos, servicos, defeito, comUltimo })
  const falta = !escolhidos.length ? 'Marque pelo menos um aparelho.' : pedido === 'corretiva' && !defeito.trim() ? 'Conte o que está acontecendo.' : ''

  async function copiar() {
    try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 2500) }
    catch { prompt('Copie o texto:', texto) }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4" role="dialog" aria-modal="true" aria-label="Pedir manutenção">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[92dvh] flex flex-col">
        <div className="flex items-center justify-between pl-5 pr-2 py-2 border-b border-[#D5DAE0]">
          <h2 className="font-semibold text-[#0A1A2F]">{pedido === 'preventiva' ? 'Pedir manutenção preventiva' : 'Informar defeito'}</h2>
          <button onClick={onClose} aria-label="Fechar" className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-[#F3F4F6]"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          {aparelhos.length > 1 && (
            <fieldset>
              <legend className="text-sm font-medium mb-1">Quais aparelhos?</legend>
              {aparelhos.map(a => (
                <label key={a.id} className="flex items-center gap-3 min-h-11 text-sm">
                  <input type="checkbox" className="w-5 h-5 accent-[#2C5A8A]" checked={ids.includes(a.id)} onChange={e => setIds(v => e.target.checked ? [...v, a.id] : v.filter(x => x !== a.id))} />
                  {a.nome}
                </label>
              ))}
            </fieldset>
          )}
          {pedido === 'corretiva' && (
            <div>
              <label htmlFor="pd-defeito" className="block text-sm font-medium mb-1.5">O que está acontecendo?</label>
              <textarea id="pd-defeito" rows={3} maxLength={500} className="field" placeholder="Ex: não gela, faz barulho, pinga água" value={defeito} onChange={e => setDefeito(e.target.value)} />
            </div>
          )}
          {servicos.some(s => ids.includes(s.aparelho_id)) && (
            <label className="flex items-center gap-3 min-h-11 text-sm">
              <input type="checkbox" className="w-5 h-5 accent-[#2C5A8A]" checked={comUltimo} onChange={e => setComUltimo(e.target.checked)} />
              Mencionar o último serviço e quem fez
            </label>
          )}
          {falta ? <p className="text-sm text-[#5A6573]">{falta}</p> : (
            <div>
              <p className="text-sm font-medium mb-1.5">Mensagem</p>
              <p className="text-sm whitespace-pre-line break-words bg-[#F3F4F6] rounded-lg p-3">{texto}</p>
            </div>
          )}
        </div>
        <div className="p-5 pt-3 border-t border-[#D5DAE0] space-y-2">
          <a href={falta ? undefined : linkWhats(whatsapp, texto)} aria-disabled={!!falta} target="_blank" rel="noopener noreferrer" className={`${PRIMARIO} ${falta ? 'opacity-50 pointer-events-none' : ''}`}>
            <MessageCircle size={17} /> {whatsapp ? 'Chamar a MARV no WhatsApp' : 'Enviar pelo WhatsApp'}
          </a>
          <button onClick={copiar} disabled={!!falta} className={`${CLARO} disabled:opacity-50`}><Copy size={16} /> {copiado ? 'Texto copiado' : 'Copiar texto para outra empresa'}</button>
        </div>
      </div>
    </div>
  )
}

export function BotoesPedido({ aparelhos, servicos, inicial, whatsapp, agenda }: { aparelhos: Aparelho[]; servicos: Servico[]; inicial: string[]; whatsapp: string; agenda?: string }) {
  const [pedido, setPedido] = useState<'preventiva' | 'corretiva' | null>(null)
  const cartao = 'flex flex-col justify-between gap-5 rounded-2xl p-4 min-h-[124px] text-left transition-colors'
  return (
    <section aria-label="Pedir atendimento" className="grid grid-cols-2 gap-3">
      <button onClick={() => setPedido('preventiva')} className={`${cartao} bg-[#2C5A8A] hover:bg-[#244C75] text-white`}>
        <CalendarCheck size={26} aria-hidden="true" />
        <span><span className="block font-bold text-[17px] leading-tight">Pedir preventiva</span><span className="block text-[13px] text-[#DCE8F4] mt-1">Limpeza e revisão</span></span>
      </button>
      <button onClick={() => setPedido('corretiva')} className={`${cartao} bg-white hover:bg-[#F8FAFC] text-[#0A1A2F]`}>
        <TriangleAlert size={26} color="#C92A2A" aria-hidden="true" />
        <span><span className="block font-bold text-[17px] leading-tight">Informar defeito</span><span className="block text-[13px] text-[#5A6573] mt-1">Não gela, pinga, faz barulho</span></span>
      </button>
      {agenda && <a href={agenda} className="col-span-2 flex items-center justify-center gap-2 min-h-12 rounded-2xl bg-white hover:bg-[#F8FAFC] text-sm font-semibold text-[#2C5A8A]"><CalendarPlus size={18} /> Pôr a próxima preventiva na agenda</a>}
      {pedido && <Pedido pedido={pedido} aparelhos={aparelhos} servicos={servicos} inicial={pedido === 'corretiva' && inicial.length > 1 ? [] : inicial} whatsapp={whatsapp} onClose={() => setPedido(null)} />}
    </section>
  )
}

const salvarServico = (token: string, corpo: Record<string, unknown>) => enviar(`/pub/casa/${token}/servicos`, corpo)

export function JaLimpei({ token, aparelhos, marcados }: { token: string; aparelhos: Aparelho[]; marcados: string[] }) {
  const router = useRouter()
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <button onClick={() => setAberto(true)} className="mt-5 w-full inline-flex items-center justify-center gap-2 min-h-11 rounded-xl bg-[#EAF1F8] hover:bg-[#DCE8F4] text-sm font-semibold text-[#23496F]"><Droplets size={17} /> Já limpei</button>
      {aberto && (
        <FormServico aparelhos={aparelhos} marcados={marcados} tipoPadrao="filtros" empresaPadrao="Morador" pedeSenha onClose={() => setAberto(false)}
          onSalvar={async (dados, ids, senha) => {
            const r = await salvarServico(token, { acao: 'criar', aparelhos: ids, ...dados, senha })
            if (r.erro) return r.erro
            setAberto(false); router.refresh()
          }} />
      )}
    </>
  )
}

const ICONE = { preventiva: CalendarCheck, corretiva: Wrench, filtros: Droplets, instalacao: PackageCheck }

export function Historico({ token, aparelhos, servicos, marcados, temSenha, mostrarAparelho }: {
  token: string; aparelhos: Aparelho[]; servicos: Servico[]; marcados: string[]; temSenha: boolean; mostrarAparelho: boolean
}) {
  const router = useRouter()
  const [form, setForm] = useState<{ editando?: Servico } | null>(null)
  const [todos, setTodos] = useState(false)
  const visiveis = todos ? servicos : servicos.slice(0, 6)

  async function concluir(corpo: Record<string, unknown>) {
    const r = await salvarServico(token, corpo)
    if (r.erro) return r.erro
    setForm(null); router.refresh()
  }

  return (
    <section className="bg-white rounded-2xl p-5">
      <div className="flex items-center justify-between gap-2 min-h-11 -mt-2">
        <h2 className="text-lg font-bold text-[#0A1A2F]">Histórico</h2>
        {temSenha && <button onClick={() => setForm({})} className="inline-flex items-center gap-1.5 min-h-11 px-2 -mr-2 text-sm font-semibold text-[#2C5A8A]"><Plus size={16} /> Registrar serviço</button>}
      </div>
      {servicos.length === 0 && <p className="text-sm text-[#5A6573]">Nenhum serviço registrado ainda.</p>}
      <ol className="mt-2">
        {visiveis.map((s, i) => {
          const Icone = ICONE[s.tipo]
          return (
            <li key={s.id} className="relative flex gap-3 pb-5 last:pb-0">
              {i < visiveis.length - 1 && <span aria-hidden="true" className="absolute left-[19px] top-11 bottom-1 w-0.5 bg-[#E4E8ED]" />}
              <span aria-hidden="true" className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${s.tipo === 'preventiva' ? 'bg-[#0A1A2F] text-white' : 'bg-[#EAF1F8] text-[#2C5A8A]'}`}><Icone size={18} /></span>
              <div className="flex-1 min-w-0 pt-0.5">
                <p className="font-semibold text-[#0A1A2F] text-[15px]">{nomeServico(s.tipo)}</p>
                <p className="text-sm text-[#5A6573]">{[formatarData(s.data), s.empresa, mostrarAparelho && aparelhos.find(a => a.id === s.aparelho_id)?.nome].filter(Boolean).join(' · ')}</p>
                {s.descricao && <p className="text-sm mt-1.5 whitespace-pre-line break-words">{s.descricao}</p>}
              </div>
              {temSenha && s.registrado_por === 'cliente' && (
                <button onClick={() => setForm({ editando: s })} aria-label="Editar serviço" className="w-11 h-11 -mr-2 flex items-center justify-center rounded-lg hover:bg-[#F3F4F6]"><Pencil size={15} className="text-[#5A6573]" /></button>
              )}
            </li>
          )
        })}
      </ol>
      {servicos.length > visiveis.length && <button onClick={() => setTodos(true)} className="mt-4 w-full min-h-11 rounded-xl bg-[#F3F4F6] text-sm font-semibold text-[#2C5A8A]">Ver todos ({servicos.length})</button>}
      {form && (
        <FormServico aparelhos={aparelhos} marcados={form.editando ? [form.editando.aparelho_id] : marcados} editando={form.editando} pedeSenha
          onSalvar={(dados: DadosServico, ids, senha) => concluir(form.editando ? { acao: 'editar', id: form.editando.id, ...dados, senha } : { acao: 'criar', aparelhos: ids, ...dados, senha })}
          onExcluir={senha => concluir({ acao: 'excluir', id: form.editando!.id, senha })}
          onClose={() => setForm(null)} />
      )}
    </section>
  )
}

export function VerNota({ token, aparelhoId }: { token: string; aparelhoId: string }) {
  const [aberto, setAberto] = useState(false)
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function abrir(e: React.FormEvent) {
    e.preventDefault()
    setErro(''); setOcupado(true)
    const r: { erro?: string; url?: string } = await enviar(`/pub/casa/${token}/nota`, { aparelho: aparelhoId, senha }).catch(() => ({ erro: 'Sem conexão. Tente de novo.' }))
    setOcupado(false)
    if (r.erro || !r.url) { setErro(r.erro ?? 'Não foi possível abrir a nota.'); return }
    window.location.href = r.url
  }

  if (!aberto) return <button onClick={() => setAberto(true)} className="inline-flex items-center gap-2 min-h-11 text-sm font-semibold text-[#2C5A8A]"><FileText size={16} /> Ver nota fiscal</button>
  return (
    <form onSubmit={abrir} className="mt-2">
      <label htmlFor="nf-senha" className="block text-sm font-medium mb-1.5">Senha da casa (6 números)</label>
      <div className="flex gap-2">
        <input id="nf-senha" autoFocus className="field tracking-[0.3em]" inputMode="numeric" autoComplete="off" maxLength={6} value={senha} onChange={e => setSenha(e.target.value.replace(/\D/g, ''))} />
        <button disabled={ocupado || senha.length !== 6} className="min-h-11 px-5 rounded-lg bg-[#0A1A2F] text-white text-sm font-semibold disabled:opacity-50">{ocupado ? 'Abrindo...' : 'Abrir'}</button>
      </div>
      {erro && <p role="alert" className="text-sm text-red-600 mt-2">{erro}</p>}
    </form>
  )
}
