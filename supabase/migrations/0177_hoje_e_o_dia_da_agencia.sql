-- ===========================================================================
-- 0177 - "HOJE" E O DIA DA AGENCIA, E NAO O DO SERVIDOR
--
-- Relato do usuario: o painel mostrava uma etapa atrasada com prazo em 29/11,
-- as 23h54 do dia 29/11. O banco roda em UTC, e `current_date` vira o dia
-- seguinte as 21h de Brasilia: por tres horas, toda noite, o que vence HOJE
-- aparecia como ATRASADO -- e o mesmo erro estava em quinze funcoes (o painel,
-- as recorrencias, a disponibilidade, o Day Off, as notas).
--
-- A tela ja usava `hojeNaAgencia()` (`lib/dominio/datas.ts`). Esta migration
-- da ao banco a mesma resposta, num lugar so, e troca `current_date` por ela
-- em toda funcao do schema -- pelo catalogo, porque redigitar quinze corpos
-- e a 0030 esperando acontecer.
-- ===========================================================================

create or replace function public.hoje_na_agencia()
returns date
language sql
stable
set search_path = public
as $func$
  select (now() at time zone 'America/Sao_Paulo')::date;
$func$;

comment on function public.hoje_na_agencia() is
  'O dia de hoje no fuso da agencia (America/Sao_Paulo). Use no lugar de current_date: o servidor esta em UTC e vira o dia as 21h de Brasilia (0177).';

grant execute on function public.hoje_na_agencia() to authenticated;

do $rem$
declare
  f record;
  corpo text;
  trocadas integer := 0;
begin
  for f in
    select p.oid, p.proname
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.prokind = 'f'
       and p.prosrc ~* '\mcurrent_date\M'
       and p.proname <> 'hoje_na_agencia'
  loop
    corpo := replace(pg_get_functiondef(f.oid), E'\r\n', E'\n');
    corpo := regexp_replace(corpo, '\mcurrent_date\M', 'public.hoje_na_agencia()', 'gi');
    execute corpo;
    trocadas := trocadas + 1;
  end loop;
  raise notice 'funcoes ajustadas: %', trocadas;
end;
$rem$;

notify pgrst, 'reload schema';
