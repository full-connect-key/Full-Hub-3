-- 0185 — O SEGUNDO ARQUIVO DA MESMA ENTREGA NÃO É UMA SEGUNDA VERSÃO.
--
-- Relato do usuário: subindo dois arquivos numa peça de campanha, o cliente
-- recebia "v2" na primeira entrega. Cada arquivo criava uma versão. Agora,
-- enquanto a versão atual não foi a análise (não tem rodada), o arquivo novo
-- ENTRA nela — quem faz isso é `gravarArquivosDaPeca()` na aplicação.
--
-- Aqui: a capa e o nome da peça acompanham também quando a versão é
-- ALTERADA, não só quando nasce.
--
-- SEM LINHA: recria um trigger que já existia, com um evento a mais.

drop trigger if exists deliverable_versions_sincroniza on public.deliverable_versions;
create trigger deliverable_versions_sincroniza
  after insert or update of arquivos on public.deliverable_versions
  for each row execute function public.sincronizar_entregavel_com_a_versao();
