-- 0241 - O AJUSTE DE LAYOUT ABRE JUNTO DO LAYOUT, COM O DONO DELE
--
-- Relato do usuário (10/12/2026): o "Ajuste V2" de arte abria no topo da
-- demanda, sem responsável. `ajuste_do_post_vira_etapa` (0227) procurava a
-- fase de arte só entre as de `producao`; nos fluxos em que o Layout É a fase
-- de entrega não achava nenhuma. Agora, sem fase achada, vale a de título
-- Layout/Arte/Design e, por fim, a de entrega.
do $remendo$
declare
  corpo text;
  alvo  text := E'    end if;\n\n    insert into public.subtasks (\n      task_id, titulo, responsavel_id, prazo, ordem, status, descricao_texto';
  novo  text := E'    end if;\n\n    -- 0241: o layout que é a fase de entrega\n    if fase.id is null and alvo = ''arte'' then\n      select s.* into fase from public.subtasks s\n       where s.task_id = demanda and s.parent_id is null\n         and s.titulo not like ''Ajuste V%''\n         and (s.social_papel = ''entrega''\n           or s.titulo ilike ''%layout%'' or s.titulo ilike ''%arte%'' or s.titulo ilike ''%design%'')\n       order by (s.titulo ilike ''%layout%'') desc, s.ordem limit 1;\n    end if;\n\n    insert into public.subtasks (\n      task_id, titulo, responsavel_id, prazo, ordem, status, descricao_texto';
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'ajuste_do_post_vira_etapa' and p.pronamespace = 'public'::regnamespace;

  if position('0241: o layout' in corpo) > 0 then
    return; -- já remendada
  end if;
  if position(alvo in corpo) = 0 then
    raise exception 'ajuste_do_post_vira_etapa mudou: a 0241 não achou o ponto do remendo.';
  end if;
  execute replace(corpo, alvo, novo);
end
$remendo$;
