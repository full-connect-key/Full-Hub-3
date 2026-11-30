-- ===========================================================================
-- 0171 - A MARCA NO VIDEO E NO PDF
--
-- A 0165 marcava ponto so em imagem. Pedido do usuario: o mesmo para video e
-- PDF.
--
--   VIDEO  o ponto ganha o INSTANTE (`tempo`, em segundos): o cliente pausa,
--          clica na tela, e a equipe volta exatamente aquele quadro.
--   PDF    o navegador mostra o PDF dentro de uma moldura que nao entrega o
--          clique a pagina, entao nao ha coordenada para guardar. A marca e a
--          PAGINA (`pagina`), e `x`/`y` ficam nulos.
--
-- A constraint garante que toda marca aponta para alguma coisa.
-- ===========================================================================

alter table public.entrega_marcas
  add column if not exists tempo  numeric check (tempo is null or tempo >= 0),
  add column if not exists pagina integer check (pagina is null or pagina >= 1);

alter table public.entrega_marcas alter column x drop not null;
alter table public.entrega_marcas alter column y drop not null;

alter table public.entrega_marcas drop constraint if exists entrega_marcas_aponta_para_algo;
alter table public.entrega_marcas add constraint entrega_marcas_aponta_para_algo check (
  (x is not null and y is not null) or pagina is not null
);

notify pgrst, 'reload schema';
