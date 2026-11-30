-- 0181 — O COMENTÁRIO DO CLIENTE AVISA SÓ O ATENDIMENTO DA CONTA.
--
-- Decisão do usuário: todos continuam VENDO o comentário (equipe e pessoas da
-- mesma conta no portal); o SINO é que toca só para o responsável pelo
-- atendimento da conta. Quem criou o post deixa de ser avisado.
--
-- SEM LINHA: remenda o corpo de `avisar_comentario_do_cliente`.

do $remendo$
declare
  corpo  text;
  inicio int;
  fim    int;
begin
  select replace(pg_get_functiondef(p.oid), E'\r\n', E'\n') into corpo
    from pg_proc p
   where p.proname = 'avisar_comentario_do_cliente'
     and p.pronamespace = 'public'::regnamespace;

  inicio := position('  if p.criado_por is distinct from atendente then' in corpo);
  if inicio = 0 then
    return; -- já remendada
  end if;
  fim := position(E'  end if;\n' in substr(corpo, inicio)) + inicio + length(E'  end if;\n') - 1;
  execute substr(corpo, 1, inicio - 1) || substr(corpo, fim);
end
$remendo$;
