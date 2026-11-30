-- 0182 — QUEM ESCREVEU O COMENTÁRIO, PARA QUEM PODE LÊ-LO.
--
-- No portal, o comentário da agência saía como "Alguém", sem foto: o cliente
-- não lê `profiles` da equipe (RLS), e a thread buscava o autor lá. Esta
-- função devolve só nome, foto e de que lado a pessoa está — e só de quem
-- escreveu um comentário que o leitor JÁ enxerga (a mesma pergunta das
-- policies `comments_select` e `comments_select_cliente`).

create or replace function public.autores_dos_comentarios(
  p_tipo text,
  p_ids  uuid[]
)
returns table (id uuid, nome text, avatar_url text, da_agencia boolean)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
  select distinct p.id, p.nome, p.avatar_url, (p.role <> 'cliente')
    from public.comments c
    join public.profiles p on p.id = c.autor_id
   where c.content_type = p_tipo
     and c.content_id = any (p_ids)
     and (
       public.is_staff()
       or (c.interno = false
           and public.conteudo_visivel_ao_cliente(c.content_type, c.content_id))
     );
end;
$$;

revoke all on function public.autores_dos_comentarios(text, uuid[]) from public, anon;
grant execute on function public.autores_dos_comentarios(text, uuid[]) to authenticated;
