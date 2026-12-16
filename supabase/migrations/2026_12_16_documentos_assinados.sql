-- ============================================================
-- Vias assinadas dos termos e contratos gerados pelo sistema
-- (termo de EPI/uniforme e demais saídas de estoque, contrato de
-- empréstimo de ferramentas, contrato da mala). Cada linha é um
-- arquivo (PDF ou imagem) escaneado/anexado depois de assinado.
-- Documentos de funcionários continuam em doc_emitidos.arquivo_assinado_path
-- e o contrato PJ em pj_contratos.arquivo_url.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- ============================================================

create table if not exists public.documentos_assinados (
  id uuid primary key default gen_random_uuid(),
  -- de onde veio o documento: estoque_registro | estoque_lote | emprestimo | mala
  origem text not null,
  ref_id uuid not null,
  path text not null,
  nome text,
  tipo text,
  tamanho bigint,
  enviado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists documentos_assinados_ref_idx on public.documentos_assinados (origem, ref_id);

alter table public.documentos_assinados enable row level security;
drop policy if exists "auth_all" on public.documentos_assinados;
create policy "auth_all" on public.documentos_assinados
  for all to authenticated using (true) with check (true);

-- Arquivos: bucket privado (abrem por URL assinada)
insert into storage.buckets (id, name, public)
values ('documentos-assinados', 'documentos-assinados', false)
on conflict (id) do update set public = false;

drop policy if exists "auth_all_documentos_assinados" on storage.objects;
create policy "auth_all_documentos_assinados" on storage.objects
  for all to authenticated
  using (bucket_id = 'documentos-assinados')
  with check (bucket_id = 'documentos-assinados');
