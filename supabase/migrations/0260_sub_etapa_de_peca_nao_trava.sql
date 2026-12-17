-- ABRIR SUB-ETAPA DENTRO DE UM SUB-ITEM DA CAMPANHA DAVA ERRO ("A campanha
-- tem dois níveis"): a demanda aceita quatro níveis (0174), mas a peça só
-- dois. Em vez de recusar, a peça nova sobe para debaixo do entregável de
-- topo — na tarefa ela continua aninhada; na campanha vira mais um sub-item.
create or replace function public.entregavel_sem_neto()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  avo uuid;
begin
  if new.parent_id is null then
    return new;
  end if;
  select d.parent_id into avo from public.deliverables d where d.id = new.parent_id;
  if avo is not null then
    new.parent_id := avo;
  end if;
  return new;
end;
$$;
