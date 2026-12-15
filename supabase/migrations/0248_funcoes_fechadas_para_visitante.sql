-- 0248: FUNÇÕES `security definer` FECHADAS PARA QUEM NÃO FEZ LOGIN.
-- A regra do projeto (CLAUDE.md) pede `revoke ... from public, anon` em toda
-- `security definer`, e 151 estavam abertas ao visitante sem login (aviso do
-- linter do Supabase). Esta migration fecha de uma vez as que NENHUMA policy
-- usa — essas o visitante nunca precisa chamar. As usadas dentro de policy
-- ficam como estão: o Postgres executa a função da policy com o papel de quem
-- consulta, e tirar o `anon` faria a consulta sem login dar erro em vez de
-- voltar vazia.
-- Quem está logado (`authenticated`) e o servidor (`service_role`) continuam
-- podendo executar. Re-executável. `check:funcoes` barra função nova aberta.

do $$
declare
  f record;
  politicas text;
begin
  select string_agg(coalesce(qual, '') || ' ' || coalesce(with_check, ''), ' ')
    into politicas
    from pg_policies;

  for f in
    select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) as args
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.prosecdef
       and has_function_privilege('anon', p.oid, 'execute')
  loop
    if coalesce(politicas, '') ~ ('\m' || f.proname || '\(') then
      continue;
    end if;
    execute format('revoke all on function public.%I(%s) from public, anon', f.proname, f.args);
    execute format('grant execute on function public.%I(%s) to authenticated, service_role', f.proname, f.args);
  end loop;
end
$$;
