-- 0209 - A RECORRENCIA MENSAL PODE AGRUPAR AS CONTAS NUMA DEMANDA SO.
--
-- Pedido do usuario: acoes feitas para varias contas (ex.: monitoramento de
-- redes) nao devem virar uma demanda por conta. Com `modelo.agrupar_contas`
-- ligado, o mes gera UMA demanda (no nome da primeira conta), com uma etapa
-- por dia e, dentro de cada dia, um item por conta. Sem o flag, nada muda.
-- Remendo pelo catalogo, re-executavel.

do $agrupa$
declare
  d text;
begin
  d := pg_get_functiondef('public.gerar_ocorrencia(uuid,date)'::regprocedure);
  if position('agrupar_contas' in d) > 0 then
    return;
  end if;

  d := regexp_replace(d, '\ndeclare\n', E'\ndeclare\n  agrupar boolean := false;\n  outra record;\n');

  d := replace(d,
'    select * into cliente from public.clients where id = conta;
',
'    select * into cliente from public.clients where id = conta;

    agrupar := r.modo = ''mensal_agrupada''
               and coalesce((r.modelo->>''agrupar_contas'')::boolean, false);
    if agrupar and primeira is not null then
      continue;
    end if;
');

  d := replace(d,
'        -- AS FASES DESTA DATA (0189).
',
'        if agrupar then
          fase_i := 0;
          for outra in
            select c.id, c.nome_empresa
              from public.contas_da_recorrencia(r.id) as x(id)
              join public.clients c on c.id = x.id
             order by c.nome_empresa
          loop
            fase_i := fase_i + 1;
            insert into public.subtasks (
              task_id, parent_id, titulo, responsavel_id, prazo, prioridade, ordem
            ) values (
              nova_task, nova_sub, outra.nome_empresa, responsavel, d,
              coalesce((modelo_sub->>''prioridade'')::public.task_prioridade, ''normal''),
              fase_i
            );
            quantas := quantas + 1;
          end loop;
          continue;
        end if;

        -- AS FASES DESTA DATA (0189).
');

  if position('agrupar_contas' in d) = 0 or position('outra.nome_empresa' in d) = 0 then
    raise exception '0209: o remendo nao encontrou os trechos de gerar_ocorrencia.';
  end if;

  execute d;
end;
$agrupa$;
