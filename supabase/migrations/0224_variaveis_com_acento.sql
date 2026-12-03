-- 0224: {MES} e {DIA_SEMANA} com acento (Março, Terça, Sábado).

create or replace function public.resolver_variaveis(p_texto text, p_cliente text, p_sigla text, p_data date, p_sequencia integer default 1)
 returns text
 language plpgsql
 immutable
as $function$
declare
  meses text[] := array['janeiro','fevereiro','março','abril','maio','junho',
                        'julho','agosto','setembro','outubro','novembro','dezembro'];
  semana text[] := array['segunda','terça','quarta','quinta','sexta','sábado','domingo'];
  saida text := coalesce(p_texto, '');
begin
  saida := replace(saida, '{CLIENTE}',    coalesce(p_cliente, ''));
  saida := replace(saida, '{SIGLA}',      coalesce(p_sigla, ''));
  saida := replace(saida, '{MES}',        initcap(meses[extract(month from p_data)::integer]));
  saida := replace(saida, '{MES_NUM}',    to_char(p_data, 'MM'));
  saida := replace(saida, '{ANO}',        to_char(p_data, 'YYYY'));
  saida := replace(saida, '{DATA}',       to_char(p_data, 'DD/MM'));
  saida := replace(saida, '{DIA_SEMANA}', initcap(semana[extract(isodow from p_data)::integer]));
  saida := replace(saida, '{SEMANA}',     to_char(p_data, 'IW'));
  saida := replace(saida, '{SEQ}',        p_sequencia::text);
  return saida;
end;
$function$;
