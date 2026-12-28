'use client'

// Só admin: planta, equipamentos, limites, técnicos e link.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import { parseNumeroBR } from '@/lib/numero'
import { CAMPOS_CHILLER, GRUPOS, lerArquivoPlanta, type ArquivoPlanta, type Campo, type Equip, type Grupo, type Planta } from '@/lib/operacao/regras'

const BUCKET = 'operacao'
const erroDe = (e: unknown, ctx: string) => e instanceof Error && !('code' in e) && !('statusCode' in e) ? e.message : mensagemErro(e as Error, ctx)
/** As colunas da simulação só existem depois da migração 2026_12_27; sem ela, o resto continua funcionando. */
const temSimulacao = (p: object) => 'tarifa' in p
const paraBanco = <T extends { consumo?: number | null }>(e: T, sim: boolean) => { const { consumo, ...resto } = e; return sim ? { ...resto, consumo } : resto }
async function guardarDesenho(plantaId: string, html: string) {
  const path = `${plantaId}/${crypto.randomUUID()}.html`
  const { error } = await createClient().storage.from(BUCKET).upload(path, new Blob([html], { type: 'text/html' }), { contentType: 'text/html' })
  if (error) throw error
  return path
}

function BotaoArquivo({ rotulo, className, onArquivo }: { rotulo: string; className: string; onArquivo: (a: ArquivoPlanta) => Promise<void> }) {
  const ref = useRef<HTMLInputElement>(null), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  return (
    <div>
      <input ref={ref} type="file" accept=".json,application/json" className="hidden" aria-label={rotulo} onChange={async e => {
        const f = e.target.files?.[0]; e.target.value = ''
        if (!f) return
        setErro(''); setOcupado(true)
        try { await onArquivo(lerArquivoPlanta(await f.text())) } catch (x) { setErro(erroDe(x, 'Não foi possível importar')) }
        setOcupado(false)
      }} />
      <button className={className} disabled={ocupado} onClick={() => ref.current?.click()}>{ocupado ? 'Enviando…' : rotulo}</button>
      {erro && <p role="alert" className="text-sm text-[#B91C1C] mt-2">{erro}</p>}
    </div>
  )
}

export function ImportarPlanta({ contratoId, onPronto }: { contratoId: string; onPronto: (id: string) => Promise<void> }) {
  const [nome, setNome] = useState(''), [erro, setErro] = useState('')
  async function criar(a: Omit<ArquivoPlanta, 'nome'> & { nome: string }) {
    const sb = createClient()
    const { data, error } = await sb.from('operacao_plantas').insert({ contrato_id: contratoId, nome: a.nome }).select('*').single()
    if (error) throw error
    try {
      if (a.equipamentos.length) { const r = await sb.from('operacao_equipamentos').insert(a.equipamentos.map((e, i) => ({ ...paraBanco(e, temSimulacao(data)), planta_id: data.id, ordem: i }))); if (r.error) throw r.error }
      if (a.desenho) { const p = await guardarDesenho(data.id, a.desenho), r = await sb.from('operacao_plantas').update({ desenho_path: p }).eq('id', data.id); if (r.error) throw r.error }
    } catch (e) { await sb.from('operacao_plantas').delete().eq('id', data.id); throw e }
    await onPronto(data.id)
  }
  return (
    <div className="space-y-5">
      <div><BotaoArquivo rotulo="Escolher arquivo da planta" className="btn-primary" onArquivo={criar} />
        <p className="text-sm text-[#64748B] mt-2">O arquivo termina em .operacao.json e já traz os equipamentos e o 3D.</p></div>
      <form onSubmit={async e => { e.preventDefault(); if (!nome.trim()) { setErro('Informe o nome da planta.'); return } setErro(''); try { await criar({ nome: nome.trim(), equipamentos: [], desenho: null }) } catch (x) { setErro(erroDe(x, 'Não foi possível criar')) } }}>
        <label htmlFor="pl-nome" className="block text-sm font-medium text-[#334155] mb-1">Ou comece sem arquivo</label>
        <div className="flex gap-2"><input id="pl-nome" className="field" placeholder="Nome da planta" value={nome} onChange={e => setNome(e.target.value)} /><button className="btn-secondary shrink-0">Criar</button></div>
        {erro && <p role="alert" className="text-sm text-[#B91C1C] mt-2">{erro}</p>}
      </form>
    </div>
  )
}

