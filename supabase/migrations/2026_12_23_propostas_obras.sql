-- Proposta ligada a uma obra + status de obra "Não aprovada"
--
-- 1. propostas.obra_id: a proposta abre (ou se liga a) uma obra em orçamento.
--    Revisões da mesma proposta apontam para a mesma obra.
-- 2. obras.status passa a aceitar 'Não aprovada' (proposta recusada).
--    Funciona se a coluna for texto com check constraint, texto livre ou enum.

alter table public.propostas
  add column if not exists obra_id uuid references public.obras(id) on delete set null;

create index if not exists propostas_obra_id_idx on public.propostas(obra_id);

do $$
declare
  tipo_udt text;
  tipo_dado text;
  c record;
begin
  select data_type, udt_name into tipo_dado, tipo_udt
  from information_schema.columns
  where table_schema = 'public' and table_name = 'obras' and column_name = 'status';

  if tipo_dado = 'USER-DEFINED' then
    -- status é um enum: só acrescenta o valor
    execute format('alter type %I add value if not exists %L', tipo_udt, 'Não aprovada');
  else
    -- status é texto: troca qualquer check que limite os valores
    for c in
      select con.conname
      from pg_constraint con
      join pg_class rel on rel.oid = con.conrelid
      join pg_namespace nsp on nsp.oid = rel.relnamespace
      where nsp.nspname = 'public' and rel.relname = 'obras' and con.contype = 'c'
        and pg_get_constraintdef(con.oid) ilike '%status%'
    loop
      execute format('alter table public.obras drop constraint %I', c.conname);
    end loop;
    alter table public.obras add constraint obras_status_check
      check (status in ('Em Orçamento', 'Aprovada', 'Em Andamento', 'Concluída', 'Não aprovada')) not valid;
  end if;
end $$;
