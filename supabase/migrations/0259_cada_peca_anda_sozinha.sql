-- CADA PEÇA ANDA SOZINHA NAS ETAPAS (pedido do usuário, dez/2026): se o
-- conteúdo de uma peça já foi feito, o layout dela pode ser concluído sem
-- esperar as outras. Só o ENVIO AO CLIENTE continua sendo do mês inteiro
-- (0090/0099 — a trava de envio não lê esta chave).
-- Vira o padrão de todo fluxo e de todo mês já aberto.
alter table public.social_flows alter column avanca_em_paralelo set default true;
alter table public.tasks alter column social_paralelo set default true;
update public.social_flows set avanca_em_paralelo = true where not avanca_em_paralelo;
update public.tasks set social_paralelo = true where social_do_mes is not null and not social_paralelo;
