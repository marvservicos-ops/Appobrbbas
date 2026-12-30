-- ============================================================
-- Rótulos de produtos: textos e medidas dos rótulos impressos para colar em
-- borrifadores, galões e potes (produto passado da embalagem original).
--   * o desenho é um só, no app (components/RotuloProduto.tsx);
--   * qualquer usuário logado cria, edita e imprime, como no resto do Estoque.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- ============================================================

create table if not exists public.rotulos_produtos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (btrim(nome) <> ''),
  descricao text,                          -- o que é (ex.: Limpador para ar-condicionado)
  destaques text,                          -- uma linha por destaque
  modo_usar text,                          -- um passo por linha
  cuidado_titulo text,
  cuidado text,
  primeiros_socorros text,                 -- "Situação: o que fazer", uma por linha
  telefone_emergencia text,
  rodape text,                             -- composição e fabricante
  largura_mm int not null default 120 check (largura_mm between 60 and 190),
  altura_mm int not null default 64 check (altura_mm between 40 and 190),
  created_at timestamptz not null default now()
);

alter table public.rotulos_produtos enable row level security;
drop policy if exists "rotulos logado" on public.rotulos_produtos;
create policy "rotulos logado" on public.rotulos_produtos for all to authenticated using (true) with check (true);

-- Primeiro rótulo, com os textos do galão do fabricante
insert into public.rotulos_produtos
  (nome, descricao, destaques, modo_usar, cuidado_titulo, cuidado, primeiros_socorros, telefone_emergencia, rodape)
select
  'Metacoil Pro 3 em 1',
  'Limpador para ar-condicionado',
  E'Higienizador · Bactericida\nPronto para uso · Sem enxágue\nUso exclusivamente profissional',
  E'Desligue o aparelho da energia e retire os filtros.\nEscove a sujeira solta.\nBorrife nas colmeias (cerca de 5 borrifadas), até atingir todas as áreas internas.\nLigue na temperatura mais baixa por 5 minutos.',
  'Cuidado! Perigosa a ingestão',
  E'Evite inalar e o contato com olhos e pele.\nGuarde em local fresco e arejado.',
  E'Olhos e pele: lave com água em abundância.\nIngestão: não provoque vômito.\nInalação: vá para local arejado.\nLeve este rótulo ao médico ou ligue:',
  'CEATOX 0800 110 8270',
  'Contém álcool etoxilado. Fabricante: Gatti Química Ltda.'
where not exists (select 1 from public.rotulos_produtos where nome = 'Metacoil Pro 3 em 1');

notify pgrst, 'reload schema';
