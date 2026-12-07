-- 0226: duas coisas.
-- 1. A Social Media volta a abrir o mês de social e o post extra (como na
--    0219). Task avulsa continua só do Atendimento e da gestão: quem barra é
--    a action `criarRascunho` (exigirAtendimentoNaAcao).
-- 2. O ATENDIMENTO DECIDE EM NOME DO CLIENTE, como o sócio desde a 0184: onde
--    as duas funções de decisão aceitavam `is_socio()`, passam a aceitar
--    `is_atendimento()` (que já inclui a gestão). Quem decidiu continua em
--    `decidido_por`.

create or replace function public.abre_social()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.is_atendimento() then return true; end if;
  return exists (select 1 from public.team_members tm join public.profiles p on p.id = tm.user_id
     where tm.user_id = (select auth.uid()) and tm.funcao = 'Social Media' and tm.ativo and p.ativo);
end;
$$;

revoke all on function public.abre_social() from public, anon;
grant execute on function public.abre_social() to authenticated;

do $remendo$
declare
  f     text;
  corpo text;
begin
  foreach f in array array['decidir_rodada_do_cliente', 'decidir_arquivos_da_rodada'] loop
    select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
      from pg_proc p
     where p.proname = f and p.pronamespace = 'public'::regnamespace;
    if corpo is null then
      raise exception '% não existe', f;
    end if;
    if position('public.is_socio()' in corpo) > 0 then
      execute replace(corpo, 'public.is_socio()', 'public.is_atendimento()');
    end if;
  end loop;
end
$remendo$;
