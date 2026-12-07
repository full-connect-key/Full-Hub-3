-- 0215 - O POST GANHA O CAMPO "COPY".
--
-- Pedido do usuario: um espaco no social para a copy (o texto que vai na
-- arte), separado da pauta e da legenda.

alter table public.posts add column if not exists copy text;
