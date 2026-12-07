-- 0228 — QUEM ESTÁ NA FILA DE APROVAÇÃO, DITO PELO BANCO.
--
-- A fila de aprovações internas baixava TODAS as rodadas de um tipo (quase
-- 800 de post) a cada abertura da Gestão de Tasks, só para achar a dúzia de
-- itens em aberto. Aqui o banco devolve só as rodadas de quem pode estar na
-- fila:
--
--   - tem rodada interna PENDENTE; ou
--   - tem aval interno na rodada mais recente e nenhuma rodada de cliente
--     nela (pronto para enviar).
--
-- `security invoker`: quem lê é a policy de `approval_rounds`, como antes.

create or replace function public.rodadas_na_fila_de_aprovacao(p_tipo text)
returns setof public.approval_rounds
language plpgsql
stable
set search_path = public
as $$
begin
  return query
  with ultima as (
    select r.content_id, max(r.numero_rodada) as numero
      from public.approval_rounds r
     where r.content_type = p_tipo
     group by r.content_id
  ),
  na_fila as (
    select u.content_id
      from ultima u
     where exists (
             select 1 from public.approval_rounds p
              where p.content_type = p_tipo
                and p.content_id = u.content_id
                and p.escopo = 'interna'
                and p.status = 'pendente')
        or (exists (
              select 1 from public.approval_rounds a
               where a.content_type = p_tipo
                 and a.content_id = u.content_id
                 and a.numero_rodada = u.numero
                 and a.escopo = 'interna'
                 and a.status = 'aprovada')
            and not exists (
              select 1 from public.approval_rounds c
               where c.content_type = p_tipo
                 and c.content_id = u.content_id
                 and c.numero_rodada = u.numero
                 and c.escopo = 'cliente'))
  )
  select r.*
    from public.approval_rounds r
    join na_fila f on f.content_id = r.content_id
   where r.content_type = p_tipo
   order by r.numero_rodada desc;
end;
$$;

revoke all on function public.rodadas_na_fila_de_aprovacao(text) from public, anon;
grant execute on function public.rodadas_na_fila_de_aprovacao(text) to authenticated;
