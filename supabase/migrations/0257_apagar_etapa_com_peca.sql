-- APAGAR A ETAPA DE UMA PEÇA DAVA ERRO ("tuple to be deleted was already
-- modified"): a etapa leva a peça (cascata da 0254) e o gatilho da peça
-- tentava apagar de novo a etapa que já estava saindo. Quando a peça sai por
-- cascata (profundidade > 1), o gatilho não faz nada.
create or replace function public.peca_apagada_leva_a_etapa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 then
    return old;
  end if;
  if old.subtask_id is not null then
    delete from public.subtasks where id = old.subtask_id;
  end if;
  return old;
end;
$$;

revoke all on function public.peca_apagada_leva_a_etapa() from public, anon;
