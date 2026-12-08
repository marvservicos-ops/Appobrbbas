// Contratos de manutenção como opção de destino (cartão, liberação, ferramentas...)

export interface ManutencaoOpcao {
  id: string
  numero_contrato: string | null
  ativo: boolean
  empresa: { razao_social: string; apelido: string | null; endereco?: string | null; cidade?: string | null } | null
}

export const SELECT_MANUTENCAO_OPCAO = 'id, numero_contrato, ativo, empresa:empresas(razao_social, apelido, endereco, cidade)'

// "Cliente · nº do contrato"
export function nomeManutencao(m: Pick<ManutencaoOpcao, 'numero_contrato' | 'empresa'> | null | undefined): string {
  if (!m) return ''
  const cliente = m.empresa?.apelido || m.empresa?.razao_social || 'Sem cliente'
  return m.numero_contrato ? `${cliente} · ${m.numero_contrato}` : cliente
}

// Ativos primeiro, depois por nome
export const ordenarManutencoes = (lista: ManutencaoOpcao[]) =>
  [...lista].sort((a, b) => Number(!a.ativo) - Number(!b.ativo) || nomeManutencao(a).localeCompare(nomeManutencao(b)))
