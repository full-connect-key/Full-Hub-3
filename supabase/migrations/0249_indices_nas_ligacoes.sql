-- 0249: ÍNDICE EM TODA CHAVE ESTRANGEIRA QUE NÃO TINHA (desempenho).
-- O linter do Supabase apontou 101 ligações sem índice: cruzar essas tabelas
-- (e apagar uma linha-mãe) obrigava o banco a percorrer a tabela inteira. O
-- banco é pequeno, então indexar todas custa pouco e cobre todas as telas.
-- A lista sai do catálogo, e não escrita à mão: re-executável, e uma FK nova
-- sem índice é coberta na próxima vez que esta rodar.
do $$
declare
  fk record;
  nome text;
begin
  for fk in
    select c.conrelid::regclass as tabela,
           c.conname,
           string_agg(quote_ident(a.attname), ', ' order by k.ord) as colunas
      from pg_constraint c
      cross join lateral unnest(c.conkey) with ordinality as k(attnum, ord)
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
     where c.contype = 'f'
       and c.connamespace = 'public'::regnamespace
       and not exists (
         select 1 from pg_index i
          where i.indrelid = c.conrelid
            and (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey
       )
     group by c.conrelid, c.conname
  loop
    nome := left(fk.conname, 55) || '_idx';
    execute format('create index if not exists %I on %s (%s)', nome, fk.tabela, fk.colunas);
  end loop;
end
$$;
