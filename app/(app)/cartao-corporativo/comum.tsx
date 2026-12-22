'use client'

import { createClient } from '@/lib/supabase/client'
import { sanitizarNomeArquivo } from '@/lib/utils/nomeArquivo'
import { prepararImagem } from '@/lib/utils/imagem'
import { BUCKET_CARTAO, colunasClassificacao, type Classificacao, type ComprovanteLido, type Lancamento } from '@/lib/cartao'
import { nomeManutencao, ordenarManutencoes, type ManutencaoOpcao } from '@/lib/manutencaoOpcoes'

export interface ObraOpcao { id: string; titulo: string; status: string | null }
export interface CategoriaOpcao { id: string; nome: string; cor: string }

export const ACEITA_COMPROVANTE = 'image/*,application/pdf,.heic,.heif'

// Sobe o arquivo para o bucket privado. Devolve o path ou lança o erro.
export async function enviarArquivo(file: File, competencia: string): Promise<{ path: string; nome: string; arquivo: File }> {
  const arquivo = await prepararImagem(file)
  const path = `${competencia}/${crypto.randomUUID()}-${sanitizarNomeArquivo(arquivo.name)}`
  const { error } = await createClient().storage.from(BUCKET_CARTAO).upload(path, arquivo, { contentType: arquivo.type || undefined })
  if (error) throw error
  return { path, nome: file.name, arquivo }
}

// Remove o arquivo só se nenhum outro gasto usa o mesmo (parcelas dividem a nota)
export async function removerArquivoSeSobrou(path: string) {
  const sb = createClient()
  const { count } = await sb.from('cartao_comprovantes').select('id', { count: 'exact', head: true }).eq('path', path)
  if (!count) await sb.storage.from(BUCKET_CARTAO).remove([path])
}

export async function abrirArquivo(path: string) {
  // Abre a aba antes do await: Safari bloqueia window.open depois de uma espera
  const aba = window.open('', '_blank')
  const { data, error } = await createClient().storage.from(BUCKET_CARTAO).createSignedUrl(path, 300)
  if (error || !data) { aba?.close(); alert('Não foi possível abrir o comprovante.'); return }
  if (aba) aba.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}

export async function lerComprovante(arquivo: File): Promise<ComprovanteLido | null> {
  const fd = new FormData()
  fd.append('file', arquivo)
  try {
    const res = await fetch('/api/cartao/ler-comprovante', { method: 'POST', body: fd })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

// Campos "para onde vai o gasto": obra, contrato de manutenção ou empresa (categoria)
export function CamposDestino({ valor, obras, manutencoes, categorias, onChange, compacto }: {
  valor: Classificacao
  obras: ObraOpcao[]
  manutencoes: ManutencaoOpcao[]
  categorias: CategoriaOpcao[]
  onChange: (v: Classificacao) => void
  compacto?: boolean
}) {
  const { destino } = valor
  // Obras em andamento primeiro; concluídas continuam escolhíveis (gasto atrasado)
  const encerrada = (s: string | null) => s === 'Concluída' || s === 'Não aprovada'
  const ativas = obras.filter(o => !encerrada(o.status))
  const concluidas = obras.filter(o => encerrada(o.status))
  const manutOrdenadas = ordenarManutencoes(manutencoes)
  const manutAtivas = manutOrdenadas.filter(m => m.ativo)
  const manutEncerradas = manutOrdenadas.filter(m => !m.ativo)
  return (
    <div className={compacto ? 'flex flex-col sm:flex-row gap-2' : 'space-y-3'}>
      <div className="flex gap-1.5 shrink-0">
        {([['obra', 'Obra'], ['manutencao', 'Manutenção'], ['empresa', 'Empresa']] as const).map(([v, label]) => (
          <button key={v} type="button"
            onClick={() => onChange({ ...valor, destino: v })}
            className={`px-3 py-2 rounded-lg text-xs font-medium ${destino === v ? 'bg-[#4F7CFF] text-white' : 'bg-[#F1F5F9] text-[#64748B] hover:bg-[#E2E8F0]'}`}>
            {label}
          </button>
        ))}
      </div>
      {destino === 'obra' && (
        <select className="field flex-1 min-w-0" value={valor.obra_id ?? ''} aria-label="Obra"
          onChange={e => onChange({ ...valor, obra_id: e.target.value || null })}>
          <option value="">Escolha a obra…</option>
          {ativas.map(o => <option key={o.id} value={o.id}>{o.titulo}</option>)}
          {concluidas.length > 0 && (
            <optgroup label="Concluídas">
              {concluidas.map(o => <option key={o.id} value={o.id}>{o.titulo}</option>)}
            </optgroup>
          )}
        </select>
      )}
      {destino === 'manutencao' && (
        <select className="field flex-1 min-w-0" value={valor.contrato_manutencao_id ?? ''} aria-label="Contrato de manutenção"
          onChange={e => onChange({ ...valor, contrato_manutencao_id: e.target.value || null })}>
          <option value="">Escolha o contrato de manutenção…</option>
          {manutAtivas.map(m => <option key={m.id} value={m.id}>{nomeManutencao(m)}</option>)}
          {manutEncerradas.length > 0 && (
            <optgroup label="Encerrados">
              {manutEncerradas.map(m => <option key={m.id} value={m.id}>{nomeManutencao(m)}</option>)}
            </optgroup>
          )}
        </select>
      )}
      {destino === 'empresa' && (
        <select className="field flex-1 min-w-0" value={valor.categoria_id ?? ''} aria-label="Categoria"
          onChange={e => onChange({ ...valor, categoria_id: e.target.value || null })}>
          <option value="">Escolha a categoria…</option>
          {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      )}
    </div>
  )
}

// Junta um gasto lançado à mão com a linha da fatura que é a mesma compra.
// Fica a linha da fatura (dado do banco): recebe os comprovantes e o que
// estiver vazio nela (descrição, observação, classificação); o manual é apagado.
export async function juntarComFatura(
  manual: Pick<Lancamento, 'id' | 'descricao' | 'observacao' | 'comprovantes'> & Classificacao,
  fatura: Lancamento,
) {
  const sb = createClient()
  const classificar = !fatura.destino && manual.destino
  const { error: e1 } = await sb.from('cartao_lancamentos').update({
    descricao: fatura.descricao || manual.descricao || null,
    observacao: fatura.observacao || manual.observacao || null,
    ...(classificar ? colunasClassificacao(manual) : {}),
    ...(manual.comprovantes.length > 0 ? { dispensa_comprovante: null } : {}),
  }).eq('id', fatura.id)
  if (e1) throw e1
  const { error: e2 } = await sb.from('cartao_comprovantes').update({ lancamento_id: fatura.id }).eq('lancamento_id', manual.id)
  if (e2) throw e2
  const { error: e3 } = await sb.from('cartao_lancamentos').delete().eq('id', manual.id)
  if (e3) throw e3
}
