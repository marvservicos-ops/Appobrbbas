-- ============================================================
-- Controle interno da manutenção do mês: quais máquinas já foram feitas.
--   * cada linha = uma máquina feita numa competência (AAAA-MM); sem linha = falta;
--   * o mês novo começa vazio sozinho e os anteriores ficam guardados;
--   * área com 3D = grupo de equipamentos com desenho no bucket privado operacao.
-- Fica separado de manutencao_historico de propósito: aquela tabela aparece na
-- ficha pública do QR (/pub/equipamento) e este controle é só do escritório.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- Requer 2026_12_25_operacao_planta.sql (bucket operacao e operacao_quem()).
-- ============================================================

alter table public.grupos_equipamentos add column if not exists desenho_path text; -- 3D no bucket privado operacao
alter table public.grupos_equipamentos add column if not exists chave_3d text;     -- identidade da área no arquivo do 3D
alter table public.equipamentos add column if not exists chave_3d text;            -- identidade da máquina dentro do 3D
-- false = aparece no 3D, mas não conta no mês (ex.: máquina que não é do contrato)
alter table public.equipamentos add column if not exists controle_mensal boolean not null default true;

create table if not exists public.manutencao_mensal (
  id uuid primary key default gen_random_uuid(),
  equipamento_id uuid not null references public.equipamentos(id) on delete cascade,
  competencia text not null check (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  observacao text,
  marcada_por text not null default '',
  marcada_em timestamptz not null default now(),
  unique (equipamento_id, competencia)
);
create index if not exists manutencao_mensal_competencia_idx on public.manutencao_mensal (competencia);

-- Quem marcou e quando vêm do login, não da tela; depois só a observação muda
create or replace function public.manutencao_mensal_carimbo()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.marcada_em := now();
    if auth.uid() is not null then new.marcada_por := coalesce(public.operacao_quem(), ''); end if;
  else
    new.equipamento_id := old.equipamento_id; new.competencia := old.competencia;
    new.marcada_por := old.marcada_por; new.marcada_em := old.marcada_em;
  end if;
  new.observacao := nullif(btrim(new.observacao), '');
  return new;
end;
$$;
drop trigger if exists manutencao_mensal_carimbo_trigger on public.manutencao_mensal;
create trigger manutencao_mensal_carimbo_trigger before insert or update on public.manutencao_mensal
  for each row execute function public.manutencao_mensal_carimbo();

alter table public.manutencao_mensal enable row level security;
drop policy if exists "manutencao mensal logado" on public.manutencao_mensal;
create policy "manutencao mensal logado" on public.manutencao_mensal for all to authenticated using (true) with check (true);

notify pgrst, 'reload schema';
