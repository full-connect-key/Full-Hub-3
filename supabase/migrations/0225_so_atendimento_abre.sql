-- 0225: abrir task, mês de social, post extra e campanha volta a ser só do
-- Atendimento e da gestão (desenvolvedor e sócio). A Social Media, que a 0219
-- deixou abrir, agora só vê. A leitura da Gestão de Tasks é de toda a equipe
-- (as policies de select já eram `is_staff()`); a mudança na tela mora em
-- `permissions.ts`.

create or replace function public.abre_social()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public.is_atendimento();
end;
$$;

revoke all on function public.abre_social() from public, anon;
grant execute on function public.abre_social() to authenticated;
