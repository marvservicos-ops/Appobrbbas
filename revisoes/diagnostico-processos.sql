-- =====================================================================
-- DIAGNÓSTICO DE PROCESSOS — marv-gestão
-- Somente leitura (só SELECT). Rode cada bloco SEPARADAMENTE no
-- SQL Editor do Supabase: selecione o bloco inteiro e clique em Run.
-- Período analisado: últimos 180 dias.
-- =====================================================================


-- ---------------------------------------------------------------------
-- BLOCO 1 — Indicadores gerais (uma linha por indicador)
-- ---------------------------------------------------------------------
with p as (select (current_date - 180) as ini)
select area, indicador, valor from (

  -- OBRAS
  select 1 as o, 'Obras' as area, 'Obras com status: ' || coalesce(status, '(vazio)') as indicador, count(*)::text as valor
    from obras group by status
  union all
  select 2, 'Obras', 'Em andamento com término previsto já vencido', count(*)::text
    from obras where status = 'Em Andamento' and previsao_termino::date < current_date

  -- RDO
  union all
  select 10, 'RDO', 'RDOs no período', count(*)::text
    from rdos, p where data >= p.ini
  union all
  select 11, 'RDO', 'RDOs no período com status: ' || status, count(*)::text
    from rdos, p where data >= p.ini group by status
  union all
  select 12, 'RDO', 'Dias médios entre o dia do RDO e o registro no sistema', round(avg(created_at::date - data), 1)::text
    from rdos, p where data >= p.ini
  union all
  select 13, 'RDO', 'Relatórios importados do Diário de Obra no período', count(*)::text
    from diario_obra_relatorios, p where data >= p.ini
  union all
  select 14, 'RDO', 'Obras em andamento SEM nenhum RDO nos últimos 7 dias', count(*)::text
    from obras o where status = 'Em Andamento'
      and not exists (select 1 from rdos r where r.obra_id = o.id and r.data >= current_date - 7)
      and not exists (select 1 from diario_obra_relatorios d where d.obra_id = o.id and d.data >= current_date - 7)

  -- COMPRAS / MATERIAIS DE OBRA
  union all
  select 20, 'Compras', 'Materiais comprados no período',
         count(*) || ' itens / R$ ' || to_char(coalesce(sum(valor_total), 0), 'FM999G999G990D00')
    from obra_materiais, p where coalesce(data_compra::date, created_at::date) >= p.ini
  union all
  select 21, 'Compras', 'Prazo médio compra → chegada (dias)', round(avg(data_chegada::date - data_compra::date), 1)::text
    from obra_materiais, p where data_chegada is not null and data_compra is not null and data_compra::date >= p.ini
  union all
  select 22, 'Compras', 'Chegaram DEPOIS da data prevista',
         count(*) filter (where data_chegada::date > data_prevista_chegada::date) || ' de ' || count(*)
         || ' (' || coalesce(round(100.0 * count(*) filter (where data_chegada::date > data_prevista_chegada::date) / nullif(count(*), 0))::text, '0')
         || '%) — atraso médio ' || coalesce(round(avg(data_chegada::date - data_prevista_chegada::date) filter (where data_chegada::date > data_prevista_chegada::date), 1)::text, '0') || ' dias'
    from obra_materiais, p where data_chegada is not null and data_prevista_chegada is not null
      and coalesce(data_compra::date, created_at::date) >= p.ini
  union all
  select 23, 'Compras', 'Previsão de chegada já vencida e material ainda não chegou', count(*)::text
    from obra_materiais where data_chegada is null and data_prevista_chegada::date < current_date
  union all
  select 24, 'Compras', 'Compras com prazo de até 2 dias entre compra e chegada prevista (urgência)',
         count(*) filter (where data_prevista_chegada::date - data_compra::date <= 2) || ' de ' || count(*)
    from obra_materiais, p where data_compra is not null and data_prevista_chegada is not null and data_compra::date >= p.ini
  union all
  select 25, 'Compras', 'Compras sem OC vinculada', count(*) filter (where oc_id is null and coalesce(numero_oc, '') = '') || ' de ' || count(*)
    from obra_materiais, p where coalesce(data_compra::date, created_at::date) >= p.ini
  union all
  select 26, 'Compras', 'Compras sem valor preenchido', count(*) filter (where coalesce(valor_total, 0) = 0) || ' de ' || count(*)
    from obra_materiais, p where coalesce(data_compra::date, created_at::date) >= p.ini
  union all
  select 27, 'Compras', 'Compras sem data prevista de chegada', count(*) filter (where data_prevista_chegada is null) || ' de ' || count(*)
    from obra_materiais, p where coalesce(data_compra::date, created_at::date) >= p.ini
  union all
  select 28, 'Compras', 'Obras com previsão de materiais cadastrada', count(distinct obra_id)::text
    from obra_previsao_materiais

  -- CARTÃO CORPORATIVO
  union all
  select 30, 'Cartão', 'Lançamentos no período',
         count(*) || ' / R$ ' || to_char(coalesce(sum(valor), 0), 'FM999G999G990D00')
    from cartao_lancamentos, p where data >= p.ini
  union all
  select 31, 'Cartão', 'Sem destino (obra ou empresa)', count(*) filter (where destino is null) || ' de ' || count(*)
    from cartao_lancamentos, p where data >= p.ini and valor > 0
  union all
  select 32, 'Cartão', 'Destino "obra" mas sem obra escolhida', count(*)::text
    from cartao_lancamentos, p where data >= p.ini and destino = 'obra' and obra_id is null
  union all
  select 33, 'Cartão', 'Destino "empresa" mas sem categoria', count(*)::text
    from cartao_lancamentos, p where data >= p.ini and destino = 'empresa' and categoria_id is null
  union all
  select 34, 'Cartão', 'Sem comprovante e sem dispensa',
         count(*) || ' / R$ ' || to_char(coalesce(sum(valor), 0), 'FM999G999G990D00')
    from cartao_lancamentos c, p where c.data >= p.ini and c.valor > 0 and c.dispensa_comprovante is null
      and not exists (select 1 from cartao_comprovantes cc where cc.lancamento_id = c.id)
  union all
  select 35, 'Cartão', 'Dias médios entre o gasto e o lançamento', round(avg(created_at::date - data), 1)::text
    from cartao_lancamentos, p where data >= p.ini

  -- DESPESAS AVULSAS DE OBRA
  union all
  select 40, 'Despesas obra', 'Despesas no período',
         count(*) || ' / R$ ' || to_char(coalesce(sum(valor), 0), 'FM999G999G990D00')
    from obra_despesas, p where data >= p.ini
  union all
  select 41, 'Despesas obra', 'Sem comprovante', count(*) filter (where comprovante_path is null) || ' de ' || count(*)
    from obra_despesas, p where data >= p.ini
  union all
  select 42, 'Despesas obra', 'Dias médios entre o gasto e o lançamento', round(avg(created_at::date - data), 1)::text
    from obra_despesas, p where data >= p.ini

  -- NOTAS E CONTAS A PAGAR
  union all
  select 50, 'Notas/Pagar', 'Notas de compra no período',
         count(*) || ' / R$ ' || to_char(coalesce(sum(valor_total), 0), 'FM999G999G990D00')
    from notas_compra, p where data_entrada >= p.ini
  union all
  select 51, 'Notas/Pagar', 'Notas sem obra vinculada', count(*) filter (where obra_id is null) || ' de ' || count(*)
    from notas_compra, p where data_entrada >= p.ini
  union all
  select 52, 'Notas/Pagar', 'Dias médios entre emissão da NF e entrada no sistema', round(avg(data_entrada - data_emissao), 1)::text
    from notas_compra, p where data_entrada >= p.ini and data_emissao is not null
  union all
  select 53, 'Notas/Pagar', 'Contas VENCIDAS e não pagas',
         count(*) || ' / R$ ' || to_char(coalesce(sum(valor), 0), 'FM999G999G990D00')
    from contas_pagar where status in ('pendente', 'conferido_dda') and data_vencimento < current_date
  union all
  select 54, 'Notas/Pagar', 'Pagas com atraso no período',
         count(*) filter (where data_pagamento > data_vencimento) || ' de ' || count(*)
    from contas_pagar, p where status = 'pago' and data_pagamento >= p.ini
  union all
  select 55, 'Notas/Pagar', 'Contas com divergência em aberto', count(*)::text
    from contas_pagar where status = 'divergente'

  -- MEDIÇÕES (RECEBER DO CLIENTE)
  union all
  select 60, 'Medições', 'Planejadas com data prevista vencida (não faturadas)',
         count(*) || ' / R$ ' || to_char(coalesce(sum(valor_previsto), 0), 'FM999G999G990D00')
    from obra_medicoes where status = 'planejada' and data_prevista < current_date
  union all
  select 61, 'Medições', 'Faturadas e vencidas sem recebimento',
         count(*) || ' / R$ ' || to_char(coalesce(sum(coalesce(valor_faturado, valor_previsto)), 0), 'FM999G999G990D00')
    from obra_medicoes where status in ('faturada', 'atrasada') and data_vencimento < current_date
  union all
  select 62, 'Medições', 'Dias médios entre data prevista e emissão da NF', round(avg(data_emissao - data_prevista), 1)::text
    from obra_medicoes, p where data_emissao >= p.ini and data_prevista is not null
  union all
  select 63, 'Medições', 'Dias médios entre emissão e recebimento', round(avg(data_pagamento - data_emissao), 1)::text
    from obra_medicoes, p where status = 'recebida' and data_pagamento >= p.ini and data_emissao is not null

  -- FERRAMENTAS
  union all
  select 70, 'Ferramentas', 'Itens emprestados ainda não devolvidos', count(*)::text
    from ferramenta_emprestimo_itens where data_devolucao is null
  union all
  select 71, 'Ferramentas', 'Não devolvidos com devolução prevista VENCIDA', count(*)::text
    from ferramenta_emprestimo_itens i join ferramenta_emprestimos e on e.id = i.emprestimo_id
    where i.data_devolucao is null and e.data_prevista_devolucao < current_date
  union all
  select 72, 'Ferramentas', 'Não devolvidos há mais de 30 dias', count(*)::text
    from ferramenta_emprestimo_itens i join ferramenta_emprestimos e on e.id = i.emprestimo_id
    where i.data_devolucao is null and e.data_emprestimo < current_date - 30
  union all
  select 73, 'Ferramentas', 'Empréstimos sem data prevista de devolução', count(*) filter (where data_prevista_devolucao is null) || ' de ' || count(*)
    from ferramenta_emprestimos, p where data_emprestimo >= p.ini
  union all
  select 74, 'Ferramentas', 'Dias médios fora (itens devolvidos)', round(avg(i.data_devolucao - e.data_emprestimo), 1)::text
    from ferramenta_emprestimo_itens i join ferramenta_emprestimos e on e.id = i.emprestimo_id, p
    where i.data_devolucao >= p.ini

  -- LIBERAÇÕES DE ACESSO
  union all
  select 80, 'Liberações', 'Liberações enviadas no período', count(*)::text
    from liberacoes, p where status = 'enviada' and data_inicio >= p.ini
  union all
  select 81, 'Liberações', 'Enviadas no próprio dia do início ou depois (em cima da hora)',
         count(*) filter (where enviada_em::date >= data_inicio) || ' de ' || count(*)
    from liberacoes, p where status = 'enviada' and data_inicio >= p.ini
  union all
  select 82, 'Liberações', 'Rascunhos com data de início já passada', count(*)::text
    from liberacoes where status = 'rascunho' and data_inicio < current_date

  -- ESTOQUE
  union all
  select 90, 'Estoque', 'Movimentações no período (entradas / saídas)',
         count(*) filter (where tipo = 'entrada') || ' / ' || count(*) filter (where tipo = 'saida')
    from estoque_registros, p where data >= p.ini
  union all
  select 91, 'Estoque', 'Saídas com produto sem cadastro (texto livre)', count(*) filter (where produto_id is null) || ' de ' || count(*)
    from estoque_registros, p where data >= p.ini and tipo = 'saida'
  union all
  select 92, 'Estoque', 'Dias médios entre a movimentação e o lançamento', round(avg(created_at::date - data), 1)::text
    from estoque_registros, p where data >= p.ini

) x
order by o, indicador;


