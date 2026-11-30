-- ===========================================================================
-- 0175 - O AJUSTE AUTOMATICO NA PECA DE CAMPANHA
--
-- A 0172 fez o pedido de ajuste do cliente voltar sozinho como "Ajuste V2" na
-- entrega de demanda, e a 0173 no post. Faltava a peca de campanha, que o
-- cliente decide pela rodada do ENTREGAVEL.
--
-- NA CAMPANHA A ETAPA E A PECA SAO ESPELHO (0080): toda etapa da demanda da
-- campanha tem a peca dela. Entao a etapa de ajuste nasce dentro da etapa da
-- peca, e o espelho cria a peca de ajuste dentro da peca original -- que vira
-- o grupo das versoes dela. A aprovacao da campanha mora na PECA, e por isso
-- a etapa de ajuste nasce sem exigencia propria.
--
-- A peca que ja e sub-item recebe o ajuste ao lado, no mesmo grupo: a arvore
-- de pecas tem dois niveis (0033), e o espelho recusaria o terceiro.
--
-- MEDIDO em transacao desfeita, como cliente: o pedido "texto e arte" numa
-- peca criou as duas etapas e as duas pecas de ajuste, e a peca original
-- ficou em ajustes.
-- ===========================================================================

create or replace function public.abrir_ajuste_do_entregavel(p_round uuid)
returns void
language plpgsql
security definer
set search_path = public
as $func$
declare
  r public.approval_rounds; d public.deliverables; s public.subtasks;
  grupo uuid; vira boolean; base text; versao integer; proxima integer; redator uuid; conteudo uuid; arte uuid;
begin
  select * into r from public.approval_rounds where id = p_round;
  if not found or r.content_type <> 'deliverable' or r.escopo <> 'cliente'
     or r.status <> 'ajustes_solicitados' or r.ajuste_escopo is null then
    return;
  end if;
  select * into d from public.deliverables where id = r.content_id;
  if not found or d.subtask_id is null then return; end if;
  select * into s from public.subtasks where id = d.subtask_id;
  if not found then return; end if;
  vira  := s.parent_id is null;
  grupo := case when vira then s.id else s.parent_id end;
  base  := regexp_replace(s.titulo, '^Ajuste V[0-9]+ · [^—]+ — ', '');
  select c.redator_id into redator from public.tasks t join public.clients c on c.id = t.client_id where t.id = s.task_id;
  select coalesce(max((regexp_match(f.titulo, '^Ajuste V([0-9]+) · '))[1]::integer), 1) + 1, coalesce(max(f.ordem), 0)
    into versao, proxima from public.subtasks f where f.parent_id = grupo;
  if vira and s.requer_aprovacao then
    perform set_config('fullhub.ajuste_automatico', '1', true);
    update public.subtasks set requer_aprovacao = false, tipo_aprovacao = null where id = s.id;
    perform set_config('fullhub.ajuste_automatico', '', true);
  end if;
  if r.ajuste_escopo in ('conteudo', 'ambos') then
    proxima := proxima + 1;
    insert into public.subtasks (task_id, parent_id, titulo, responsavel_id, prioridade, ordem)
    values (s.task_id, grupo, format('Ajuste V%s · Conteúdo — %s', versao, base), coalesce(redator, s.responsavel_id), s.prioridade, proxima)
    returning id into conteudo;
  end if;
  if r.ajuste_escopo in ('arte', 'ambos') then
    proxima := proxima + 1;
    insert into public.subtasks (task_id, parent_id, titulo, responsavel_id, prioridade, ordem)
    values (s.task_id, grupo, format('Ajuste V%s · Arte — %s', versao, base), s.responsavel_id, s.prioridade, proxima)
    returning id into arte;
  end if;
  if conteudo is not null and arte is not null then
    insert into public.subtask_dependencies (subtask_id, depende_de_id) values (arte, conteudo);
  end if;
end;
$func$;

revoke all on function public.abrir_ajuste_do_entregavel(uuid) from public;
revoke all on function public.abrir_ajuste_do_entregavel(uuid) from anon;
revoke all on function public.abrir_ajuste_do_entregavel(uuid) from authenticated;

create or replace function public.rodada_abre_o_ajuste()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
begin
  if new.status = 'ajustes_solicitados'
     and old.status is distinct from new.status
     and new.escopo = 'cliente'
     and new.ajuste_escopo is not null then
    if new.content_type = 'subtask' then
      perform public.abrir_ajuste_da_rodada(new.id);
    elsif new.content_type = 'deliverable' then
      perform public.abrir_ajuste_do_entregavel(new.id);
    end if;
  end if;
  return new;
end;
$func$;

revoke all on function public.rodada_abre_o_ajuste() from public;
revoke all on function public.rodada_abre_o_ajuste() from anon;
revoke all on function public.rodada_abre_o_ajuste() from authenticated;

notify pgrst, 'reload schema';
