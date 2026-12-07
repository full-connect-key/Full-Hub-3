-- 0207 - ENVIAR AO CLIENTE MESMO SEM NINGUEM COM ACESSO AO PORTAL.
--
-- Pedido do usuario: por enquanto a equipe so sobe o historico, e nenhuma
-- conta tem acesso ao portal ainda. A recusa "ninguem com acesso ao portal"
-- sai; com a conta sem acesso, a rodada vai sem aprovador nomeado. Com
-- alguem com acesso, continua exigindo escolher quem aprova.
-- Remendado pelo catalogo nas duas funcoes (re-executavel: so troca o que
-- ainda esta na forma antiga).

do $remendo$
declare
  f text;
  d text;
begin
  foreach f in array array['public.enviar_mes_ao_cliente(uuid,uuid,text,uuid)',
                           'public.validar_nova_rodada()'] loop
    d := pg_get_functiondef(to_regprocedure(f));
    d := replace(d, 'if quantos = 0 then', 'if false and quantos = 0 then');
    d := replace(d, 'if p_aprovador is null then', 'if quantos > 0 and p_aprovador is null then');
    d := replace(d, 'if new.aprovador_id is null then', 'if quantos > 0 and new.aprovador_id is null then');
    d := regexp_replace(d, 'if not exists \((\s*)select 1 from public\.aprovadores_da_conta',
                           'if quantos > 0 and not exists (\1select 1 from public.aprovadores_da_conta', 'g');
    execute d;
  end loop;
end;
$remendo$;
