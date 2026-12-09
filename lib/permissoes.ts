// Permissões que o admin pode dar a um usuário (admin já tem todas).
// Fica fora de lib/access.ts porque aquele arquivo usa o cliente do servidor.
// Financeiro e medições (receita) não aparece aqui: é exclusivo do administrador.
export const PERMISSOES = [
  { id: 'contas_pagar', label: 'Contas a pagar' },
  // Lança custos da empresa e vê só os próprios lançamentos (sem totais)
  { id: 'lancar_custos', label: 'Lançar gastos em Custos da empresa' },
] as const

export const PERMISSOES_IDS: string[] = PERMISSOES.map(p => p.id)
