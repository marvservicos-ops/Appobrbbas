-- ============================================================
-- Vídeos de treinamento: biblioteca de vídeos que ensinam a usar o app.
--   * qualquer usuário logado assiste;
--   * só admin publica, edita e exclui.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- Requer public.is_admin() (financeiro_admin_schema.sql).
-- ============================================================

create table if not exists public.treinamento_videos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (btrim(titulo) <> ''),
  assunto text not null default 'Geral' check (btrim(assunto) <> ''),
  descricao text,
  arquivo_path text not null,             -- bucket privado treinamentos
  capa_path text,                         -- imagem tirada do próprio vídeo no envio
  duracao_seg int check (duracao_seg >= 0),
  created_at timestamptz not null default now()
);

alter table public.treinamento_videos enable row level security;
drop policy if exists "treinamento videos le" on public.treinamento_videos;
create policy "treinamento videos le" on public.treinamento_videos for select to authenticated using (true);
drop policy if exists "treinamento videos admin" on public.treinamento_videos;
create policy "treinamento videos admin" on public.treinamento_videos for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public)
values ('treinamentos', 'treinamentos', false)
on conflict (id) do update set public = false;
drop policy if exists "treinamentos le arquivos" on storage.objects;
create policy "treinamentos le arquivos" on storage.objects
  for select to authenticated using (bucket_id = 'treinamentos');
drop policy if exists "treinamentos envia arquivos" on storage.objects;
create policy "treinamentos envia arquivos" on storage.objects
  for insert to authenticated with check (bucket_id = 'treinamentos' and public.is_admin());
drop policy if exists "treinamentos exclui arquivos" on storage.objects;
create policy "treinamentos exclui arquivos" on storage.objects
  for delete to authenticated using (bucket_id = 'treinamentos' and public.is_admin());

notify pgrst, 'reload schema';
