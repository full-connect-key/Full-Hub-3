-- ===========================================================================
-- 0178 - OS AVAIS QUE ESPERAM POR MIM
--
-- Pedido do usuario: toda vez que alguem envia algo para aprovacao, um aviso
-- FIXO aparece na lateral direita da tela do responsavel pelo atendimento da
-- conta, e so some quando o material for aprovado; ao entrar no sistema, um
-- aviso no centro da tela diz que ha coisa para aprovar.
--
-- QUEM E AVISADO (decisao do usuario): o responsavel pelo atendimento da
-- conta, quando ela tem um; sem responsavel cadastrado, a gestao inteira.
-- Todos da equipe continuam podendo ver e aprovar -- o que esta funcao decide
-- e so de quem e o aviso.
--
-- Vale para os tres tipos: entrega de demanda, post e peca de campanha.
-- NAO HA "ok, vi": a fila e a propria lista de rodadas internas pendentes,
-- entao nao ha estado para guardar -- aprovou, saiu.
-- ===========================================================================

create or replace function public.avais_esperando_por_mim()
returns table (
  round_id     uuid,
  tipo         text,
  titulo       text,
  cliente      text,
  contexto     text,
  quem         text,
  quem_avatar  text,
  quando       timestamptz,
  link         text
)
language plpgsql
stable
security definer
set search_path = public
as $func$
declare
  eu     uuid := (select auth.uid());
  gestor boolean := public.is_gestor();
begin
  if not public.is_staff() then
    return;
  end if;

  return query
  select
    r.id,
    r.content_type,
    case r.content_type
      when 'subtask'     then (select s.titulo from public.subtasks s where s.id = r.content_id)
      when 'post'        then (select p.tema   from public.posts p where p.id = r.content_id)
      when 'deliverable' then (select d.nome   from public.deliverables d where d.id = r.content_id)
    end,
    c.nome_empresa,
    case r.content_type
      when 'subtask'     then (select t.titulo from public.subtasks s join public.tasks t on t.id = s.task_id where s.id = r.content_id)
      when 'post'        then 'Social Media'
      when 'deliverable' then (select k.nome from public.deliverables d join public.campaigns k on k.id = d.campaign_id where d.id = r.content_id)
    end,
    pf.nome,
    pf.avatar_url,
    r.solicitado_em,
    case r.content_type
      when 'subtask' then (
        select case when gestor
                    then '/painel/gestao-tasks/' || s.task_id::text
                    else '/painel/minhas-tasks?task=' || s.task_id::text
               end
          from public.subtasks s where s.id = r.content_id)
      when 'post' then '/painel/social-media?post=' || r.content_id::text
      when 'deliverable' then (
        select '/painel/aprovacoes/campanhas/' || d.campaign_id::text || '?peca=' || d.id::text
          from public.deliverables d where d.id = r.content_id)
    end
  from public.approval_rounds r
  join public.clients c on c.id = public.cliente_da_rodada(r.content_type, r.content_id)
  left join public.profiles pf on pf.id = r.solicitado_por
  where r.escopo = 'interna'
    and r.status = 'pendente'
    and (
      c.responsavel_atendimento_id = eu
      or (c.responsavel_atendimento_id is null and gestor)
    )
  order by r.solicitado_em;
end;
$func$;

comment on function public.avais_esperando_por_mim() is
  'Os materiais que esperam o aval interno de quem esta olhando (0178): o responsavel pelo atendimento da conta, ou a gestao quando a conta nao tem responsavel. E a fila do aviso fixo do painel.';

revoke all on function public.avais_esperando_por_mim() from public;
revoke all on function public.avais_esperando_por_mim() from anon;
grant execute on function public.avais_esperando_por_mim() to authenticated;

notify pgrst, 'reload schema';
