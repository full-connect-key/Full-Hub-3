-- 0188 — A MATRIZ E O RELATÓRIO DO DAY OFF SÃO VISTOS POR TODA A EQUIPE.
--
-- Pedido do usuário: as abas do topo do Day Off (Matriz da Equipe, Relatório
-- Gerencial, Feriados) não apareciam para os colaboradores. A leitura dos
-- pedidos era só do dono e da gestão; passa a ser de toda a equipe.
--
-- O que NÃO muda: decidir um pedido (sócio), registrar período anterior e
-- gravar feriado (gestão) — as policies de escrita ficam como estão.
--
-- SEM LINHA: só troca uma policy.

drop policy if exists hr_requests_select on public.hr_requests;
create policy hr_requests_select on public.hr_requests
  for select to authenticated
  using (public.is_staff());
