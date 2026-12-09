-- 0234 — O ESCOPO DO CONTRATO SE LIGA À VERTENTE, E A TASK CONTA SOZINHA.
--
-- Pedido do usuário: o cliente vê a quantos pedidos tem direito e quantos já
-- fez, por item do contrato. O item pode ser de uma vertente da conta, e ao
-- abrir uma task a pessoa diz em qual item ela é contabilizada.
--
--   client_scope_items.vertente_id  de qual vertente é o item (nulo = da conta)
--   tasks.escopo_item_id            em qual item a demanda conta
--
-- O "usado" do mês passa a ser: o que foi lançado à mão (como já era) MAIS as
-- demandas publicadas naquele mês que apontam para o item. Quem responde é
-- `pedidos_do_escopo()`, porque o cliente não lê `tasks` — ela devolve só a
-- contagem, e só das contas de quem pergunta.

alter table public.client_scope_items
  add column if not exists vertente_id uuid
    references public.client_vertentes (id) on delete set null;

alter table public.tasks
  add column if not exists escopo_item_id uuid
    references public.client_scope_items (id) on delete set null;

create index if not exists tasks_escopo_item_idx
  on public.tasks (escopo_item_id) where escopo_item_id is not null;

-- O item tem de ser da MESMA conta da demanda (e a vertente, da mesma conta
-- do item). Policy não confere isso; trigger confere.
create or replace function public.escopo_da_mesma_conta()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_table_name = 'tasks' then
    if new.escopo_item_id is not null and not exists (
      select 1 from public.client_scope_items i
       where i.id = new.escopo_item_id and i.client_id = new.client_id
    ) then
      raise exception using
        errcode = 'check_violation',
        message = 'Este item do contrato é de outra conta.',
        hint    = 'Escolha um item do escopo da conta desta demanda.';
    end if;
  else
    if new.vertente_id is not null and not exists (
      select 1 from public.client_vertentes v
       where v.id = new.vertente_id and v.client_id = new.client_id
    ) then
      raise exception using
        errcode = 'check_violation',
        message = 'Esta vertente é de outra conta.',
        hint    = 'Escolha uma vertente da conta deste contrato.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_escopo_da_mesma_conta on public.tasks;
create trigger tasks_escopo_da_mesma_conta
  before insert or update of escopo_item_id, client_id on public.tasks
  for each row execute function public.escopo_da_mesma_conta();

drop trigger if exists client_scope_items_vertente_da_mesma_conta on public.client_scope_items;
create trigger client_scope_items_vertente_da_mesma_conta
  before insert or update of vertente_id, client_id on public.client_scope_items
  for each row execute function public.escopo_da_mesma_conta();

-- Quantas demandas publicadas em um mês contam em cada item.
create or replace function public.pedidos_do_escopo(
  p_client_ids  uuid[],
  p_competencia date
)
returns table (item_id uuid, pedidos integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
  select t.escopo_item_id, count(*)::integer
    from public.tasks t
   where t.escopo_item_id is not null
     and t.publicada_em is not null
     and t.client_id = any (p_client_ids)
     and (public.is_staff() or t.client_id in (select public.my_client_ids()))
     and date_trunc('month', (t.publicada_em at time zone 'America/Sao_Paulo'))::date
         = date_trunc('month', p_competencia)::date
   group by t.escopo_item_id;
end;
$$;

revoke all on function public.pedidos_do_escopo(uuid[], date) from public, anon;
grant execute on function public.pedidos_do_escopo(uuid[], date) to authenticated;
