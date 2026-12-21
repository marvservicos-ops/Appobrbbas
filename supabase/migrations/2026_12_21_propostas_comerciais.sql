-- ============================================================
-- Propostas comerciais (Serviço/Obra e Contrato de Manutenção PMOC)
--
-- Uma linha = uma revisão de uma proposta. Nova revisão copia a linha com o
-- mesmo `numero` e `revisao + 1`. Os exportes (PDF, Word e PowerPoint) saem
-- todos desta mesma linha.
--
-- Valores de proposta são receita: SÓ ADMIN lê ou grava (tabela e anexos).
-- Requer public.is_admin() (financeiro_admin_schema.sql).
--
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- ============================================================

create table if not exists public.propostas (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),

  -- Identificação
  numero text not null,                                  -- MARV-2026-001
  revisao int not null default 0 check (revisao >= 0),   -- Rev. 00
  data_emissao date not null default current_date,
  tipo text not null check (tipo in ('servico_obra', 'contrato_manutencao')),
  status text not null default 'rascunho' check (status in ('rascunho', 'enviada', 'aprovada', 'recusada')),
  incluir_capa_contracapa boolean not null default false,

  -- Cliente / destinatário
  cliente_id uuid references public.clientes(id) on delete set null,
  cliente_nome text,
  cliente_contato_nome text,
  cliente_contato_cargo text,
  cliente_telefone text,
  cliente_celular text,
  cliente_email text,
  cliente_logo_url text,          -- path no bucket propostas-anexos

  -- Localidade
  unidade_nome text,
  endereco_local text,
  setor_alvo text,
  foto_local_url text,            -- path no bucket propostas-anexos

  -- Elaboração e assunto
  elaboradores jsonb not null default '[]'::jsonb,   -- [{ nome, linha }]
  assunto text,
  texto_abertura text,

  -- Conteúdo técnico
  foto_equipamento_url text,      -- path no bucket propostas-anexos
  equipamento_existente_titulo text,
  diagnostico_tecnico text,
  especificacao_proposta text,
  tem_datasheet_anexo boolean not null default false,
  datasheet_url text,             -- PDF do fabricante (opcional)
  parque_equipamentos jsonb not null default '[]'::jsonb,  -- [{ classe, quantidade, detalhe, periodicidade }]
  incluir_quem_somos boolean not null default true,
  incluir_consideracoes boolean not null default true,
  consideracoes_preliminares jsonb not null default '[]'::jsonb,  -- string[]
  escopo_incluso jsonb not null default '[]'::jsonb,              -- string[]
  fora_de_escopo jsonb not null default '[]'::jsonb,              -- string[]

  -- Preços
  itens_preco jsonb not null default '[]'::jsonb,  -- [{ item, descricao, unidade, quantidade, valor_unitario }]
  valor_total numeric(14,2) not null default 0,
  recorrencia_preco text not null default 'unico' check (recorrencia_preco in ('unico', 'mensal')),

  -- Condições comerciais (campos separados)
  condicao_pagamento text,
  validade_dias int default 15,
  prazo_entrega_material text,
  tempo_execucao_servico text,
  vigencia_contrato text,
  sla_emergencial text,
  horario_execucao text,
  garantia text,

  -- Nunca sai nos exportes
  observacoes_internas text,

  constraint propostas_numero_revisao_unico unique (numero, revisao)
);

create index if not exists propostas_data_emissao on public.propostas (data_emissao desc);
create index if not exists propostas_numero on public.propostas (numero);

-- valor_total sempre recalculado a partir de itens_preco (não depende do navegador)
create or replace function public.propostas_carimbo()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  select coalesce(round(sum(
           coalesce(nullif(i->>'quantidade', '')::numeric, 0) *
           coalesce(nullif(i->>'valor_unitario', '')::numeric, 0)
         ), 2), 0)
    into new.valor_total
    from jsonb_array_elements(coalesce(new.itens_preco, '[]'::jsonb)) as i;
  return new;
end;
$$;

drop trigger if exists propostas_carimbo_trigger on public.propostas;
create trigger propostas_carimbo_trigger
  before insert or update on public.propostas
  for each row execute function public.propostas_carimbo();

alter table public.propostas enable row level security;

drop policy if exists "propostas admin" on public.propostas;
create policy "propostas admin" on public.propostas
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Fotos, logos de cliente e datasheets: bucket privado (URL assinada), só admin
insert into storage.buckets (id, name, public)
values ('propostas-anexos', 'propostas-anexos', false)
on conflict (id) do update set public = false;

drop policy if exists "admin le anexos propostas" on storage.objects;
create policy "admin le anexos propostas" on storage.objects
  for select to authenticated using (bucket_id = 'propostas-anexos' and public.is_admin());
drop policy if exists "admin envia anexos propostas" on storage.objects;
create policy "admin envia anexos propostas" on storage.objects
  for insert to authenticated with check (bucket_id = 'propostas-anexos' and public.is_admin());
drop policy if exists "admin atualiza anexos propostas" on storage.objects;
create policy "admin atualiza anexos propostas" on storage.objects
  for update to authenticated using (bucket_id = 'propostas-anexos' and public.is_admin());
drop policy if exists "admin exclui anexos propostas" on storage.objects;
create policy "admin exclui anexos propostas" on storage.objects
  for delete to authenticated using (bucket_id = 'propostas-anexos' and public.is_admin());
