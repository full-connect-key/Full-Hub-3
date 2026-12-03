-- 0218 - O MES DE SOCIAL CONCLUIDO E ARQUIVADO DEPOIS DE 12 MESES, E NAO 90 DIAS.
--
-- Pedido do usuario. Muda so o padrao de `arquivar_meses_de_social`
-- (remendo pelo catalogo, re-executavel); nada e apagado ao arquivar.

do $doze$
declare
  d text;
begin
  d := pg_get_functiondef('public.arquivar_meses_de_social(integer)'::regprocedure);
  if position('DEFAULT 365' in d) > 0 then
    return;
  end if;
  d := replace(d, 'p_dias integer DEFAULT 90', 'p_dias integer DEFAULT 365');
  d := replace(d, 'coalesce(p_dias, 90)', 'coalesce(p_dias, 365)');
  execute d;
end;
$doze$;
