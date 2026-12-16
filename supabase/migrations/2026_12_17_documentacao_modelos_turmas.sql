-- ============================================================
-- Documentação × Documentos RH (modelos) e turmas de treinamento.
-- 1. Um modelo pode "gerar" um tipo de documento (ex.: Ordem de
--    Serviço → tipo "Ordem de serviço"). Ao emitir, cada funcionário
--    ganha o lançamento na pasta, aguardando assinatura até a via
--    assinada ser anexada.
-- 2. Turmas de treinamento (NR): lote com os campos usados na emissão
--    da lista de presença e dos certificados.
-- 3. Modelos base de certificado e lista de presença de treinamento.
-- Depende de 2026_10_30_documentos_funcionarios.sql e
-- 2026_12_17_documentacao_funcionarios.sql.
-- RODAR MANUALMENTE no SQL Editor do Supabase. Idempotente.
-- ============================================================

alter table public.doc_modelos add column if not exists doc_tipo_id uuid references public.doc_tipos(id) on delete set null;

alter table public.doc_registros add column if not exists emitido_id uuid references public.doc_emitidos(id) on delete cascade;
create unique index if not exists doc_registros_emitido_uidx on public.doc_registros (emitido_id) where emitido_id is not null;

-- Turma: campos preenchidos e modelos usados (para sugerir na próxima)
alter table public.doc_lotes add column if not exists valores_extras jsonb;
alter table public.doc_lotes add column if not exists modelos uuid[];
alter table public.doc_lotes add column if not exists turma boolean not null default false;

-- ── Lançamento a partir de um documento emitido ──
create or replace function public.doc_registro_de_emitido(p_emitido_id uuid, p_tipo uuid)
returns void language plpgsql as $$
begin
  insert into public.doc_registros (funcionario_id, tipo_id, data_documento, cargo_funcao, emitido_id)
  select e.funcionario_id, p_tipo, em.data_emissao,
         concat_ws(' / ', nullif(trim(f.cargo), ''), nullif(trim(f.funcao), '')), e.id
    from public.doc_emitidos e
    join public.doc_emissoes em on em.id = e.emissao_id
    join public.funcionarios f on f.id = e.funcionario_id
   where e.id = p_emitido_id
  on conflict (emitido_id) where emitido_id is not null do nothing;

  insert into public.doc_exigencias (funcionario_id, tipo_id)
  select funcionario_id, p_tipo from public.doc_emitidos where id = p_emitido_id
  on conflict do nothing;
end $$;

-- Emitiu um modelo ligado a um tipo (e não coletivo) → lança na pasta
create or replace function public.doc_emitidos_gera_registro()
returns trigger language plpgsql as $$
declare v_tipo uuid; v_coletivo boolean;
begin
  select doc_tipo_id, coletivo into v_tipo, v_coletivo from public.doc_modelos where id = new.modelo_id;
  if v_tipo is not null and not v_coletivo then
    perform public.doc_registro_de_emitido(new.id, v_tipo);
  end if;
  return new;
end $$;

drop trigger if exists doc_emitidos_gera_registro on public.doc_emitidos;
create trigger doc_emitidos_gera_registro after insert on public.doc_emitidos
  for each row execute function public.doc_emitidos_gera_registro();

-- Ligou/trocou o tipo de um modelo → vale para todas as versões e
-- para o que já tinha sido emitido
create or replace function public.doc_modelos_tipo_alterado()
returns trigger language plpgsql as $$
declare r record;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if tg_op = 'UPDATE' and new.doc_tipo_id is not distinct from old.doc_tipo_id then return new; end if;
  if tg_op = 'INSERT' and new.doc_tipo_id is null then return new; end if;

  update public.doc_modelos set doc_tipo_id = new.doc_tipo_id
   where grupo_id = new.grupo_id and id <> new.id and doc_tipo_id is distinct from new.doc_tipo_id;

  -- lançamentos que vieram deste modelo (fora de turma): troca o tipo ou remove
  if new.doc_tipo_id is null then
    delete from public.doc_registros d using public.doc_emitidos e, public.doc_modelos m
     where d.emitido_id = e.id and e.modelo_id = m.id and m.grupo_id = new.grupo_id and d.lote_id is null;
  else
    update public.doc_registros d set tipo_id = new.doc_tipo_id
      from public.doc_emitidos e, public.doc_modelos m
     where d.emitido_id = e.id and e.modelo_id = m.id and m.grupo_id = new.grupo_id and d.lote_id is null
       and d.tipo_id <> new.doc_tipo_id;
    if not new.coletivo then
      for r in select e.id from public.doc_emitidos e join public.doc_modelos m on m.id = e.modelo_id
                where m.grupo_id = new.grupo_id loop
        perform public.doc_registro_de_emitido(r.id, new.doc_tipo_id);
      end loop;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists doc_modelos_tipo_alterado on public.doc_modelos;
create trigger doc_modelos_tipo_alterado after insert or update of doc_tipo_id on public.doc_modelos
  for each row execute function public.doc_modelos_tipo_alterado();

