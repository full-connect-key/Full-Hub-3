-- 0250: REGRA DE ESCRITA DEIXA DE PESAR NA LEITURA (desempenho).
-- Policies `for all` valem também para SELECT, e o Postgres soma (OR) com a
-- policy de leitura da tabela: cada leitura passava a calcular a regra de
-- escrita linha a linha (ex.: `pode_editar_task(task_id)`,
-- `academy_posso_editar(item_id)`). Toda policy permissiva `for all` numa
-- tabela que já tem policy de SELECT vira três — insert, update e delete —
-- com as MESMAS expressões. Quem pode escrever não muda; a leitura não muda
-- (ela já era liberada pela policy de SELECT). É o que a 0246 fez à mão em
-- `subtask_responsaveis`. Re-executável: depois de dividida não sobra `for all`.
do $$
declare
  p record;
  papeis text;
begin
  for p in
    select a.tablename, a.policyname, a.roles, a.qual, a.with_check
      from pg_policies a
     where a.schemaname = 'public'
       and a.cmd = 'ALL'
       and a.permissive = 'PERMISSIVE'
       and exists (select 1 from pg_policies b
                    where b.schemaname = 'public' and b.tablename = a.tablename
                      and b.cmd = 'SELECT' and b.permissive = 'PERMISSIVE')
  loop
    select string_agg(case when r = 'public' then 'public' else quote_ident(r) end, ', ')
      into papeis from unnest(p.roles) r;

    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
    execute format('create policy %I on public.%I for insert to %s with check (%s)',
                   p.policyname || '_ins', p.tablename, papeis, coalesce(p.with_check, p.qual));
    execute format('create policy %I on public.%I for update to %s using (%s) with check (%s)',
                   p.policyname || '_upd', p.tablename, papeis, p.qual, coalesce(p.with_check, p.qual));
    execute format('create policy %I on public.%I for delete to %s using (%s)',
                   p.policyname || '_del', p.tablename, papeis, p.qual);
  end loop;
end
$$;

-- E as três policies que chamavam `auth.uid()` linha a linha (linter
-- auth_rls_initplan): o mesmo teste, com o `(select ...)` que o Postgres
-- calcula uma vez por consulta.
alter policy events_insert on public.events
  with check ((select public.is_atendimento()) and criado_por = (select auth.uid()));
alter policy sugestoes_insert on public.sugestoes
  with check ((select public.is_staff()) and autor_id = (select auth.uid()));
alter policy sugestoes_select on public.sugestoes
  using (autor_id = (select auth.uid()) or (select public.is_gestor()));
