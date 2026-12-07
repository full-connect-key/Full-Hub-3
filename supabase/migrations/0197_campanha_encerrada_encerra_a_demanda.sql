-- 0197 - A DEMANDA DA CAMPANHA ACOMPANHA O STATUS DA CAMPANHA.
--
-- Pedido do usuario: as campanhas "Entregas Abril..Agosto" do Itatiba Mall
-- foram marcadas como finalizadas e a demanda de cada uma continuava em
-- "Iniciar" no board. A demanda da campanha (0051) nao tem etapa nenhuma
-- quando a campanha e feita de trabalhos ligados, e o status calculado de
-- uma demanda sem etapa e "nao iniciada" para sempre.
--
-- A regra: campanha finalizada -> demanda concluida; cancelada -> cancelada;
-- de volta a planejamento ou ativa -> o status volta a ser calculado.
-- `status_manual` marca o estado que nao veio das etapas, como a 0028 ja faz.

create or replace function public.demanda_acompanha_a_campanha()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.task_id is null or new.status is not distinct from old.status then
    return new;
  end if;

  if new.status = 'finalizada' then
    update public.tasks
       set status = 'concluido', status_manual = true,
           concluida_em = coalesce(concluida_em, now())
     where id = new.task_id;
  elsif new.status = 'cancelada' then
    update public.tasks set status = 'cancelada', status_manual = true
     where id = new.task_id;
  elsif old.status in ('finalizada', 'cancelada') then
    update public.tasks set status_manual = false, concluida_em = null
     where id = new.task_id;
  end if;

  return new;
end;
$$;

revoke all on function public.demanda_acompanha_a_campanha() from public, anon;

drop trigger if exists campaigns_demanda_acompanha on public.campaigns;
create trigger campaigns_demanda_acompanha
  after update of status on public.campaigns
  for each row execute function public.demanda_acompanha_a_campanha();

-- AS QUE JA ESTAO ENCERRADAS, de uma vez.
update public.tasks t
   set status = 'concluido', status_manual = true,
       concluida_em = coalesce(t.concluida_em, now())
  from public.campaigns c
 where c.task_id = t.id and c.status = 'finalizada' and t.status <> 'concluido';

update public.tasks t
   set status = 'cancelada', status_manual = true
  from public.campaigns c
 where c.task_id = t.id and c.status = 'cancelada' and t.status <> 'cancelada';
