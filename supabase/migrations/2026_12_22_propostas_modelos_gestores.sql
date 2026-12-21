-- ============================================================
-- Propostas comerciais — modelos, várias fotos, seções livres
-- e vínculo com cliente master (empresa) + gestor (contato).
-- Rode no SQL Editor do Supabase DEPOIS de 2026_12_21_propostas_comerciais.sql.
-- ============================================================

alter table public.propostas
  -- modelo de partida usado (obra_contrato, servico, emergencial, pmoc)
  add column if not exists modelo text,
  -- cliente master (ex.: Globo). cliente_id continua sendo o gestor/contato.
  add column if not exists empresa_id uuid references public.empresas(id) on delete set null,
  -- galeria: [{ url, legenda }]
  add column if not exists fotos jsonb not null default '[]'::jsonb,
  -- seções de texto livre: [{ titulo, texto }]
  add column if not exists secoes_livres jsonb not null default '[]'::jsonb,
  -- "Tomada de preços · Contrato Jurídico 318922 · ACGC10004615"
  add column if not exists referencia_contratual text not null default '',
  -- "Proposta sujeita aos termos e condições do contrato…"
  add column if not exists declaracao text not null default '',
  -- validade por texto ("Pelo período deste contrato"), no lugar dos dias
  add column if not exists validade_texto text not null default '';

alter table public.propostas drop constraint if exists propostas_modelo_check;
alter table public.propostas add constraint propostas_modelo_check
  check (modelo is null or modelo in ('obra_contrato', 'servico', 'emergencial', 'pmoc'));

update public.propostas
   set modelo = case when tipo = 'contrato_manutencao' then 'pmoc' else 'servico' end
 where modelo is null;

-- A foto única de equipamento vira a primeira foto da galeria
update public.propostas
   set fotos = jsonb_build_array(jsonb_build_object(
         'url', foto_equipamento_url,
         'legenda', coalesce(nullif(equipamento_existente_titulo, ''), 'Equipamento / plaqueta existente'))),
       foto_equipamento_url = null
 where foto_equipamento_url is not null
   and fotos = '[]'::jsonb;

-- Cliente master a partir do gestor já escolhido
update public.propostas p
   set empresa_id = c.empresa_id
  from public.clientes c
 where p.cliente_id = c.id
   and p.empresa_id is null
   and c.empresa_id is not null;

create index if not exists propostas_empresa_idx on public.propostas (empresa_id);
create index if not exists propostas_cliente_idx on public.propostas (cliente_id);
