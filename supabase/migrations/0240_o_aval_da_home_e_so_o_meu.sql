-- 0240 - "ESPERANDO O SEU AVAL" CONTA SÓ O QUE É DA PESSOA
--
-- Pedido do usuário (10/12/2026): a Início mostrava à gestão todas as rodadas
-- internas pendentes da agência. Passa a valer a regra de
-- `avais_esperando_por_mim()`: a conta em que a pessoa é o Atendimento
-- responsável, e a conta sem Atendimento cadastrado para a gestão.
do $remendo$
declare
  corpo text;
  alvo  text := E'      select count(*) from public.approval_rounds ar\n       where ar.escopo = ''interna'' and ar.status = ''pendente'' and gestao\n';
  novo  text := E'      select count(*) from public.approval_rounds ar\n        join public.clients cl0 on cl0.id = public.cliente_da_rodada(ar.content_type, ar.content_id)\n       where ar.escopo = ''interna'' and ar.status = ''pendente''\n         and (cl0.responsavel_atendimento_id = eu\n              or (cl0.responsavel_atendimento_id is null and gestao))\n';
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'home_summary' and p.pronamespace = 'public'::regnamespace;

  if position('cl0.responsavel_atendimento_id = eu' in corpo) > 0 then
    return; -- já remendada
  end if;
  if position(alvo in corpo) = 0 then
    raise exception 'home_summary mudou: a 0240 não achou o ponto do remendo.';
  end if;
  execute replace(corpo, alvo, novo);
end
$remendo$;
