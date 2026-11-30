-- 0179 — O SOCIAL É DE TODA A EQUIPE, E O HISTÓRICO DIZ QUEM MEXEU.
--
-- Pedido do usuário: a social media abria o post e achava pauta, legenda e
-- comentário desligados, porque a escrita era só da gestão, do responsável
-- pelo post ou de quem tinha etapa no mês. Agora qualquer pessoa da equipe
-- escreve — "contanto que fique registrado quem mexeu".
--
-- O registro é o `audit_log`. Em `posts` ele só guardava a EXCLUSÃO; passa a
-- guardar criação e alteração também, e entra nas versões e nas caixinhas.
--
-- O que NÃO muda: trocar cliente/responsável do post segue da gestão
-- (`proteger_colunas_do_post`), e a ordem da corrente e os portões do cliente
-- seguem valendo (`post_etapa_progresso_regras`).

drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists post_etapa_progresso_update on public.post_etapa_progresso;
create policy post_etapa_progresso_update on public.post_etapa_progresso
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop trigger if exists auditar_posts on public.posts;
create trigger auditar_posts
  after insert or update or delete on public.posts
  for each row execute function public.registrar_auditoria();

drop trigger if exists auditar_post_versions on public.post_versions;
create trigger auditar_post_versions
  after insert or update or delete on public.post_versions
  for each row execute function public.registrar_auditoria();

drop trigger if exists auditar_post_etapa_progresso on public.post_etapa_progresso;
create trigger auditar_post_etapa_progresso
  after update on public.post_etapa_progresso
  for each row execute function public.registrar_auditoria();
