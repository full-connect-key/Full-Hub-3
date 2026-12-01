-- 0190 — O ATENDIMENTO CRIA E EDITA O FLUXO DE SOCIAL.
--
-- Relato do usuário: quem abre o mês de social de uma conta com fluxo próprio
-- não conseguia mudar o fluxo nem cadastrar um novo. Abrir o mês já é do
-- atendimento (`is_atendimento()`), mas a aba Fluxos e a escrita das duas
-- tabelas eram só da gestão — quem abre o mês ficava sem o fluxo de que
-- precisava. `is_atendimento()` já inclui a gestão.
--
-- SEM LINHA: só troca duas policies.

drop policy if exists social_flows_write on public.social_flows;
create policy social_flows_write on public.social_flows
  for all to authenticated
  using (public.is_atendimento())
  with check (public.is_atendimento());

drop policy if exists social_flow_steps_write on public.social_flow_steps;
create policy social_flow_steps_write on public.social_flow_steps
  for all to authenticated
  using (public.is_atendimento())
  with check (public.is_atendimento());
