-- 0256: O AJUSTE NÃO ESCONDE A ETAPA DE QUEM A FEZ (relato do usuário).
-- Com a 0253 o "Ajuste V…" passou a nascer DENTRO da fase (ex.: Layout). A
-- fase, ao ganhar uma filha, virava "agrupadora": saía da lista e da pauta de
-- quem a fez, o tempo dela saía das somas e o status passava a ser calculado
-- pelas filhas — para a pessoa, era como se a etapa tivesse sido apagada.
-- Agora ajuste não conta como filha para isso:
--   * `subtask_eh_agrupadora()` ignora filhas "Ajuste V…";
--   * a fase-mãe nunca tem o status recalculado por causa de ajuste;
--   * o resumo da Início (0255) segue a mesma regra.
-- Nada é apagado; a etapa volta a aparecer onde aparecia, com o ajuste
-- dentro dela.

create or replace function public.subtask_eh_agrupadora(p_subtask_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  return exists (
    select 1 from public.subtasks f
     where f.parent_id = p_subtask_id
       and f.titulo not like 'Ajuste V%'
  );
end;
$function$;

create or replace function public.tocar_status_da_mae(p_mae uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  novo  public.subtask_status;
  atual public.subtask_status;
begin
  if p_mae is null then
    return;
  end if;

  select s.status into atual from public.subtasks s where s.id = p_mae;
  if not found then
    return;
  end if;

  -- 0256: sem filha que não seja ajuste, a mãe é uma etapa comum e guarda o
  -- próprio status — o ajuste anda sozinho dentro dela.
  if not exists (
       select 1 from public.subtasks f
        where f.parent_id = p_mae and f.titulo not like 'Ajuste V%') then
    return;
  end if;

  -- 0253: mãe concluída segue concluída enquanto o aberto forem só ajustes.
  if atual = 'concluida' and not exists (
       select 1 from public.subtasks f
        where f.parent_id = p_mae and f.status <> 'concluida'
          and f.titulo not like 'Ajuste V%') then
    return;
  end if;

  novo := public.status_calculado_da_subtarefa(p_mae);
  if novo is distinct from atual then
    update public.subtasks set status = novo where id = p_mae;
  end if;
end;
$function$;

revoke all on function public.tocar_status_da_mae(uuid) from public, anon;

-- O resumo da Início conta a fase com ajuste como etapa comum.
do $remendo$
declare
  corpo text;
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'home_summary' and p.pronamespace = 'public'::regnamespace;
  if position('f.titulo not like' in corpo) > 0 then
    return;
  end if;
  execute replace(corpo,
    'not exists (select 1 from public.subtasks f where f.parent_id = s.id)',
    'not exists (select 1 from public.subtasks f where f.parent_id = s.id and f.titulo not like ''Ajuste V%'')');
end
$remendo$;
