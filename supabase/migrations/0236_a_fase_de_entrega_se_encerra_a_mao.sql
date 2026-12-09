-- 0236 — QUEM FAZ A FASE DE ENTREGA CONSEGUE ENCERRÁ-LA.
--
-- Pedido do usuário: "quando o layout encerra, obrigatoriamente a pessoa deve
-- poder encerrar a etapa". Em vários fluxos o próprio Layout é a fase de
-- entrega, e ela só fechava quando TODAS as peças tinham ido ao cliente — o
-- designer terminava o trabalho e a etapa continuava aberta na lista dele,
-- com o relógio correndo, à espera de uma decisão que não é dele.
--
-- Agora a fase de entrega aceita ser concluída à mão por quem a faz. O envio
-- das peças segue o caminho dele (aval interno, depois cliente), e mandar uma
-- peça NÃO reabre a fase que a pessoa encerrou.
--
-- SEM LINHA: troca o corpo de uma função e remenda outra.

create or replace function public.subtasks_fase_fecha_pelas_caixinhas()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  feitos integer;
  total  integer;
begin
  if new.social_papel is null then
    return new;
  end if;
  if new.status <> 'concluida' or old.status = 'concluida' then
    return new;
  end if;

  -- A FASE DE ENTREGA SE ENCERRA À MÃO (0236): o trabalho de quem a faz
  -- termina antes de o cliente receber.
  if new.social_papel = 'entrega' then
    return new;
  end if;

  select p.feitos, p.total into feitos, total
    from public.progresso_da_etapa(new.id) p;

  if coalesce(total, 0) = 0 or feitos = total then
    return new;
  end if;

  raise exception using
    errcode = 'check_violation',
    message = format('A fase "%s" ainda tem %s de %s peças por marcar.',
                     new.titulo, total - feitos, total),
    hint    = 'Ela fecha sozinha quando a última peça for marcada, no painel de cada post dentro do mês.';
end;
$$;

do $remendo$
declare
  corpo text;
  alvo  text := E'  elsif atual = ''concluida'' then';
  novo  text := E'  elsif atual = ''concluida''\n        and (select e.social_papel from public.subtasks e where e.id = alvo)\n            is distinct from ''entrega'' then';
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'fase_acompanha_as_caixinhas'
     and p.pronamespace = 'public'::regnamespace;

  if position('is distinct from ''entrega'' then' in corpo) > 0 then
    return; -- já remendada
  end if;
  if position(alvo in corpo) = 0 then
    raise exception 'fase_acompanha_as_caixinhas mudou: a 0236 não achou o ponto do remendo.';
  end if;
  execute replace(corpo, alvo, novo);
end
$remendo$;
