-- ============================================================
-- Residências: registro do aceite do termo de uso e privacidade.
--   * guarda quem aceitou, quando, a versão e o texto que a pessoa leu;
--   * só o servidor grava (depois de conferir a senha da casa). Quem está logado só lê,
--     então ninguém altera nem apaga um aceite pelo app;
--   * se a residência for excluída, o aceite fica, para defesa de direitos.
-- RODAR MANUALMENTE no SQL Editor do Supabase, depois de 2026_12_31_residencias.sql. Idempotente.
-- ============================================================

create table if not exists public.residencia_aceites (
  id uuid primary key default gen_random_uuid(),
  residencia_id uuid references public.residencias(id) on delete set null,
  residencia_nome text not null,
  nome text not null check (btrim(nome) <> ''),
  versao int not null,
  texto text not null,
  aceito_em timestamptz not null default now(),
  unique (residencia_id, versao)
);

alter table public.residencia_aceites enable row level security;
drop policy if exists "residencia aceites leitura" on public.residencia_aceites;
create policy "residencia aceites leitura" on public.residencia_aceites for select to authenticated using (true);

notify pgrst, 'reload schema';
