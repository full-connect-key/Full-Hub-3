-- 0235 — O AVAL INTERNO VEM SEMPRE ANTES DA ENTREGA, E QUALQUER UM DA EQUIPE O PEDE.
--
-- Duas decisões do usuário:
--
-- 1. "A etapa de entrega sempre passa antes pelo aval interno, sem
--    possibilidade de ser diferente; mesmo que tenha mais de uma entrega."
--    O fluxo de social deixava desligar o aval por passo
--    (`social_flow_steps.aprovacao_interna`, copiado para
--    `subtasks.social_aval_interno` ao abrir o mês). Os dois passam a ser
--    SEMPRE verdadeiros: o que estava desligado é religado, e um gatilho em
--    cada tabela não deixa gravar falso.
--
-- 2. O designer dava o OK no Layout e o banco recusava o pedido de aval:
--    "Só quem produziu o post envia para aprovação" — só o responsável do post
--    (ou a gestão) pedia. Pedir o aval interno de um post passa a ser de
--    qualquer pessoa da equipe.
--
-- SEM LINHA: dois gatilhos e um remendo; nenhuma tabela nem coluna nova.

update public.social_flow_steps set aprovacao_interna = true
 where aprovacao_interna is distinct from true;

update public.subtasks set social_aval_interno = true
 where social_papel is not null and social_aval_interno is distinct from true;

create or replace function public.aval_interno_e_sempre()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_table_name = 'social_flow_steps' then
    new.aprovacao_interna := true;
  elsif new.social_papel is not null then
    new.social_aval_interno := true;
  end if;
  return new;
end;
$$;

drop trigger if exists social_flow_steps_aval_sempre on public.social_flow_steps;
create trigger social_flow_steps_aval_sempre
  before insert or update on public.social_flow_steps
  for each row execute function public.aval_interno_e_sempre();

drop trigger if exists subtasks_aval_sempre on public.subtasks;
create trigger subtasks_aval_sempre
  before insert or update of social_aval_interno, social_papel on public.subtasks
  for each row execute function public.aval_interno_e_sempre();

do $remendo$
declare
  corpo text;
  alvo  text := E'      if new.solicitado_por is distinct from dono and not public.is_gestor() then\n        raise exception using\n          errcode = ''check_violation'',\n          message = ''Só quem produziu o post envia para aprovação.'';';
  novo  text := E'      if not public.is_staff() then\n        raise exception using\n          errcode = ''check_violation'',\n          message = ''Pedir o aval interno de um post é da equipe.'';';
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'validar_nova_rodada'
     and p.pronamespace = 'public'::regnamespace;

  if position('Pedir o aval interno de um post é da equipe.' in corpo) > 0 then
    return; -- já remendada
  end if;
  if position(alvo in corpo) = 0 then
    raise exception 'validar_nova_rodada mudou: a 0235 não achou o ponto do remendo.';
  end if;
  execute replace(corpo, alvo, novo);
end
$remendo$;
