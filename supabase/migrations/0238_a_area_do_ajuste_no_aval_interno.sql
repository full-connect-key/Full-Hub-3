-- 0238 - A ÁREA DO AJUSTE TAMBÉM NO AVAL INTERNO
--
-- Pedido do usuário (10/12/2026): ao pedir ajuste no aval interno, escolher
-- se ele é de conteúdo, de layout ou dos dois, "igual o cliente pode fazer".
-- `ajuste_do_post_vira_etapa` (0227) já lê `ajuste_escopo` nos dois escopos;
-- só faltava `marcar_escopo_do_ajuste` aceitar a rodada interna, da equipe.
create or replace function public.marcar_escopo_do_ajuste(p_round uuid, p_escopo text)
returns void
language plpgsql
security definer
set search_path = public
as $func$
declare
  r public.approval_rounds;
begin
  if p_escopo not in ('conteudo', 'arte', 'ambos') then
    raise exception 'Escolha onde esta o erro: conteudo, arte, ou os dois.';
  end if;
  select * into r from public.approval_rounds where id = p_round;
  if not found or r.status <> 'pendente' then
    raise exception 'Esta rodada nao esta mais esperando a sua decisao.';
  end if;
  -- A RODADA INTERNA É SÓ DA EQUIPE (0238).
  if r.escopo <> 'cliente' and not public.is_staff() then
    raise exception 'Esta rodada nao esta mais esperando a sua decisao.';
  end if;
  if not public.is_staff()
     and public.cliente_da_rodada(r.content_type, r.content_id)
         not in (select public.my_client_ids()) then
    raise exception 'Este material nao e da sua empresa.';
  end if;
  update public.approval_rounds set ajuste_escopo = p_escopo where id = p_round;
end;
$func$;

revoke all on function public.marcar_escopo_do_ajuste(uuid, text) from public;
revoke all on function public.marcar_escopo_do_ajuste(uuid, text) from anon;
grant execute on function public.marcar_escopo_do_ajuste(uuid, text) to authenticated;