-- ---------------------------------------------------------------------
-- BLOCO 2 — Raio-X por obra (obras aprovadas e em andamento)
-- ---------------------------------------------------------------------
select
  o.titulo,
  o.status,
  o.previsao_termino,
  case when o.previsao_termino::date < current_date then current_date - o.previsao_termino::date end as dias_apos_termino_previsto,
  (select count(*) from rdos r where r.obra_id = o.id and r.data >= current_date - 30)
    + (select count(*) from diario_obra_relatorios d where d.obra_id = o.id and d.data >= current_date - 30) as rdos_30_dias,
  greatest((select max(r.data) from rdos r where r.obra_id = o.id),
           (select max(d.data) from diario_obra_relatorios d where d.obra_id = o.id)) as ultimo_rdo,
  (select coalesce(sum(m.valor_total), 0) from obra_materiais m where m.obra_id = o.id) as materiais_comprados_rs,
  (select coalesce(sum(pm.valor), 0) from obra_previsao_materiais pm where pm.obra_id = o.id) as materiais_previstos_rs,
  (select count(*) from obra_materiais m where m.obra_id = o.id and m.data_chegada is null and m.data_prevista_chegada::date < current_date) as materiais_atrasados,
  (select coalesce(sum(d.valor), 0) from obra_despesas d where d.obra_id = o.id) as despesas_avulsas_rs,
  (select coalesce(sum(c.valor), 0) from cartao_lancamentos c where c.obra_id = o.id) as cartao_rs,
  (select coalesce(sum(n.valor_total), 0) from notas_compra n where n.obra_id = o.id) as notas_compra_rs,
  (select coalesce(sum(md.valor_previsto), 0) from obra_medicoes md where md.obra_id = o.id) as medicoes_previstas_rs,
  (select coalesce(sum(md.valor_recebido), 0) from obra_medicoes md where md.obra_id = o.id) as medicoes_recebidas_rs,
  (select count(*) from obra_medicoes md where md.obra_id = o.id
     and ((md.status = 'planejada' and md.data_prevista < current_date)
       or (md.status in ('faturada', 'atrasada') and md.data_vencimento < current_date))) as medicoes_em_atraso,
  (select count(*) from ferramenta_emprestimo_itens i join ferramenta_emprestimos e on e.id = i.emprestimo_id
     where e.obra_id = o.id and i.data_devolucao is null) as ferramentas_na_obra
