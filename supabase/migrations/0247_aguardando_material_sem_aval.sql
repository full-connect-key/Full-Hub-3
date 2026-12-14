-- 0247: POST "AGUARDANDO MATERIAL" NÃO PEDE AVAL INTERNO (pedido do usuário).
-- 1. Um pedido de aval interno para post marcado é recusado (vale para o
--    botão do post, o "pedir aval do mês" e qualquer outro caminho).
-- 2. Marcar o post retira da fila o pedido de aval interno que estava
--    pendente; quando o material chega e a marcação sai, pede-se de novo.

create or replace function public.aval_espera_o_material()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.content_type = 'post' and new.escopo = 'interna'
     and exists (select 1 from public.posts p
                  where p.id = new.content_id and p.aguardando_material) then
    raise exception using
      errcode = 'check_violation',
      message = 'Este post está aguardando material: o aval interno fica para quando o material chegar.';
  end if;
  return new;
end;
$$;

revoke all on function public.aval_espera_o_material() from public, anon;

drop trigger if exists approval_rounds_aval_espera_o_material on public.approval_rounds;
create trigger approval_rounds_aval_espera_o_material
  before insert on public.approval_rounds
  for each row execute function public.aval_espera_o_material();

create or replace function public.material_tira_o_aval_da_fila()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.aguardando_material and not coalesce(old.aguardando_material, false) then
    delete from public.approval_rounds r
     where r.content_type = 'post' and r.content_id = new.id
       and r.escopo = 'interna' and r.status = 'pendente';
  end if;
  return new;
end;
$$;

revoke all on function public.material_tira_o_aval_da_fila() from public, anon;

drop trigger if exists posts_material_tira_o_aval_da_fila on public.posts;
create trigger posts_material_tira_o_aval_da_fila
  after update of aguardando_material on public.posts
  for each row execute function public.material_tira_o_aval_da_fila();

-- Os que já estão marcados hoje saem da fila também.
delete from public.approval_rounds r
 using public.posts p
 where r.content_type = 'post' and r.content_id = p.id
   and r.escopo = 'interna' and r.status = 'pendente'
   and p.aguardando_material;
