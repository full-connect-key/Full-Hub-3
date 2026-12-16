-- 0253: TRÊS PEDIDOS DO USUÁRIO SOBRE O AJUSTE DO CLIENTE.
-- 1. O ajuste do post nasce como SUB-ETAPA da fase que refaz (ex.: dentro do
--    Layout), e não solto na demanda — as demandas ficavam enormes, um
--    "Ajuste V2" por post na raiz.
-- 2. A fase-mãe que já estava concluída CONTINUA concluída quando ganha um
--    ajuste: só o ajuste fica em andamento.
-- 3. Quando o cliente decide um post ou uma etapa (aprova, pede ajuste ou
--    recusa), o Atendimento da conta é avisado — como já acontecia com a peça
--    de campanha (0186) — para reorganizar a pauta e as datas dos ajustes.
-- Re-executável.

-- 1. O ajuste entra como filha da fase achada (remendo pelo catálogo).
do $remendo$
declare
  corpo text;
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'ajuste_do_post_vira_etapa' and p.pronamespace = 'public'::regnamespace;

  if position('0253: filha da fase' in corpo) > 0 then
    return;
  end if;
  if position(E'task_id, titulo, responsavel_id, prazo, ordem, status, descricao_texto\n    ) values (\n      demanda,' in corpo) = 0 then
    raise exception 'ajuste_do_post_vira_etapa mudou: a 0253 não achou o insert.';
  end if;

  corpo := replace(corpo,
    E'task_id, titulo, responsavel_id, prazo, ordem, status, descricao_texto\n    ) values (\n      demanda,',
    E'task_id, parent_id, titulo, responsavel_id, prazo, ordem, status, descricao_texto\n    ) values (\n      demanda,\n      fase.id, -- 0253: filha da fase');
  corpo := replace(corpo,
    E'coalesce(fase.ordem, 0),\n      ''nao_iniciada'',',
    E'case when fase.id is null then 0 else (select coalesce(max(f.ordem), 0) + 1 from public.subtasks f where f.parent_id = fase.id) end,\n      ''nao_iniciada'',');
  execute corpo;
end
$remendo$;

-- 2. A mãe concluída não reabre por causa de um ajuste.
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

  -- 0253: a fase já concluída continua concluída enquanto o que está aberto
  -- dentro dela forem só ajustes ("Ajuste V…"): o ajuste anda sozinho.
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

-- 3. O Atendimento da conta fica sabendo da decisão do cliente.
create or replace function public.cliente_decidiu_avisa_o_atendimento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente uuid;
  v_nome    text;
  v_rota    text;
  v_atend   uuid;
  v_verbo   text;
begin
  if new.escopo <> 'cliente' or new.status = 'pendente'
     or old.status is not distinct from new.status
     or new.content_type not in ('post', 'subtask') then
    return new;
  end if;

  if new.content_type = 'post' then
    select p.client_id, p.tema, '/painel/social-media?post=' || p.id::text
      into v_cliente, v_nome, v_rota
      from public.posts p where p.id = new.content_id;
  else
    select t.client_id, s.titulo, '/painel/gestao-tasks/' || t.id::text
      into v_cliente, v_nome, v_rota
      from public.subtasks s join public.tasks t on t.id = s.task_id
     where s.id = new.content_id;
  end if;

  select c.responsavel_atendimento_id into v_atend
    from public.clients c where c.id = v_cliente;
  if v_atend is null then
    return new;
  end if;

  v_verbo := case new.status
    when 'aprovada' then 'aprovou'
    when 'ajustes_solicitados' then 'pediu ajuste em'
    when 'rejeitada' then 'recusou'
    else 'respondeu' end;

  perform public.notificar(
    v_atend, 'aprovacao',
    format('O cliente %s "%s"', v_verbo, coalesce(v_nome, 'um material')),
    nullif(btrim(coalesce(new.comentario, '')), ''),
    v_rota);
  return new;
end;
$$;

revoke all on function public.cliente_decidiu_avisa_o_atendimento() from public, anon;

drop trigger if exists approval_rounds_avisa_o_atendimento on public.approval_rounds;
create trigger approval_rounds_avisa_o_atendimento
  after update of status on public.approval_rounds
  for each row execute function public.cliente_decidiu_avisa_o_atendimento();
