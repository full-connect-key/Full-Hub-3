-- 0227: O AJUSTE DO POST VIRA ETAPA NA DEMANDA.
-- Pedido do usuário: quando o Atendimento (aval interno) ou o cliente pedem
-- ajuste num post, nasce sozinha uma etapa "Ajuste · <post>" na demanda (o mês
-- ou o post extra), com o responsável da fase que refaz, para aparecer nas
-- tasks da pessoa. A caixinha do post continua reabrindo como antes (0173).
--
-- A etapa nasce SOLTA (sem `parent_id` e sem `social_papel`): como filha, a
-- fase concluída viraria agrupadora e o tempo dela sairia das somas; sem papel,
-- as contas do mês (que só leem etapas com papel) não a enxergam.
-- Fase: 'conteudo' -> a que escreve; 'arte' ou nada -> o layout; 'ambos' -> as
-- duas. No post extra, que não tem papel, a fase sai pelo título.

create or replace function public.ajuste_do_post_vira_etapa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post   public.posts;
  demanda uuid;
  fase   public.subtasks;
  quem   text;
  alvo   text;
  versao integer;
begin
  if new.content_type <> 'post'
     or new.status not in ('ajustes_solicitados', 'rejeitada')
     or old.status is not distinct from new.status then
    return new;
  end if;

  select p.* into post from public.posts p where p.id = new.content_id;
  demanda := coalesce(post.social_task_id, post.task_extra_id);
  if demanda is null then
    return new;
  end if;

  quem := case when new.escopo = 'cliente' then 'cliente' else 'aval interno' end;
  versao := coalesce(post.versao_atual, 1) + 1;

  foreach alvo in array
    case coalesce(new.ajuste_escopo, 'arte')
      when 'conteudo' then array['texto']
      when 'ambos' then array['texto', 'arte']
      else array['arte']
    end
  loop
    fase := null;
    if post.social_task_id is not null then
      select s.* into fase from public.subtasks s
       where s.task_id = demanda and s.parent_id is null
         and s.social_papel = 'producao'
         and ((alvo = 'texto' and s.social_campo is not null)
           or (alvo = 'arte' and s.social_campo is null))
       order by s.ordem desc limit 1;
    else
      select s.* into fase from public.subtasks s
       where s.task_id = demanda and s.parent_id is null
         and ((alvo = 'texto' and (s.titulo ilike 'conte%' or s.titulo ilike '%legenda%' or s.titulo ilike '%copy%'))
           or (alvo = 'arte' and (s.titulo ilike '%layout%' or s.titulo ilike '%arte%' or s.titulo ilike '%design%')))
       order by s.ordem desc limit 1;
    end if;

    insert into public.subtasks (
      task_id, titulo, responsavel_id, prazo, ordem, status, descricao_texto
    ) values (
      demanda,
      format('Ajuste V%s · %s%s', versao, post.tema,
             case when fase.id is not null then ' — ' || fase.titulo else '' end),
      coalesce(fase.responsavel_id, post.responsavel_id),
      public.hoje_na_agencia() + 1,
      coalesce(fase.ordem, 0),
      'nao_iniciada',
      format('Ajuste pedido no %s: %s', quem,
             coalesce(nullif(btrim(coalesce(new.comentario, '')), ''), 'sem motivo escrito'))
    );
  end loop;

  return new;
end;
$$;

revoke all on function public.ajuste_do_post_vira_etapa() from public, anon;

drop trigger if exists approval_rounds_ajuste_do_post_vira_etapa on public.approval_rounds;
create trigger approval_rounds_ajuste_do_post_vira_etapa
  after update of status on public.approval_rounds
  for each row execute function public.ajuste_do_post_vira_etapa();
