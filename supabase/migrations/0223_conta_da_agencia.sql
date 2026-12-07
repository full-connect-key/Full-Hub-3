-- 0223 -- REGRA SEM CLIENTE (pedido do usuario): a recorrencia pode nascer sem
-- conta escolhida -- o monitoramento, por exemplo, e da equipe, e a Social
-- sabe quais contas cuida. A task precisa de um `client_id`, entao ela vai
-- para a conta da propria agencia, achada pelo slug.
create or replace function public.conta_da_agencia()
returns uuid
language plpgsql
stable
security definer
set search_path = public
as $f$
begin
  return (select id from public.clients where slug = 'full-connect-key' limit 1);
end;
$f$;

revoke all on function public.conta_da_agencia() from public;
revoke all on function public.conta_da_agencia() from anon;
grant execute on function public.conta_da_agencia() to authenticated;
