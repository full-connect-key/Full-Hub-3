import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, ListChecks } from "lucide-react";

import { CapaDaCampanha } from "../../capa-da-campanha";
import { EditarCampanha } from "../../editar-campanha";
import { BarraDeProgresso } from "@/components/shared/barra-de-progresso";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehGestor } from "@/lib/auth/roles";
import {
  analiseDosEntregaveis,
  briefingDaCampanha,
  briefingsParaCopiar,
  composicaoDaCampanha,
  demandasLigadas,
  demandasParaLigar,
  entregaveisDaCampanha,
  obterCampanha,
  urlsDosArquivos,
  versoesDoEntregavel,
} from "@/lib/dados/campanhas";
import {
  comentariosDosConteudos,
  enderecoDaArte,
  historicoDeAprovacoes,
} from "@/lib/dados/conteudo";
import { referenciasDaDemanda } from "@/lib/dados/tasks";
import { souDoAtendimento } from "@/lib/dados/minhas-tasks";
import {
  emArvore,
  folhas,
  periodoCurto,
  progresso,
  ROTULO_DA_CAMPANHA,
} from "@/lib/dominio/campanhas";

import { ArvoreDeProducao } from "./arvore-de-producao";
import { DemandasLigadas } from "./demandas-ligadas";
import { ComposicaoDaCampanhaPainel } from "./composicao";
import { BriefingDoPainel } from "./briefing";
import { Referencias } from "@/app/(interno)/painel/gestao-tasks/[id]/referencias";
import { Voltar } from "@/components/shared/voltar";

export const metadata: Metadata = { title: "Campanha" };

