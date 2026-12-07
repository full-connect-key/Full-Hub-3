-- 0195 - AS DEMANDAS DENTRO DA CAMPANHA, NO PORTAL.
--
-- Pedido do usuario: a demanda ligada a uma campanha (0166) para de aparecer
-- solta no inicio do portal e passa a aparecer DENTRO da campanha. Duas coisas
-- impediam:
--
-- 1. `demandas_do_portal` corta o concluido ha mais de 14 dias (ela e a lista
--    do que esta andando). Dentro da campanha o concluido e historico e fica.
-- 2. O cartao da campanha so contava as PECAS; uma campanha feita so de
--    demandas ligadas dizia "Os materiais desta campanha ainda estao em
--    producao" mesmo com tudo entregue.
--
-- As duas funcoes sao `security definer` pelo mesmo motivo da 0160: o
-- cliente nao tem policy em `tasks` nem em `subtasks`.

create or replace function public.demandas_da_campanha_no_portal(p_campanha uuid)
returns table (task_id uuid, client_id uuid, titulo text, prazo date, concluida boolean,
               esperando boolean, etapas jsonb, campanha_id uuid)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  conta uuid := (select c.client_id from public.campaigns c where c.id = p_campanha);
begin
  if conta is null then
    return;
  end if;
  if not public.is_staff() and conta not in (select public.my_client_ids()) then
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
  where t.campanha_id = p_campanha
    and t.publicada_em is not null
    and t.arquivada_em is null
    and t.status <> 'cancelada'
    and not t.interna
  order by t.status = 'concluido', t.created_at desc;
end;
$$;

revoke all on function public.demandas_da_campanha_no_portal(uuid) from public, anon;
grant execute on function public.demandas_da_campanha_no_portal(uuid) to authenticated;

-- QUANTOS TRABALHOS CADA CAMPANHA DA CONTA TEM, E QUANTOS ACABARAM: o numero
-- do cartao da campanha quando ela nao tem peca (ou ao lado das pecas).
create or replace function public.trabalhos_das_campanhas_no_portal(p_cliente uuid)
returns table (campanha_id uuid, total integer, concluidos integer)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  if not public.is_staff() and p_cliente not in (select public.my_client_ids()) then
    return;
  end if;

  return query
  select t.campanha_id,
         count(*)::integer,
         count(*) filter (where t.status = 'concluido')::integer
    from public.tasks t
   where t.client_id = p_cliente
     and t.campanha_id is not null
     and t.publicada_em is not null
     and t.arquivada_em is null
     and t.status <> 'cancelada'
     and not t.interna
   group by t.campanha_id;
end;
$$;

revoke all on function public.trabalhos_das_campanhas_no_portal(uuid) from public, anon;
grant execute on function public.trabalhos_das_campanhas_no_portal(uuid) to authenticated;
