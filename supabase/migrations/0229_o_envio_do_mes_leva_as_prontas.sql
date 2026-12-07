-- 0229 — O ENVIO DO MÊS LEVA AS PEÇAS PRONTAS, E NÃO ESPERA PELAS OUTRAS.
--
-- Pedido do usuário: "está travando, porque está contando o social de janeiro
-- junto — precisa ser individual". `enviar_mes_ao_cliente` recusava o envio
-- inteiro enquanto UMA peça elegível não pudesse ir (sem aval interno, sem
-- data, sem vídeo). Três peças prontas ficavam presas atrás de sete que ainda
-- estavam em produção.
--
-- Agora o envio abre o lote só com as que podem ir. Recusa apenas quando
-- NENHUMA pode — e aí a frase continua nomeando o que falta em cada uma. As
-- que ficaram saem num envio seguinte do mesmo portão.
--
-- SEM LINHA: remenda o corpo de `enviar_mes_ao_cliente`, que já existia.

do $remendo$
declare
  corpo text;
  a1 text := E'  if faltam is not null then\n    raise exception using\n      errcode = ''check_violation'',\n      message = format(''Há peça que ainda não pode ir ao cliente em "%s".'', etapa.titulo),';
  n1 text := E'  if faltam is not null and quantas <= (\n       select count(*) from public.o_que_falta_no_portao(p_task_id, p_etapa_id)\n     ) then\n    raise exception using\n      errcode = ''check_violation'',\n      message = format(''Nenhuma peça pode ir ao cliente ainda em "%s".'', etapa.titulo),';
  a2 text := E'  for peca in select * from public.posts_elegiveis_do_portao(p_task_id, p_etapa_id)\n  loop';
  n2 text := E'  for peca in\n    select e.* from public.posts_elegiveis_do_portao(p_task_id, p_etapa_id) e\n     where e.id not in (\n       select f.post_id from public.o_que_falta_no_portao(p_task_id, p_etapa_id) f)\n  loop';
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'enviar_mes_ao_cliente'
     and p.pronamespace = 'public'::regnamespace;

  if position('Nenhuma peça pode ir ao cliente ainda' in corpo) > 0 then
    return; -- já remendada
  end if;
  if position(a1 in corpo) = 0 or position(a2 in corpo) = 0 then
    raise exception 'enviar_mes_ao_cliente mudou: a 0229 não achou os pontos do remendo.';
  end if;
  execute replace(replace(corpo, a1, n1), a2, n2);
end
$remendo$;
