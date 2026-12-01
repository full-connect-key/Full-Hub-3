-- 0202 - QUANTAS COISAS ESPERAM APROVACAO EM CADA CONTA DA PESSOA.
--
-- Pedido do usuario: quem cuida de mais de uma conta ve, na escolha de conta
-- e no seletor de empresa, uma bolinha com o numero do que espera aprovacao
-- em cada uma. `obterMinhasEmpresas()`/a RLS ja estreitam a conta escolhida
-- (0192), entao a contagem das OUTRAS precisa de security definer -- recortada
-- pelas contas da propria pessoa (`client_users`).

create or replace function public.pendencias_das_minhas_contas()
returns table (client_id uuid, pendentes integer)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  return query
    with contas as (
      select cu.client_id as id
        from public.client_users cu
       where cu.user_id = (select auth.uid())
    ),
    rodadas as (
      select coalesce(p.client_id, ca.client_id, t.client_id) as conta
        from public.approval_rounds r
        left join public.posts p
               on r.content_type = 'post' and p.id = r.content_id
        left join public.deliverables d
               on r.content_type = 'deliverable' and d.id = r.content_id
        left join public.campaigns ca on ca.id = d.campaign_id
        left join public.subtasks s
               on r.content_type = 'subtask' and s.id = r.content_id
        left join public.tasks t on t.id = s.task_id
       where r.escopo = 'cliente' and r.status = 'pendente'
    )
    select c.id, count(r.conta)::integer
      from contas c
      left join rodadas r on r.conta = c.id
     group by c.id;
end;
$$;

revoke all on function public.pendencias_das_minhas_contas() from public, anon;
grant execute on function public.pendencias_das_minhas_contas() to authenticated;
