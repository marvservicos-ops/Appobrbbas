-- ============================================================
-- Residências: controle de manutenção dado ao cliente que não tem contrato.
--   * cada residência tem aparelhos e o histórico de serviços, da MARV ou de outra empresa;
--   * o cliente abre /pub/casa/[token] (link ou QR colado no aparelho), sem login. Essas
--     páginas leem no servidor com o service client; não há policy para anon;
--   * o cliente só registra serviço com a senha de 6 números, guardada em hash numa
--     tabela sem policy nenhuma (só o servidor lê).
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- ============================================================

create table if not exists public.residencias (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (btrim(nome) <> ''),        -- o que o cliente vê (ex.: Casa da Ana)
  cliente_nome text,
  cliente_telefone text,
  endereco text,
  observacoes text,                                    -- interno, não aparece para o cliente
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.residencia_aparelhos (
  id uuid primary key default gen_random_uuid(),
  residencia_id uuid not null references public.residencias(id) on delete cascade,
  nome text not null check (btrim(nome) <> ''),        -- onde fica (ex.: Quarto do casal)
  tipo text not null default 'Split',
  marca text,
  capacidade_btu int check (capacidade_btu > 0),
  tensao text,
  refrigerante text,
  modelo_interna text,
  serie_interna text,
  modelo_externa text,
  serie_externa text,
  data_instalacao date,
  garantia_ate date,
  nota_path text,                                      -- nota fiscal no bucket privado residencias
  nota_nome text,
  intervalo_meses int not null default 6 check (intervalo_meses between 1 and 36),
  primeira_preventiva date,                            -- vale até a primeira preventiva registrada
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists residencia_aparelhos_residencia_idx on public.residencia_aparelhos (residencia_id);

create table if not exists public.residencia_servicos (
  id uuid primary key default gen_random_uuid(),
  aparelho_id uuid not null references public.residencia_aparelhos(id) on delete cascade,
  data date not null,
  tipo text not null check (tipo in ('preventiva', 'corretiva', 'filtros', 'instalacao')),
  empresa text not null check (btrim(empresa) <> ''),
  descricao text,
  registrado_por text not null default 'marv' check (registrado_por in ('marv', 'cliente')),
  created_at timestamptz not null default now()
);
create index if not exists residencia_servicos_aparelho_idx on public.residencia_servicos (aparelho_id, data desc);

create table if not exists public.residencia_acessos (
  residencia_id uuid primary key references public.residencias(id) on delete cascade,
  senha_hash text not null,
  falhas int not null default 0,
  bloqueado_ate timestamptz,
  updated_at timestamptz not null default now()
);

-- Uma linha só: o WhatsApp da MARV que o botão do cliente chama
create table if not exists public.residencias_config (
  id boolean primary key default true check (id),
  whatsapp text
);
insert into public.residencias_config (id) values (true) on conflict do nothing;

alter table public.residencias enable row level security;
alter table public.residencia_aparelhos enable row level security;
alter table public.residencia_servicos enable row level security;
alter table public.residencia_acessos enable row level security; -- sem policy de propósito
alter table public.residencias_config enable row level security;

drop policy if exists "residencias logado" on public.residencias;
create policy "residencias logado" on public.residencias for all to authenticated using (true) with check (true);
drop policy if exists "residencia aparelhos logado" on public.residencia_aparelhos;
create policy "residencia aparelhos logado" on public.residencia_aparelhos for all to authenticated using (true) with check (true);
drop policy if exists "residencia servicos logado" on public.residencia_servicos;
create policy "residencia servicos logado" on public.residencia_servicos for all to authenticated using (true) with check (true);
drop policy if exists "residencias config logado" on public.residencias_config;
create policy "residencias config logado" on public.residencias_config for all to authenticated using (true) with check (true);

insert into storage.buckets (id, name, public) values ('residencias', 'residencias', false) on conflict (id) do nothing;
drop policy if exists "residencias arquivos logado" on storage.objects;
create policy "residencias arquivos logado" on storage.objects for all to authenticated
  using (bucket_id = 'residencias') with check (bucket_id = 'residencias');

notify pgrst, 'reload schema';
