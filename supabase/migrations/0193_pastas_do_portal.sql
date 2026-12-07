-- 0193 - PASTAS NO PORTAL DO CLIENTE.
--
-- Pedido do usuario: permitir criar pastas para colocar as demandas dentro,
-- no Portal do Cliente. Quem cria e quem organiza e o proprio cliente (e a
-- equipe, que ve o portal dele): a pasta e da CONTA, nao da pessoa.
--
-- DUAS TABELAS, e nao uma coluna em `tasks`: o cliente nao tem policy em
-- `tasks` (o portal le pela `demandas_do_portal`, 0160), e policy nao limita
-- coluna. Uma tabela propria deixa o cliente mexer so na organizacao.
--
-- Apagar a pasta NAO apaga demanda: o vinculo sai em cascata e a demanda
-- volta para "Sem pasta".

create table if not exists public.portal_pastas (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id) on delete cascade,
  nome        text not null check (length(btrim(nome)) between 1 and 80),
  ordem       integer not null default 0,
  criado_por  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create unique index if not exists portal_pastas_nome_por_conta
  on public.portal_pastas (client_id, lower(btrim(nome)));

create table if not exists public.portal_pasta_demandas (
  task_id   uuid primary key references public.tasks (id) on delete cascade,
  pasta_id  uuid not null references public.portal_pastas (id) on delete cascade
);

create index if not exists portal_pasta_demandas_pasta
  on public.portal_pasta_demandas (pasta_id);

-- A DEMANDA E A PASTA SAO DA MESMA CONTA. Policy nao enxerga `tasks` pelo
-- cliente, entao quem confere e um gatilho security definer.
create or replace function public.pasta_e_demanda_da_mesma_conta()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not exists (
    select 1
      from public.tasks t
      join public.portal_pastas p on p.client_id = t.client_id
     where t.id = new.task_id and p.id = new.pasta_id
  ) then
    raise exception using
      errcode = 'check_violation',
      message = 'Esta demanda não é da conta desta pasta.';
  end if;
  return new;
end;
$$;

revoke all on function public.pasta_e_demanda_da_mesma_conta() from public, anon;

drop trigger if exists portal_pasta_demandas_mesma_conta on public.portal_pasta_demandas;
create trigger portal_pasta_demandas_mesma_conta
  before insert or update on public.portal_pasta_demandas
  for each row execute function public.pasta_e_demanda_da_mesma_conta();

alter table public.portal_pastas enable row level security;
alter table public.portal_pasta_demandas enable row level security;

drop policy if exists portal_pastas_select on public.portal_pastas;
drop policy if exists portal_pastas_insert on public.portal_pastas;
drop policy if exists portal_pastas_update on public.portal_pastas;
drop policy if exists portal_pastas_delete on public.portal_pastas;

create policy portal_pastas_select on public.portal_pastas for select to authenticated
  using (public.is_staff() or client_id in (select public.my_client_ids()));
create policy portal_pastas_insert on public.portal_pastas for insert to authenticated
  with check (public.is_staff() or client_id in (select public.my_client_ids()));
create policy portal_pastas_update on public.portal_pastas for update to authenticated
  using (public.is_staff() or client_id in (select public.my_client_ids()))
  with check (public.is_staff() or client_id in (select public.my_client_ids()));
create policy portal_pastas_delete on public.portal_pastas for delete to authenticated
  using (public.is_staff() or client_id in (select public.my_client_ids()));

drop policy if exists portal_pasta_demandas_select on public.portal_pasta_demandas;
drop policy if exists portal_pasta_demandas_insert on public.portal_pasta_demandas;
drop policy if exists portal_pasta_demandas_update on public.portal_pasta_demandas;
drop policy if exists portal_pasta_demandas_delete on public.portal_pasta_demandas;

create policy portal_pasta_demandas_select on public.portal_pasta_demandas for select to authenticated
  using (exists (select 1 from public.portal_pastas p where p.id = pasta_id
                 and (public.is_staff() or p.client_id in (select public.my_client_ids()))));
create policy portal_pasta_demandas_insert on public.portal_pasta_demandas for insert to authenticated
  with check (exists (select 1 from public.portal_pastas p where p.id = pasta_id
                 and (public.is_staff() or p.client_id in (select public.my_client_ids()))));
create policy portal_pasta_demandas_update on public.portal_pasta_demandas for update to authenticated
  using (exists (select 1 from public.portal_pastas p where p.id = pasta_id
                 and (public.is_staff() or p.client_id in (select public.my_client_ids()))))
  with check (exists (select 1 from public.portal_pastas p where p.id = pasta_id
                 and (public.is_staff() or p.client_id in (select public.my_client_ids()))));
create policy portal_pasta_demandas_delete on public.portal_pasta_demandas for delete to authenticated
  using (exists (select 1 from public.portal_pastas p where p.id = pasta_id
                 and (public.is_staff() or p.client_id in (select public.my_client_ids()))));

grant select, insert, update, delete on public.portal_pastas to authenticated;
grant select, insert, update, delete on public.portal_pasta_demandas to authenticated;
