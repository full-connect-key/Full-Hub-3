-- 0217 - OS ERROS DO SERVIDOR FICAM GRAVADOS.
--
-- O site em producao so mostra o codigo do erro ("ERROR 2136652684"); a
-- mensagem fica no log da hospedagem, fora do alcance da equipe. O
-- `onRequestError` (src/instrumentation.ts) grava aqui a pagina, a mensagem e
-- a pilha, com a chave de servico. So a gestao le.

create table if not exists public.erros_do_servidor (
  id         bigint generated always as identity primary key,
  digest     text,
  mensagem   text,
  pilha      text,
  caminho    text,
  metodo     text,
  rota       text,
  criado_em  timestamptz not null default now()
);

alter table public.erros_do_servidor enable row level security;

drop policy if exists erros_do_servidor_select on public.erros_do_servidor;
create policy erros_do_servidor_select on public.erros_do_servidor
  for select to authenticated using ((select public.is_gestor()));

create index if not exists erros_do_servidor_quando_idx on public.erros_do_servidor (criado_em desc);
