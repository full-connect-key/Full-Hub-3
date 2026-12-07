-- 0220 — A NOTA PEDIDA É SEMPRE A DO MÊS ANTERIOR (pedido do usuário): em
-- dezembro só se pede a de novembro, em janeiro só a de dezembro.
-- Remenda `solicitar_notas_do_mes` pelo catálogo: a guarda de "mês que não
-- começou" vira "só o mês anterior". Re-executável.
do $p$
declare
  def text;
begin
  select pg_get_functiondef('public.solicitar_notas_do_mes(date)'::regprocedure) into def;
  if def not like '%so_mes_anterior%' then
    def := replace(def,
      'if v_mes > date_trunc(''month'', public.hoje_na_agencia())::date then',
      '/* so_mes_anterior */ if v_mes <> (date_trunc(''month'', public.hoje_na_agencia()) - interval ''1 month'')::date then');
    def := replace(def,
      'Nao da para pedir a nota de um mes que ainda nao comecou.',
      'So da para pedir a nota do mes anterior.');
    execute def;
  end if;
end;
$p$;
