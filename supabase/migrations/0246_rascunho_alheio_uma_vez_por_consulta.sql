-- 0246: A TRAVA DO RASCUNHO ALHEIO PASSA A SER CALCULADA UMA VEZ POR CONSULTA.
-- Até aqui as policies restritivas chamavam `rascunho_alheio(task_id)` linha a
-- linha (uma função plpgsql com subconsulta, que o planejador não consegue
-- embutir): ler 900 responsáveis de etapa custava ~70 ms. Agora a lista dos
-- rascunhos alheios (poucos, só os não publicados de outra pessoa) é montada
-- uma vez, num `(select ...)` que o Postgres avalia como initplan, e cada
-- linha só compara o id. A regra é a mesma; muda só o custo.

create or replace function public.rascunhos_alheios()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(t.id), '{}')
    from public.tasks t
   where t.publicada_em is null
     and t.criado_por is distinct from (select auth.uid());
$$;

create or replace function public.etapas_de_rascunho_alheio()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(s.id), '{}')
    from public.subtasks s
    join public.tasks t on t.id = s.task_id
   where t.publicada_em is null
     and t.criado_por is distinct from (select auth.uid());
$$;

revoke all on function public.rascunhos_alheios() from public, anon;
revoke all on function public.etapas_de_rascunho_alheio() from public, anon;
grant execute on function public.rascunhos_alheios() to authenticated;
grant execute on function public.etapas_de_rascunho_alheio() to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['subtasks', 'task_referencias', 'task_comentarios', 'task_history'] loop
    execute format('drop policy if exists %I on public.%I', t || '_sem_rascunho_alheio', t);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
         using (task_id <> all (coalesce((select public.rascunhos_alheios()), array[]::uuid[])))
         with check (task_id <> all (coalesce((select public.rascunhos_alheios()), array[]::uuid[])))',
      t || '_sem_rascunho_alheio', t);
  end loop;

  foreach t in array array['subtask_entregas', 'subtask_dependencies'] loop
    execute format('drop policy if exists %I on public.%I', t || '_sem_rascunho_alheio', t);
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
         using (subtask_id <> all (coalesce((select public.etapas_de_rascunho_alheio()), array[]::uuid[])))
         with check (subtask_id <> all (coalesce((select public.etapas_de_rascunho_alheio()), array[]::uuid[])))',
      t || '_sem_rascunho_alheio', t);
  end loop;
end
$$;

-- A POLICY DE ESCRITA DOS RESPONSÁVEIS ERA `for all`, e por isso entrava
-- também na LEITURA: listar responsáveis calculava `pode_editar_task` task a
-- task só para somar (OR) com a policy de leitura, que já libera tudo. Agora
-- ela vale só para insert/update/delete — a regra de escrita não muda.
drop policy if exists subtask_responsaveis_write on public.subtask_responsaveis;
drop policy if exists subtask_responsaveis_insert on public.subtask_responsaveis;
drop policy if exists subtask_responsaveis_update on public.subtask_responsaveis;
drop policy if exists subtask_responsaveis_delete on public.subtask_responsaveis;
create policy subtask_responsaveis_insert on public.subtask_responsaveis
  for insert to authenticated
  with check (exists (select 1 from public.subtasks s join public.tasks t on t.id = s.task_id
                       where s.id = subtask_responsaveis.subtask_id and public.pode_editar_task(t.id)));
create policy subtask_responsaveis_update on public.subtask_responsaveis
  for update to authenticated
  using (exists (select 1 from public.subtasks s join public.tasks t on t.id = s.task_id
                  where s.id = subtask_responsaveis.subtask_id and public.pode_editar_task(t.id)))
  with check (exists (select 1 from public.subtasks s join public.tasks t on t.id = s.task_id
                       where s.id = subtask_responsaveis.subtask_id and public.pode_editar_task(t.id)));
create policy subtask_responsaveis_delete on public.subtask_responsaveis
  for delete to authenticated
  using (exists (select 1 from public.subtasks s join public.tasks t on t.id = s.task_id
                  where s.id = subtask_responsaveis.subtask_id and public.pode_editar_task(t.id)));

drop policy if exists approval_rounds_sem_rascunho_alheio on public.approval_rounds;
create policy approval_rounds_sem_rascunho_alheio on public.approval_rounds
  as restrictive for all to authenticated
  using (content_type <> 'subtask' or content_id <> all (coalesce((select public.etapas_de_rascunho_alheio()), array[]::uuid[])))
  with check (content_type <> 'subtask' or content_id <> all (coalesce((select public.etapas_de_rascunho_alheio()), array[]::uuid[])));
