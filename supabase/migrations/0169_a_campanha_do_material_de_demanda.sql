-- ===========================================================================
-- 0169 - A CAMPANHA DO MATERIAL DE DEMANDA
--
-- A 0166 deixou ligar uma demanda a uma campanha. Na Biblioteca do cliente o
-- arquivo dessa demanda continuava dizendo so "Demandas" -- quem procurava "o
-- material do lancamento" achava metade em Campanhas e metade em Demandas.
--
-- O cliente nao le `tasks`, entao a pergunta e feita por funcao
-- `security definer`, que devolve SO o id e o nome da campanha.
-- ===========================================================================

create or replace function public.campanha_das_etapas(p_ids uuid[])
returns table (
  subtask_id   uuid,
  campanha_id  uuid,
  campanha     text
)
language plpgsql
stable
security definer
set search_path = public
as $func$
begin
  return query
  select s.id, c.id, c.nome
    from public.subtasks s
    join public.tasks t on t.id = s.task_id
    join public.campaigns c on c.id = t.campanha_id
   where s.id = any(p_ids)
     and (public.is_staff() or t.client_id in (select public.my_client_ids()));
end;
$func$;

comment on function public.campanha_das_etapas(uuid[]) is
  'De qual campanha e o material de uma demanda LIGADA a ela (0166/0169). O cliente nao le `tasks`, entao a Biblioteca pergunta por aqui: so o id e o nome da campanha.';

revoke all on function public.campanha_das_etapas(uuid[]) from public;
revoke all on function public.campanha_das_etapas(uuid[]) from anon;
grant execute on function public.campanha_das_etapas(uuid[]) to authenticated;

notify pgrst, 'reload schema';
