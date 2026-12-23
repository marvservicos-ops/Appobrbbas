-- ============================================================
-- Diagnóstico de falhas com IA na operação da planta.
-- Cada falha é um caso: a conversa, as fotos e, no fim, a causa confirmada,
-- que serve de referência para os próximos diagnósticos da mesma planta.
--   * qualquer usuário logado lê;
--   * tudo o que grava passa pela rota /api/manutencao/operacao/diagnostico.
-- As fotos ficam no bucket privado operacao, em diagnosticos/<caso>/.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- Requer 2026_12_25_operacao_planta.sql.
-- ============================================================

create table if not exists public.operacao_diagnosticos (
  id uuid primary key default gen_random_uuid(),  -- gerado na tela: reenviar não duplica
  planta_id uuid not null references public.operacao_plantas(id) on delete cascade,
  titulo text not null check (btrim(titulo) <> ''),
  situacao text not null default 'aberto' check (situacao in ('aberto', 'resolvido')),
  solucao text,                           -- o que era e como foi resolvido
  autor_nome text not null default '',
  resolvido_em timestamptz,
  resolvido_por text,
  created_at timestamptz not null default now()
);
create index if not exists operacao_diagnosticos_planta_idx on public.operacao_diagnosticos (planta_id, created_at desc);

create table if not exists public.operacao_diagnostico_mensagens (
  id uuid primary key default gen_random_uuid(),
  diagnostico_id uuid not null references public.operacao_diagnosticos(id) on delete cascade,
  de text not null check (de in ('pessoa', 'ia')),
  autor_nome text not null default '',
  texto text not null default '',
  fotos text[] not null default '{}',
  equipamentos text[] not null default '{}',  -- chaves citadas pela IA, para mostrar no 3D
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists operacao_diagnostico_mensagens_caso_idx on public.operacao_diagnostico_mensagens (diagnostico_id, created_at);

alter table public.operacao_diagnosticos enable row level security;
alter table public.operacao_diagnostico_mensagens enable row level security;
drop policy if exists "operacao diagnosticos le" on public.operacao_diagnosticos;
create policy "operacao diagnosticos le" on public.operacao_diagnosticos for select to authenticated using (true);
drop policy if exists "operacao diagnostico mensagens le" on public.operacao_diagnostico_mensagens;
create policy "operacao diagnostico mensagens le" on public.operacao_diagnostico_mensagens for select to authenticated using (true);

notify pgrst, 'reload schema';
