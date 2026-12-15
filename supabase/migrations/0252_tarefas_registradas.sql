-- 0252 - TAREFAS: O TRABALHO FEITO SEM TASK OFICIAL
--
-- Pedido do usuário (15/12/2026): uma aba "Tarefas" em que a pessoa registra
-- o que fez mesmo sem uma task aberta, e o Atendimento avalia se aquilo vira
-- task ou fica só como registro.
create table if not exists public.tarefas_registradas (
  id            uuid primary key default gen_random_uuid(),
  autor_id      uuid not null references public.profiles(id),
  client_id     uuid references public.clients(id),
  titulo        text not null check (length(btrim(titulo)) between 3 and 200),
  descricao     text check (descricao is null or length(descricao) <= 4000),
  feito_em      date not null default public.hoje_na_agencia(),
  minutos       integer check (minutos is null or minutos between 1 and 6000),
  situacao      text not null default 'esperando'
                check (situacao in ('esperando', 'virou_task', 'so_registro')),
  task_id       uuid references public.tasks(id) on delete set null,
  nota          text check (nota is null or length(nota) <= 2000),
  avaliado_por  uuid references public.profiles(id) on delete set null,
  avaliado_em   timestamptz,
  created_at    timestamptz not null default now()
);

create index if not exists tarefas_registradas_do_autor
  on public.tarefas_registradas (autor_id, created_at desc);
create index if not exists tarefas_registradas_esperando
  on public.tarefas_registradas (created_at) where situacao = 'esperando';

alter table public.tarefas_registradas enable row level security;

drop policy if exists tarefas_registradas_insert on public.tarefas_registradas;
create policy tarefas_registradas_insert on public.tarefas_registradas
  for insert to authenticated
  with check (public.is_staff() and autor_id = (select auth.uid()));

drop policy if exists tarefas_registradas_select on public.tarefas_registradas;
create policy tarefas_registradas_select on public.tarefas_registradas
  for select to authenticated
  using (autor_id = (select auth.uid()) or public.is_atendimento());

drop policy if exists tarefas_registradas_update on public.tarefas_registradas;
create policy tarefas_registradas_update on public.tarefas_registradas
  for update to authenticated
  using (public.is_atendimento())
  with check (public.is_atendimento());

-- Policy não limita coluna: o que a pessoa registrou não se reescreve, e a
-- avaliação é a única coisa que muda.
create or replace function public.tarefa_registrada_so_muda_a_avaliacao()
returns trigger
language plpgsql
set search_path = public
as $func$
begin
  if new.autor_id is distinct from old.autor_id
     or new.titulo is distinct from old.titulo
     or new.descricao is distinct from old.descricao
     or new.feito_em is distinct from old.feito_em
     or new.minutos is distinct from old.minutos
     or new.client_id is distinct from old.client_id
     or new.created_at is distinct from old.created_at then
    raise exception 'O registro da tarefa não se reescreve.'
      using hint = 'O que muda nele é só a avaliação do Atendimento.';
  end if;
  if new.situacao is distinct from old.situacao then
    new.avaliado_por := (select auth.uid());
    new.avaliado_em  := now();
  end if;
  return new;
end;
$func$;

revoke all on function public.tarefa_registrada_so_muda_a_avaliacao() from public;
revoke all on function public.tarefa_registrada_so_muda_a_avaliacao() from anon;

drop trigger if exists tarefas_registradas_so_muda_a_avaliacao on public.tarefas_registradas;
create trigger tarefas_registradas_so_muda_a_avaliacao
  before update on public.tarefas_registradas
  for each row execute function public.tarefa_registrada_so_muda_a_avaliacao();
