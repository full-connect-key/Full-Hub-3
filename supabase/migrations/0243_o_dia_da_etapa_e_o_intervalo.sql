-- 0243 - "HOJE" NA INÍCIO CONTA O INTERVALO DA ETAPA
--
-- Pedido do usuário (11/12/2026): a etapa do dia 10 ao dia 11 é trabalho dos
-- dois dias. `home_summary` contava "hoje" só no dia do prazo; passa a contar
-- também a etapa já iniciada (data_inicio <= hoje) com prazo adiante. A
-- "semana" deixa de contar a que já entrou em "hoje".
do $remendo$
declare
  corpo text;
  alvo  text := E'    ''hoje'',      count(*) filter (where s.prazo = hoje),\n    ''semana'',    count(*) filter (where s.prazo > hoje and s.prazo <= fim_semana)\n';
  novo  text := E'    ''hoje'',      count(*) filter (where s.prazo = hoje or (s.prazo > hoje and s.data_inicio <= hoje)),\n    ''semana'',    count(*) filter (where s.prazo > hoje and s.prazo <= fim_semana and (s.data_inicio is null or s.data_inicio > hoje))\n';
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'home_summary' and p.pronamespace = 'public'::regnamespace;

  if position('s.data_inicio <= hoje' in corpo) > 0 then
    return; -- já remendada
  end if;
  if position(alvo in corpo) = 0 then
    raise exception 'home_summary mudou: a 0243 não achou o ponto do remendo.';
  end if;
  execute replace(corpo, alvo, novo);
end
$remendo$;
