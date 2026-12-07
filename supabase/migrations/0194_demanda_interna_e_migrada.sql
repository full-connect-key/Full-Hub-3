-- 0194 - DEMANDA INTERNA E SELO DE MIGRADA.
--
-- Dois pedidos do usuario:
--
-- 1. "Algumas tasks feitas nao precisam ser entregues ao cliente, por
--    exemplo tasks de midia." `tasks.interna`: a demanda some do portal
--    (`demandas_do_portal`), nenhuma etapa dela vai ao cliente (o banco recusa
--    a rodada de escopo cliente) e, ao marcar, as etapas deixam de pedir a
--    aprovacao do cliente. Ela conclui quando a equipe conclui as etapas.
--
-- 2. "Todas as tasks que vieram do ClickUp tenham o selo." `tasks.migrada`:
--    so um selo no painel interno. Marcadas aqui as que trazem o link da task
--    original no briefing (o que a importacao gravou em todas).

alter table public.tasks add column if not exists interna boolean not null default false;
alter table public.tasks add column if not exists migrada boolean not null default false;

update public.tasks set migrada = true
 where not migrada and briefing_texto ilike '%clickup.com%';

-- A DEMANDA INTERNA NAO PEDE O CLIENTE. Ao virar interna, as etapas que
-- esperavam a aprovacao dele deixam de esperar; a aprovacao interna fica.
create or replace function public.demanda_interna_solta_o_cliente()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.interna and not coalesce(old.interna, false) then
    update public.subtasks
       set requer_aprovacao = false, tipo_aprovacao = null
     where task_id = new.id and tipo_aprovacao = 'cliente';
  end if;
  return new;
end;
$$;

revoke all on function public.demanda_interna_solta_o_cliente() from public, anon;

drop trigger if exists tasks_interna_solta_o_cliente on public.tasks;
create trigger tasks_interna_solta_o_cliente
  after update of interna on public.tasks
  for each row execute function public.demanda_interna_solta_o_cliente();

-- NENHUMA ETAPA DE DEMANDA INTERNA VAI AO CLIENTE. Gatilho proprio, e nao um
-- remendo em `validar_nova_rodada`: a regra e uma frase so.
create or replace function public.demanda_interna_nao_vai_ao_cliente()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.escopo = 'cliente' and new.content_type = 'subtask' and exists (
    select 1 from public.subtasks s join public.tasks t on t.id = s.task_id
     where s.id = new.content_id and t.interna
  ) then
    raise exception using
      errcode = 'check_violation',
      message = 'Esta é uma demanda interna: ela não vai ao cliente.',
      hint    = 'Conclua a etapa direto. Se ela precisa ir ao cliente, desmarque "Demanda interna".';
  end if;
  return new;
end;
$$;

revoke all on function public.demanda_interna_nao_vai_ao_cliente() from public, anon;

drop trigger if exists approval_rounds_interna_nao_vai on public.approval_rounds;
create trigger approval_rounds_interna_nao_vai
  before insert on public.approval_rounds
  for each row execute function public.demanda_interna_nao_vai_ao_cliente();

-- O PORTAL NAO MOSTRA DEMANDA INTERNA. Remendo pelo catalogo, uma linha.
do $remendo$
declare
  corpo text := pg_get_functiondef('public.demandas_do_portal'::regproc);
  velho text := 'and t.social_do_mes is null';
  novo  text := 'and t.social_do_mes is null
    and not t.interna';
begin
  if position('not t.interna' in corpo) > 0 then
    return;
  end if;
  if position(velho in corpo) = 0 then
    raise exception 'demandas_do_portal mudou: o remendo da 0194 nao encontrou o filtro do social.';
  end if;
  execute replace(corpo, velho, novo);
end
$remendo$;
