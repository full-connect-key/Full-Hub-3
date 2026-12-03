-- 0222 -- RECORRENCIA COM MAIS DE UMA CONTA VIRA UMA TASK SO (pedido do usuario).
--
-- "Monitoramento [mes]": uma task, dentro dela uma subtarefa por conta, e
-- dentro de cada conta uma sub-etapa por dia. Vale para toda regra mensal
-- agrupada com mais de uma conta -- nao depende mais de `agrupar_contas`.
-- A ordem antiga (dia > conta) virou conta > dia.
--
-- Remendo pelo catalogo: a funcao inteira esta na 0189/0113; aqui so o
-- trecho que muda. Re-executavel: o marcador `agrupa_por_conta_0222` impede
-- o segundo remendo.
do $do$
declare
  def text := pg_get_functiondef('public.gerar_ocorrencia(uuid, date)'::regprocedure);
begin
  if def like '%agrupa_por_conta_0222%' then
    return;
  end if;

  def := replace(def,
$a$and coalesce((r.modelo->>'agrupar_contas')::boolean, false);$a$,
$b$and (select count(*) from public.contas_da_recorrencia(r.id)) > 1 /* agrupa_por_conta_0222 */;$b$);

  def := replace(def,
$a$      modelo_sub := coalesce(r.modelo->'subtarefa_diaria', '{}'::jsonb);

      foreach d in array datas loop$a$,
$b$      modelo_sub := coalesce(r.modelo->'subtarefa_diaria', '{}'::jsonb);

      if agrupar then
        -- UMA SUBTAREFA POR CONTA, e os dias dentro dela.
        for outra in
          select c.id, c.nome_empresa, coalesce(c.slug, '') as slug
            from public.contas_da_recorrencia(r.id) as x(id)
            join public.clients c on c.id = x.id
           order by c.nome_empresa
        loop
          ordem_i := ordem_i + 1;
          insert into public.subtasks (
            task_id, titulo, responsavel_id, prazo, prioridade, ordem
          ) values (
            nova_task, outra.nome_empresa,
            coalesce(nullif(modelo_sub->>'responsavel_id', '')::uuid, padrao),
            datas[cardinality(datas)],
            coalesce((modelo_sub->>'prioridade')::public.task_prioridade, 'normal'),
            ordem_i
          )
          returning id into nova_sub;
          quantas := quantas + 1;

          fase_i := 0;
          foreach d in array datas loop
            fase_i := fase_i + 1;
            responsavel := coalesce(nullif(modelo_sub->>'responsavel_id', '')::uuid, padrao);
            aviso := public.aviso_do_responsavel(responsavel, d);
            if aviso is not null and fase_i = 1 then avisos := avisos || aviso; end if;
            if public.pessoa_desligada(responsavel) then responsavel := null; end if;

            insert into public.subtasks (
              task_id, parent_id, titulo, responsavel_id, prazo, prioridade,
              estimativa_minutos, requer_aprovacao, tipo_aprovacao, ordem, aviso_geracao
            ) values (
              nova_task, nova_sub,
              public.resolver_variaveis(coalesce(modelo_sub->>'titulo', '{DATA}'),
                                        outra.nome_empresa, outra.slug, d, fase_i),
              responsavel, d,
              coalesce((modelo_sub->>'prioridade')::public.task_prioridade, 'normal'),
              nullif(modelo_sub->>'estimativa_minutos', '')::integer,
              coalesce((modelo_sub->>'requer_aprovacao')::boolean, false),
              nullif(modelo_sub->>'tipo_aprovacao', '')::public.tipo_aprovacao,
              fase_i, aviso
            );
            quantas := quantas + 1;
          end loop;
        end loop;
      else
      foreach d in array datas loop$b$);

  def := replace(def,
$a$
    else
      for item in select * from jsonb_array_elements(coalesce(r.modelo->'subtarefas', '[]'::jsonb))$a$,
$b$
      end if;
    else
      for item in select * from jsonb_array_elements(coalesce(r.modelo->'subtarefas', '[]'::jsonb))$b$);

  if def not like '%agrupa_por_conta_0222%' or def not like '%UMA SUBTAREFA POR CONTA%' then
    raise exception '0222: o texto da funcao mudou; remende a mao.';
  end if;
  execute def;
end
$do$;
