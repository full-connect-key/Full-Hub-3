-- PROGRAMAR (pedido do usuário, dez/2026):
-- 1. Todo mês de social novo abre a etapa "Programar" com duas sub-etapas:
--    "1ª quinzena" e "2ª quinzena".
-- 2. Programar pode ser marcado mesmo sem o post aprovado e sem as etapas
--    anteriores fechadas — para não atrasar a programação.

create or replace function public.programar_ganha_quinzenas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.social_papel = 'pos_entrega'
     and new.parent_id is null
     and new.titulo ilike 'programar'
     and not exists (select 1 from public.subtasks f where f.parent_id = new.id) then
    -- PROGRAMAR NÃO ESPERA: a dependência da etapa anterior sai (e etapa com
    -- dependência não pode virar agrupadora).
    delete from public.subtask_dependencies where subtask_id = new.id;
    insert into public.subtasks (task_id, parent_id, titulo, responsavel_id, ordem, data_inicio, prazo)
    values (new.task_id, new.id, '1ª quinzena', new.responsavel_id, 1, new.data_inicio, new.prazo),
           (new.task_id, new.id, '2ª quinzena', new.responsavel_id, 2, new.data_inicio, new.prazo);
  end if;
  return new;
end;
$$;
revoke all on function public.programar_ganha_quinzenas() from public, anon;

-- DIFERIDO: o abrir_mes_de_social liga a dependência DEPOIS de criar a etapa;
-- as quinzenas nascem no fim da transação, com o mês inteiro montado.
drop trigger if exists subtasks_programar_quinzenas on public.subtasks;
create constraint trigger subtasks_programar_quinzenas
  after insert on public.subtasks
  deferrable initially deferred
  for each row execute function public.programar_ganha_quinzenas();

-- A trava de Programar sai: remendo pelo catálogo (re-executável).
do $$
declare d text;
begin
  d := pg_get_functiondef('public.post_etapa_progresso_regras()'::regprocedure);
  if position('social_papel <> ''pos_entrega''' in d) = 0 then
    d := replace(d, 'if travas and new.concluido then',
                    'if travas and new.concluido and etapa.social_papel <> ''pos_entrega'' then');
    execute d;
  end if;
end $$;
