-- 0251: A TASK CONCLUI COMO "concluida", IGUAL À ETAPA (pedido do usuário).
-- O enum `task_status` dizia 'concluido' e `subtask_status` 'concluida': o
-- mesmo estado com duas grafias confundia filtros e relatórios. O valor é
-- renomeado no enum (as linhas existentes acompanham sozinhas) e as funções
-- de task que comparavam com o texto antigo são remendadas pelo catálogo.
-- O 'concluido' do Academy e dos tours (`tour_status`) é outro vocabulário e
-- fica como está. Re-executável.
do $$
begin
  if exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
              where t.typname = 'task_status' and e.enumlabel = 'concluido') then
    alter type public.task_status rename value 'concluido' to 'concluida';
  end if;
end
$$;

do $$
declare
  f text;
  corpo text;
begin
  foreach f in array array[
    'recalcular_status_task', 'demandas_do_portal', 'arquivar_meses_de_social',
    'demandas_da_campanha_no_portal', 'trabalhos_das_campanhas_no_portal',
    'demanda_acompanha_a_campanha', 'tasks_carimba_conclusao'
  ] loop
    for corpo in
      select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n')
        from pg_proc p
       where p.proname = f and p.pronamespace = 'public'::regnamespace
    loop
      if position('''concluido''' in corpo) > 0 then
        execute replace(corpo, '''concluido''', '''concluida''');
      end if;
    end loop;
  end loop;
end
$$;
