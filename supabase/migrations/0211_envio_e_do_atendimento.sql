-- 0211 - A ETAPA "ENVIO" E SEMPRE DO ATENDIMENTO DA CONTA.
--
-- Pedido do usuario: quem faz o envio ao cliente e o responsavel de
-- atendimento da conta (`clients.responsavel_atendimento_id`). Vale para
-- toda demanda (mes de social, post extra, qualquer outra) cuja etapa se
-- chame "Envio". Conta sem atendimento definido fica como estiver.
-- E acerta as etapas de Envio ainda abertas.

create or replace function public.envio_e_do_atendimento()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  quem uuid;
begin
  if lower(btrim(new.titulo)) <> 'envio' then
    return new;
  end if;

  select c.responsavel_atendimento_id into quem
    from public.tasks t
    join public.clients c on c.id = t.client_id
   where t.id = new.task_id;

  if quem is not null then
    new.responsavel_id := quem;
  end if;

  return new;
end;
$$;

revoke all on function public.envio_e_do_atendimento() from public, anon;

drop trigger if exists envio_e_do_atendimento on public.subtasks;
create trigger envio_e_do_atendimento
  before insert or update of titulo, responsavel_id, task_id on public.subtasks
  for each row execute function public.envio_e_do_atendimento();

update public.subtasks s
   set responsavel_id = c.responsavel_atendimento_id
  from public.tasks t
  join public.clients c on c.id = t.client_id
 where t.id = s.task_id
   and lower(btrim(s.titulo)) = 'envio'
   and s.status <> 'concluida'
   and c.responsavel_atendimento_id is not null
   and s.responsavel_id is distinct from c.responsavel_atendimento_id;
