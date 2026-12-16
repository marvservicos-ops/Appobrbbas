-- ============================================================
-- Controle de documentação dos funcionários (validades).
-- Tipos de documento com o prazo definido pelo usuário, quem é
-- obrigado a ter cada tipo (marcado funcionário a funcionário),
-- lançamentos (individuais ou em lote) e o histórico de cada um.
-- O documento "atual" de um funcionário para um tipo é o lançamento
-- com a data mais recente; os anteriores ficam como histórico.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- ============================================================

-- ── 1. Tipos de documento (nenhum pré-cadastrado: o usuário cria) ──
create table if not exists public.doc_tipos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  descricao text,
  -- meses: vence X meses depois da data do documento
  -- nao_vence: só precisa existir
  -- mudanca_funcao: fica desatualizado quando muda o cargo/função do funcionário
  validade_modo text not null default 'meses' check (validade_modo in ('meses', 'nao_vence', 'mudanca_funcao')),
  validade_meses int check (validade_meses is null or validade_meses > 0),
  -- quantos dias antes do vencimento passa a aparecer como "vence em breve"
  aviso_dias int not null default 30 check (aviso_dias >= 0),
  exige_anexo boolean not null default true,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint doc_tipos_meses_ck check (validade_modo <> 'meses' or validade_meses is not null)
);

-- ── 2. Quem é obrigado a ter cada tipo ──
create table if not exists public.doc_exigencias (
  funcionario_id uuid not null references public.funcionarios(id) on delete cascade,
  tipo_id uuid not null references public.doc_tipos(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (funcionario_id, tipo_id)
);
create index if not exists doc_exigencias_tipo_idx on public.doc_exigencias (tipo_id);

-- ── 3. Lotes (mesmo documento para vários funcionários no mesmo dia) ──
create table if not exists public.doc_lotes (
  id uuid primary key default gen_random_uuid(),
  tipo_id uuid not null references public.doc_tipos(id) on delete cascade,
  data_documento date not null,
  -- arquivo coletivo (lista de presença, certificados juntos...)
  arquivo_path text,
  arquivo_nome text,
  observacoes text,
  criado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- ── 4. Lançamentos ──
create table if not exists public.doc_registros (
  id uuid primary key default gen_random_uuid(),
  funcionario_id uuid not null references public.funcionarios(id) on delete cascade,
  tipo_id uuid not null references public.doc_tipos(id) on delete cascade,
  lote_id uuid references public.doc_lotes(id) on delete set null,
  data_documento date not null,
  -- preenchida só quando a validade foi corrigida à mão; senão é calculada pelo tipo
  validade_manual date,
  -- cargo/função do funcionário no lançamento (tipos que vencem ao mudar de função)
  cargo_funcao text,
  arquivo_path text,
  arquivo_nome text,
  arquivo_tipo text,
  observacoes text,
  criado_por uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists doc_registros_func_idx on public.doc_registros (funcionario_id, tipo_id, data_documento desc);
create index if not exists doc_registros_tipo_idx on public.doc_registros (tipo_id);
create index if not exists doc_registros_lote_idx on public.doc_registros (lote_id);

-- ── 5. Acesso: só admin (os arquivos têm dados pessoais) ──
alter table public.doc_tipos enable row level security;
alter table public.doc_exigencias enable row level security;
alter table public.doc_lotes enable row level security;
alter table public.doc_registros enable row level security;

drop policy if exists "admin_all" on public.doc_tipos;
create policy "admin_all" on public.doc_tipos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin_all" on public.doc_exigencias;
create policy "admin_all" on public.doc_exigencias
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin_all" on public.doc_lotes;
create policy "admin_all" on public.doc_lotes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin_all" on public.doc_registros;
create policy "admin_all" on public.doc_registros
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Arquivos vão no bucket privado funcionarios-docs (criado em
-- 2026_10_30_documentos_funcionarios.sql), na pasta documentacao/.
