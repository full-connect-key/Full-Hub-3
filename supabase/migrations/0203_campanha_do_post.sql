-- 0203 - A CAMPANHA DE CADA POST DO MES DE SOCIAL.
--
-- Pedido do usuario: um mes de social pega mais de uma campanha (ex.: Mundo
-- Verde em janeiro: "Semana das Categorias" e "Verao mais saudavel"), e cada
-- post diz a qual se refere -- separado visualmente no painel e no portal.
-- Vale para toda conta. E um rotulo livre do post (nao a tabela `campaigns`,
-- que e a campanha de entregaveis): a tela sugere os rotulos ja usados.

alter table public.posts
  add column if not exists campanha_rotulo text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'posts_campanha_rotulo_tamanho') then
    alter table public.posts
      add constraint posts_campanha_rotulo_tamanho
      check (campanha_rotulo is null or char_length(campanha_rotulo) between 1 and 80);
  end if;
end;
$$;
