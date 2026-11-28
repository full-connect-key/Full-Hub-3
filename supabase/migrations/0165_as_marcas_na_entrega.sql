-- ===========================================================================
-- 0165 - AS MARCAS NA ENTREGA DE UMA DEMANDA
--
-- A 0164 levou o ponto na arte ao post e a peca de campanha, que conversam por
-- `comments`. A entrega de DEMANDA nao passa por la (`comments` so conhece
-- post e deliverable), entao o ponto dela mora aqui, preso ao ARQUIVO.
--
-- Quem ve o arquivo ve as marcas dele: a subconsulta passa pelas policies de
-- `subtask_entregas`, que ja separam a equipe do cliente.
-- ===========================================================================

create table if not exists public.entrega_marcas (
  id          uuid primary key default gen_random_uuid(),
  entrega_id  uuid not null references public.subtask_entregas(id) on delete cascade,
  autor_id    uuid not null references public.profiles(id) on delete cascade,
  x           numeric not null check (x between 0 and 1),
  y           numeric not null check (y between 0 and 1),
  texto       text not null check (length(btrim(texto)) > 0),
  created_at  timestamptz not null default now()
);

create index if not exists entrega_marcas_da_entrega
  on public.entrega_marcas (entrega_id, created_at);

alter table public.entrega_marcas enable row level security;

drop policy if exists entrega_marcas_select on public.entrega_marcas;
create policy entrega_marcas_select on public.entrega_marcas
  for select to authenticated
  using (exists (select 1 from public.subtask_entregas e where e.id = entrega_id));

drop policy if exists entrega_marcas_insert on public.entrega_marcas;
create policy entrega_marcas_insert on public.entrega_marcas
  for insert to authenticated
  with check (
    autor_id = (select auth.uid())
    and exists (select 1 from public.subtask_entregas e where e.id = entrega_id)
  );

drop policy if exists entrega_marcas_delete on public.entrega_marcas;
create policy entrega_marcas_delete on public.entrega_marcas
  for delete to authenticated
  using (autor_id = (select auth.uid()) or public.is_gestor());

notify pgrst, 'reload schema';
