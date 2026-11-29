-- ===========================================================================
-- 0167 - OS TIPOS DE ENTREGAVEL QUE A AGENCIA CADASTRA
--
-- Pedido do usuario: uma pagina para cadastrar os tipos de entregavel, porque
-- cada conta tem os seus (a Mundo Verde nao usa a mesma lista das outras).
--
-- O enum `deliverable_tipo` (sete valores) CONTINUA: e ele que agrupa a arvore
-- e a composicao da campanha, e `abrir_campanha()` o recebe. Esta tabela e o
-- CATALOGO que a agencia edita -- por conta, ou para todas (`client_id` nulo).
-- Ligar o catalogo ao seletor da campanha e o passo seguinte, e nao esta
-- migration: aqui nasce so o cadastro.
-- ===========================================================================

create table if not exists public.tipos_de_entregavel (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid references public.clients(id) on delete cascade,
  nome        text not null check (length(btrim(nome)) > 0),
  ativo       boolean not null default true,
  criado_por  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- O mesmo nome nao se repete dentro da mesma conta (nem entre os gerais).
create unique index if not exists tipos_de_entregavel_nome_unico
  on public.tipos_de_entregavel (coalesce(client_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(nome)));

alter table public.tipos_de_entregavel enable row level security;

drop policy if exists tipos_de_entregavel_select on public.tipos_de_entregavel;
create policy tipos_de_entregavel_select on public.tipos_de_entregavel
  for select to authenticated
  using (public.is_staff());

drop policy if exists tipos_de_entregavel_insert on public.tipos_de_entregavel;
create policy tipos_de_entregavel_insert on public.tipos_de_entregavel
  for insert to authenticated
  with check (public.is_atendimento());

drop policy if exists tipos_de_entregavel_update on public.tipos_de_entregavel;
create policy tipos_de_entregavel_update on public.tipos_de_entregavel
  for update to authenticated
  using (public.is_atendimento())
  with check (public.is_atendimento());

drop policy if exists tipos_de_entregavel_delete on public.tipos_de_entregavel;
create policy tipos_de_entregavel_delete on public.tipos_de_entregavel
  for delete to authenticated
  using (public.is_gestor());

notify pgrst, 'reload schema';
