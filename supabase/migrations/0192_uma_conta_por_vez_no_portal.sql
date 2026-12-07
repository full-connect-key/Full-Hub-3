-- 0192 - UMA CONTA POR VEZ NO PORTAL.
--
-- Pedido do usuario: quem administra mais de uma conta de cliente entra com o
-- mesmo e-mail e via tudo misturado. Agora ela escolhe qual conta quer ver, e
-- o portal inteiro mostra so aquela ate ela trocar.
--
-- A ESCOLHA CHEGA NO CABECALHO `x-fullhub-conta` de cada consulta (o servidor
-- o escreve a partir do cookie da conta). `my_client_ids()` -- que as policies
-- do portal perguntam -- passa a devolver so a conta escolhida quando ela vem.
-- Por isso a mudanca alcanca toda tela e toda aprovacao de uma vez, e nao tela
-- por tela: aprovar material da conta errada deixa de ser possivel no banco.
--
-- O CABECALHO SO ESTREITA, nunca abre: a conta escolhida e cruzada com os
-- vinculos da propria pessoa em `client_users`. Um id de outra empresa no
-- cabecalho e ignorado -- a pessoa ve o que ja via --, nunca a outra empresa.

create or replace function public.conta_escolhida()
returns uuid
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  bruto text;
begin
  begin
    bruto := current_setting('request.headers', true)::json ->> 'x-fullhub-conta';
  exception when others then
    return null;
  end;

  if bruto is null
     or bruto !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;

  return bruto::uuid;
end;
$$;

revoke all on function public.conta_escolhida() from public, anon;
grant execute on function public.conta_escolhida() to authenticated;

create or replace function public.my_client_ids()
returns setof uuid
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  quem      uuid := (select auth.uid());
  escolhida uuid := public.conta_escolhida();
begin
  -- UMA ESCOLHA QUE NAO E DA PESSOA E IGNORADA, e nao vira portal vazio: e o
  -- cookie que ficou de quem usou o navegador antes, ou de uma conta cujo
  -- acesso foi removido. Ignorar volta ao que ela ja enxergava sem escolha.
  if escolhida is not null and not exists (
    select 1 from public.client_users x
     where x.user_id = quem and x.client_id = escolhida
  ) then
    escolhida := null;
  end if;

  return query
    select cu.client_id
      from public.client_users cu
     where cu.user_id = quem
       and (escolhida is null or cu.client_id = escolhida);
end;
$$;

-- AS CONTAS DA PESSOA, TODAS, ignorando a escolha: e a lista da tela "Qual
-- conta voce quer ver agora?" e a conferencia do cookie. So empresa ativa.
create or replace function public.minhas_contas()
returns table (id uuid, nome_empresa text)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  return query
    select c.id, c.nome_empresa
      from public.client_users cu
      join public.clients c on c.id = cu.client_id
     where cu.user_id = (select auth.uid())
       and c.ativo
     order by c.nome_empresa;
end;
$$;

revoke all on function public.minhas_contas() from public, anon;
grant execute on function public.minhas_contas() to authenticated;
