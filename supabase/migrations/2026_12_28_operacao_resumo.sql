-- ============================================================
-- Resumo do dia da operação: recado para o cliente e o que entra no relatório.
-- Os números não ficam aqui: saem das leituras na hora.
--   * qualquer usuário logado lê, escreve e corrige (fica assinado).
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- Requer 2026_12_25_operacao_planta.sql.
-- ============================================================

create table if not exists public.operacao_resumos (
  planta_id uuid not null references public.operacao_plantas(id) on delete cascade,
  dia date not null,
  comentario text not null default '' check (char_length(comentario) <= 2000),
  marcas jsonb not null default '{}' check (jsonb_typeof(marcas) = 'object'),  -- {ocorrência ou observação: entra?}
  editado_em timestamptz not null default now(),
  editado_por text not null default '',
  primary key (planta_id, dia)
);

create or replace function public.operacao_resumo_carimbo()
returns trigger language plpgsql set search_path = public as $$
begin
  new.editado_em := now();
  new.editado_por := coalesce(public.operacao_quem(), '');
  return new;
end;
$$;
drop trigger if exists operacao_resumo_carimbo_trigger on public.operacao_resumos;
create trigger operacao_resumo_carimbo_trigger before insert or update on public.operacao_resumos
  for each row execute function public.operacao_resumo_carimbo();

alter table public.operacao_resumos enable row level security;
drop policy if exists "operacao resumos le" on public.operacao_resumos;
create policy "operacao resumos le" on public.operacao_resumos for select to authenticated using (true);
drop policy if exists "operacao resumos escreve" on public.operacao_resumos;
create policy "operacao resumos escreve" on public.operacao_resumos for insert to authenticated with check (true);
drop policy if exists "operacao resumos corrige" on public.operacao_resumos;
create policy "operacao resumos corrige" on public.operacao_resumos for update to authenticated using (true) with check (true);

notify pgrst, 'reload schema';