const Rotulo = ({ t, children, className = '' }: { t: string; children: React.ReactNode; className?: string }) => <label className={`block ${className}`}><span className="block text-sm font-medium text-[#334155] mb-1">{t}</span>{children}</label>
const numTexto = (n: number | null | undefined) => n == null ? '' : String(n).replace('.', ',')

function EditarEquip({ planta, equip, equips, onFechar, onSalvo }: { planta: Planta; equip: Equip | null; equips: Equip[]; onFechar: () => void; onSalvo: () => Promise<void> }) {
  const [f, setF] = useState(() => ({
    nome: equip?.nome ?? '', grupo: (equip?.grupo ?? 'chiller') as Grupo, marca: equip?.marca ?? '', modelo: equip?.modelo ?? '', serie: equip?.serie ?? '', capacidade: equip?.capacidade ?? '',
    atende: equip?.atende ?? '', dados: equip?.dados ?? '', vazao: numTexto(equip?.vazao), consumo: numTexto(equip?.consumo), ajuste: numTexto(equip?.campos.find(c => c.id === 'saida')?.ajuste), liga: equip?.liga ?? [], par: equip?.par ?? '', ativo: equip?.ativo ?? true,
  }))
  const [campos, setCampos] = useState(() => (equip?.campos ?? CAMPOS_CHILLER).map(c => ({ id: c.id, nome: c.nome, un: c.un, min: numTexto(c.min), max: numTexto(c.max) })))
  const [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false)
  const bomba = f.grupo === 'primaria' || f.grupo === 'secundaria', outros = equips.filter(e => e.id !== equip?.id && e.ativo)
  const pares = outros.filter(e => e.grupo === f.grupo)
  const texto = (k: 'nome' | 'marca' | 'modelo' | 'serie' | 'capacidade' | 'atende', t: string) => <Rotulo t={t}><input className="field" value={f[k]} onChange={e => setF(a => ({ ...a, [k]: e.target.value }))} /></Rotulo>

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault(); setErro('')
    if (!f.nome.trim()) { setErro('Informe o nome.'); return }
    const vazao = f.vazao.trim() ? parseNumeroBR(f.vazao) : null
    if (vazao != null && !(vazao > 0)) { setErro('Confira a vazão.'); return }
    const consumo = f.consumo.trim() ? parseNumeroBR(f.consumo) : null
    if (consumo != null && !(consumo > 0)) { setErro('Confira o consumo.'); return }
    const ajuste = f.grupo === 'chiller' && f.ajuste.trim() ? parseNumeroBR(f.ajuste) : null
    if (ajuste != null && !(ajuste >= -10 && ajuste <= 30)) { setErro('Confira a temperatura de ajuste da água.'); return }
    if (ajuste != null && !campos.some(c => c.id === 'saida')) { setErro('Para usar a temperatura de ajuste, o técnico precisa ler a saída de água.'); return }
    const cs: Campo[] = []
    for (const c of campos) {
      if (!c.nome.trim()) { setErro('Dê um nome para cada leitura, ou remova a que não usa.'); return }
      const min = c.min.trim() ? parseNumeroBR(c.min) : null, max = c.max.trim() ? parseNumeroBR(c.max) : null
      if (Number.isNaN(min) || Number.isNaN(max) || (min != null && max != null && min > max)) { setErro(`Confira os limites de ${c.nome}.`); return }
      cs.push({ id: c.id, nome: c.nome.trim(), un: c.un.trim(), min, max, ...(c.id === 'saida' && ajuste != null ? { ajuste } : {}) })
    }
    const n = (s: string) => s.trim() || null
    const dados = { nome: f.nome.trim(), grupo: f.grupo, marca: n(f.marca), modelo: n(f.modelo), serie: n(f.serie), capacidade: n(f.capacidade), atende: n(f.atende), dados: n(f.dados), vazao: f.grupo === 'chiller' ? vazao : null, liga: bomba ? f.liga : [], par: bomba && f.par ? f.par : null, campos: cs, ativo: f.ativo, ...(temSimulacao(planta) ? { consumo } : {}) }
    const sb = createClient(); setSalvando(true)
    const chave = equip?.chave ?? 'e' + crypto.randomUUID().replace(/-/g, '').slice(0, 10)
    const { error } = equip ? await sb.from('operacao_equipamentos').update(dados).eq('id', equip.id)
      : await sb.from('operacao_equipamentos').insert({ ...dados, planta_id: planta.id, chave, ordem: Math.max(-1, ...equips.map(e => e.ordem)) + 1 })
    // O revezamento vale para os dois lados
    let e2 = error
    if (!e2 && (equip?.par ?? null) !== dados.par) {
      if (equip?.par) e2 = (await sb.from('operacao_equipamentos').update({ par: null }).eq('planta_id', planta.id).eq('chave', equip.par)).error
      if (!e2 && dados.par) e2 = (await sb.from('operacao_equipamentos').update({ par: chave }).eq('planta_id', planta.id).eq('chave', dados.par)).error
    }
    setSalvando(false)
    if (e2) { setErro(mensagemErro(e2, 'Não foi possível salvar')); return }
    await onSalvo()
  }
  return (
    <form onSubmit={salvar} className="card space-y-4">
      <h3 className="font-syne font-semibold text-lg text-[#0F172A]">{equip ? equip.nome : 'Novo equipamento'}</h3>
      <div className="grid sm:grid-cols-2 gap-4">
        {texto('nome', 'Nome')}
        <Rotulo t="Tipo"><select className="field" value={f.grupo} onChange={e => { const g = e.target.value as Grupo; setF(a => ({ ...a, grupo: g, par: '' })); if (!equip) setCampos(g === 'chiller' ? CAMPOS_CHILLER.map(c => ({ ...c, min: '', max: '' })) : []) }}>{GRUPOS.map(g => <option key={g.id} value={g.id}>{g.nome}</option>)}</select></Rotulo>
        {texto('marca', 'Marca')}{texto('modelo', 'Modelo')}{texto('serie', 'Número de série')}{texto('capacidade', 'Capacidade ou potência')}{texto('atende', 'Área que atende')}
        {f.grupo === 'chiller' && <Rotulo t="Vazão de água de projeto (m³/h)"><input className="field" inputMode="decimal" value={f.vazao} onChange={e => setF(a => ({ ...a, vazao: e.target.value }))} /></Rotulo>}
        {f.grupo === 'chiller' && <Rotulo t="Água ajustada para sair a (°C)"><input className="field" inputMode="decimal" value={f.ajuste} onChange={e => setF(a => ({ ...a, ajuste: e.target.value }))} /></Rotulo>}
        {temSimulacao(planta) && <Rotulo t="Consumo a plena carga (kW)"><input className="field" inputMode="decimal" value={f.consumo} onChange={e => setF(a => ({ ...a, consumo: e.target.value }))} /></Rotulo>}
        {bomba && <Rotulo t="Reveza com"><select className="field" value={f.par} onChange={e => setF(a => ({ ...a, par: e.target.value }))}><option value="">Nenhuma</option>{pares.map(p => <option key={p.chave} value={p.chave}>{p.nome}</option>)}</select></Rotulo>}
      </div>
      {bomba && <fieldset><legend className="text-sm font-medium text-[#334155] mb-1">Chillers que atende</legend><div className="flex flex-wrap gap-x-5">{outros.filter(e => e.grupo === 'chiller').map(c => (
        <label key={c.chave} className="flex items-center gap-2 min-h-11 text-sm"><input type="checkbox" className="w-4 h-4" checked={f.liga.includes(c.chave)} onChange={e => setF(a => ({ ...a, liga: e.target.checked ? [...a.liga, c.chave] : a.liga.filter(x => x !== c.chave) }))} />{c.nome}</label>))}</div></fieldset>}
      <Rotulo t="Dados de placa e observações"><textarea className="field" rows={3} value={f.dados} onChange={e => setF(a => ({ ...a, dados: e.target.value }))} /></Rotulo>
      <fieldset>
        <legend className="text-sm font-medium text-[#334155]">O que o técnico lê neste equipamento</legend>
        <p className="text-sm text-[#64748B] mb-2">Com mínimo e máximo preenchidos, a leitura fora da faixa vira aviso.</p>
        <div className="space-y-3">{campos.map((c, i) => {
          const m = (k: 'nome' | 'un' | 'min' | 'max', v: string) => setCampos(l => l.map((x, j) => j === i ? { ...x, [k]: v } : x))
          return <div key={c.id} className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end">
            <Rotulo t="Leitura" className="col-span-4 sm:col-span-5"><input className="field" value={c.nome} onChange={e => m('nome', e.target.value)} /></Rotulo>
            <Rotulo t="Unidade" className="col-span-2"><input className="field" value={c.un} onChange={e => m('un', e.target.value)} /></Rotulo>
            <Rotulo t="Mínimo" className="col-span-2 sm:col-span-2"><input className="field" inputMode="decimal" value={c.min} onChange={e => m('min', e.target.value)} /></Rotulo>
            <Rotulo t="Máximo" className="col-span-2 sm:col-span-2"><input className="field" inputMode="decimal" value={c.max} onChange={e => m('max', e.target.value)} /></Rotulo>
            <button type="button" className="col-span-2 sm:col-span-1 min-h-11 text-sm text-[#B91C1C]" onClick={() => setCampos(l => l.filter((_, j) => j !== i))}>Tirar</button></div>
        })}</div>
        <button type="button" className="min-h-11 text-sm font-medium text-[#2F55D4]" onClick={() => setCampos(l => [...l, { id: 'c' + crypto.randomUUID().slice(0, 8), nome: '', un: '', min: '', max: '' }])}>Adicionar leitura</button>
      </fieldset>
      {equip && <label className="flex items-center gap-2 min-h-11 text-sm"><input type="checkbox" className="w-4 h-4" checked={f.ativo} onChange={e => setF(a => ({ ...a, ativo: e.target.checked }))} />Em uso na planta (desmarque para tirar das leituras sem perder o histórico)</label>}
      {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
      <div className="flex gap-2"><button className="btn-primary" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button><button type="button" className="btn-secondary" onClick={onFechar}>Cancelar</button></div>
    </form>
  )
}

