-- 0201 - O PORTAL SEPARADO POR VERTENTE.
--
-- Pedido do usuario (proposta validada): no portal, a barra "Vertente" no topo
-- recorta todas as abas. O cliente nao le `tasks` (RLS), entao o portal
-- precisa saber, pelo banco, de qual vertente e cada mes de social: a funcao
-- da 0200 passa a devolver a vertente junto.

drop function if exists public.social_tasks_do_portal(text, uuid);

create or replace function public.social_tasks_do_portal(p_mes text, p_client_id uuid default null)
returns table (task_id uuid, vertente_id uuid, vertente_nome text)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  primeiro date;
begin
  begin
    primeiro := to_date(p_mes || '-01', 'YYYY-MM-DD');
  exception when others then
    return;
  end;

  if public.is_staff() and p_client_id is null then
    return;
  end if;

  return query
    select t.id, t.vertente_id, v.nome
      from public.tasks t
      left join public.client_vertentes v on v.id = t.vertente_id
     where t.social_do_mes = primeiro
       and case
             when public.is_staff() then t.client_id = p_client_id
             else t.client_id in (select public.my_client_ids())
                  and (p_client_id is null or t.client_id = p_client_id)
           end;
end;
$$;

revoke all on function public.social_tasks_do_portal(text, uuid) from public, anon;
grant execute on function public.social_tasks_do_portal(text, uuid) to authenticated;
