-- Valores de receita (contrato, medições, faturado, notas emitidas) passam a ser
-- exclusivos do administrador. A permissão 'financeiro' deixa de existir para
-- usuários comuns: quem a tinha perde o acesso, e has_permission('financeiro')
-- passa a responder só para admin — assim todas as políticas que já usam
-- has_permission('financeiro') (obra_medicoes, obra_financeiro, bucket
-- notas-fiscais-emitidas, cartão por obra) ficam restritas ao admin.

update public.app_profiles
   set permissions = array_remove(permissions, 'financeiro')
 where 'financeiro' = any(permissions);

create or replace function public.has_permission(permission_name text)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select exists (
    select 1 from public.app_profiles
    where id = auth.uid()
      and active
      and (
        role = 'admin'
        or (permission_name <> 'financeiro' and permission_name = any(permissions))
      )
  );
$$;
