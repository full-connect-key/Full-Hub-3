-- 0187 — A PEÇA MARCADA COMO "NÃO VISÍVEL NO PORTAL" NÃO APARECE NO PORTAL.
--
-- Relato do usuário: itens desmarcados continuavam aparecendo para o cliente
-- (ex.: uma revisão de texto, que não tem arquivo, ficava "Em produção" para
-- sempre na lista de materiais). A policy da tabela já os escondia (0162),
-- mas duas funções `security definer` passam por cima da policy e não faziam
-- a pergunta:
--
--   * `etapas_da_campanha_para_o_cliente` — a lista e a barra de andamento;
--   * `entregavel_visivel_ao_cliente` — versões, comentários e decisão.
--
-- SEM LINHA: remenda o corpo de duas funções que já existiam.

do $remendo$
declare
  corpo text;
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'etapas_da_campanha_para_o_cliente'
     and p.pronamespace = 'public'::regnamespace;
  if position('d.visivel_no_portal' in corpo) = 0 then
    if position(E'     where d.campaign_id = p_campanha\n' in corpo) = 0 then
      raise exception 'etapas_da_campanha_para_o_cliente mudou: a 0187 não achou o ponto.';
    end if;
    execute replace(corpo,
      E'     where d.campaign_id = p_campanha\n',
      E'     where d.campaign_id = p_campanha\n       and d.visivel_no_portal\n');
  end if;

  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'entregavel_visivel_ao_cliente'
     and p.pronamespace = 'public'::regnamespace;
  if position('d.visivel_no_portal' in corpo) = 0 then
    if position(E'       and d.enviado_em is not null\n' in corpo) = 0 then
      raise exception 'entregavel_visivel_ao_cliente mudou: a 0187 não achou o ponto.';
    end if;
    execute replace(corpo,
      E'       and d.enviado_em is not null\n',
      E'       and d.enviado_em is not null\n       and d.visivel_no_portal\n');
  end if;
end
$remendo$;
