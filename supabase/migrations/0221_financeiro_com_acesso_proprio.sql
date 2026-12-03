-- 0221 — O FINANCEIRO TEM ACESSO PRÓPRIO (pedido do usuário).
-- Deixa de ser "todo sócio": só quem está em `financeiro_acesso` vê e pede
-- nota. Quem tem `sem_senha` entra direto; os outros redigitam a senha da
-- conta, e o servidor grava um desbloqueio de 30 minutos.

create table if not exists public.financeiro_acesso (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  sem_senha boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.financeiro_acesso enable row level security;
revoke all on public.financeiro_acesso from anon, authenticated;

create table if not exists public.financeiro_desbloqueio (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  ate     timestamptz not null
);
alter table public.financeiro_desbloqueio enable row level security;
revoke all on public.financeiro_desbloqueio from anon, authenticated;

insert into public.financeiro_acesso (user_id, sem_senha) values
  ('084d99bb-2a61-4504-9adb-ec8e698b1204', true),
  ('bb367c10-0ce0-4868-9128-ec263dfd637d', false)
on conflict (user_id) do nothing;

-- Está na lista? (o menu e a tela de senha perguntam isto)
create or replace function public.pode_financeiro()
returns boolean language plpgsql stable security definer set search_path = public
as $f$
begin
  return exists (select 1 from public.financeiro_acesso a
                  join public.profiles p on p.id = a.user_id
                 where a.user_id = (select auth.uid()) and p.ativo);
end;
$f$;

-- Está na lista E entrou (sem senha, ou com desbloqueio válido)?
create or replace function public.financeiro_liberado()
returns boolean language plpgsql stable security definer set search_path = public
as $f$
begin
  return exists (
    select 1 from public.financeiro_acesso a
      join public.profiles p on p.id = a.user_id
     where a.user_id = (select auth.uid()) and p.ativo
       and (a.sem_senha or exists (
             select 1 from public.financeiro_desbloqueio d
              where d.user_id = a.user_id and d.ate > now())));
end;
$f$;

revoke all on function public.pode_financeiro() from public, anon;
revoke all on function public.financeiro_liberado() from public, anon;
grant execute on function public.pode_financeiro() to authenticated;
grant execute on function public.financeiro_liberado() to authenticated;

-- AS POLICIES trocam `is_socio()` por `financeiro_liberado()`.
do $p$
declare
  r record;
  sql text;
begin
  for r in select * from pg_policies
            where schemaname = 'public'
              and tablename in ('finance_entries','finance_categories','team_invoices','invoice_requests')
              and (coalesce(qual,'') like '%is_socio()%' or coalesce(with_check,'') like '%is_socio()%')
  loop
    sql := format('alter policy %I on public.%I', r.policyname, r.tablename);
    if r.qual is not null then
      sql := sql || ' using (' || replace(r.qual, 'is_socio()', 'financeiro_liberado()') || ')';
    end if;
    if r.with_check is not null then
      sql := sql || ' with check (' || replace(r.with_check, 'is_socio()', 'financeiro_liberado()') || ')';
    end if;
    execute sql;
  end loop;
end;
$p$;

-- AS FUNÇÕES DO PEDIDO trocam a guarda pelo catálogo.
do $p$
declare
  f text;
  def text;
begin
  foreach f in array array['solicitar_notas_do_mes', 'quem_deve_nota'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname = f limit 1;
    if def is not null and def like '%public.is_socio()%' then
      execute replace(def, 'public.is_socio()', 'public.financeiro_liberado()');
    end if;
  end loop;
end;
$p$;

-- A NOTA NOVA AVISA QUEM ESTÁ NA LISTA, e não todo sócio; e quem confere
-- e paga é quem tem o Financeiro liberado.
do $p$
declare
  def text;
begin
  select pg_get_functiondef('public.nota_avisa()'::regprocedure) into def;
  if def like '%where role = ''socio'' and ativo%' then
    execute replace(def,
      'select id from public.profiles where role = ''socio'' and ativo',
      'select a.user_id from public.financeiro_acesso a join public.profiles p on p.id = a.user_id where p.ativo');
  end if;
  select pg_get_functiondef('public.nota_protege_colunas()'::regprocedure) into def;
  if def like '%public.is_socio()%' then
    execute replace(def, 'public.is_socio()', 'public.financeiro_liberado()');
  end if;
end;
$p$;

notify pgrst, 'reload schema';
