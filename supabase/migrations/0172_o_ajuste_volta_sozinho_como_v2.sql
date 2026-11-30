-- ===========================================================================
-- 0172 - O AJUSTE VOLTA SOZINHO PARA O FLUXO, COMO UMA V2
--
-- Decisao do usuario, em tres mensagens:
--
--   "quando vai solicitar ajustes, o cliente escolhe onde esta o erro:
--   Conteudo, Arte ou Conteudo e arte, o ajuste deve voltar automaticamente
--   para quem fez a ultima versao"
--
--   "conteudo volta sempre para o redator da conta [...] na ficha do cliente,
--   tenha a parte de preencher quem e o redator"
--
--   "nasce como filha entao" -- o ajuste mora DENTRO da etapa que o recebeu.
--
-- O QUE ESTA MIGRATION FAZ:
--
--   clients.redator_id            quem escreve para a conta
--   approval_rounds.ajuste_escopo onde o cliente disse que esta o erro
--   marcar_escopo_do_ajuste()     a porta do cliente para gravar essa escolha
--                                 (ele nao tem policy de UPDATE na rodada)
--   abrir_ajuste_da_rodada()      cria a(s) etapa(s) "Ajuste Vn"
--   o gatilho na rodada           chama a funcao quando o cliente pede ajuste
--
-- E GATILHO E NAO ACTION porque quem decide e o CLIENTE, e ele nao escreve em
-- `subtasks`: a criacao tem de acontecer do lado do banco, com as mesmas
-- regras para o portal, para um PATCH e para o que vier depois.
--
-- TUDO O QUE NASCE AQUI E EDITAVEL A MAO: a etapa de ajuste e uma etapa comum,
-- com responsavel, prazo e aprovacao que a equipe troca na tela.
-- ===========================================================================

alter table public.clients
  add column if not exists redator_id uuid references public.profiles(id) on delete set null;

comment on column public.clients.redator_id is
  'Quem escreve para a conta (0172). O ajuste de CONTEUDO pedido pelo cliente volta para esta pessoa.';

alter table public.approval_rounds
  add column if not exists ajuste_escopo text
    check (ajuste_escopo is null or ajuste_escopo in ('conteudo', 'arte', 'ambos'));


-- ---------------------------------------------------------------------------
-- A porta do cliente: grava onde esta o erro, na rodada que ele vai decidir.
-- ---------------------------------------------------------------------------
create or replace function public.marcar_escopo_do_ajuste(p_round uuid, p_escopo text)
returns void
language plpgsql
security definer
set search_path = public
as $func$
declare
  r public.approval_rounds;
begin
  if p_escopo not in ('conteudo', 'arte', 'ambos') then
    raise exception 'Escolha onde esta o erro: conteudo, arte, ou os dois.';
  end if;

  select * into r from public.approval_rounds where id = p_round;
  if not found or r.status <> 'pendente' or r.escopo <> 'cliente' then
    raise exception 'Esta rodada nao esta mais esperando a sua decisao.';
  end if;

  if not public.is_staff()
     and public.cliente_da_rodada(r.content_type, r.content_id)
         not in (select public.my_client_ids()) then
    raise exception 'Este material nao e da sua empresa.';
  end if;

  update public.approval_rounds set ajuste_escopo = p_escopo where id = p_round;
end;
$func$;

revoke all on function public.marcar_escopo_do_ajuste(uuid, text) from public;
revoke all on function public.marcar_escopo_do_ajuste(uuid, text) from anon;
grant execute on function public.marcar_escopo_do_ajuste(uuid, text) to authenticated;


-- ---------------------------------------------------------------------------
-- A criacao das etapas de ajuste.
--
-- A ETAPA DE PRIMEIRO NIVEL VIRA O GRUPO das versoes dela: perde a exigencia
-- de aprovacao (a 0022 recusa agrupadora que exige aprovacao) e ganha as
-- filhas. A SUB-ETAPA nao pode ter filha -- sao tres niveis --, entao o ajuste
-- dela entra no MESMO grupo, ao lado.
--
-- CONTEUDO -> o redator da conta; sem redator cadastrado, quem entregou.
-- ARTE     -> quem entregou a etapa.
-- OS DOIS  -> a arte depende do conteudo.
-- ---------------------------------------------------------------------------
create or replace function public.abrir_ajuste_da_rodada(p_round uuid)
returns void
language plpgsql
security definer
set search_path = public
as $func$
declare
  r        public.approval_rounds;
  s        public.subtasks;
  grupo    uuid;
  vira     boolean;
  base     text;
  versao   integer;
  proxima  integer;
  redator  uuid;
  aprova   public.tipo_aprovacao;
  conteudo uuid;
  arte     uuid;
