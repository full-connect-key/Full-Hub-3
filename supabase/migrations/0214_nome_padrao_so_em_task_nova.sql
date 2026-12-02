-- 0214 - O NOME PADRAO (0213) SO VALE PARA TASK NOVA.
--
-- Pedido do usuario: nada que ja estava aberto muda de nome, nem o rascunho
-- antigo publicado depois. So a task criada a partir de agora ganha o
-- prefixo. (Subtarefa nunca entrou: o gatilho e da tabela `tasks`.)

do $corte$
declare
  d text;
begin
  d := pg_get_functiondef('public.task_nome_padrao()'::regprocedure);
  if position('2026-12-02 19:45' in d) > 0 then
    return;
  end if;
  d := replace(d, '     or new.client_id is null then',
                  '     or new.client_id is null
     or new.created_at < timestamptz ''2026-12-02 19:45:00+00'' then');
  execute d;
end;
$corte$;
