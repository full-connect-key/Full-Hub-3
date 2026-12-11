-- 0242 - A RESPOSTA ÀS SUGESTÕES, ASSINADA COMO "FULL HUB"
--
-- Pedido do usuário (11/12/2026): responder as sugestões, e a resposta
-- aparecer como do Full Hub, não da pessoa que escreveu. `respondida_por`
-- fica guardado para a gestão saber, mas a tela de quem sugeriu não o lê.
alter table public.sugestoes
  add column if not exists resposta text
    check (resposta is null or length(btrim(resposta)) between 1 and 4000),
  add column if not exists respondida_em timestamptz,
  add column if not exists respondida_por uuid references public.profiles(id) on delete set null;

create or replace function public.sugestao_respondida_avisa()
returns trigger
language plpgsql
security definer
set search_path = public
as $func$
begin
  if new.resposta is not null and new.resposta is distinct from old.resposta then
    -- SEM `origem_id`: a coluna aponta para outra tabela, não para a sugestão.
    insert into public.notifications (user_id, tipo, titulo, corpo, link)
    values (new.autor_id, 'sistema', 'O Full Hub respondeu a sua sugestão',
            left(new.resposta, 200), '/painel');
  end if;
  return new;
end;
$func$;

revoke all on function public.sugestao_respondida_avisa() from public;
revoke all on function public.sugestao_respondida_avisa() from anon;
revoke all on function public.sugestao_respondida_avisa() from authenticated;

drop trigger if exists sugestoes_respondida_avisa on public.sugestoes;
create trigger sugestoes_respondida_avisa
  after update of resposta on public.sugestoes
  for each row execute function public.sugestao_respondida_avisa();
