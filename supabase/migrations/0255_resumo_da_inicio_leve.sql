-- 0255: O RESUMO DA INÍCIO DEIXA DE SER A CONSULTA MAIS PESADA DO HUB.
-- `home_summary()` rodava ~3.500 vezes por dia a ~370 ms, e em horário de
-- pico passava de 5 s — com o banco sem CPU sobrando, isso derrubava o login
-- de todo mundo. Três mudanças, sem mudar nenhum número:
--   1. `security definer`: as contas já filtram pela pessoa (`eu`) ou só rodam
--      para a gestão, então a policy de cada linha era trabalho repetido.
--   2. "É agrupadora?" deixa de ser uma função chamada por etapa: vira um
--      `not exists` de filha, que o banco resolve de uma vez.
--   3. Comentários e o pulso só são calculados para a gestão (antes a conta
--      de comentários rodava para todos e era zerada no fim).
-- E um índice para "etapas concluídas na semana" no histórico.
create index if not exists task_history_etapa_concluida_idx
  on public.task_history (created_at)
  where acao = 'status_da_etapa' and para_valor = 'concluida';

create or replace function public.home_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
declare
  eu         uuid := (select auth.uid());
  gestao     boolean := public.is_gestor();
  socio      boolean := public.is_socio();
  hoje       date := public.hoje_na_agencia();
  fim_semana date := public.hoje_na_agencia() + 7;
  r          jsonb;
begin
  if eu is null then
    return '{}'::jsonb;
  end if;

  select jsonb_build_object(
    'atrasadas', count(*) filter (where s.prazo < hoje),
    'hoje',      count(*) filter (where s.prazo = hoje or (s.prazo > hoje and s.data_inicio <= hoje)),
    'semana',    count(*) filter (where s.prazo > hoje and s.prazo <= fim_semana and (s.data_inicio is null or s.data_inicio > hoje))
  )
    into r
    from public.subtasks s
    join public.tasks t on t.id = s.task_id
   where s.responsavel_id = eu
     and s.status <> 'concluida'
     and t.publicada_em is not null
     and not exists (select 1 from public.subtasks f where f.parent_id = s.id);

  r := jsonb_build_object('meu_dia', coalesce(r, '{}'::jsonb));

  r := r || jsonb_build_object('precisa_de_mim', jsonb_build_object(
    'aprovacoes', (
      select count(*) from public.approval_rounds ar
        join public.clients cl0 on cl0.id = public.cliente_da_rodada(ar.content_type, ar.content_id)
       where ar.escopo = 'interna' and ar.status = 'pendente'
         and (cl0.responsavel_atendimento_id = eu
              or (cl0.responsavel_atendimento_id is null and gestao))
    ),
    'comentarios', case when gestao then (
      select count(*) from (
        select distinct on (c.content_type, c.content_id)
               c.content_type, c.content_id, p.role
          from public.comments c
          join public.profiles p on p.id = c.autor_id
         where c.interno = false
         order by c.content_type, c.content_id, c.created_at desc
      ) ultimo
       where ultimo.role = 'cliente'
    ) else 0 end,
    'pedidos_rh', case when socio then (
      select count(*) from public.hr_requests h
       where h.status = 'pendente' and h.origem = 'solicitacao'
    ) else 0 end
  ));

  r := r || jsonb_build_object('fora_hoje', coalesce((
    select jsonb_agg(jsonb_build_object('nome', pr.nome, 'estado', tp.status)
                     order by pr.nome)
      from public.team_presence tp
      join public.profiles pr on pr.id = tp.user_id
     where tp.data = hoje
       and tp.status in ('ferias', 'licenca', 'ausente')
  ), '[]'::jsonb));

  if public.ve_clientes_parados() then
    r := r || jsonb_build_object('clientes_em_atencao', coalesce((
      select jsonb_agg(x order by x->>'cliente')
        from (
          select jsonb_build_object(
                   'cliente', cl.nome_empresa,
                   'cliente_id', cl.id,
                   'paradas', count(*),
                   'dias', max(hoje - s.prazo)
                 ) as x
            from public.subtasks s
            join public.tasks t on t.id = s.task_id
            join public.clients cl on cl.id = t.client_id
           where s.status <> 'concluida'
             and s.prazo < hoje - 3
             and t.publicada_em is not null
             and not exists (select 1 from public.subtasks f where f.parent_id = s.id)
           group by cl.id, cl.nome_empresa
        ) por_cliente
    ), '[]'::jsonb));
  end if;

  if not gestao then
    return r;
  end if;

  r := r || jsonb_build_object('pulso', jsonb_build_object(
    'atrasadas', (
      select count(*) from public.subtasks s
        join public.tasks t on t.id = s.task_id
       where s.status <> 'concluida' and s.prazo < hoje
         and t.publicada_em is not null
         and not exists (select 1 from public.subtasks f where f.parent_id = s.id)
    ),
    'concluidas_semana', (
      select count(distinct h.subtask_id) from public.task_history h
       where h.acao = 'status_da_etapa' and h.para_valor = 'concluida'
         and h.created_at >= hoje - 7
    ),
    'posts_com_cliente', (
      select count(*) from public.posts p
       where p.enviado_em is not null and p.status = 'em_aprovacao'
    ),
    'campanhas_ativas', (
      select count(*) from public.campaigns c where c.status = 'ativa'
    )
  ));

  return r;
end;
$function$;

revoke all on function public.home_summary() from public, anon;
grant execute on function public.home_summary() to authenticated, service_role;

-- O canal "Há novidades" (tempo real): `is_staff()` era chamada por linha de
-- `realtime.messages` em cada entrada no canal. Com `(select ...)` ela roda
-- uma vez por conferência. A regra é a mesma.
alter policy equipe_ouve_o_canal on realtime.messages
  using (realtime.topic() = 'equipe' and extension = 'broadcast' and (select public.is_staff()));
