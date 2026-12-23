-- ============================================================
-- Operação de planta (casa de máquinas) dentro do contrato de manutenção.
-- Os técnicos lançam uma leitura por hora (o que está ligado e as temperaturas)
-- por um link próprio com PIN individual, sem login no app; o escritório
-- acompanha em Manutenções > contrato > Operação.
--   * qualquer usuário logado vê, lança e corrige leitura (a correção fica assinada);
--   * só admin configura planta, equipamentos, técnicos e exclui leitura;
--   * técnicos, PINs, links e sessões só passam pelas rotas do servidor.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- Requer public.is_admin() (financeiro_admin_schema.sql).
-- ============================================================

create table if not exists public.operacao_plantas (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references public.contratos_manutencao(id) on delete cascade,
  nome text not null check (btrim(nome) <> ''),
  desenho_path text,                      -- 3D no bucket privado operacao
  intervalo_min int not null default 60 check (intervalo_min between 10 and 1440),
  hora_inicio time,                       -- horário em que se espera leitura; vazio = o dia todo
  hora_fim time,
  created_at timestamptz not null default now(),
  check ((hora_inicio is null) = (hora_fim is null))
);
create index if not exists operacao_plantas_contrato_idx on public.operacao_plantas (contrato_id, created_at);

create table if not exists public.operacao_equipamentos (
  id uuid primary key default gen_random_uuid(),
  planta_id uuid not null references public.operacao_plantas(id) on delete cascade,
  chave text not null,                    -- identidade fixa: liga o cadastro ao 3D e às leituras
  grupo text not null check (grupo in ('chiller', 'primaria', 'secundaria', 'vrf', 'outro')),
  nome text not null check (btrim(nome) <> ''),
  marca text,
  modelo text,
  serie text,
  capacidade text,
  atende text,
  dados text,                             -- dados de placa e observações
  liga text[] not null default '{}',      -- bomba: chaves dos chillers que ela atende
  par text,                               -- bomba: chave da outra que reveza com ela
  vazao numeric check (vazao > 0),        -- chiller: m³/h de projeto, para estimar o rendimento
  campos jsonb not null default '[]',     -- o que se lê: [{id, nome, un, min, max}]
  ativo boolean not null default true,
  ordem int not null default 0,
  created_at timestamptz not null default now(),
  unique (planta_id, chave)
);

create table if not exists public.operacao_tecnicos (
  id uuid primary key default gen_random_uuid(),
  planta_id uuid not null references public.operacao_plantas(id) on delete cascade,
  nome text not null check (btrim(nome) <> ''),
  pin_hash text not null,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists operacao_tecnicos_planta_idx on public.operacao_tecnicos (planta_id);

create table if not exists public.operacao_links (
  planta_id uuid primary key references public.operacao_plantas(id) on delete cascade,
  token text not null unique
);

create table if not exists public.operacao_sessoes (
  id uuid primary key default gen_random_uuid(),
  tecnico_id uuid not null references public.operacao_tecnicos(id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists public.operacao_rondas (
  id uuid primary key default gen_random_uuid(),  -- gerado no celular: reenviar não duplica
  planta_id uuid not null references public.operacao_plantas(id) on delete cascade,
  feita_em timestamptz not null,
  leituras jsonb not null,                -- {chave: {estado, valores: {campo: número}}}
  observacao text,
  tecnico_id uuid references public.operacao_tecnicos(id) on delete set null,
  autor_nome text not null default '',
  created_at timestamptz not null default now(),
  editada_em timestamptz,
  editada_por text,
  check (jsonb_typeof(leituras) = 'object')
);
create index if not exists operacao_rondas_planta_idx on public.operacao_rondas (planta_id, feita_em desc);

-- Quem está logado assina a leitura; pelo link do técnico (auth.uid() nulo) a rota já manda o nome
create or replace function public.operacao_quem()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(nome, ''), email) from public.app_profiles where id = auth.uid()
$$;
revoke all on function public.operacao_quem() from public, anon;
grant execute on function public.operacao_quem() to authenticated, service_role;

create or replace function public.operacao_ronda_carimbo()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now(); new.editada_em := null; new.editada_por := null;
    if auth.uid() is not null then new.autor_nome := public.operacao_quem(); new.tecnico_id := null; end if;
    return new;
  end if;
  new.planta_id := old.planta_id; new.autor_nome := old.autor_nome; new.created_at := old.created_at;
  if auth.uid() is not null then new.tecnico_id := old.tecnico_id; end if;
  if (new.feita_em, new.leituras, new.observacao) is distinct from (old.feita_em, old.leituras, old.observacao) then
    new.editada_em := now();
    if auth.uid() is not null then new.editada_por := public.operacao_quem(); end if;
  else
    new.editada_em := old.editada_em; new.editada_por := old.editada_por;
  end if;
  return new;
end;
$$;
drop trigger if exists operacao_ronda_carimbo_trigger on public.operacao_rondas;
create trigger operacao_ronda_carimbo_trigger before insert or update on public.operacao_rondas
  for each row execute function public.operacao_ronda_carimbo();

-- ── Acesso ─────────────────────────────────────────────────
alter table public.operacao_plantas enable row level security;
alter table public.operacao_equipamentos enable row level security;
alter table public.operacao_rondas enable row level security;
-- Sem política de propósito: PIN, link e sessão nunca chegam ao navegador
alter table public.operacao_tecnicos enable row level security;
alter table public.operacao_links enable row level security;
alter table public.operacao_sessoes enable row level security;

drop policy if exists "operacao plantas le" on public.operacao_plantas;
create policy "operacao plantas le" on public.operacao_plantas for select to authenticated using (true);
drop policy if exists "operacao plantas admin" on public.operacao_plantas;
create policy "operacao plantas admin" on public.operacao_plantas for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "operacao equipamentos le" on public.operacao_equipamentos;
create policy "operacao equipamentos le" on public.operacao_equipamentos for select to authenticated using (true);
drop policy if exists "operacao equipamentos admin" on public.operacao_equipamentos;
create policy "operacao equipamentos admin" on public.operacao_equipamentos for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "operacao rondas le" on public.operacao_rondas;
create policy "operacao rondas le" on public.operacao_rondas for select to authenticated using (true);
drop policy if exists "operacao rondas lanca" on public.operacao_rondas;
create policy "operacao rondas lanca" on public.operacao_rondas for insert to authenticated with check (true);
drop policy if exists "operacao rondas corrige" on public.operacao_rondas;
create policy "operacao rondas corrige" on public.operacao_rondas for update to authenticated using (true) with check (true);
drop policy if exists "operacao rondas exclui" on public.operacao_rondas;
create policy "operacao rondas exclui" on public.operacao_rondas for delete to authenticated using (public.is_admin());

insert into storage.buckets (id, name, public)
values ('operacao', 'operacao', false)
on conflict (id) do update set public = false;
drop policy if exists "operacao le arquivos" on storage.objects;
create policy "operacao le arquivos" on storage.objects
  for select to authenticated using (bucket_id = 'operacao');
drop policy if exists "operacao envia arquivos" on storage.objects;
create policy "operacao envia arquivos" on storage.objects
  for insert to authenticated with check (bucket_id = 'operacao' and public.is_admin());
drop policy if exists "operacao exclui arquivos" on storage.objects;
create policy "operacao exclui arquivos" on storage.objects
  for delete to authenticated using (bucket_id = 'operacao' and public.is_admin());

notify pgrst, 'reload schema';
