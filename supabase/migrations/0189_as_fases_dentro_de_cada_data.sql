-- 0189 — AS FASES DENTRO DE CADA DATA DA RECORRÊNCIA.
--
-- Pedido do usuário: o e-mail marketing de uma conta sai em dias fixos da
-- semana, e cada disparo tem três fases — Conteúdo, Layout, Programação —
-- que hoje são recriadas à mão todo mês.
--
-- No modo `mensal_agrupada` cada data já nascia como uma etapa. Agora, quando
-- o modelo traz `fases_da_ocorrencia`, cada data nasce como GRUPO com as fases
-- dentro. Cada fase diz, se quiser, quem faz (uma pessoa, ou o redator da
-- conta) e quantos dias antes da data vence; em branco, fica para a pauta.
--
-- SEM LINHA: remenda o corpo de `gerar_ocorrencia`, que já existia.

do $remendo$
declare
  corpo text;
  alvo  text := E'          ordem_i, aviso\n        );\n        quantas := quantas + 1;\n      end loop;\n\n    else';
  novo  text := $novo$          ordem_i, aviso
        )
        returning id into nova_sub;
        quantas := quantas + 1;

        -- AS FASES DESTA DATA (0189).
        fase_i := 0;
        for item in select * from jsonb_array_elements(
          coalesce(r.modelo->'fases_da_ocorrencia', '[]'::jsonb))
        loop
          fase_i := fase_i + 1;
          responsavel := case
            when coalesce((item->>'usa_redator')::boolean, false)
              then (select c.redator_id from public.clients c where c.id = conta)
            else nullif(item->>'responsavel_id', '')::uuid
          end;
          if public.pessoa_desligada(responsavel) then responsavel := null; end if;

          insert into public.subtasks (
            task_id, parent_id, titulo, responsavel_id, prazo, prioridade, ordem
          ) values (
            nova_task, nova_sub,
            coalesce(nullif(btrim(item->>'titulo'), ''), 'Fase'),
            responsavel,
            case when nullif(item->>'dias_antes', '') is null then null
                 else d - (item->>'dias_antes')::integer end,
            coalesce((modelo_sub->>'prioridade')::public.task_prioridade, 'normal'),
            fase_i
          );
          quantas := quantas + 1;
        end loop;
      end loop;

    else$novo$;
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'gerar_ocorrencia'
     and p.pronamespace = 'public'::regnamespace;

  if position('fases_da_ocorrencia' in corpo) > 0 then
    return; -- já remendada
  end if;
  if position(alvo in corpo) = 0 or position(E'\ndeclare\n' in corpo) = 0 then
    raise exception 'gerar_ocorrencia mudou: a 0189 não achou o ponto do remendo.';
  end if;

  corpo := replace(corpo, alvo, novo);
  corpo := overlay(corpo placing E'\ndeclare\n  fase_i integer := 0;\n'
                   from position(E'\ndeclare\n' in corpo)
                   for length(E'\ndeclare\n'));
  execute corpo;
end
$remendo$;
