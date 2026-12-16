'use client'

// Gera uma emissão de um modelo para os funcionários escolhidos (doc_emissoes +
// uma linha em doc_emitidos por funcionário). Usado em "Emitir documento" e na
// turma de treinamento. Devolve a emissão e os documentos criados.

import { createClient } from '@/lib/supabase/client'
import {
  CAMPO_LISTA_RECEBIMENTO, htmlListaRecebimento, preencher, statusInicial, valoresFuncionario, valoresGerais,
  type DadosEmpresa, type DocModelo, type FuncionarioDoc,
} from '@/lib/documentosFuncionario'

export async function emitirDocumento({ modelo, funcionarios, data, extras, empresa, emitidoPorNome }: {
  modelo: DocModelo
  funcionarios: FuncionarioDoc[]
  data: string
  extras: Record<string, string>
  empresa: DadosEmpresa
  emitidoPorNome: string | null
}): Promise<{ emissaoId: string; emitidos: { id: string; funcionario_id: string }[] }> {
  const supabase = createClient()
  const { data: emissao, error } = await supabase.from('doc_emissoes').insert({
    modelo_id: modelo.id, data_emissao: data, valores_extras: extras, emitido_por_nome: emitidoPorNome,
  }).select('id').single()
  if (error || !emissao) throw error ?? new Error('Erro ao emitir')

  const gerais = valoresGerais(modelo, empresa, data, extras)
  let htmlColetivo = ''
  if (modelo.coletivo) {
    const lista = htmlListaRecebimento(funcionarios)
    const texto = modelo.conteudo_html.includes(`{{${CAMPO_LISTA_RECEBIMENTO}}}`) ? modelo.conteudo_html : modelo.conteudo_html + `<h2>Lista de recebimento</h2><p>{{${CAMPO_LISTA_RECEBIMENTO}}}</p>`
    htmlColetivo = preencher(texto, gerais, lista)
  }
  const linhas = funcionarios.map(f => ({
    emissao_id: emissao.id,
    modelo_id: modelo.id,
    funcionario_id: f.id,
    conteudo_html: modelo.coletivo ? htmlColetivo : preencher(modelo.conteudo_html, { ...gerais, ...valoresFuncionario(f) }),
    status: statusInicial(modelo),
  }))
  const { data: emitidos, error: e2 } = await supabase.from('doc_emitidos').insert(linhas).select('id, funcionario_id')
  if (e2) {
    await supabase.from('doc_emissoes').delete().eq('id', emissao.id)
    throw e2
  }
  return { emissaoId: emissao.id, emitidos: (emitidos ?? []) as { id: string; funcionario_id: string }[] }
}
