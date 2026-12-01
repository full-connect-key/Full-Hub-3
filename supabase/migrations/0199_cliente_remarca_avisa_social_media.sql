-- 0199 - QUANDO O CLIENTE ARRASTA O POST PARA OUTRO DIA, A SOCIAL MEDIA E AVISADA.
--
-- Pedido do usuario, logo depois da 0198. Quem e avisado: o responsavel pelo
-- post, quando ha; e quem programa o mes (a etapa `pos_entrega` do mes de
-- social), que e quem precisa reagendar na rede. A mesma pessoa nao recebe
-- dois avisos. A equipe remarcando nao avisa ninguem: ela ja sabe.

create or replace function public.remarcar_post(p_post_id uuid, p_data date)
returns date
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  p       public.posts%rowtype;
  empresa text;
  quem    uuid;
begin
  select * into p from public.posts where id = p_post_id;
  if p.id is null then
    raise exception using errcode = 'no_data_found', message = 'Post não encontrado.';
  end if;

  if not (public.is_staff() or p.client_id in (select public.my_client_ids())) then
    raise exception using
      errcode = 'insufficient_privilege',
      message = 'Você não pode mudar a data deste post.';
  end if;

  if p_data is null then
    raise exception using errcode = 'check_violation', message = 'Escolha o dia.';
  end if;

  update public.posts set data_publicacao = p_data where id = p_post_id;

  if not public.is_staff() and p.data_publicacao is distinct from p_data then
    select c.nome_empresa into empresa from public.clients c where c.id = p.client_id;

    for quem in
      select distinct u from (
        select p.responsavel_id as u
        union all
        select s.responsavel_id
          from public.subtasks s
         where s.task_id = p.social_task_id
           and s.social_papel = 'pos_entrega'
      ) x
      where u is not null
    loop
      perform public.notificar(
        quem,
        'task',
        format('%s mudou a data de um post: %s', coalesce(empresa, 'O cliente'), p.tema),
        format('De %s para %s. Confira a programação.',
               coalesce(to_char(p.data_publicacao, 'DD/MM'), 'sem data'),
               to_char(p_data, 'DD/MM')),
        '/painel/social-media?post=' || p.id::text
      );
    end loop;
  end if;

  return p_data;
end;
$$;

revoke all on function public.remarcar_post(uuid, date) from public, anon;
grant execute on function public.remarcar_post(uuid, date) to authenticated;
