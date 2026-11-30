-- ===========================================================================
-- 0174 - A SUB-ETAPA RECEBE SUB-ETAPA
--
-- Decisao do usuario: "sub-etapa dentro de sub-etapa". Eram tres niveis --
-- demanda, etapa, sub-etapa -- e a 0022 recusava o quarto. Passam a ser
-- QUATRO: a sub-etapa pode ter as dela. O quinto continua recusado.
--
-- SAO DUAS FRASES DO GATILHO `subtasks_agrupadora`, remendadas pelo catalogo
-- com a contagem conferida (a tecnica da 0155):
--
--   1. "a mae ja e sub-etapa" so recusa quando a AVO tambem tem mae;
--   2. "quem ja tem filha nao pode virar filha" so recusa quando a mae tem
--      mae. Esta segunda nao era so para mover etapa: inserir a neta
--      recalcula o status da mae dela, e o UPDATE da mae caia nessa frase.
--
-- MEDIDO em transacao desfeita: o nivel novo e aceito, o seguinte e recusado,
-- e o status sobe pelos dois grupos (a neta em andamento poe a mae e a avo em
-- andamento; concluida, as duas concluem).
--
-- E o ajuste automatico (0172) passa a nascer DENTRO da sub-etapa quando ela
-- ainda cabe ter filha; so a sub-etapa do ultimo nivel recebe o ajuste ao
-- lado, no mesmo grupo.
-- ===========================================================================

do $rem$
declare
  alvo  oid;
  corpo text;
  de1   text := 'if mae_parent is not null then';
  para1 text := 'if mae_parent is not null and exists (select 1 from public.subtasks avo where avo.id = mae_parent and avo.parent_id is not null) then';
  de2   text := 'if public.subtask_eh_agrupadora(new.id) then';
  para2 text := 'if public.subtask_eh_agrupadora(new.id) and mae_parent is not null then';
  n1 integer;
  n2 integer;
begin
  select p.oid into alvo from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname = 'subtasks_agrupadora';
  if alvo is null then
    raise exception 'A funcao subtasks_agrupadora nao existe neste banco.';
  end if;

  corpo := replace(pg_get_functiondef(alvo), E'\r\n', E'\n');
  if position('avo.parent_id is not null' in corpo) > 0 then
    return; -- ja aplicado
  end if;

  n1 := (length(corpo) - length(replace(corpo, de1, ''))) / length(de1);
  n2 := (length(corpo) - length(replace(corpo, de2, ''))) / length(de2);
  if n1 <> 1 or n2 <> 1 then
    raise exception 'O gatilho tem % e % citacoes das duas frases, e esta migration espera 1 e 1.', n1, n2;
  end if;

  corpo := replace(corpo, de1, para1);
  corpo := replace(corpo, de2, para2);
  corpo := replace(
    corpo,
    'São três níveis: a demanda, a etapa e a sub-etapa. Crie a sub-etapa na etapa de cima.',
    'São quatro níveis: a demanda, a etapa, a sub-etapa e a sub-etapa dela. Crie-a um nível acima.'
  );
  execute corpo;
end;
$rem$;

-- O ajuste automatico: a etapa que recebeu o pedido vira grupo sempre que
-- ainda cabe ter filha (primeiro ou segundo nivel).
do $rem$
declare
  alvo  oid;
  corpo text;
  de    text := 'vira   := s.parent_id is null;';
  para  text := E'vira   := s.parent_id is null\n            or not exists (select 1 from public.subtasks mae\n                            where mae.id = s.parent_id and mae.parent_id is not null);';
  n integer;
begin
  select p.oid into alvo from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname = 'abrir_ajuste_da_rodada';
  if alvo is null then
    raise exception 'A funcao abrir_ajuste_da_rodada nao existe neste banco.';
  end if;
  corpo := replace(pg_get_functiondef(alvo), E'\r\n', E'\n');
  if position('mae.parent_id is not null' in corpo) > 0 then
    return; -- ja aplicado
  end if;
  n := (length(corpo) - length(replace(corpo, de, ''))) / length(de);
  if n <> 1 then
    raise exception 'O ajuste tem % citacao(oes) de [%], e esta migration espera 1.', n, de;
  end if;
  execute replace(corpo, de, para);
end;
$rem$;

notify pgrst, 'reload schema';
