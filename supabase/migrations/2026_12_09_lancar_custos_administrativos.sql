-- ============================================================
-- Lançar custos administrativos sem ver os custos da empresa
--
-- Nova permissão 'lancar_custos' (o admin liga em Admin > Usuários).
-- Quem tem a permissão:
--   • lança custos avulsos em custos_administrativos (com comprovante);
--   • vê, corrige e exclui SÓ os lançamentos que ele mesmo fez, e só
--     enquanto o admin não conferiu;
--   • não vê totais nem lançamentos de outras pessoas.
-- O admin continua vendo e editando tudo, e confere os lançamentos.
--
-- Antes desta migração a tabela aceitava leitura de qualquer usuário logado
-- (a restrição era só na tela). Agora a trava fica no banco.
-- Os custos gerados pela saída de estoque (limpeza de uso interno e
-- Copa/Escritório) continuam funcionando para quem registra no estoque.
-- ============================================================

alter table public.custos_administrativos
  add column if not exists criado_por uuid references auth.users(id) on delete set null,
  add column if not exists criado_por_nome text,
  add column if not exists conferido_em timestamptz,
  add column if not exists conferido_por uuid references auth.users(id) on delete set null,
  add column if not exists comprovante_path text,
  add column if not exists comprovante_nome text;

-- O que já existe foi lançado pelo admin: entra como conferido
update public.custos_administrativos
   set conferido_em = coalesce(conferido_em, now())
 where conferido_em is null;

create index if not exists custos_administrativos_criado_por_idx
  on public.custos_administrativos(criado_por);

-- Carimbo de quem lançou e da conferência. Quem não é admin não consegue
-- mudar o autor, marcar como conferido nem lançar custo recorrente.
create or replace function public.custos_administrativos_carimbo()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  admin boolean := public.is_admin();
begin
  if tg_op = 'INSERT' then
    new.criado_por := auth.uid();
    if new.criado_por_nome is null then
      select nome into new.criado_por_nome from public.app_profiles where id = auth.uid();
    end if;
    -- Lançado pelo admin ou gerado pelo estoque: já nasce conferido
    if admin or new.estoque_registro_id is not null then
      new.conferido_em := now();
      new.conferido_por := auth.uid();
    else
      new.conferido_em := null;
      new.conferido_por := null;
      new.recorrencia := 'unico';
    end if;
  elsif not admin then
    new.criado_por := old.criado_por;
    new.criado_por_nome := old.criado_por_nome;
    new.conferido_em := old.conferido_em;
    new.conferido_por := old.conferido_por;
    if old.estoque_registro_id is null then
      new.recorrencia := 'unico';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists custos_administrativos_carimbo_trigger on public.custos_administrativos;
create trigger custos_administrativos_carimbo_trigger
  before insert or update on public.custos_administrativos
  for each row execute function public.custos_administrativos_carimbo();

-- Regras de acesso: remove as antigas (eram abertas a todo usuário logado)
alter table public.custos_administrativos enable row level security;
do $$
declare p record;
begin
  for p in select policyname from pg_policies
            where schemaname = 'public' and tablename = 'custos_administrativos'
  loop
    execute format('drop policy %I on public.custos_administrativos', p.policyname);
  end loop;
end $$;

create policy "custos adm admin" on public.custos_administrativos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Quem lança: só os próprios, e só mexe enquanto não foi conferido
create policy "custos adm lancador le" on public.custos_administrativos
  for select to authenticated
  using (public.has_permission('lancar_custos') and criado_por = auth.uid());
create policy "custos adm lancador cria" on public.custos_administrativos
  for insert to authenticated
  with check (public.has_permission('lancar_custos') and criado_por = auth.uid() and conferido_em is null);
create policy "custos adm lancador corrige" on public.custos_administrativos
  for update to authenticated
  using (public.has_permission('lancar_custos') and criado_por = auth.uid() and conferido_em is null)
  with check (public.has_permission('lancar_custos') and criado_por = auth.uid() and conferido_em is null);
create policy "custos adm lancador exclui" on public.custos_administrativos
  for delete to authenticated
  using (public.has_permission('lancar_custos') and criado_por = auth.uid() and conferido_em is null);

-- Custos gerados por saída de estoque: quem registra no estoque cria, acha,
-- corrige e apaga o custo ligado ao registro (o valor já aparece no estoque)
create policy "custos adm estoque" on public.custos_administrativos
  for all to authenticated
  using (estoque_registro_id is not null
         or observacao like 'Gerado automaticamente a partir de saída de estoque%')
  with check (estoque_registro_id is not null);

-- Comprovantes em bucket privado: pasta = id de quem lançou
insert into storage.buckets (id, name, public)
values ('custos-administrativos', 'custos-administrativos', false)
on conflict (id) do update set public = false;

drop policy if exists "custos adm le comprovantes" on storage.objects;
create policy "custos adm le comprovantes" on storage.objects
  for select to authenticated using (
    bucket_id = 'custos-administrativos'
    and (public.is_admin()
         or (public.has_permission('lancar_custos') and (storage.foldername(name))[1] = auth.uid()::text)));
drop policy if exists "custos adm envia comprovantes" on storage.objects;
create policy "custos adm envia comprovantes" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'custos-administrativos'
    and (public.is_admin()
         or (public.has_permission('lancar_custos') and (storage.foldername(name))[1] = auth.uid()::text)));
drop policy if exists "custos adm exclui comprovantes" on storage.objects;
create policy "custos adm exclui comprovantes" on storage.objects
  for delete to authenticated using (
    bucket_id = 'custos-administrativos'
    and (public.is_admin()
         or (public.has_permission('lancar_custos') and (storage.foldername(name))[1] = auth.uid()::text)));
