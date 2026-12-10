-- 0239 - "EM AJUSTE" TAMBÉM À MÃO
--
-- Pedido do usuário (10/12/2026): o ajuste às vezes é pedido pessoalmente,
-- fora do hub, e a etapa precisa poder ir para "Em ajuste" sem uma rodada que
-- o tenha pedido. A regra 4 de `validar_transicao_de_subtarefa` sai.
do $remendo$
declare
  corpo text;
  alvo  text := E'  if new.status = ''em_ajustes'' and not exists (';
  novo  text := E'  if false /* 0239: em ajuste também à mão */ and new.status = ''em_ajustes'' and not exists (';
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'validar_transicao_de_subtarefa'
     and p.pronamespace = 'public'::regnamespace;

  if position('0239: em ajuste' in corpo) > 0 then
    return; -- já remendada
  end if;
  if position(alvo in corpo) = 0 then
    raise exception 'validar_transicao_de_subtarefa mudou: a 0239 não achou o ponto do remendo.';
  end if;
  execute replace(corpo, alvo, novo);
end
$remendo$;