begin
  select * into r from public.approval_rounds where id = p_round;
  if not found
     or r.content_type <> 'subtask'
     or r.escopo <> 'cliente'
     or r.status <> 'ajustes_solicitados'
     or r.ajuste_escopo is null then
    return;
  end if;

  select * into s from public.subtasks where id = r.content_id;
  if not found then
    return;
  end if;

  vira   := s.parent_id is null;
  grupo  := case when vira then s.id else s.parent_id end;
  aprova := coalesce(s.tipo_aprovacao, 'cliente');
  base   := regexp_replace(s.titulo, '^Ajuste V[0-9]+ · [^—]+ — ', '');

  select c.redator_id into redator
    from public.tasks t
    join public.clients c on c.id = t.client_id
   where t.id = s.task_id;

  select coalesce(max((regexp_match(f.titulo, '^Ajuste V([0-9]+) · '))[1]::integer), 1) + 1,
         coalesce(max(f.ordem), 0)
    into versao, proxima
    from public.subtasks f
   where f.parent_id = grupo;

  -- A PASSAGEM PELA TRAVA DA EXIGENCIA DE APROVACAO. `o_que_e_de_quem_abre_a_
  -- demanda` recusa quem nao e Atendimento nem gestao -- e quem esta na sessao
  -- aqui e o CLIENTE. A marca vale so dentro desta transacao e e apagada logo
  -- depois do unico UPDATE que precisa dela.
  if vira and s.requer_aprovacao then
    perform set_config('fullhub.ajuste_automatico', '1', true);
    update public.subtasks
       set requer_aprovacao = false, tipo_aprovacao = null
     where id = s.id;
    perform set_config('fullhub.ajuste_automatico', '', true);
  end if;

  if r.ajuste_escopo in ('conteudo', 'ambos') then
    proxima := proxima + 1;
    insert into public.subtasks
      (task_id, parent_id, titulo, responsavel_id, prioridade,
       requer_aprovacao, tipo_aprovacao, ordem)
    values
      (s.task_id, grupo, format('Ajuste V%s · Conteúdo — %s', versao, base),
       coalesce(redator, s.responsavel_id), s.prioridade, true, aprova, proxima)
    returning id into conteudo;
  end if;

  if r.ajuste_escopo in ('arte', 'ambos') then
    proxima := proxima + 1;
    insert into public.subtasks
      (task_id, parent_id, titulo, responsavel_id, prioridade,
       requer_aprovacao, tipo_aprovacao, ordem)
    values
      (s.task_id, grupo, format('Ajuste V%s · Arte — %s', versao, base),
       s.responsavel_id, s.prioridade, true, aprova, proxima)
    returning id into arte;
  end if;

  if conteudo is not null and arte is not null then
    insert into public.subtask_dependencies (subtask_id, depende_de_id)
    values (arte, conteudo);
  end if;
end;
$func$;

revoke all on function public.abrir_ajuste_da_rodada(uuid) from public;
revoke all on function public.abrir_ajuste_da_rodada(uuid) from anon;
revoke all on function public.abrir_ajuste_da_rodada(uuid) from authenticated;


-- ---------------------------------------------------------------------------
-- A trava da exigencia de aprovacao aceita o ajuste automatico.
--
-- Remendada pelo catalogo, com a contagem conferida (a tecnica da 0155): o
-- corpo no ar tem CRLF de colagem, e redigita-lo e a 0030 esperando acontecer.
-- ---------------------------------------------------------------------------
do $rem$
declare
  alvo  oid;
  corpo text;
  de    text := 'or public.is_atendimento() then';
  para  text := E'or public.is_atendimento()\n     or current_setting(''fullhub.ajuste_automatico'', true) = ''1'' then';
  achou integer;
begin
  select p.oid into alvo from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname = 'o_que_e_de_quem_abre_a_demanda';
  if alvo is null then
    raise exception 'A funcao o_que_e_de_quem_abre_a_demanda nao existe neste banco.';
  end if;
  corpo := replace(pg_get_functiondef(alvo), E'\r\n', E'\n');
  if position('fullhub.ajuste_automatico' in corpo) > 0 then
    return; -- ja aplicado
  end if;
  achou := (length(corpo) - length(replace(corpo, de, ''))) / length(de);
  if achou <> 1 then
    raise exception 'A trava tem % citacao(oes) de [%], e esta migration espera 1.', achou, de;
  end if;
  execute replace(corpo, de, para);
end;
$rem$;

create or replace function public.rodada_abre_o_ajuste()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
begin
  if new.status = 'ajustes_solicitados'
     and old.status is distinct from new.status
     and new.escopo = 'cliente'
     and new.content_type = 'subtask'
     and new.ajuste_escopo is not null then
    perform public.abrir_ajuste_da_rodada(new.id);
  end if;
  return new;
end;
$func$;

revoke all on function public.rodada_abre_o_ajuste() from public;
revoke all on function public.rodada_abre_o_ajuste() from anon;
revoke all on function public.rodada_abre_o_ajuste() from authenticated;

drop trigger if exists approval_rounds_abre_o_ajuste on public.approval_rounds;
create trigger approval_rounds_abre_o_ajuste
  after update of status on public.approval_rounds
  for each row execute function public.rodada_abre_o_ajuste();

notify pgrst, 'reload schema';
