-- ===========================================================================
-- 0173 - O AJUSTE DO POST VOLTA PARA A FASE CERTA
--
-- Decisao do usuario: a escolha "texto / arte / os dois" que o cliente faz ao
-- pedir ajuste (0172) deve valer para o social tambem.
--
-- NO SOCIAL NAO NASCE ETAPA NOVA, e a diferenca para a demanda e do modelo: o
-- mes e UMA demanda, as fases sao etapas dela, e o trabalho de cada post e uma
-- caixinha (`post_etapa_progresso`) em cada fase. O pedido de ajuste ja
-- REABRIA a caixinha do post numa fase -- sempre a mesma, a ultima de producao
-- antes do portao (`etapa_que_refaz_o_post`). O que muda aqui e QUAL fase:
--
--   texto   a ultima fase de producao que escreve (`social_campo` preenchido:
--           pauta ou legenda) -- e ela que tem o redator
--   arte    a ultima fase de producao que nao escreve (`social_campo` nulo)
--   os dois as duas; a do texto recebe o motivo, e a da arte reabre junto
--
-- Sem escolha, ou num mes cujo fluxo nao tem a fase pedida, vale a regra
-- antiga. A funcao da corrente e REMENDADA PELO CATALOGO, com a contagem
-- conferida (a tecnica da 0155).
-- ===========================================================================

create or replace function public.fase_do_ajuste_do_post(
  p_post   uuid,
  p_porta  uuid,
  p_padrao uuid
) returns uuid
language plpgsql
security definer
set search_path = public
as $func$
declare
  escopo text;
  porta  public.subtasks;
  texto  public.subtasks;
  arte   public.subtasks;
  tema   text;
begin
  select r.ajuste_escopo into escopo
    from public.approval_rounds r
   where r.content_type = 'post' and r.content_id = p_post
     and r.escopo = 'cliente'
     and r.status in ('ajustes_solicitados', 'rejeitada')
   order by r.numero_rodada desc, r.created_at desc
   limit 1;

  if escopo is null then
    return p_padrao;
  end if;

  select s.* into porta from public.subtasks s where s.id = p_porta;
  if porta.id is null then
    return p_padrao;
  end if;

  select s.* into texto
    from public.subtasks s
   where s.task_id = porta.task_id
     and s.social_papel = 'producao'
     and s.social_campo is not null
     and s.ordem <= porta.ordem
   order by s.ordem desc
   limit 1;

  select s.* into arte
    from public.subtasks s
   where s.task_id = porta.task_id
     and s.social_papel = 'producao'
     and s.social_campo is null
     and s.ordem <= porta.ordem
   order by s.ordem desc
   limit 1;

  if escopo = 'conteudo' then
    return coalesce(texto.id, p_padrao);
  end if;

  if escopo = 'arte' then
    return coalesce(arte.id, p_padrao);
  end if;

  -- OS DOIS: o texto e a fase principal (recebe o motivo e o aviso, pela
  -- funcao da corrente); a arte reabre junto, e quem a faz e avisado aqui.
  if texto.id is not null and arte.id is not null then
    update public.post_etapa_progresso
       set concluido = false
     where post_id = p_post and subtask_id = arte.id;

    if arte.responsavel_id is not null then
      select p.tema into tema from public.posts p where p.id = p_post;
      perform public.notificar(
        arte.responsavel_id, 'aprovacao',
        format('O cliente pediu ajustes em "%s"', coalesce(tema, 'um post')),
        format('O ajuste é de texto e de arte: a etapa "%s" reabre depois do texto.', arte.titulo),
        '/painel/social-media?post=' || p_post::text
      );
    end if;

    return texto.id;
  end if;

  return coalesce(texto.id, arte.id, p_padrao);
end;
$func$;

revoke all on function public.fase_do_ajuste_do_post(uuid, uuid, uuid) from public;
revoke all on function public.fase_do_ajuste_do_post(uuid, uuid, uuid) from anon;
revoke all on function public.fase_do_ajuste_do_post(uuid, uuid, uuid) from authenticated;

do $rem$
declare
  alvo  oid;
  corpo text;
  de    text := 'refaz := public.etapa_que_refaz_o_post(porta.id);';
  para  text := E'refaz := public.etapa_que_refaz_o_post(porta.id);\n    select s.* into refaz from public.subtasks s\n     where s.id = public.fase_do_ajuste_do_post(new.id, porta.id, refaz.id);';
  achou integer;
begin
  select p.oid into alvo from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname = 'posts_corrente_do_cliente';
  if alvo is null then
    raise exception 'A funcao posts_corrente_do_cliente nao existe neste banco.';
  end if;
  corpo := replace(pg_get_functiondef(alvo), E'\r\n', E'\n');
  if position('fase_do_ajuste_do_post' in corpo) > 0 then
    return; -- ja aplicado
  end if;
  achou := (length(corpo) - length(replace(corpo, de, ''))) / length(de);
  if achou <> 1 then
    raise exception 'A corrente tem % citacao(oes) de [%], e esta migration espera 1.', achou, de;
  end if;
  execute replace(corpo, de, para);
end;
$rem$;

notify pgrst, 'reload schema';
