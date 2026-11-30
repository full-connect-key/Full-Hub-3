-- 0180 — TROCAR O RESPONSÁVEL DO POST É DE TODA A EQUIPE.
--
-- Pedido do usuário, em seguida à 0179: "pode deixar livre para trocar o
-- responsável também". `proteger_colunas_do_post` perde só esse bloco; trocar
-- o cliente do post e escrever `enviado_em` à mão continuam recusados. A troca
-- fica no `audit_log` (0179).
--
-- SEM LINHA: remenda o corpo de uma função que já existia.

do $remendo$
declare
  corpo text;
  alvo  text := $alvo$  if new.responsavel_id is distinct from old.responsavel_id then
    raise exception using
      errcode = 'check_violation',
      message = 'Passar o post para outra pessoa é da gestão.',
      hint    = 'Se não é para ser seu, avise quem liberou.';
  end if;
$alvo$;
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'proteger_colunas_do_post'
     and p.pronamespace = 'public'::regnamespace;

  if position(alvo in corpo) = 0 then
    return; -- já remendada
  end if;
  execute replace(corpo, alvo, '');
end
$remendo$;
