-- 0200 - O MES DE SOCIAL PASSA A SER UM POR CONTA, MES E VERTENTE.
--
-- Pedido do usuario: uma conta com duas vertentes (ex.: "Institucional" e
-- "Lojas Proprias") tem dois socials no mesmo mes, cada um com seus posts,
-- responsaveis, envio e programacao. Vale para toda conta. Conta sem vertente
-- continua com um social por mes (vertente nula).
--
-- 1. O indice unico da 0061 ganha a vertente (nula conta como uma so).
-- 2. `abrir_mes_de_social` ganha `p_vertente_id`: procura/cria o mes daquela
--    vertente, e o titulo leva o nome dela. Remendada pelo catalogo, porque a
--    funcao viva tem remendos posteriores ao ultimo arquivo que a cria.
-- 3. `social_tasks_do_portal`: os meses (um por vertente) de uma competencia,
--    para o portal juntar os posts das vertentes no mesmo calendario.

drop index if exists public.tasks_social_do_mes_unico;
create unique index if not exists tasks_social_do_mes_vertente_unico
  on public.tasks (client_id, social_do_mes,
                   coalesce(vertente_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where social_do_mes is not null;

do $remendo$
declare
  d text;
begin
  if to_regprocedure('public.abrir_mes_de_social(uuid,text,jsonb,uuid,jsonb,jsonb,text,uuid)') is null then
    return; -- ja remendada (re-execucao)
  end if;
  d := pg_get_functiondef(to_regprocedure('public.abrir_mes_de_social(uuid,text,jsonb,uuid,jsonb,jsonb,text,uuid)'));

  if d is null then
    return; -- ja remendada (re-execucao)
  end if;

  d := replace(d, 'p_flow_id uuid DEFAULT NULL::uuid)',
                  'p_flow_id uuid DEFAULT NULL::uuid, p_vertente_id uuid DEFAULT NULL::uuid)');

  d := replace(d, 'and t.social_do_mes = primeiro',
                  'and t.social_do_mes = primeiro and t.vertente_id is not distinct from p_vertente_id');

  d := regexp_replace(d,
         'extract\(year from primeiro\)::integer,\s*empresa\);',
         'extract(year from primeiro)::integer, empresa) || coalesce('' · '' || (select v.nome from public.client_vertentes v where v.id = p_vertente_id), '''');');

  d := regexp_replace(d, 'social_paralelo\s*\)\s*values\s*\(',
                         'social_paralelo, vertente_id ) values (');

  d := regexp_replace(d, 'false\)\s*\)\s*returning id into demanda;',
                         'false), p_vertente_id ) returning id into demanda;');

  d := replace(d, '  select t.id into demanda',
'  if p_vertente_id is not null and not exists (
       select 1 from public.client_vertentes v
        where v.id = p_vertente_id and v.client_id = p_client_id) then
    raise exception using
      errcode = ''check_violation'',
      message = ''Essa vertente não é desta conta.'';
  end if;

  select t.id into demanda');

  drop function public.abrir_mes_de_social(uuid,text,jsonb,uuid,jsonb,jsonb,text,uuid);
  execute d;
end;
$remendo$;

revoke all on function public.abrir_mes_de_social(uuid,text,jsonb,uuid,jsonb,jsonb,text,uuid,uuid) from public, anon;
grant execute on function public.abrir_mes_de_social(uuid,text,jsonb,uuid,jsonb,jsonb,text,uuid,uuid) to authenticated;

-- OS MESES DE UMA COMPETENCIA NO PORTAL. A mesma guarda de
-- `mes_de_social_do_portal`: a equipe diz a empresa; o cliente e recortado
-- por `my_client_ids()`.
create or replace function public.social_tasks_do_portal(p_mes text, p_client_id uuid default null)
returns setof uuid
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  primeiro date;
begin
  begin
    primeiro := to_date(p_mes || '-01', 'YYYY-MM-DD');
  exception when others then
    return;
  end;

  if public.is_staff() then
    if p_client_id is null then
      return;
    end if;
    return query select t.id from public.tasks t
      where t.client_id = p_client_id and t.social_do_mes = primeiro;
  else
    return query select t.id from public.tasks t
      where t.social_do_mes = primeiro
        and t.client_id in (select public.my_client_ids())
        and (p_client_id is null or t.client_id = p_client_id);
  end if;
end;
$$;

revoke all on function public.social_tasks_do_portal(text, uuid) from public, anon;
grant execute on function public.social_tasks_do_portal(text, uuid) to authenticated;
