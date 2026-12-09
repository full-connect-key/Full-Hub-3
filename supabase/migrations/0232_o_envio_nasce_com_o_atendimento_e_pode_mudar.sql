-- 0232 — A ETAPA "ENVIO" NASCE COM O ATENDIMENTO DA CONTA, E PODE MUDAR.
--
-- Relato do usuário: trocar o responsável do Envio "não permite". O gatilho
-- `envio_e_do_atendimento` reescrevia o responsável com o atendimento da
-- conta em TODA gravação — a troca era aceita, registrada no histórico e
-- desfeita no mesmo instante (sete tentativas seguidas no mesmo dia).
--
-- O preenchimento continua valendo quando a etapa NASCE; depois disso, quem
-- distribui o trabalho decide.
--
-- SEM LINHA: troca o corpo de `envio_e_do_atendimento()`.

create or replace function public.envio_e_do_atendimento()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  quem uuid;
begin
  -- Só ao NASCER. Numa troca feita por alguém, vale o que a pessoa escolheu.
  if tg_op <> 'INSERT' then
    return new;
  end if;

  if lower(btrim(new.titulo)) <> 'envio' then
    return new;
  end if;

  -- SÓ NA ETAPA DO MÊS DE SOCIAL. Na task individual do post extra as pessoas
  -- nascem em branco, e quem abre marca depois (pedido do usuário).
  if new.social_papel is null then
    return new;
  end if;

  select c.responsavel_atendimento_id into quem
    from public.tasks t
    join public.clients c on c.id = t.client_id
   where t.id = new.task_id;

  if quem is not null then
    new.responsavel_id := quem;
  end if;

  return new;
end;
$$;