export default async function PaginaDaCampanha({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sessao = await exigirAcessoARota("/painel/aprovacoes");
  const { id } = await params;
  // `?peca=` ABRE A PEÇA, e é por ele que o aviso do sino e o "comentário de
  // cliente sem resposta" do Início chegam até o material — os dois caíam na
  // lista de campanhas, e quem clicava procurava de novo a peça que o aviso
  // já tinha nomeado.
  const pecaPedida = (await searchParams).peca;
  const pecaAberta = typeof pecaPedida === "string" ? pecaPedida : null;

  const campanha = await obterCampanha(id);
  if (!campanha) notFound();

  const podeEditar = await souDoAtendimento();

  const entregaveis = await entregaveisDaCampanha(campanha.id);
  const arvore = emArvore(entregaveis);
  const itens = folhas(arvore);
  const conta = progresso(itens);

  // UMA ASSINATURA PARA A TELA INTEIRA, e não uma por item: o bucket é
  // privado, a URL vale uma hora, e quinze itens seriam quinze idas à rede
  // em série para desenhar uma lista.
  const miniaturas = await urlsDosArquivos(itens.map((i) => i.thumbnailUrl));

  const versoes = Object.fromEntries(
    await Promise.all(
      itens.map(
        async (item) => [item.id, await versoesDoEntregavel(item.id)] as const,
      ),
    ),
  );

  // O ESTADO DO AVAL INTERNO DE CADA PEÇA, numa consulta para a árvore
  // inteira. É ele que decide entre "Pedir aval interno" e "Enviar ao
  // cliente", e a pergunta é a MESMA que `validar_nova_rodada` faz no banco —
  // esta existe só para escrever a frase do botão desligado.
  const analise = await analiseDosEntregaveis(
    itens.map((i) => ({ id: i.id, versaoAtual: i.versaoAtual })),
  );

  const historico = await historicoDeAprovacoes(
    "deliverable",
    itens.map((i) => i.id),
  );

  const comentarios = await comentariosDosConteudos(
    "deliverable",
    itens.map((i) => i.id),
  );

  // O PLANO POR TIPO (0122), numa chamada para a campanha inteira.
  const composicao = await composicaoDaCampanha(campanha.id);
  // As demandas abertas fora da campanha que fazem parte dela (0166).
  const [ligadas, paraLigar] = await Promise.all([
    demandasLigadas(campanha.id),
    demandasParaLigar(campanha.clienteId),
  ]);

  // O BRIEFING E AS REFERÊNCIAS (0125), em paralelo: nenhuma depende da
  // outra, e três idas em série custariam três viagens ao banco numa tela
  // que já faz várias.
  const [briefing, paraCopiar, refs] = await Promise.all([
    briefingDaCampanha(campanha.id),
    // SÓ PARA QUEM PODE ESCREVER. Oferecer "partir de outra campanha" a quem
    // não edita seria um seletor que não leva a nada — e custaria uma ida ao
    // banco em toda visita de quem produz.
    podeEditar
      ? briefingsParaCopiar(campanha.clienteId, campanha.id)
      : Promise.resolve([]),
    // AS REFERÊNCIAS SÃO DA DEMANDA, e não de uma tabela nova: a decisão da
    // 0051 — *"o briefing e a pasta de entrega são da DEMANDA"* — e
    // `task_referencias` já tem link, arquivo, quem pôs e quando.
    campanha.taskId
      ? referenciasDaDemanda(campanha.taskId)
      : Promise.resolve({ referencias: [], urls: {} }),
  ]);

  const arquivosDasVersoes = await urlsDosArquivos(
    Object.values(versoes).flatMap((lista) =>
      lista.flatMap((v) => [v.arteUrl, ...v.arquivos]),
    ),
  );

  return (
    <div className="space-y-6">
      <Voltar para="/painel/aprovacoes" rotulo="Campanhas" />

      <PageHeader
        title={campanha.nome}
        actions={
          <div className="flex flex-wrap gap-2">
            {podeEditar ? (
              <EditarCampanha
                campanhaId={campanha.id}
                nome={campanha.nome}
                descricao={campanha.descricao}
                dataInicio={campanha.dataInicio}
                dataFim={campanha.dataFim}
                status={campanha.status}
                tudoAprovado={
                  conta.total > 0 && conta.aprovados === conta.total
                }
              />
            ) : null}
            {campanha.taskId ? (
              <Button variant="outline" asChild>
                <Link href={`/painel/gestao-tasks/${campanha.taskId}`}>
                  <ListChecks aria-hidden className="size-4" />
                  Abrir a demanda
                </Link>
              </Button>
            ) : null}
            {campanha.slug ? (
              <Button variant="outline" asChild>
                <Link
                  href={`/portal/${campanha.slug}/campanhas/${campanha.id}`}
                >
                  <ExternalLink aria-hidden className="size-4" />
                  Ver como o cliente vê
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      <section className="bg-surface-card rounded-card shadow-cartao flex items-start gap-4 border p-4">
        <div className="w-24 shrink-0 sm:w-[150px]">
          <CapaDaCampanha
            campanhaId={campanha.id}
            clienteId={campanha.clienteId}
            nome={campanha.nome}
            capaAssinada={campanha.capaAssinada}
            temCapa={Boolean(campanha.capaUrl)}
            podeTrocar
            proporcao="quadrada"
            className="w-full"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-text-muted text-sm tabular-nums">
            {campanha.cliente}
            <span aria-hidden> · </span>
            {periodoCurto(campanha.dataInicio, campanha.dataFim)}
            <span aria-hidden> · </span>
            <span>{ROTULO_DA_CAMPANHA[campanha.status]}</span>
          </p>

          {conta.total > 0 ? (
            <BarraDeProgresso
              nome="Materiais aprovados"
              valor={conta.aprovados}
              total={conta.total}
              tom={conta.aprovados === conta.total ? "sucesso" : "marca"}
              rotulo={`${conta.aprovados} de ${conta.total} aprovados pelo cliente`}
            />
          ) : (
            <p className="text-text-muted text-sm">
              Esta campanha ainda não tem material.{" "}
              {campanha.taskId ? (
                <Link
                  href={`/painel/gestao-tasks/${campanha.taskId}`}
                  className="text-accent-strong hover:underline"
                >
                  Acrescente uma etapa na demanda
                </Link>
              ) : (
                "Acrescente uma etapa na demanda"
              )}{" "}
              — cada etapa vira uma peça aqui.
            </p>
          )}
        </div>
      </section>

      {/* O BRIEFING VEM ANTES DA COMPOSIÇÃO (0125), e a ordem é a de quem
          abre a tela para produzir: o que esta campanha é, o que ela precisa
          dizer, e só então quantas peças. Depois da árvore ele seria lido por
          último, por quem já escolheu o que fazer. */}
      <BriefingDoPainel
        campanhaId={campanha.id}
        briefing={briefing}
        composicao={composicao}
        paraCopiar={paraCopiar}
        podeEditar={podeEditar}
      />

      {/* A COMPOSIÇÃO FICA ENTRE A IDENTIDADE E A ÁRVORE, e a ordem é a de
          quem abre a tela: o que foi combinado, e só então peça por peça.
          Depois da árvore ela seria o resumo lido por último, que é o
          contrário do que um resumo serve. */}
      <ComposicaoDaCampanhaPainel composicao={composicao} />

      <DemandasLigadas
        campanhaId={campanha.id}
        ligadas={ligadas}
        disponiveis={paraLigar}
        podeEditar={podeEditar}
      />

      <ArvoreDeProducao
        clienteId={campanha.clienteId}
        arvore={arvore}
        miniaturas={Object.fromEntries(
          itens.map((i) => [
            i.id,
            enderecoDaArte(i.thumbnailUrl, miniaturas) ?? "",
          ]),
        )}
        versoes={versoes}
        assinadas={arquivosDasVersoes}
        analise={Object.fromEntries(analise)}
        historico={Object.fromEntries(historico)}
        comentarios={Object.fromEntries(comentarios)}
        nomeDaEmpresa={campanha.cliente}
        agora={new Date().toISOString()}
        pecaAberta={pecaAberta}
        ehGestao={ehGestor(sessao.profile.role)}
      />

      {campanha.taskId ? (
        <section
          aria-labelledby="titulo-das-referencias"
          className="bg-surface-card shadow-cartao rounded-card space-y-3 border p-5"
        >
          <div>
            <h2 id="titulo-das-referencias" className="text-lg font-semibold">
              Referências do briefing
            </h2>
            <p className="text-text-muted text-sm">
              Imagens, PDFs e links que quem produz precisa ter em mãos. Elas
              ficam na demanda da campanha.
            </p>
          </div>

          <Referencias
            taskId={campanha.taskId}
            referencias={refs.referencias}
            urls={refs.urls}
            podeEditar={podeEditar}
          />
        </section>
      ) : null}
    </div>
  );
}
