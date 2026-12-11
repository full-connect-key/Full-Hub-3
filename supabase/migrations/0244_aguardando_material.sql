-- 0244 - O POST "AGUARDANDO MATERIAL" NÃO TRAVA O MÊS
--
-- Pedido do usuário (11/12/2026): às vezes o mês termina e um post fica
-- esperando material. Quem está no post marca "Aguardando material"; ele sai
-- da conta das fases (`progresso_da_etapa`), então as fases fecham e o resto
-- do social segue. Quando o material chega, desmarca e o post volta a contar.
alter table public.posts
  add column if not exists aguardando_material boolean not null default false,
  add column if not exists aguardando_material_desde timestamptz;

create or replace function public.progresso_da_etapa(p_subtask_id uuid)
returns table (feitos integer, total integer)
language sql
stable
set search_path = public
as $func$
  select count(*) filter (where g.concluido)::integer,
         count(*)::integer
    from public.post_etapa_progresso g
    join public.posts p on p.id = g.post_id
   where g.subtask_id = p_subtask_id
     and not p.aguardando_material;
$func$;

-- A fase que só esperava este post fecha na hora de marcar; uma recusa (uma
-- dependência aberta, por exemplo) nunca derruba a marcação.
create or replace function public.post_aguardando_fecha_as_fases()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
declare
  f record;
begin
  if new.aguardando_material is not distinct from old.aguardando_material then
    return new;
  end if;
  if not new.aguardando_material or new.social_task_id is null then
    return new;
  end if;

  for f in
    select s.id
      from public.subtasks s
     where s.task_id = new.social_task_id
       and s.parent_id is null
       and s.social_papel = 'producao'
       and s.status in ('nao_iniciada', 'em_andamento')
     order by s.ordem
  loop
    if exists (select 1 from public.progresso_da_etapa(f.id) p
                where p.total > 0 and p.feitos = p.total) then
      begin
        update public.subtasks set status = 'concluida' where id = f.id;
      exception when others then
        null;
      end;
    end if;
  end loop;
  return new;
end;
$func$;

revoke all on function public.post_aguardando_fecha_as_fases() from public;
revoke all on function public.post_aguardando_fecha_as_fases() from anon;
revoke all on function public.post_aguardando_fecha_as_fases() from authenticated;

drop trigger if exists posts_aguardando_fecha_as_fases on public.posts;
create trigger posts_aguardando_fecha_as_fases
  after update of aguardando_material on public.posts
  for each row execute function public.post_aguardando_fecha_as_fases();
