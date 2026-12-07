-- 0212 - O POST EXTRA APONTA PARA A TASK DAS ETAPAS DELE.
--
-- Pedido do usuario: o post avulso mostra a corrente de etapas como o post do
-- mes. As etapas moram na task "Post extra" criada junto (abrirPost); esta
-- coluna liga o post a ela. Sem task, nada muda.

alter table public.posts
  add column if not exists task_extra_id uuid references public.tasks(id) on delete set null;

create index if not exists posts_task_extra_idx on public.posts (task_extra_id)
  where task_extra_id is not null;
