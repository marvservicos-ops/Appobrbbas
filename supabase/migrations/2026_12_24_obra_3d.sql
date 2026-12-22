-- ============================================================
-- Obra em 3D: cada obra pode ter um ou mais modelos (pavimentos). O desenho
-- (geometria) é um arquivo JSON no bucket privado obra-3d; aqui ficam as peças
-- com etapas, interferências, fotos e o histórico de quem marcou o quê.
--   * qualquer usuário logado marca etapa, foto, observação e interferência;
--   * só admin carrega/exclui modelo e muda o cadastro da peça
--     (nome, medidas, lista de etapas, origem, fora da obra).
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- Requer public.is_admin() (financeiro_admin_schema.sql).
-- ============================================================

create table if not exists public.obra_3d_modelos (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  nome text not null,
  descricao text,
  arquivo_path text not null,             -- bucket privado obra-3d
  criado_por uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists obra_3d_modelos_obra_idx on public.obra_3d_modelos (obra_id, created_at);

create table if not exists public.obra_3d_pecas (
  id uuid primary key default gen_random_uuid(),
  modelo_id uuid not null references public.obra_3d_modelos(id) on delete cascade,
  chave text not null,                    -- identidade fixa da peça no arquivo do desenho
  codigo text not null,                   -- código mostrado na tela
  servico text not null check (servico in ('instalar', 'remanejar', 'retirar')),
  tipo text not null,                     -- duto, flex, difusor, grelha, equip...
  nome text not null,
  descricao text,
  vazao numeric,                          -- m³/h
  comprimento numeric,                    -- m
  etapas text[] not null check (cardinality(etapas) > 0),
  feitas int not null default 0 check (feitas >= 0),
  origem jsonb,                           -- remanejar: de onde a peça sai [x0,y0,x1,y1]
  interferencia jsonb,                    -- {motivo, detalhe, responsavel, prazo} ou null
  observacao text,
  ativa boolean not null default true,    -- false = fora da obra
  ordem int not null default 0,
  atualizado_por uuid,
  atualizado_por_nome text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (modelo_id, chave),
  check (feitas <= cardinality(etapas))
);

create table if not exists public.obra_3d_historico (
  id bigint generated always as identity primary key,
  peca_id uuid not null references public.obra_3d_pecas(id) on delete cascade,
  tipo text not null check (tipo in ('etapa', 'interferencia', 'cadastro')),
  de int,
  para int,
  detalhe text,
  usuario_id uuid,
  usuario_nome text,
  created_at timestamptz not null default now()
);
create index if not exists obra_3d_historico_peca_idx on public.obra_3d_historico (peca_id, id desc);

create table if not exists public.obra_3d_fotos (
  id uuid primary key default gen_random_uuid(),
  peca_id uuid not null references public.obra_3d_pecas(id) on delete cascade,
  path text not null,                     -- bucket privado obra-3d
  enviado_por uuid default auth.uid(),
  enviado_por_nome text,
  created_at timestamptz not null default now()
);
create index if not exists obra_3d_fotos_peca_idx on public.obra_3d_fotos (peca_id, created_at);

-- Nome de quem está logado (security definer: o usuário comum só lê o próprio perfil)
create or replace function public.obra_3d_quem()
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(nome, ''), email) from public.app_profiles where id = auth.uid()
$$;
revoke all on function public.obra_3d_quem() from public, anon;
grant execute on function public.obra_3d_quem() to authenticated;

create or replace function public.obra_3d_peca_carimbo()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.modelo_id, new.chave, new.codigo, new.servico, new.tipo, new.nome, new.descricao, new.vazao,
      new.comprimento, new.etapas, new.origem, new.ativa, new.ordem)
     is distinct from
     (old.modelo_id, old.chave, old.codigo, old.servico, old.tipo, old.nome, old.descricao, old.vazao,
      old.comprimento, old.etapas, old.origem, old.ativa, old.ordem)
     and auth.uid() is not null and not public.is_admin() then
    raise exception 'permission denied: só o administrador altera o cadastro da peça' using errcode = '42501';
  end if;
  new.updated_at := now();
  new.atualizado_por := auth.uid();
  new.atualizado_por_nome := public.obra_3d_quem();
  return new;
