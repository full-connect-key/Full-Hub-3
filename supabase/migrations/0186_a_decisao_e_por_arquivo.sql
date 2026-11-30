-- 0186 — A DECISÃO DO CLIENTE É POR ARQUIVO.
--
-- Pedido do usuário: a entrega de campanha tem mais de um arquivo (o mesmo
-- material na vertical e na horizontal), e o cliente aprova um e pede ajuste
-- no outro. A rodada continua sendo UMA por peça — é ela que move o fluxo —,
-- e esta tabela guarda o que foi dito de cada arquivo dentro dela.
--
-- A rodada fecha por consequência: algum arquivo com ajuste → "ajustes
-- solicitados"; todos aprovados → "aprovada". Quem fecha é a função daqui,
-- chamando `decidir_rodada_do_cliente` (que avisa, registra e reabre o ajuste).

create table if not exists public.decisoes_por_arquivo (
  round_id     uuid not null references public.approval_rounds (id) on delete cascade,
  arquivo      text not null,
  nome         text,
  decisao      text not null check (decisao in ('aprovado', 'ajuste')),
  comentario   text,
  decidido_por uuid references public.profiles (id),
  created_at   timestamptz not null default now(),
  primary key (round_id, arquivo)
);

alter table public.decisoes_por_arquivo enable row level security;

drop policy if exists decisoes_por_arquivo_select on public.decisoes_por_arquivo;
create policy decisoes_por_arquivo_select on public.decisoes_por_arquivo
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.approval_rounds r
       where r.id = round_id
         and public.conteudo_visivel_ao_cliente(r.content_type, r.content_id)
    )
  );
-- Sem policy de escrita: só a função abaixo grava.

create or replace function public.decidir_arquivos_da_rodada(
  p_round    uuid,
  p_decisoes jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r         public.approval_rounds;
  d         public.deliverables;
  arquivos  jsonb;
  item      jsonb;
  achado    jsonb;
  ajustes   integer := 0;
  texto     text := '';
  aprovados text := '';
  rotulo    text;
begin
  select * into r from public.approval_rounds where id = p_round;
  if not found or r.escopo <> 'cliente' or r.status <> 'pendente' then
    raise exception using errcode = 'check_violation',
      message = 'Esta rodada não está mais esperando decisão.';
  end if;
  if r.content_type <> 'deliverable' then
    raise exception using errcode = 'check_violation',
      message = 'A decisão por arquivo vale para peça de campanha.';
  end if;
  if not (public.is_socio() or public.entregavel_visivel_ao_cliente(r.content_id)) then
    raise exception using errcode = 'insufficient_privilege',
      message = 'Sem acesso a esta aprovação.';
  end if;
  if p_decisoes is null or jsonb_typeof(p_decisoes) <> 'array'
     or jsonb_array_length(p_decisoes) = 0 then
    raise exception using errcode = 'check_violation',
      message = 'Decida cada arquivo antes de enviar.';
  end if;

  select * into d from public.deliverables where id = r.content_id;
  select v.arquivos into arquivos
    from public.deliverable_versions v
   where v.deliverable_id = d.id and v.numero_versao = d.versao_atual;

  for item in select * from jsonb_array_elements(p_decisoes) loop
    select a into achado
      from jsonb_array_elements(coalesce(arquivos, '[]'::jsonb)) a
     where a->>'url' = item->>'arquivo'
     limit 1;
    if achado is null then
      raise exception using errcode = 'check_violation',
        message = 'Um dos arquivos não faz parte desta entrega.';
    end if;
    if coalesce(item->>'decisao', '') not in ('aprovado', 'ajuste') then
      raise exception using errcode = 'check_violation',
        message = 'Cada arquivo é aprovado ou volta para ajuste.';
    end if;
    rotulo := coalesce(nullif(achado->>'nome', ''), 'arquivo');
    if item->>'decisao' = 'ajuste' then
      if btrim(coalesce(item->>'comentario', '')) = '' then
        raise exception using errcode = 'check_violation',
          message = format('Diga o que precisa ser ajustado em "%s".', rotulo);
      end if;
      ajustes := ajustes + 1;
      texto := texto || format(E'Ajustar "%s": %s\n', rotulo, btrim(item->>'comentario'));
    else
      aprovados := aprovados || case when aprovados = '' then '' else ', ' end || format('"%s"', rotulo);
    end if;

    insert into public.decisoes_por_arquivo
      (round_id, arquivo, nome, decisao, comentario, decidido_por)
    values
      (p_round, item->>'arquivo', rotulo, item->>'decisao',
       nullif(btrim(coalesce(item->>'comentario', '')), ''), (select auth.uid()))
    on conflict (round_id, arquivo) do update
      set decisao = excluded.decisao,
          comentario = excluded.comentario,
          decidido_por = excluded.decidido_por;
  end loop;

  if aprovados <> '' and ajustes > 0 then
    texto := texto || format('Aprovado: %s.', aprovados);
  end if;

  perform public.decidir_rodada_do_cliente(
    p_round,
    (case when ajustes > 0 then 'ajustes_solicitados' else 'aprovada' end)::public.status_rodada,
    nullif(btrim(texto, E' \n'), '')
  );
end;
$$;

revoke all on function public.decidir_arquivos_da_rodada(uuid, jsonb) from public, anon;
grant execute on function public.decidir_arquivos_da_rodada(uuid, jsonb) to authenticated;
