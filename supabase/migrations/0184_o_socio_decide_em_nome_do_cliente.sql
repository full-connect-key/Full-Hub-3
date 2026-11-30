-- 0184 — O SÓCIO DECIDE EM NOME DO CLIENTE.
--
-- Pedido do usuário: o cliente aprova por fora (WhatsApp) e o sócio registra
-- a decisão no portal. `decidir_rodada_do_cliente` só aceitava quem é da
-- conta; passa a aceitar também `is_socio()`. Quem decidiu continua gravado
-- em `decidido_por`, e a tela acrescenta ao comentário que foi em nome do
-- cliente.
--
-- SEM LINHA: remenda o corpo de uma função que já existia.

do $remendo$
declare
  corpo text;
  novo  text;
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'decidir_rodada_do_cliente'
     and p.pronamespace = 'public'::regnamespace;

  if position('public.is_socio()' in corpo) > 0 then
    return; -- já remendada
  end if;

  novo := replace(corpo,
    'if not public.entregavel_visivel_ao_cliente(entr) then',
    'if not (public.is_socio() or public.entregavel_visivel_ao_cliente(entr)) then');
  novo := replace(novo,
    'if not public.post_visivel_ao_cliente(post) then',
    'if not (public.is_socio() or public.post_visivel_ao_cliente(post)) then');
  novo := replace(novo,
    'if not public.subtask_visivel_ao_cliente(alvo) then',
    'if not (public.is_socio() or public.subtask_visivel_ao_cliente(alvo)) then');

  if (length(novo) - length(corpo)) <> 3 * length('(public.is_socio() or )') then
    raise exception 'decidir_rodada_do_cliente mudou: o remendo da 0184 não achou os três pontos.';
  end if;
  execute novo;
end
$remendo$;