end;
$$;
drop trigger if exists obra_3d_peca_carimbo_trigger on public.obra_3d_pecas;
create trigger obra_3d_peca_carimbo_trigger before update on public.obra_3d_pecas
  for each row execute function public.obra_3d_peca_carimbo();

-- Histórico gravado pelo banco: ninguém escreve nem apaga direto
create or replace function public.obra_3d_peca_historico()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.etapas is distinct from old.etapas then
    -- Etapa renomeada: o histórico acompanha o nome novo e continua dizendo quem marcou
    -- (a tela só acrescenta etapas no fim, então a posição é a mesma)
    if cardinality(new.etapas) >= cardinality(old.etapas) then
      update public.obra_3d_historico h
         set detalhe = new.etapas[array_position(old.etapas, h.detalhe)]
       where h.peca_id = new.id and h.tipo = 'etapa' and h.detalhe = any (old.etapas);
    end if;
  elsif new.feitas > old.feitas then      -- uma linha por etapa marcada
    insert into public.obra_3d_historico (peca_id, tipo, de, para, detalhe, usuario_id, usuario_nome)
    select new.id, 'etapa', k - 1, k, new.etapas[k], new.atualizado_por, new.atualizado_por_nome
      from generate_series(old.feitas + 1, new.feitas) k order by k;
  elsif new.feitas < old.feitas then      -- uma linha por etapa desmarcada
    insert into public.obra_3d_historico (peca_id, tipo, de, para, detalhe, usuario_id, usuario_nome)
    select new.id, 'etapa', k, k - 1, new.etapas[k], new.atualizado_por, new.atualizado_por_nome
      from generate_series(old.feitas, new.feitas + 1, -1) k order by k desc;
  end if;
  if new.interferencia is distinct from old.interferencia then
    insert into public.obra_3d_historico (peca_id, tipo, detalhe, usuario_id, usuario_nome)
    values (new.id, 'interferencia',
      case when new.interferencia is null then 'Resolvida: ' || coalesce(old.interferencia->>'motivo', '')
           when old.interferencia is null then 'Marcada: ' || coalesce(new.interferencia->>'motivo', '')
           else 'Alterada: ' || coalesce(new.interferencia->>'motivo', '') end,
      new.atualizado_por, new.atualizado_por_nome);
  end if;
  if (new.nome, new.descricao, new.vazao, new.comprimento, new.etapas, new.origem, new.ativa)
     is distinct from (old.nome, old.descricao, old.vazao, old.comprimento, old.etapas, old.origem, old.ativa) then
    insert into public.obra_3d_historico (peca_id, tipo, detalhe, usuario_id, usuario_nome)
    values (new.id, 'cadastro',
      case when new.ativa <> old.ativa then case when new.ativa then 'Voltou para a obra' else 'Retirada da lista da obra' end
           else 'Cadastro alterado' end,
      new.atualizado_por, new.atualizado_por_nome);
  end if;
  return null;
end;
$$;
drop trigger if exists obra_3d_peca_historico_trigger on public.obra_3d_pecas;
create trigger obra_3d_peca_historico_trigger after update on public.obra_3d_pecas
  for each row execute function public.obra_3d_peca_historico();

create or replace function public.obra_3d_foto_carimbo()
returns trigger language plpgsql set search_path = public as $$
begin
  new.enviado_por := auth.uid();
  new.enviado_por_nome := public.obra_3d_quem();
  return new;
end;
$$;
drop trigger if exists obra_3d_foto_carimbo_trigger on public.obra_3d_fotos;
create trigger obra_3d_foto_carimbo_trigger before insert on public.obra_3d_fotos
  for each row execute function public.obra_3d_foto_carimbo();

create or replace function public.obra_3d_modelo_carimbo()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end; $$;
drop trigger if exists obra_3d_modelo_carimbo_trigger on public.obra_3d_modelos;
create trigger obra_3d_modelo_carimbo_trigger before update on public.obra_3d_modelos
  for each row execute function public.obra_3d_modelo_carimbo();

