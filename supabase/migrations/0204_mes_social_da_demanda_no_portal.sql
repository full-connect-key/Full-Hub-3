-- 0204 - O CARTAO DO MES DE SOCIAL NO PORTAL ABRE O MES, NAO AS APROVACOES.
--
-- Relato do usuario: no portal da ABF, o box "Social · Dezembro/2026" levava a
-- tela de Aprovacoes do projeto, vazia. O cliente nao le `tasks`, entao a tela
-- pergunta aqui quais das demandas a vista sao meses de social, e de que mes.

drop function if exists public.meses_de_social_das_demandas(uuid[]);

create or replace function public.meses_de_social_das_demandas(p_ids uuid[])
returns table (task_id uuid, mes text)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  return query
    select t.id, to_char(t.social_do_mes, 'YYYY-MM')
      from public.tasks t
     where t.id = any (p_ids)
       and t.social_do_mes is not null
       and (public.is_staff() or t.client_id in (select public.my_client_ids()));
end;
$$;

revoke all on function public.meses_de_social_das_demandas(uuid[]) from public, anon;
grant execute on function public.meses_de_social_das_demandas(uuid[]) to authenticated;
