-- 0219 — A SOCIAL ABRE O MÊS E O POST EXTRA (pedido do usuário).
-- Até aqui só o Atendimento e a gestão abriam. `abre_social()` é
-- `is_atendimento()` mais quem tem a função Social Media na equipe.

create or replace function public.abre_social()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $f$
begin
  if public.is_atendimento() then
    return true;
  end if;
  return exists (
    select 1
      from public.team_members tm
      join public.profiles p on p.id = tm.user_id
     where tm.user_id = (select auth.uid())
       and tm.funcao = 'Social Media'
       and tm.ativo
       and p.ativo
  );
end;
$f$;

revoke all on function public.abre_social() from public, anon;
grant execute on function public.abre_social() to authenticated;

-- AS DUAS FUNÇÕES DO MÊS trocam a guarda pelo catálogo (re-executável: o
-- `replace` não acha mais nada na segunda vez).
do $p$
declare
  f text;
  def text;
begin
  foreach f in array array['abrir_mes_de_social', 'registrar_mes_por_fora'] loop
    select pg_get_functiondef(p.oid) into def
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = f
     limit 1;
    if def is not null and def like '%public.is_atendimento()%' then
      execute replace(def, 'public.is_atendimento()', 'public.abre_social()');
    end if;
  end loop;
end;
$p$;

-- O POST EXTRA grava post, task e etapas pelo cliente do usuário.
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts
  for insert to authenticated
  with check ((select public.abre_social()));

drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks
  for insert to authenticated
  with check ((select public.abre_social()));

drop policy if exists subtasks_insert on public.subtasks;
create policy subtasks_insert on public.subtasks
  for insert to authenticated
  with check ((select public.abre_social()));

notify pgrst, 'reload schema';
