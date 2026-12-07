-- 0230 — O ATENDIMENTO DÁ O AVAL INTERNO DO POST E ENVIA AO CLIENTE.
--
-- Pedido do usuário: qualquer pessoa do atendimento, sócio ou desenvolvedor
-- pede o aval interno e manda para o cliente. A tela e a ação já aceitavam o
-- atendimento no aval, mas `pode_aprovar_post()` — que a policy de decisão
-- pergunta — respondia só `is_gestor()`: quem é do atendimento clicava em
-- aprovar e levava "o banco recusou". `is_atendimento()` inclui a gestão.
--
-- SEM LINHA: troca o corpo de `pode_aprovar_post()`.

create or replace function public.pode_aprovar_post(p_post_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return public.is_atendimento();
end;
$$;
