-- 0231 — O POST EXTRA TAMBÉM APARECE COMO PROGRAMADO.
--
-- `pecas_programadas()` só olhava a caixinha da fase de pós-entrega do MÊS. O
-- post extra não tem mês: as etapas dele são as da própria task (0212), e ele
-- nunca ganhava o sinal de programado. Agora conta como programado quando a
-- ÚLTIMA etapa da task dele está concluída.
--
-- SEM LINHA: troca o corpo de `pecas_programadas()`.

create or replace function public.pecas_programadas(p_ids uuid[])
returns setof uuid
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_ids is null or array_length(p_ids, 1) is null then
    return;
  end if;

  return query
    select p.id
      from public.posts p
     where p.id = any(p_ids)
       and (
         public.is_staff()
         or (
           p.client_id in (select public.my_client_ids())
           and p.enviado_em is not null
         )
       )
       and (
         -- o post do mês: a caixinha da fase de pós-entrega
         exists (
           select 1
             from public.subtasks s
             join public.post_etapa_progresso g
               on g.subtask_id = s.id and g.post_id = p.id
            where s.task_id = p.social_task_id
              and s.social_papel = 'pos_entrega'
              and g.concluido
         )
         -- o post extra: a última etapa da task dele
         or (
           p.task_extra_id is not null
           and exists (
             select 1
               from public.subtasks u
              where u.task_id = p.task_extra_id
                and u.status = 'concluida'
                and u.ordem = (
                  select max(x.ordem) from public.subtasks x
                   where x.task_id = p.task_extra_id and x.parent_id is null)
           )
         )
       );
end;
$$;

revoke all on function public.pecas_programadas(uuid[]) from public, anon;
grant execute on function public.pecas_programadas(uuid[]) to authenticated;