interface Tecnico { id: string; nome: string; ativo: boolean }
function Tecnicos({ planta }: { planta: Planta }) {
  const [d, setD] = useState<{ token: string | null; tecnicos: Tecnico[] } | null>(null)
  const [erro, setErro] = useState(''), [nome, setNome] = useState(''), [editando, setEditando] = useState<Tecnico | null>(null), [ocupado, setOcupado] = useState(false)
  const [pin, setPin] = useState<{ nome: string; pin: string } | null>(null), [copiado, setCopiado] = useState(false)
  const carregar = useCallback(async () => {
    try {
      const r = await fetch(`/api/manutencao/operacao?planta=${planta.id}`, { cache: 'no-store' }), j = await r.json()
      if (!r.ok) setErro(j.error); else setD(j)
    } catch { setErro('Sem conexão. Verifique a internet.') }
  }, [planta.id])
  useEffect(() => { carregar() }, [carregar])
  async function agir(corpo: object): Promise<any | null> {
    setErro(''); setOcupado(true)
    try {
      const r = await fetch('/api/manutencao/operacao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ planta: planta.id, ...corpo }) }), j = await r.json()
      if (!r.ok) { setErro(j.error); return null }
      await carregar(); return j
    } catch { setErro('Sem conexão. Verifique a internet.'); return null } finally { setOcupado(false) }
  }
  const link = d?.token ? `${location.origin}/operacao/${d.token}` : ''
  return (
    <section className="card space-y-4">
      <div><h3 className="font-syne font-semibold text-lg text-[#0F172A]">Técnicos</h3>
        <p className="text-sm text-[#475569] max-w-prose">O link é um só para a planta. No telefone da operação, entre uma vez com o PIN de qualquer técnico e deixe aberto: em cada leitura, a pessoa toca no próprio nome. Pelo link só se vê a operação desta planta.</p></div>
      {link ? (
        <div><Rotulo t="Link da operação"><input readOnly className="field" value={link} onFocus={e => e.target.select()} /></Rotulo>
          <div className="flex flex-wrap gap-2 mt-2">
            <button className="btn-secondary" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2500) } catch { setErro('Não consegui copiar. Toque no link e copie à mão.') } }}>{copiado ? 'Copiado' : 'Copiar link'}</button>
            <button className="min-h-11 px-3 text-sm text-[#B91C1C]" disabled={ocupado} onClick={() => { if (confirm('Trocar o link? O atual para de funcionar em todos os telefones.')) agir({ acao: 'link' }) }}>Trocar link</button></div></div>
      ) : d && <button className="btn-primary" disabled={ocupado} onClick={() => agir({ acao: 'link' })}>Criar link da operação</button>}
      {pin && <div role="status" className="bg-[#EEF2FF] rounded-lg p-4"><p className="text-sm text-[#334155]">PIN de {pin.nome}. Anote e passe para a pessoa: ele não aparece de novo.</p>
        <p className="text-3xl font-semibold tracking-[0.2em] tabular-nums text-[#0F172A] my-1">{pin.pin}</p><button className="min-h-11 text-sm font-medium text-[#2F55D4]" onClick={() => setPin(null)}>Já anotei</button></div>}
      {d && d.tecnicos.length > 0 && <ul className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">{d.tecnicos.map(t => (
        <li key={t.id} className="py-2">{editando?.id === t.id ? (
          <form className="flex flex-wrap gap-2" onSubmit={async e => { e.preventDefault(); if (await agir({ acao: 'editar', tecnico: t.id, nome: editando.nome })) setEditando(null) }}>
            <input aria-label="Nome do técnico" autoFocus className="field !w-auto flex-1" value={editando.nome} onChange={e => setEditando({ ...editando, nome: e.target.value })} /><button className="btn-primary" disabled={ocupado}>Salvar</button><button type="button" className="btn-secondary" onClick={() => setEditando(null)}>Cancelar</button></form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-3"><span className={`text-sm font-medium ${t.ativo ? '' : 'text-[#64748B]'}`}>{t.nome}{!t.ativo && ' (sem acesso)'}</span>
            <span className="flex flex-wrap text-sm"><button className="min-h-11 px-2 text-[#2F55D4]" onClick={() => setEditando(t)}>Editar</button>
              <button className="min-h-11 px-2 text-[#2F55D4]" disabled={ocupado} onClick={async () => { if (!confirm(`Gerar um PIN novo para ${t.nome}? O atual para de funcionar.`)) return; const r = await agir({ acao: 'pin', tecnico: t.id }); if (r) setPin({ nome: t.nome, pin: r.pin }) }}>Novo PIN</button>
              <button className={`min-h-11 px-2 ${t.ativo ? 'text-[#B91C1C]' : 'text-[#2F55D4]'}`} disabled={ocupado} onClick={() => agir({ acao: 'editar', tecnico: t.id, ativo: !t.ativo })}>{t.ativo ? 'Tirar acesso' : 'Devolver acesso'}</button></span></div>)}</li>))}</ul>}
      <form className="flex gap-2 items-end" onSubmit={async e => { e.preventDefault(); const n = nome.trim(); if (!n) { setErro('Informe o nome do técnico.'); return } const r = await agir({ acao: 'novo', nome: n }); if (r) { setPin({ nome: n, pin: r.pin }); setNome('') } }}>
        <Rotulo t="Novo técnico" className="flex-1"><input className="field" placeholder="Nome" value={nome} onChange={e => setNome(e.target.value)} /></Rotulo><button className="btn-secondary" disabled={ocupado}>Adicionar</button></form>
      {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}
    </section>
  )
}

