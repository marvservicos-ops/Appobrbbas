-- ============================================================
-- Ligar a contratos de manutenção o que antes só ia para obra:
-- gastos do cartão corporativo, liberações de acesso, empréstimos
-- de ferramentas e notas de compra. (Saídas de estoque e despesas já tinham.)
-- ============================================================

-- Cartão corporativo: novo destino 'manutencao'
alter table public.cartao_lancamentos
  add column if not exists contrato_manutencao_id uuid references public.contratos_manutencao(id) on delete set null;

alter table public.cartao_lancamentos drop constraint if exists cartao_lancamentos_destino_check;
alter table public.cartao_lancamentos add constraint cartao_lancamentos_destino_check
  check (destino in ('obra', 'empresa', 'manutencao'));

create index if not exists cartao_lancamentos_manutencao
  on public.cartao_lancamentos (contrato_manutencao_id) where contrato_manutencao_id is not null;

-- Liberações de acesso: local pode ser um contrato de manutenção
alter table public.liberacoes
  add column if not exists contrato_manutencao_id uuid references public.contratos_manutencao(id) on delete set null;
create index if not exists liberacoes_manutencao_idx
  on public.liberacoes (contrato_manutencao_id) where contrato_manutencao_id is not null;

-- Empréstimo de ferramentas: pode ir para um contrato de manutenção
alter table public.ferramenta_emprestimos
  add column if not exists contrato_manutencao_id uuid references public.contratos_manutencao(id) on delete set null;

-- Nota de compra: centro de custo pode ser um contrato de manutenção
alter table public.notas_compra
  add column if not exists contrato_manutencao_id uuid references public.contratos_manutencao(id) on delete set null;
