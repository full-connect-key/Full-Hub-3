-- 0216 - O NOME DO MES DE SOCIAL NAO REPETE O CLIENTE.
--
-- Pedido do usuario: o cliente ja aparece na etiqueta da task; o nome fica
-- "Social · Janeiro/2027", com a vertente quando houver
-- ("Social · Janeiro/2027 · Lojas Próprias"). Remenda `abrir_mes_de_social`
-- pelo catalogo e renomeia os meses que ja existem. Re-executavel.

do $nome$
declare
  d text;
begin
  d := pg_get_functiondef('public.abrir_mes_de_social(uuid,text,jsonb,uuid,jsonb,jsonb,text,uuid,uuid)'::regprocedure);
  if position('Social · %s/%s de %s' in d) = 0 then
    return;
  end if;
  d := replace(d, 'Social · %s/%s de %s', 'Social · %s/%s');
  d := replace(d, 'extract(year from primeiro)::integer, empresa)', 'extract(year from primeiro)::integer)');
  execute d;
end;
$nome$;

update public.tasks t
   set titulo = replace(t.titulo, ' de ' || c.nome_empresa, '')
  from public.clients c
 where c.id = t.client_id
   and t.social_do_mes is not null
   and t.titulo like 'Social · % de ' || c.nome_empresa || '%';
