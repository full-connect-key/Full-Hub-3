-- 0210 - PAUSAR SO O CRONOMETRO DA ETAPA EM ANDAMENTO.
--
-- Pedido do usuario: parar de contar o tempo sem tirar a etapa de "Em
-- andamento". `cronometro_pausado` liga e desliga o relogio; o status nao
-- muda. Sair de "Em andamento" despausa (a proxima vez que andar, conta).

alter table public.subtasks
  add column if not exists cronometro_pausado boolean not null default false;

create or replace function public.subtasks_cronometro()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  estava_andando boolean;
  vai_andar      boolean;
  base           integer;
  desde          timestamptz;
begin
  if new.status <> 'em_andamento' then
    new.cronometro_pausado := false;
  end if;

  vai_andar := new.status = 'em_andamento' and not new.cronometro_pausado;

  if tg_op = 'INSERT' then
    estava_andando := false;
    base           := 0;
    desde          := null;
  else
    estava_andando := old.status = 'em_andamento' and not old.cronometro_pausado;
    base           := coalesce(old.tempo_medido_segundos, 0);
    desde          := old.andando_desde;
  end if;

  if estava_andando and not vai_andar then
    if desde is not null then
      base := base + greatest(0, floor(extract(epoch from (now() - desde)))::integer);
    end if;
    desde := null;
  elsif vai_andar and not estava_andando then
    desde := now();
  elsif vai_andar then
    desde := coalesce(desde, now());
  end if;

  if tg_op = 'UPDATE' and public.subtask_eh_agrupadora(new.id) then
    if desde is not null then
      base := base + greatest(0, floor(extract(epoch from (now() - desde)))::integer);
      desde := null;
    end if;
  end if;

  new.tempo_medido_segundos := base;
  new.andando_desde         := desde;

  return new;
end;
$function$;