from obras o
where o.status in ('Aprovada', 'Em Andamento')
order by o.status, o.titulo;


-- ---------------------------------------------------------------------
-- BLOCO 3 — Uso do sistema por mês (quantos registros cada módulo recebeu)
-- ---------------------------------------------------------------------
select
  to_char(m, 'YYYY-MM') as mes,
  (select count(*) from rdos where date_trunc('month', created_at) = m) as rdos,
  (select count(*) from obra_materiais where date_trunc('month', created_at) = m) as compras_obra,
  (select count(*) from obra_material_movimentos where date_trunc('month', created_at) = m) as mov_materiais,
  (select count(*) from estoque_registros where date_trunc('month', created_at) = m) as estoque,
  (select count(*) from cartao_lancamentos where date_trunc('month', created_at) = m) as cartao,
  (select count(*) from obra_despesas where date_trunc('month', created_at) = m) as despesas_obra,
  (select count(*) from notas_compra where date_trunc('month', created_at) = m) as notas,
  (select count(*) from contas_pagar where date_trunc('month', created_at) = m) as contas_pagar,
  (select count(*) from ferramenta_emprestimos where date_trunc('month', created_at) = m) as emprestimos,
  (select count(*) from liberacoes where date_trunc('month', created_at) = m) as liberacoes
from generate_series(date_trunc('month', current_date) - interval '5 months',
                     date_trunc('month', current_date), interval '1 month') m
order by 1;
