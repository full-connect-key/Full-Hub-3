-- 0183 — NOME, FOTO E EMPRESA DE QUEM APARECE NUM MATERIAL.
--
-- Pedido do usuário: "apareça o nome do cliente e de quem comentou em todas
-- as visualizações". O cliente só lê o próprio perfil (RLS), então quem
-- decidiu uma rodada ou marcou um ponto na arte saía sem nome no portal.
--
-- A equipe vê todo mundo. O cliente vê a equipe da agência e os colegas da
-- MESMA conta — nunca alguém de outra conta. Só nome, foto e empresa.

create or replace function public.quem_sao(p_ids uuid[])
returns table (id uuid, nome text, avatar_url text, empresa text)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
  select p.id,
         p.nome,
         p.avatar_url,
         case when p.role = 'cliente'
              then (select c.nome_empresa
                      from public.client_users cu
                      join public.clients c on c.id = cu.client_id
                     where cu.user_id = p.id
                     order by cu.created_at
                     limit 1)
              else 'Full Connect Key'
         end
    from public.profiles p
   where p.id = any (p_ids)
     and (
       public.is_staff()
       or p.role <> 'cliente'
       or p.id = (select auth.uid())
       or exists (
            select 1 from public.client_users cu
             where cu.user_id = p.id
               and cu.client_id in (select public.my_client_ids())
          )
     );
end;
$$;

revoke all on function public.quem_sao(uuid[]) from public, anon;
grant execute on function public.quem_sao(uuid[]) to authenticated;
