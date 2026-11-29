-- ===========================================================================
-- 0166 - A DEMANDA DENTRO DA CAMPANHA
--
-- Pedido do usuario: uma task aberta FORA da campanha (a adesivacao da maquina
-- do lancamento da flagship) precisa poder entrar nela depois, por um botao.
--
-- `tasks.campanha_id` e o vinculo. Ele NAO e `campaigns.task_id`: aquele
-- aponta a demanda que NASCE com a campanha, cujas etapas sao as pecas. Este
-- pendura uma demanda ja existente, com as etapas dela, sem transforma-las em
-- pecas.
--
-- A campanha e a demanda tem de ser da MESMA CONTA -- quem garante e o
-- gatilho, porque policy nao compara duas tabelas na escrita de uma coluna.
-- ===========================================================================

alter table public.tasks
  add column if not exists campanha_id uuid references public.campaigns(id) on delete set null;

create index if not exists tasks_da_campanha on public.tasks (campanha_id)
  where campanha_id is not null;

create or replace function public.tasks_campanha_da_mesma_conta()
returns trigger
language plpgsql
as $func$
begin
  if new.campanha_id is not null and not exists (
    select 1 from public.campaigns c
     where c.id = new.campanha_id and c.client_id = new.client_id
  ) then
    raise exception 'Esta campanha e de outra conta. Escolha uma campanha do mesmo cliente da demanda.';
  end if;
  return new;
end;
$func$;

drop trigger if exists tasks_campanha_da_mesma_conta on public.tasks;
create trigger tasks_campanha_da_mesma_conta
  before insert or update of campanha_id, client_id on public.tasks
  for each row execute function public.tasks_campanha_da_mesma_conta();

-- O box do portal passa a dizer de qual campanha a demanda e. O tipo de
-- retorno muda, entao a funcao e recriada (e os grants voltam junto).
drop function if exists public.demandas_do_portal(uuid);

create function public.demandas_do_portal(p_cliente uuid default null)
returns table (
  task_id      uuid,
  client_id    uuid,
  titulo       text,
  prazo        date,
  concluida    boolean,
  esperando    boolean,
  etapas       jsonb,
  campanha_id  uuid
)
language plpgsql
stable
security definer
set search_path = public
as $func$
begin
  if not public.is_staff() and p_cliente is not null
     and p_cliente not in (select public.my_client_ids()) then
    return;
  end if;

  return query
  select
    t.id,
    t.client_id,
    t.titulo,
    t.data_fim::date,
    t.status = 'concluido',
    exists (
      select 1
        from public.approval_rounds r
        join public.subtasks s on s.id = r.content_id
       where r.content_type = 'subtask'
         and r.escopo = 'cliente'
         and r.status = 'pendente'
         and s.task_id = t.id
    ),
    coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'titulo', e.titulo,
                 'estado', case
                   when e.status = 'concluida' then 'concluida'
                   when e.status = 'nao_iniciada' then 'a_fazer'
                   else 'em_andamento'
                 end
               ) order by e.ordem, e.created_at)
        from public.subtasks e
       where e.task_id = t.id
         and e.parent_id is null
    ), '[]'::jsonb),
    t.campanha_id
  from public.tasks t
  where t.publicada_em is not null
    and t.arquivada_em is null
    and t.social_do_mes is null
    and t.status <> 'cancelada'
    and (t.status <> 'concluido' or t.concluida_em > now() - interval '14 days')
    and not exists (select 1 from public.campaigns c where c.task_id = t.id)
    and case
          when p_cliente is not null then t.client_id = p_cliente
          when public.is_staff() then false
          else t.client_id in (select public.my_client_ids())
        end
  order by t.created_at desc
  limit 60;
end;
$func$;

comment on function public.demandas_do_portal(uuid) is
  'As demandas abertas de uma conta, como o portal as mostra (0160/0166): nome, etapas de primeiro nivel, se ha material esperando o cliente e a campanha a que pertence.';

revoke all on function public.demandas_do_portal(uuid) from public;
revoke all on function public.demandas_do_portal(uuid) from anon;
grant execute on function public.demandas_do_portal(uuid) to authenticated;

notify pgrst, 'reload schema';
