-- PAUTA OCULTA E A EQUIPE APAGA POST (pedido da equipe de social).
-- `oculto` tira o post da lista e do calendário do social sem apagar nada;
-- ele volta pelo filtro "Ocultos". Apagar post deixa de ser só da gestão:
-- qualquer pessoa da equipe apaga, sempre depois do "Tem certeza?" da tela.
alter table public.posts add column if not exists oculto boolean not null default false;

drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts
  for delete to authenticated using ((select public.is_staff()));
