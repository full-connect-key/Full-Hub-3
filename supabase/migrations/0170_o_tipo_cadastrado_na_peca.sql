-- ===========================================================================
-- 0170 - O TIPO CADASTRADO NA PECA
--
-- A 0167 criou o catalogo de tipos de entregavel e deixou escrito que ele
-- ainda nao alimentava o seletor da nova campanha. Este e o passo.
--
-- O enum `deliverable_tipo` CONTINUA sendo quem agrupa a arvore e conta a
-- composicao, e `abrir_campanha()` continua recebendo-o. A peca de tipo
-- cadastrado entra no balde "outro" e leva o NOME escolhido em `tipo_nome` --
-- nome e nao id, porque o tipo pode ser renomeado ou apagado depois, e a peca
-- continua dizendo o que foi combinado.
-- ===========================================================================

alter table public.deliverables
  add column if not exists tipo_nome text;

comment on column public.deliverables.tipo_nome is
  'O nome do tipo escolhido no catalogo da agencia (0167/0170). O enum `tipo` continua agrupando a arvore: a peca de tipo cadastrado entra em "outro" e leva o nome aqui.';

notify pgrst, 'reload schema';