export default function ConfigurarOperacao({ planta, equips, contratoId, onVoltar, onMudou }: { planta: Planta; equips: Equip[]; contratoId: string; onVoltar: () => void; onMudou: (irPara?: string) => Promise<void> }) {
  const [f, setF] = useState({ nome: planta.nome, intervalo: String(planta.intervalo_min), ini: planta.hora_inicio?.slice(0, 5) ?? '', fim: planta.hora_fim?.slice(0, 5) ?? '', volume: numTexto(planta.volume_agua), tarifa: numTexto(planta.tarifa) })
  const [erro, setErro] = useState(''), [ok, setOk] = useState(''), [ed, setEd] = useState<Equip | 'novo' | null>(null), [outra, setOutra] = useState(false)

  async function salvarPlanta(e: React.FormEvent) {
    e.preventDefault(); setErro(''); setOk('')
    const n = parseInt(f.intervalo, 10)
    if (!f.nome.trim()) { setErro('Informe o nome da planta.'); return }
    if (!(n >= 10 && n <= 1440)) { setErro('O intervalo vai de 10 a 1440 minutos.'); return }
    if (!f.ini !== !f.fim) { setErro('Preencha o início e o fim do horário, ou deixe os dois vazios.'); return }
    const volume = f.volume.trim() ? parseNumeroBR(f.volume) : null, tarifa = f.tarifa.trim() ? parseNumeroBR(f.tarifa) : null
    if (volume != null && !(volume > 0)) { setErro('Confira o volume de água.'); return }
    if (tarifa != null && !(tarifa > 0)) { setErro('Confira a tarifa.'); return }
    const { error } = await createClient().from('operacao_plantas').update({ nome: f.nome.trim(), intervalo_min: n, hora_inicio: f.ini || null, hora_fim: f.fim || null, ...(temSimulacao(planta) ? { volume_agua: volume, tarifa } : {}) }).eq('id', planta.id)
    if (error) { setErro(mensagemErro(error, 'Não foi possível salvar')); return }
    await onMudou(); setOk('Salvo.')
  }
  // Arquivo novo: troca o 3D, inclui equipamento que faltava e completa só o que está vazio
  async function atualizar(a: ArquivoPlanta) {
    const sb = createClient(), porChave = new Map(equips.map(e => [e.chave, e]))
    let novos = 0, completos = 0, ordem = Math.max(-1, ...equips.map(e => e.ordem))
    for (const n of a.equipamentos) {
      const e = porChave.get(n.chave)
      if (!e) { const r = await sb.from('operacao_equipamentos').insert({ ...paraBanco(n, temSimulacao(planta)), planta_id: planta.id, ordem: ++ordem }); if (r.error) throw r.error; novos++; continue }
      const muda: Record<string, unknown> = {}
      for (const k of ['marca', 'modelo', 'serie', 'capacidade', 'atende', 'dados', 'vazao'] as const) if (e[k] == null && n[k] != null) muda[k] = n[k]
      if (temSimulacao(planta) && e.consumo == null && n.consumo != null) muda.consumo = n.consumo
      if (Object.keys(muda).length) { const r = await sb.from('operacao_equipamentos').update(muda).eq('id', e.id); if (r.error) throw r.error; completos++ }
    }
    if (a.desenho) {
      const p = await guardarDesenho(planta.id, a.desenho), r = await sb.from('operacao_plantas').update({ desenho_path: p }).eq('id', planta.id)
      if (r.error) throw r.error
      if (planta.desenho_path) await sb.storage.from(BUCKET).remove([planta.desenho_path])
    }
    await onMudou(); setOk(`Arquivo aplicado: ${novos} equipamento(s) novo(s), ${completos} completado(s). O que você já tinha preenchido não mudou.`)
  }
  async function excluir() {
    if (prompt(`Isso apaga a planta, os técnicos e todas as leituras e diagnósticos, sem volta. Para confirmar, digite o nome da planta: ${planta.nome}`)?.trim() !== planta.nome) return
    const sb = createClient()
    // As fotos dos diagnósticos não somem junto com a planta; sem a migração do diagnóstico, não há nenhuma
    const { data: ms } = await sb.from('operacao_diagnostico_mensagens').select('fotos, operacao_diagnosticos!inner(planta_id)').eq('operacao_diagnosticos.planta_id', planta.id)
    const fotos = (ms ?? []).flatMap(m => m.fotos as string[])
    const { error } = await sb.from('operacao_plantas').delete().eq('id', planta.id)
    if (error) { setErro(mensagemErro(error, 'Não foi possível excluir')); return }
    const arquivos = [...fotos, ...(planta.desenho_path ? [planta.desenho_path] : [])]
    if (arquivos.length) await sb.storage.from(BUCKET).remove(arquivos)
    await onMudou('')
  }

  if (ed) return <EditarEquip planta={planta} equip={ed === 'novo' ? null : ed} equips={equips} onFechar={() => setEd(null)} onSalvo={async () => { await onMudou(); setEd(null) }} />
  return (
    <div className="space-y-6 max-w-3xl">
      <button onClick={onVoltar} className="flex items-center gap-1.5 min-h-11 text-sm text-[#475569] hover:text-[#0F172A]"><ArrowLeft size={16} aria-hidden /> Voltar para a operação</button>
      <form onSubmit={salvarPlanta} className="card space-y-4">
        <h3 className="font-syne font-semibold text-lg text-[#0F172A]">Planta</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Rotulo t="Nome"><input className="field" value={f.nome} onChange={e => setF({ ...f, nome: e.target.value })} /></Rotulo>
          <Rotulo t="Uma leitura a cada (minutos)"><input className="field" inputMode="numeric" value={f.intervalo} onChange={e => setF({ ...f, intervalo: e.target.value })} /></Rotulo>
          <Rotulo t="Leituras começam às"><input type="time" className="field" value={f.ini} onChange={e => setF({ ...f, ini: e.target.value })} /></Rotulo>
          <Rotulo t="Leituras terminam às"><input type="time" className="field" value={f.fim} onChange={e => setF({ ...f, fim: e.target.value })} /></Rotulo>
          {temSimulacao(planta) && <><Rotulo t="Água gelada no circuito (m³)"><input className="field" inputMode="decimal" value={f.volume} onChange={e => setF({ ...f, volume: e.target.value })} /></Rotulo>
          <Rotulo t="Tarifa de energia (R$ por kWh)"><input className="field" inputMode="decimal" value={f.tarifa} onChange={e => setF({ ...f, tarifa: e.target.value })} /></Rotulo></>}
        </div>
        <p className="text-sm text-[#64748B]">Sem horário, o app espera leitura o dia todo. Passou do intervalo com 15 minutos de folga, aparece como atrasada.{temSimulacao(planta) && ' Água e tarifa são opcionais e servem para a simulação.'}</p>
        {erro && <p role="alert" className="text-sm text-[#B91C1C]">{erro}</p>}{ok && <p role="status" className="text-sm text-[#0F7A48]">{ok}</p>}
        <div className="flex flex-wrap gap-2"><button className="btn-primary">Salvar</button></div>
        <div className="border-t border-[#E2E8F0] pt-4"><BotaoArquivo rotulo={planta.desenho_path ? 'Atualizar com arquivo novo' : 'Carregar arquivo com o 3D'} className="btn-secondary" onArquivo={atualizar} /></div>
      </form>
      <Tecnicos planta={planta} />
      <section className="card">
        <div className="flex items-center justify-between gap-3 mb-2"><h3 className="font-syne font-semibold text-lg text-[#0F172A]">Equipamentos</h3><button className="btn-secondary" onClick={() => setEd('novo')}>Novo equipamento</button></div>
        {GRUPOS.map(g => { const l = equips.filter(e => e.grupo === g.id); return l.length ? <div key={g.id} className="mt-4"><h4 className="text-sm font-medium text-[#475569] pb-1 border-b border-[#CBD5E1]">{g.nome}</h4>
          <ul>{l.map(e => <li key={e.id} className="flex items-center justify-between gap-3 border-b border-[#E2E8F0]"><span className={`text-sm py-2 min-w-0 ${e.ativo ? '' : 'text-[#64748B]'}`}><span className="font-medium">{e.nome}</span>{!e.ativo && ' (fora de uso)'}{e.capacidade && <span className="text-[#64748B]"> {e.capacidade}</span>}</span><button className="min-h-11 px-2 text-sm font-medium text-[#2F55D4] shrink-0" onClick={() => setEd(e)}>Editar</button></li>)}</ul></div> : null })}
      </section>
      <section className="space-y-4">
        {outra ? <div className="card"><h3 className="font-syne font-semibold text-lg mb-3">Outra planta neste contrato</h3><ImportarPlanta contratoId={contratoId} onPronto={id => onMudou(id)} /></div>
          : <button className="btn-secondary" onClick={() => setOutra(true)}>Cadastrar outra planta</button>}
        <button className="block min-h-11 text-sm text-[#B91C1C]" onClick={excluir}>Excluir esta planta</button>
      </section>
    </div>
  )
}
