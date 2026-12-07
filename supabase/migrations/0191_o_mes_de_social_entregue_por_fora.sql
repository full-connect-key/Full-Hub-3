-- 0191 - O MES DE SOCIAL ENTREGUE POR FORA DO PORTAL.
--
-- Pedido do usuario: subir os meses de social que JA foram ao ar, de contas que
-- ainda nao entraram no Full Hub. O envio ao cliente recusa conta sem ninguem
-- no portal (0128), e o "Entregar por fora do portal" so existia para etapa de
-- demanda. Esta migration da o mesmo caminho ao mes de social inteiro.
--
-- E DO ATENDIMENTO E DA GESTAO (`is_atendimento()`, decisao do usuario), e ninguem e avisado: o material ja foi publicado. Cada post fica
-- com o aval interno e a aprovacao do cliente registrados no nome de quem
-- registrou, com o comentario dizendo que foi por fora do portal; as caixinhas
-- de todas as etapas ficam marcadas e o mes conclui sozinho.
--
-- A TRAVA DA 0128 CONTINUA INTEIRA para todo o resto. Ela so se cala quando a
-- propria funcao abaixo liga `fullhub.entrega_por_fora` na transacao E quem
-- chama e do Atendimento ou da gestao -- as duas perguntas, para que ligar a chave a mao nao baste.

create or replace function public.entrega_por_fora_em_curso()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(current_setting('fullhub.entrega_por_fora', true), '') = 'on'
     and public.is_atendimento();
$$;

revoke all on function public.entrega_por_fora_em_curso() from public, anon;
grant execute on function public.entrega_por_fora_em_curso() to authenticated;

-- REMENDO PELO CATALOGO em `validar_nova_rodada`: so a primeira linha do bloco
-- "QUEM RECEBE" muda. Re-executavel: se o remendo ja esta la, nao faz nada.
do $remendo$
declare
  corpo text := pg_get_functiondef('public.validar_nova_rodada'::regproc);
  velho text := 'if new.escopo = ''cliente'' then
    conta := public.cliente_da_rodada';
  novo  text := 'if new.escopo = ''cliente'' and not public.entrega_por_fora_em_curso() then
    conta := public.cliente_da_rodada';
begin
  if position('entrega_por_fora_em_curso' in corpo) > 0 then
    return;
  end if;
  if position(velho in corpo) = 0 then
    raise exception 'validar_nova_rodada mudou: o remendo da 0191 nao encontrou o bloco QUEM RECEBE.';
  end if;
  execute replace(corpo, velho, novo);
end
$remendo$;

create or replace function public.registrar_mes_por_fora(p_task_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  quem      uuid := (select auth.uid());
  t         public.tasks%rowtype;
  p         record;
  etapa     record;
  rodada    uuid;
  feitos    integer := 0;
  sem_data  text;
begin
  if not public.is_atendimento() then
    raise exception using
      errcode = 'insufficient_privilege',
      message = 'Registrar o mês como já publicado é do Atendimento e da gestão.';
  end if;

  select * into t from public.tasks where id = p_task_id;
  if t.id is null or t.social_do_mes is null then
    raise exception using
      errcode = 'check_violation',
      message = 'Esta demanda não é um mês de social.';
  end if;

  -- POST SEM DATA NAO ENTRA: o historico e do que foi ao ar, e "ao ar" tem dia.
  select string_agg(ps.tema, ', ' order by ps.created_at) into sem_data
    from public.posts ps
   where ps.social_task_id = p_task_id and ps.data_publicacao is null;
  if sem_data is not null then
    raise exception using
      errcode = 'check_violation',
      message = format('Estes posts ainda não têm data: %s.', sem_data),
      hint    = 'Escolha o dia em que cada um foi ao ar antes de registrar o mês.';
  end if;

  -- 1. AS ETAPAS DE PRODUCAO PRIMEIRO, uma de cada vez e na ordem da corrente
  --    (cada caixinha espera a anterior do mesmo post). Se o envio viesse
  --    antes, a caixinha da entrega fecharia com a producao aberta e a etapa
  --    Envio nunca seria recalculada como concluida.
  for etapa in
    select s.id
      from public.subtasks s
     where s.task_id = p_task_id
       and s.social_papel = 'producao'
     order by s.ordem
  loop
    update public.post_etapa_progresso g
       set concluido = true
      from public.posts ps
     where ps.id = g.post_id
       and ps.social_task_id = p_task_id
       and g.subtask_id = etapa.id
       and not g.concluido;
  end loop;

  perform set_config('fullhub.entrega_por_fora', 'on', true);

  for p in
    select ps.id, ps.versao_atual
      from public.posts ps
     where ps.social_task_id = p_task_id
       and ps.status <> 'aprovado'
  loop
    -- 2. O AVAL INTERNO: decide o pendente, ou registra um ja aprovado.
    update public.approval_rounds
       set status = 'aprovada', decidido_por = quem, decidido_em = now(),
           comentario = 'Aprovado por fora do Full Hub (mês já publicado).'
     where content_type = 'post' and content_id = p.id
       and escopo = 'interna' and status = 'pendente';

    if not public.post_tem_aval_interno(p.id) then
      insert into public.approval_rounds
        (content_type, content_id, numero_rodada, escopo, solicitado_por,
         status, decidido_por, decidido_em, comentario)
      values
        ('post', p.id, p.versao_atual, 'interna', quem,
         'aprovada', quem, now(), 'Aprovado por fora do Full Hub (mês já publicado).');
    end if;

    -- 3. O CLIENTE: o envio nasce pendente e SEM aprovador -- e assim que os
    --    gatilhos do envio carimbam a entrega sem avisar ninguem -- e e
    --    decidido na mesma hora.
    select r.id into rodada
      from public.approval_rounds r
     where r.content_type = 'post' and r.content_id = p.id
       and r.escopo = 'cliente' and r.status = 'pendente'
     limit 1;

    if rodada is null then
      insert into public.approval_rounds
        (content_type, content_id, numero_rodada, escopo, solicitado_por, status, mensagem)
      values
        ('post', p.id, p.versao_atual, 'cliente', quem, 'pendente',
         'Entregue por fora do portal (mês já publicado).')
      returning id into rodada;
    end if;

    update public.approval_rounds
       set status = 'aprovada', decidido_por = quem, decidido_em = now(),
           comentario = 'Registrado em nome do cliente, que aprovou por fora do portal.'
     where id = rodada;

    update public.posts set status = 'aprovado' where id = p.id;
    feitos := feitos + 1;
  end loop;

  -- 4. O QUE VEM DEPOIS DA ENTREGA (Programar), agora que o cliente aprovou.
  --    A caixinha da entrega ja foi marcada pelo proprio envio.
  for etapa in
    select s.id
      from public.subtasks s
     where s.task_id = p_task_id
       and s.social_papel = 'pos_entrega'
     order by s.ordem
  loop
    update public.post_etapa_progresso g
       set concluido = true
      from public.posts ps
     where ps.id = g.post_id
       and ps.social_task_id = p_task_id
       and g.subtask_id = etapa.id
       and not g.concluido;
  end loop;

  perform set_config('fullhub.entrega_por_fora', 'off', true);

  return feitos;
end;
$$;

revoke all on function public.registrar_mes_por_fora(uuid) from public, anon;
grant execute on function public.registrar_mes_por_fora(uuid) to authenticated;
