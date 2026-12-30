'use client'

import { useMemo, useState } from 'react'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { mensagemErro } from '@/lib/erros'
import RotuloProduto, { type AjusteRotulo } from '@/components/RotuloProduto'
import { ALTURA_MM, LARGURA_MM, type DadosRotulo } from '@/lib/rotulos'

type CampoTexto = Exclude<keyof DadosRotulo, 'largura_mm' | 'altura_mm'>

const CAMPOS: { campo: CampoTexto; label: string; linhas?: number; dica?: string; exemplo?: string }[] = [
  { campo: 'nome', label: 'Nome do produto *', exemplo: 'Ex: Metacoil Pro 3 em 1' },
  { campo: 'descricao', label: 'O que é', exemplo: 'Ex: Limpador para ar-condicionado' },
  { campo: 'destaques', label: 'Destaques', linhas: 3, dica: 'Um por linha.', exemplo: 'Ex: Pronto para uso' },
  { campo: 'modo_usar', label: 'Modo de usar', linhas: 5, dica: 'Um passo por linha. A numeração sai sozinha.' },
  { campo: 'cuidado_titulo', label: 'Título do aviso', exemplo: 'Ex: Cuidado! Perigosa a ingestão' },
  { campo: 'cuidado', label: 'Cuidados', linhas: 3, dica: 'Uma frase por linha.' },
  { campo: 'primeiros_socorros', label: 'Primeiros socorros', linhas: 4, dica: 'Uma situação por linha, como "Ingestão: não provoque vômito."' },
  { campo: 'telefone_emergencia', label: 'Telefone de emergência', exemplo: 'O que está no rótulo do fabricante' },
  { campo: 'rodape', label: 'Composição e fabricante', linhas: 2 },
]

const AVISO: Record<Exclude<AjusteRotulo, 'ok'>, string> = {
  pequeno: 'A letra ficou pequena para caber. Aumente a medida ou encurte os textos.',
  nao_cabe: 'O texto não cabe nesta medida. Aumente a medida ou encurte os textos.',
}

const dentro = (v: string, l: { min: number; max: number }) => /^\d+$/.test(v) && Number(v) >= l.min && Number(v) <= l.max

// Criar um rótulo novo ou editar um já salvo, com o rótulo desenhado ao lado
export default function FormRotulo({ id, inicial, onClose, onSaved }: {
  id: string | null
  inicial: DadosRotulo
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState(inicial)
  const [largura, setLargura] = useState(String(inicial.largura_mm))
  const [altura, setAltura] = useState(String(inicial.altura_mm))
  const [ajuste, setAjuste] = useState<AjusteRotulo>('ok')
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState('')

  const medidaValida = dentro(largura, LARGURA_MM) && dentro(altura, ALTURA_MM)
  // Enquanto a medida está sendo digitada, a prévia segue com a última válida
  const previa = useMemo<DadosRotulo>(() => ({
    ...form,
    largura_mm: dentro(largura, LARGURA_MM) ? Number(largura) : inicial.largura_mm,
    altura_mm: dentro(altura, ALTURA_MM) ? Number(altura) : inicial.altura_mm,
  }), [form, largura, altura, inicial])

  const mudou = JSON.stringify(form) !== JSON.stringify(inicial) || largura !== String(inicial.largura_mm) || altura !== String(inicial.altura_mm)

  function sair() {
    if (mudou && !confirm('Sair sem salvar as mudanças?')) return
    onClose()
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!form.nome.trim()) { setErro('Escreva o nome do produto.'); return }
    if (!medidaValida) { setErro(`A largura vai de ${LARGURA_MM.min} a ${LARGURA_MM.max} mm e a altura de ${ALTURA_MM.min} a ${ALTURA_MM.max} mm.`); return }
    if (ajuste === 'nao_cabe') { setErro(AVISO.nao_cabe); return }
    setErro('')
    setSaving(true)
    const dados: DadosRotulo = { ...previa, nome: form.nome.trim() }
    for (const { campo } of CAMPOS) if (campo !== 'nome') dados[campo] = form[campo]?.trim() || null
    const tabela = createClient().from('rotulos_produtos')
    const { error } = id ? await tabela.update(dados).eq('id', id) : await tabela.insert(dados)
    if (error) { setErro(mensagemErro(error, 'Não foi possível salvar')); setSaving(false); return }
    onSaved()
  }

  const rotuloCampo = 'block text-sm font-medium text-[#374151] mb-1.5'
  return (
    <form onSubmit={salvar} className="p-4 md:p-8 max-w-6xl mx-auto">
      <button type="button" onClick={sair} className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-[#64748B] hover:text-[#0F172A]"><ArrowLeft size={15} /> Rótulos</button>
      <h1 className="font-syne font-bold text-xl md:text-2xl text-[#0F172A] mt-1 mb-6">{id ? 'Editar rótulo' : 'Novo rótulo'}</h1>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_auto] items-start">
        <div className="xl:order-2 xl:sticky xl:top-6 min-w-0">
          <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-3 sm:p-4">
            <div className="w-fit mx-auto max-sm:[zoom:0.66]"><RotuloProduto dados={previa} onAjuste={setAjuste} /></div>
          </div>
          {ajuste !== 'ok' && <p role="status" className="text-sm text-amber-700 mt-2 max-w-[120mm]">{AVISO[ajuste]}</p>}
          <p className="text-sm text-[#64748B] mt-2 max-w-[120mm]">Envase, lote e validade saem em branco, para preencher à caneta.</p>
        </div>

        <div className="card space-y-4 min-w-0">
          <fieldset>
            <legend className={rotuloCampo}>Medida do rótulo</legend>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rot-largura" className="block text-xs text-[#64748B] mb-1">Largura (mm)</label>
                <input id="rot-largura" className="field" inputMode="numeric" value={largura} onChange={e => setLargura(e.target.value.trim())} />
              </div>
              <div>
                <label htmlFor="rot-altura" className="block text-xs text-[#64748B] mb-1">Altura (mm)</label>
                <input id="rot-altura" className="field" inputMode="numeric" value={altura} onChange={e => setAltura(e.target.value.trim())} />
              </div>
            </div>
            <p className="text-xs text-[#64748B] mt-1.5">Meça a parte reta do frasco. Para o borrifador pequeno, de uns 7 cm de diâmetro, use 120 x 64.</p>
          </fieldset>
          {CAMPOS.map(c => {
            const props = {
              id: `rot-${c.campo}`, className: 'field', value: form[c.campo] ?? '', placeholder: c.exemplo,
              onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [c.campo]: e.target.value })),
            }
            return (
              <div key={c.campo}>
                <label htmlFor={props.id} className={rotuloCampo}>{c.label}</label>
                {c.linhas ? <textarea rows={c.linhas} {...props} /> : <input {...props} />}
                {c.dica && <p className="text-xs text-[#64748B] mt-1">{c.dica}</p>}
              </div>
            )
          })}
          <p className="text-sm text-[#64748B]">Copie cuidados, primeiros socorros e telefone da embalagem original do produto.</p>
          {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={sair} disabled={saving} className="btn-secondary flex-1">Cancelar</button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving && <Loader2 size={15} className="animate-spin" />}{saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>
      </div>
    </form>
  )
}
