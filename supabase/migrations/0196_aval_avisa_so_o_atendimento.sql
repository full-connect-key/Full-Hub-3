-- 0196 - O AVISO DE AVAL INTERNO VAI SO PARA O ATENDIMENTO DA CONTA.
--
-- Pedido do usuario: ao subir os posts, o aviso "Tem material esperando o
-- aval da gestao" chegou para toda a gestao, um por post. A regra nova e uma
-- pessoa so: o responsavel pelo atendimento da conta
-- (`clients.responsavel_atendimento_id`). Sem responsavel, ou com ele
-- desligado, ninguem e avisado — a fila de aprovacoes internas continua
-- mostrando o material, e o aviso fixo (0178) segue a mesma pessoa.

create or replace function public.avisa_aprovador_da_conta()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_cliente     uuid;
  v_atendimento uuid;
  v_nome        text;
  v_rota        text;
begin
  if new.escopo <> 'interna' or new.status <> 'pendente' then
    return new;
  end if;

  if new.content_type = 'subtask' then
    select t.client_id, s.titulo, '/painel/gestao-tasks?aba=aprovacoes-internas'
      into v_cliente, v_nome, v_rota
      from public.subtasks s
      join public.tasks t on t.id = s.task_id
     where s.id = new.content_id;
  elsif new.content_type = 'post' then
    select p.client_id, p.tema, '/painel/social-media?post=' || p.id::text
      into v_cliente, v_nome, v_rota
      from public.posts p
     where p.id = new.content_id;
  elsif new.content_type = 'deliverable' then
    select c.client_id, d.nome, '/painel/gestao-tasks?aba=aprovacoes-internas'
      into v_cliente, v_nome, v_rota
      from public.deliverables d
      join public.campaigns c on c.id = d.campaign_id
     where d.id = new.content_id;
  else
    return new;
  end if;

  if v_cliente is null then
    return new;
  end if;

  select c.responsavel_atendimento_id into v_atendimento
    from public.clients c
   where c.id = v_cliente;

  if v_atendimento is not null and not public.pessoa_desligada(v_atendimento) then
    perform public.notificar(
      v_atendimento,
      'aprovacao',
      'Tem material esperando seu aval',
      coalesce(v_nome, 'Um material') || ' entrou na fila de aprovações internas.',
      v_rota
    );
  end if;

  return new;
end
$$;

revoke all on function public.avisa_aprovador_da_conta() from public, anon;
