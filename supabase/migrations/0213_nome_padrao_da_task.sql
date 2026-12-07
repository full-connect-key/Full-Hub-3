-- 0213 - O NOME DA TASK SEGUE O PADRAO DA CONTA.
--
-- Pedido do usuario: cada conta tem uma sigla, e o nome da task e
-- SIGLA_MM.AA_NN_NOME DA TAREFA. O atendimento escreve so o "nome da tarefa";
-- ao PUBLICAR, o banco poe o prefixo: o mes/ano de referencia (o do inicio da
-- demanda, ou hoje) e o numero do job, o proximo daquela conta naquele mes.
-- Fica de fora: mes de social, recorrencia, conta sem sigla e titulo que ja
-- vem no padrao. O mesmo nome sera o da pasta do Drive.

alter table public.clients add column if not exists sigla_task text;

update public.clients set sigla_task = v.sigla
  from (values
    ('881f9129-1bc5-453e-86e4-1465ecc53bce'::uuid, 'SRS'),
    ('f80d5a1f-2a72-4ac2-9e76-5c25b5d96495'::uuid, 'EXPO'),
    ('2878f5e5-59c5-4780-a52c-0ef1d898bbb7'::uuid, 'LOCTOK'),
    ('eacd14d1-0506-4691-ab74-619059906f3c'::uuid, 'MAPHO'),
    ('0fb5edce-859c-401e-9622-a4e68c744891'::uuid, 'MALL'),
    ('b5de0d77-aa54-4b7d-b7a2-e993c82bb1f6'::uuid, 'SEBRAE'),
    ('c3dc4f42-f0d3-44b1-9373-77f5967666e5'::uuid, 'TIXAN'),
    ('2b5066ff-d6b2-4909-b3c6-d88b32be7bd2'::uuid, 'MV')
  ) as v(id, sigla)
 where clients.id = v.id and clients.sigla_task is null;

create or replace function public.task_nome_padrao()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  sigla    text;
  ref      text;
  prefixo  text;
  numero   integer;
begin
  if new.publicada_em is null
     or (tg_op = 'UPDATE' and old.publicada_em is not null)
     or new.social_do_mes is not null
     or new.recurrence_id is not null
     or new.client_id is null then
    return new;
  end if;

  select nullif(btrim(c.sigla_task), '') into sigla
    from public.clients c where c.id = new.client_id;
  if sigla is null then
    return new;
  end if;

  if new.titulo ~ ('^' || sigla || '_\d{2}[._]\d{2}_\d+_') then
    return new;
  end if;

  ref := to_char(coalesce(new.data_inicio, public.hoje_na_agencia()), 'MM.YY');
  prefixo := sigla || '_' || ref || '_';

  select coalesce(max(substring(t.titulo from '^' || sigla || '_\d{2}[._]\d{2}_(\d+)_')::integer), 0) + 1
    into numero
    from public.tasks t
   where t.client_id = new.client_id
     and t.id <> new.id
     and t.titulo ~ ('^' || sigla || '_' || replace(ref, '.', '[._]') || '_\d+_');

  new.titulo := prefixo || lpad(numero::text, 2, '0') || '_' || btrim(new.titulo);
  return new;
end;
$$;

revoke all on function public.task_nome_padrao() from public, anon;

drop trigger if exists task_nome_padrao on public.tasks;
create trigger task_nome_padrao
  before insert or update of publicada_em on public.tasks
  for each row execute function public.task_nome_padrao();
