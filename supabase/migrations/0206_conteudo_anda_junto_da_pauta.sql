-- 0206 - O CONTEUDO ANDA JUNTO COM A PAUTA.
--
-- Pedido do usuario: a redatora e a social media trabalham juntas, entao a
-- etapa Conteudo nao espera a Pauta do post fechar. Vira uma propriedade da
-- etapa do fluxo (`junto_da_anterior`), copiada para a etapa do mes
-- (`subtasks.social_junto_da_anterior`), ligada no Conteudo de todos os
-- fluxos e meses. Os portoes de aprovacao do cliente continuam valendo.

alter table public.social_flow_steps
  add column if not exists junto_da_anterior boolean not null default false;
alter table public.subtasks
  add column if not exists social_junto_da_anterior boolean not null default false;

update public.social_flow_steps set junto_da_anterior = true
 where nome = 'Conteúdo' and not junto_da_anterior;
update public.subtasks set social_junto_da_anterior = true
 where social_papel is not null and titulo = 'Conteúdo' and not social_junto_da_anterior;

-- A ETAPA NOVA DO MES COPIA A PROPRIEDADE DO FLUXO.
create or replace function public.etapa_do_mes_herda_junto()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.social_papel is not null then
    new.social_junto_da_anterior := exists (
      select 1
        from public.tasks t
        join public.social_flow_steps fs on fs.flow_id = t.social_flow_id
       where t.id = new.task_id and fs.nome = new.titulo and fs.junto_da_anterior);
  end if;
  return new;
end;
$$;
revoke all on function public.etapa_do_mes_herda_junto() from public, anon;
drop trigger if exists subtasks_herda_junto on public.subtasks;
create trigger subtasks_herda_junto before insert on public.subtasks
  for each row execute function public.etapa_do_mes_herda_junto();

-- A ETAPA QUE ANDA JUNTO NAO DEPENDE DA ANTERIOR (nem na corrente do mes).
create or replace function public.dependencia_ignora_etapa_junto()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  s public.subtasks%rowtype;
  d public.subtasks%rowtype;
begin
  select * into s from public.subtasks where id = new.subtask_id;
  select * into d from public.subtasks where id = new.depende_de_id;
  if s.social_junto_da_anterior and d.social_papel is not null
     and d.task_id = s.task_id and d.ordem < s.ordem then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function public.dependencia_ignora_etapa_junto() from public, anon;
drop trigger if exists subtask_dependencies_ignora_junto on public.subtask_dependencies;
create trigger subtask_dependencies_ignora_junto before insert on public.subtask_dependencies
  for each row execute function public.dependencia_ignora_etapa_junto();

delete from public.subtask_dependencies dep
 using public.subtasks s, public.subtasks d
 where s.id = dep.subtask_id and d.id = dep.depende_de_id
   and s.social_junto_da_anterior and d.social_papel is not null
   and d.task_id = s.task_id and d.ordem < s.ordem;

-- A TRAVA POR POST (post_etapa_progresso_regras) PULA A ETAPA ANTERIOR
-- quando a etapa anda junto. Remendada pelo catalogo.
do $remendo$
declare
  d text;
begin
  d := pg_get_functiondef('public.post_etapa_progresso_regras'::regproc);
  if position('social_junto_da_anterior' in d) > 0 then
    return;
  end if;
  d := regexp_replace(d,
    'and s\.ordem < etapa\.ordem(\s+)and coalesce\(g\.concluido, false\) = false;',
    'and s.ordem < etapa.ordem\1and not (etapa.social_junto_da_anterior and s.ordem = (select max(s2.ordem) from public.subtasks s2 where s2.task_id = etapa.task_id and s2.social_papel is not null and s2.ordem < etapa.ordem))\1and coalesce(g.concluido, false) = false;');
  if position('social_junto_da_anterior' in d) = 0 then
    raise exception 'remendo da 0206 nao encontrou o trecho';
  end if;
  execute d;
end;
$remendo$;
