-- ===========================================================================
-- 0168 - O ATENDIMENTO APROVA POR DENTRO E ENVIA AO CLIENTE
--
-- Decisao do usuario: quem envia ao cliente e o Atendimento, o socio ou o
-- desenvolvedor -- e o aval interno tambem e do Atendimento.
--
-- A TELA JA TINHA SIDO ABERTA (o botao e a action), E O BANCO NAO: o gatilho
-- `validar_nova_rodada` recusava com "Enviar para o cliente e do
-- Desenvolvedor" todo mundo que nao fosse gestao, na entrega de demanda e na
-- peca de campanha. O botao aparecia e o clique era recusado. Esta migration
-- e a metade que faltava.
--
-- `is_atendimento()` ja inclui a gestao, entao ninguem perde o que tinha.
-- O POST fica como esta: ele ja aceitava o Atendimento desde antes, e tem a
-- regra propria de "ninguem envia a propria entrega".
--
-- As funcoes sao REMENDADAS PELO CATALOGO, com a contagem conferida (a tecnica
-- da 0155): `replace()` que nao acha devolve o texto inteiro, calado.
-- ===========================================================================

create or replace function pg_temp.remendar(
  p_funcao text,
  p_de     text,
  p_para   text,
  p_vezes  integer
) returns void
language plpgsql
as $rem$
declare
  alvo   oid;
  corpo  text;
  achou  integer;
begin
  select p.oid into alvo
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname = p_funcao;

  if alvo is null then
    raise exception 'A funcao % nao existe neste banco.', p_funcao;
  end if;

  corpo := replace(pg_get_functiondef(alvo), E'\r\n', E'\n');
  achou := (length(corpo) - length(replace(corpo, p_de, ''))) / length(p_de);

  if achou = 0 and position(p_para in corpo) > 0 then
    return; -- ja aplicado
  end if;

  if achou <> p_vezes then
    raise exception
      'A funcao % tem % citacao(oes) de [%], e esta migration espera %.',
      p_funcao, achou, p_de, p_vezes;
  end if;

  execute replace(corpo, p_de, p_para);
end;
$rem$;

-- O envio ao cliente: entrega de demanda e peca de campanha.
select pg_temp.remendar(
  'validar_nova_rodada',
  'if not public.is_gestor() then',
  'if not public.is_atendimento() then',
  2
);

select pg_temp.remendar(
  'validar_nova_rodada',
  'Enviar para o cliente é do Desenvolvedor.',
  'Enviar ao cliente é do Atendimento ou da gestão.',
  2
);

-- O aval interno: quem decide a rodada de uma etapa e de uma peca.
select pg_temp.remendar(
  'pode_aprovar_subtarefa',
  'return public.is_gestor();',
  'return public.is_atendimento();',
  1
);

select pg_temp.remendar(
  'pode_aprovar_entregavel',
  'return public.is_gestor();',
  'return public.is_atendimento();',
  1
);

notify pgrst, 'reload schema';
