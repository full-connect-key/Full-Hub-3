-- 0237 - A FASE INICIADA À MÃO NÃO VOLTA SOZINHA PARA "NÃO INICIADA"
--
-- Relato do usuário (09/12/2026): "quando eu inicio a task, ela não muda o
-- status". Mudava, e voltava: `fase_acompanha_as_caixinhas()` devolvia a fase
-- em andamento para `nao_iniciada` a cada mexida em caixinha enquanto nenhuma
-- peça estivesse marcada (um post novo no mês bastava). Quem começou a fase
-- começou; o cronômetro dela está andando. O ramo sai.
do $remendo$
declare
  corpo text;
  alvo  text := E'    destino := ''nao_iniciada'';\n  else\n    return null;';
  novo  text := E'    return null; -- 0237: iniciada à mão, fica iniciada\n  else\n    return null;';
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'fase_acompanha_as_caixinhas'
     and p.pronamespace = 'public'::regnamespace;

  if position('0237: iniciada' in corpo) > 0 then
    return; -- já remendada
  end if;
  if position(alvo in corpo) = 0 then
    raise exception 'fase_acompanha_as_caixinhas mudou: a 0237 não achou o ponto do remendo.';
  end if;
  execute replace(corpo, alvo, novo);
end
$remendo$;
