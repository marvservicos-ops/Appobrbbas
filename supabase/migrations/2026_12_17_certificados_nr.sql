-- ============================================================
-- Certificados de treinamento (NR) gerados pelo app, no visual do
-- certificado do Canva (fundo, logo e assinatura em imagem).
-- 1. Cada tipo de documento pode ter certificado: norma, subtítulo,
--    nome do treinamento, carga horária e conteúdo programático.
-- 2. A turma marca o lote como "certificado" e os lançamentos ficam
--    aguardando a via assinada pelo funcionário.
-- 3. Configuração do certificado (instrutor, CREA, empresa, local,
--    assinatura) em configuracoes_empresa, chave certificado_nr.
-- Depende de 2026_12_17_documentacao_*.sql.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- ============================================================

alter table public.doc_tipos add column if not exists cert_ativo boolean not null default false;
alter table public.doc_tipos add column if not exists cert_norma text;          -- ex.: NR-06
alter table public.doc_tipos add column if not exists cert_subtitulo text;      -- ex.: NORMA REGULAMENTADORA - 06
alter table public.doc_tipos add column if not exists cert_treinamento text;    -- ex.: NR 06 - EQUIPAMENTO DE PROTEÇÃO INDIVIDUAL - E.P.I
alter table public.doc_tipos add column if not exists cert_carga_horaria text;  -- ex.: 04 horas
alter table public.doc_tipos add column if not exists cert_conteudo text;       -- um item por linha

alter table public.doc_lotes add column if not exists certificado boolean not null default false;

-- Lançado sem o documento assinado (ex.: certificado gerado na turma)
alter table public.doc_registros add column if not exists pendente_assinatura boolean not null default false;

insert into public.configuracoes_empresa (chave, descricao, valor)
select 'certificado_nr', 'Certificados de treinamento (NR)', jsonb_build_object(
  'instrutor_nome', 'João Victor Leal Sameiro',
  'instrutor_qualificacao', 'engenheiro de segurança do trabalho',
  'instrutor_registro', 'CREA 2021108801',
  'empresa_nome', 'MARV MANUTENÇÃO E SERVIÇOS',
  'local', 'Rua Cândido Benício, nº 2326',
  'cidade', 'Rio de Janeiro',
  'assinatura_path', null,
  'usar_assinatura', true)
where not exists (select 1 from public.configuracoes_empresa where chave = 'certificado_nr');
