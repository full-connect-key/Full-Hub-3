-- 0233 — O POST EXTRA É UMA SUBTAREFA DENTRO DA DEMANDA DO MÊS.
--
-- Pedido do usuário: juntar o post extra aos posts do mês (`social_task_id`)
-- REABRIA as fases do mês e deixava tarefas atrasadas, porque cada fase passa
-- a esperar a peça nova. O extra tem ritmo próprio: aval e envio só dele.
--
-- Agora, quando a conta tem o mês aberto, o extra vira um GRUPO de etapas
-- dentro da demanda do mês ("Post extra · tema" → Pauta, Conteúdo, Layout…),
-- com datas a definir. As fases do mês não são tocadas: o grupo não tem
-- `social_papel`, então não cria caixinha em post nenhum.
--
-- `posts.etapa_extra_id` aponta para o grupo; `task_extra_id` passa a ser a
-- demanda em que ele mora (a do mês, ou a task avulsa quando não há mês).

alter table public.posts
  add column if not exists etapa_extra_id uuid
    references public.subtasks (id) on delete set null;

create index if not exists posts_etapa_extra_idx
  on public.posts (etapa_extra_id) where etapa_extra_id is not null;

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
         -- o post extra dentro do mês: a última etapa do grupo dele
         or (
           p.etapa_extra_id is not null
           and exists (
             select 1
               from public.subtasks u
              where u.parent_id = p.etapa_extra_id
                and u.status = 'concluida'
                and u.ordem = (
                  select max(x.ordem) from public.subtasks x
                   where x.parent_id = p.etapa_extra_id)
           )
         )
         -- o post extra avulso: a última etapa da task dele
         or (
           p.task_extra_id is not null
           and p.etapa_extra_id is null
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