-- Troca a origem de duas peças remanejadas de uma vez (as plantas não numeram as peças)
create or replace function public.obra_3d_trocar_origem(a uuid, b uuid)
returns void language plpgsql set search_path = public as $$
declare oa jsonb; ob jsonb; ma uuid; mb uuid;
begin
  if not public.is_admin() then
    raise exception 'permission denied: só o administrador troca a origem' using errcode = '42501';
  end if;
  select origem, modelo_id into oa, ma from public.obra_3d_pecas where id = a and servico = 'remanejar' for update;
  select origem, modelo_id into ob, mb from public.obra_3d_pecas where id = b and servico = 'remanejar' for update;
  if ma is null or ma is distinct from mb or oa is null or ob is null then
    raise exception 'As duas peças precisam ser remanejadas e do mesmo modelo';
  end if;
  update public.obra_3d_pecas set origem = ob where id = a;
  update public.obra_3d_pecas set origem = oa where id = b;
end;
$$;
revoke all on function public.obra_3d_trocar_origem(uuid, uuid) from public, anon;
grant execute on function public.obra_3d_trocar_origem(uuid, uuid) to authenticated;

-- ── Acesso ─────────────────────────────────────────────────
alter table public.obra_3d_modelos enable row level security;
alter table public.obra_3d_pecas enable row level security;
alter table public.obra_3d_historico enable row level security;
alter table public.obra_3d_fotos enable row level security;

drop policy if exists "obra 3d modelos le" on public.obra_3d_modelos;
create policy "obra 3d modelos le" on public.obra_3d_modelos for select to authenticated using (true);
drop policy if exists "obra 3d modelos admin" on public.obra_3d_modelos;
create policy "obra 3d modelos admin" on public.obra_3d_modelos for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "obra 3d pecas le" on public.obra_3d_pecas;
create policy "obra 3d pecas le" on public.obra_3d_pecas for select to authenticated using (true);
drop policy if exists "obra 3d pecas marca" on public.obra_3d_pecas;
create policy "obra 3d pecas marca" on public.obra_3d_pecas for update to authenticated using (true) with check (true);
drop policy if exists "obra 3d pecas admin inclui" on public.obra_3d_pecas;
create policy "obra 3d pecas admin inclui" on public.obra_3d_pecas for insert to authenticated with check (public.is_admin());
drop policy if exists "obra 3d pecas admin exclui" on public.obra_3d_pecas;
create policy "obra 3d pecas admin exclui" on public.obra_3d_pecas for delete to authenticated using (public.is_admin());

drop policy if exists "obra 3d historico le" on public.obra_3d_historico;
create policy "obra 3d historico le" on public.obra_3d_historico for select to authenticated using (true);

drop policy if exists "obra 3d fotos le" on public.obra_3d_fotos;
create policy "obra 3d fotos le" on public.obra_3d_fotos for select to authenticated using (true);
drop policy if exists "obra 3d fotos envia" on public.obra_3d_fotos;
create policy "obra 3d fotos envia" on public.obra_3d_fotos for insert to authenticated with check (true);
-- Cada um apaga as próprias fotos; o admin apaga qualquer uma
drop policy if exists "obra 3d fotos exclui" on public.obra_3d_fotos;
create policy "obra 3d fotos exclui" on public.obra_3d_fotos for delete to authenticated
  using (enviado_por = auth.uid() or public.is_admin());

-- Arquivos em bucket privado: desenhos/<obra>/... (só admin grava) e fotos/<modelo>/...
insert into storage.buckets (id, name, public)
values ('obra-3d', 'obra-3d', false)
on conflict (id) do update set public = false;

drop policy if exists "obra 3d le arquivos" on storage.objects;
create policy "obra 3d le arquivos" on storage.objects
  for select to authenticated using (bucket_id = 'obra-3d');
drop policy if exists "obra 3d envia arquivos" on storage.objects;
create policy "obra 3d envia arquivos" on storage.objects
  for insert to authenticated with check (bucket_id = 'obra-3d' and (name like 'fotos/%' or public.is_admin()));
drop policy if exists "obra 3d exclui arquivos" on storage.objects;
create policy "obra 3d exclui arquivos" on storage.objects
  for delete to authenticated using (bucket_id = 'obra-3d' and (owner = auth.uid() or public.is_admin()));

notify pgrst, 'reload schema';
