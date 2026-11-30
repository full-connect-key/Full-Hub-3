-- ===========================================================================
-- 0176 - O PONTO NO VIDEO DO POST
--
-- O comentario de post e de peca de campanha ja guardava o ponto sobre a arte
-- (0164). Quando o material e VIDEO, o ponto precisa do INSTANTE: a equipe
-- clica na marca e o video vai aquele quadro. E a mesma ideia da 0171, que fez
-- isso para o video da entrega de demanda.
--
-- A trava de edicao (0163) passa a preservar a coluna nova: remendo pelo
-- catalogo, com a contagem conferida.
-- ===========================================================================

alter table public.comments
  add column if not exists marca_tempo numeric check (marca_tempo is null or marca_tempo >= 0);

do $rem$
declare
  alvo  oid;
  corpo text;
  de    text := 'new.marca_card        := old.marca_card;';
  n integer;
begin
  select p.oid into alvo from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname = 'comments_so_muda_o_texto';
  if alvo is null then
    raise exception 'A funcao comments_so_muda_o_texto nao existe neste banco.';
  end if;
  corpo := replace(pg_get_functiondef(alvo), E'\r\n', E'\n');
  if position('marca_tempo' in corpo) > 0 then
    return; -- ja aplicado
  end if;
  n := (length(corpo) - length(replace(corpo, de, ''))) / length(de);
  if n <> 1 then
    raise exception 'A trava do comentario tem % citacao(oes) de [%], e esta migration espera 1.', n, de;
  end if;
  execute replace(corpo, de, de || E'\n  new.marca_tempo       := old.marca_tempo;');
end;
$rem$;

notify pgrst, 'reload schema';