-- ── Modelos base para turmas de treinamento ──
insert into public.doc_modelos (grupo_id, nome, versao, vigencia, exige_assinatura, coletivo, conteudo_html, campos_extras, criado_por_nome)
select '7d0c1a10-0010-4000-8000-000000000010', 'Certificado de treinamento', '1.0', current_date, true, false,
$html$<h1>Certificado de Treinamento</h1><p><strong>{{empresa.nome}}</strong> – CNPJ {{empresa.cnpj}}</p><p>Certificamos que <strong>{{funcionario.nome}}</strong>, CPF {{funcionario.cpf}}, cargo {{funcionario.cargo}}, participou e foi aprovado(a) no treinamento:</p><table><tbody><tr><th><p>Treinamento</p></th><td><p>{{campo.treinamento}}</p></td></tr><tr><th><p>Modalidade</p></th><td><p>{{campo.modalidade}}</p></td></tr><tr><th><p>Carga horária</p></th><td><p>{{campo.carga_horaria}}</p></td></tr><tr><th><p>Data(s) de realização</p></th><td><p>{{campo.periodo}}</p></td></tr><tr><th><p>Local</p></th><td><p>{{campo.local}}</p></td></tr></tbody></table><h2>Conteúdo programático</h2><p>{{campo.conteudo_programatico}}</p><p>Rio de Janeiro/RJ, {{data_emissao_extenso}}.</p><table><tbody><tr><td><p>______________________________</p><p>{{funcionario.nome}}</p><p>Trabalhador</p></td><td><p>______________________________</p><p>{{campo.instrutor_nome}}</p><p>Instrutor – {{campo.instrutor_qualificacao}}</p></td><td><p>______________________________</p><p>{{campo.rt_nome}}</p><p>Responsável técnico – {{campo.rt_registro}}</p></td></tr></tbody></table>$html$,
'[{"chave":"treinamento","rotulo":"Treinamento","padrao":""},{"chave":"modalidade","rotulo":"Modalidade (inicial, periódico, eventual)","padrao":"Inicial"},{"chave":"carga_horaria","rotulo":"Carga horária","padrao":""},{"chave":"periodo","rotulo":"Data(s) de realização","padrao":""},{"chave":"local","rotulo":"Local","padrao":"Estrada do Rio Grande, 268 – Taquara, Rio de Janeiro/RJ"},{"chave":"conteudo_programatico","rotulo":"Conteúdo programático","padrao":""},{"chave":"instrutor_nome","rotulo":"Instrutor","padrao":"João Victor Sameiro"},{"chave":"instrutor_qualificacao","rotulo":"Qualificação do instrutor","padrao":"Engenheiro de Segurança do Trabalho"},{"chave":"rt_nome","rotulo":"Responsável técnico","padrao":"João Victor Sameiro"},{"chave":"rt_registro","rotulo":"Registro do responsável técnico (CREA)","padrao":""}]'::jsonb, 'Carga inicial'
where not exists (select 1 from public.doc_modelos where grupo_id = '7d0c1a10-0010-4000-8000-000000000010');

insert into public.doc_modelos (grupo_id, nome, versao, vigencia, exige_assinatura, coletivo, conteudo_html, campos_extras, criado_por_nome)
select '7d0c1a10-0011-4000-8000-000000000011', 'Lista de presença de treinamento', '1.0', current_date, false, true,
$html$<h1>Lista de Presença</h1><p><strong>{{empresa.nome}}</strong> – CNPJ {{empresa.cnpj}}</p><table><tbody><tr><th><p>Treinamento</p></th><td><p>{{campo.treinamento}}</p></td></tr><tr><th><p>Modalidade</p></th><td><p>{{campo.modalidade}}</p></td></tr><tr><th><p>Carga horária</p></th><td><p>{{campo.carga_horaria}}</p></td></tr><tr><th><p>Data(s)</p></th><td><p>{{campo.periodo}}</p></td></tr><tr><th><p>Local</p></th><td><p>{{campo.local}}</p></td></tr><tr><th><p>Instrutor</p></th><td><p>{{campo.instrutor_nome}} – {{campo.instrutor_qualificacao}}</p></td></tr></tbody></table><h2>Conteúdo programático</h2><p>{{campo.conteudo_programatico}}</p><h2>Participantes</h2><p>{{lista_recebimento}}</p><p>Rio de Janeiro/RJ, {{data_emissao_extenso}}.</p><p>______________________________</p><p>{{campo.instrutor_nome}} – Instrutor</p>$html$,
'[{"chave":"treinamento","rotulo":"Treinamento","padrao":""},{"chave":"modalidade","rotulo":"Modalidade (inicial, periódico, eventual)","padrao":"Inicial"},{"chave":"carga_horaria","rotulo":"Carga horária","padrao":""},{"chave":"periodo","rotulo":"Data(s) de realização","padrao":""},{"chave":"local","rotulo":"Local","padrao":"Estrada do Rio Grande, 268 – Taquara, Rio de Janeiro/RJ"},{"chave":"conteudo_programatico","rotulo":"Conteúdo programático","padrao":""},{"chave":"instrutor_nome","rotulo":"Instrutor","padrao":"João Victor Sameiro"},{"chave":"instrutor_qualificacao","rotulo":"Qualificação do instrutor","padrao":"Engenheiro de Segurança do Trabalho"}]'::jsonb, 'Carga inicial'
where not exists (select 1 from public.doc_modelos where grupo_id = '7d0c1a10-0011-4000-8000-000000000011');
