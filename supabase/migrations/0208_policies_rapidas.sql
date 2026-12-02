-- 0208 - AS POLICIES PARAM DE RODAR FUNCAO POR LINHA (lentidao da plataforma).
--
-- Medido: `home_summary()` levava 1,6 s, e contar posts com o RLS levava
-- 775 ms em poucas centenas de linhas. Duas causas:
-- 1. `is_staff()` (e as irmas) chamadas soltas na policy rodam UMA VEZ POR
--    LINHA. Embrulhadas em `(select ...)` viram initplan: uma vez por consulta.
-- 2. As policies do cliente (`*_cliente`) rodam checagens caras por linha
--    (ex.: `subtask_visivel_ao_cliente(id)`) TAMBEM para a equipe, porque
--    policies permissivas se somam por OR. Ganham a guarda
--    `not (select is_staff())`, que corta a checagem para a equipe.
-- Remendo generico pelo catalogo, re-executavel (o que ja esta embrulhado
-- nao casa de novo).

do $rapidas$
declare
  p record;
  q text;
  c text;
  fn text := '(?<!SELECT )\m(is_staff|is_gestor|is_socio|is_atendimento|is_cliente)\(\)';
begin
  for p in select * from pg_policies where schemaname = 'public' loop
    q := p.qual;
    c := p.with_check;
    if q is not null then
      q := regexp_replace(q, fn, '(select public.\1())', 'g');
      if p.policyname like '%\_cliente' and p.cmd = 'SELECT'
         and q not like '%NOT ( SELECT is_staff()%' and q not like '%not (select public.is_staff())%' then
        q := '(not (select public.is_staff())) and (' || q || ')';
      end if;
    end if;
    if c is not null then
      c := regexp_replace(c, fn, '(select public.\1())', 'g');
    end if;
    if q is distinct from p.qual or c is distinct from p.with_check then
      execute format('alter policy %I on %I.%I %s %s',
        p.policyname, p.schemaname, p.tablename,
        case when q is not null then format('using (%s)', q) else '' end,
        case when c is not null then format('with check (%s)', c) else '' end);
    end if;
  end loop;
end;
$rapidas$;
