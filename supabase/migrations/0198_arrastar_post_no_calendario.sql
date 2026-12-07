-- 0198 - ARRASTAR O POST NO CALENDARIO TROCA A DATA.
--
-- Pedido da social media e do usuario: puxar e soltar o post em outro dia do
-- calendario, no painel e no portal do cliente. A equipe ja podia trocar a
-- data pelo editor (0044); o cliente nao escreve em `posts` (RLS), entao a
-- troca passa por esta funcao, que confere de quem e o post.
--
-- O cliente so remarca post da propria conta.

create or replace function public.remarcar_post(p_post_id uuid, p_data date)
returns date
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  p public.posts%rowtype;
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
  return p_data;
end;
$$;

revoke all on function public.remarcar_post(uuid, date) from public, anon;
grant execute on function public.remarcar_post(uuid, date) to authenticated;
