-- 0254: APAGAR UM ITEM DA CAMPANHA APAGA NOS DOIS LUGARES (pedido do usuário).
-- Cada peça (`deliverables`) é uma etapa da demanda da campanha
-- (`subtask_id`). Até aqui apagar a etapa só soltava a ligação (SET NULL) e
-- a peça ficava órfã na visualização da campanha; apagar a peça deixava a
-- etapa na task. Agora as duas pontas andam juntas.
alter table public.deliverables drop constraint if exists deliverables_subtask_id_fkey;
alter table public.deliverables
  add constraint deliverables_subtask_id_fkey
  foreign key (subtask_id) references public.subtasks(id) on delete cascade;

create or replace function public.peca_apagada_leva_a_etapa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.subtask_id is not null then
    delete from public.subtasks where id = old.subtask_id;
  end if;
  return old;
end;
$$;

revoke all on function public.peca_apagada_leva_a_etapa() from public, anon;

drop trigger if exists deliverables_apaga_a_etapa on public.deliverables;
create trigger deliverables_apaga_a_etapa
  after delete on public.deliverables
  for each row execute function public.peca_apagada_leva_a_etapa();
