import Link from "next/link";
import { hojeNaAgencia, horaNaAgencia } from "@/lib/dominio/datas";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowLeft, Download } from "lucide-react";

import { AndamentoDoMaterial } from "@/components/portal/andamento-do-material";
import { DecisoesDoConteudo } from "@/components/portal/decisoes-do-conteudo";
import { HistoricoDeVersoes } from "@/components/portal/historico-de-versoes";
import { NavegacaoEntrePecas } from "@/components/portal/navegacao-entre-pecas";
import { TextoDoConteudo } from "@/components/portal/texto-do-conteudo";
import { ThreadDeComentarios } from "@/components/portal/thread-de-comentarios";
import { CardSelecionado } from "@/components/portal/card-selecionado";
import {
  DecisaoPorArquivo,
  type ArquivoNaDecisao,
} from "@/components/portal/decisao-por-arquivo";
import { VideoComMarcas } from "@/components/portal/video-com-marcas";
import { VisualizadorDeArte } from "@/components/portal/visualizador-de-arte";
import { QuadroDeVideo } from "@/components/shared/quadro-de-video";
import { StatusBadge } from "@/components/shared/status-badge";
import type {
  ComentarioDoConteudo,
  VersaoDoConteudo,
} from "@/lib/dados/conteudo";
import type { Conteudo } from "@/lib/aprovacoes/conteudo";
import type { ContentStatus } from "@/lib/supabase/database.types";

export type ModeloDoConteudo = {
  conteudo: Conteudo;
  titulo: string;
  /** A linha embaixo do título: data e hora, ou a linhagem na campanha. */
  linhaDeContexto: string | null;
  status: ContentStatus;
  /** Um selo antes do status — a rede social, no caso do post. */
  selo?: React.ReactNode;
  propriedades: { rotulo: string; valor: string }[];
  texto: { titulo: string; rotulo: string; corpo: string | null };
  textoAoLado?: boolean;
  aviso?: string | null;
  confirmacao?: React.ReactNode;
  /** A peça, em ordem. Um entregável tem uma; um carrossel tem as que o
   *  cliente vai percorrer antes de decidir — e decidir sobre a primeira,
   *  quando há cinco, é decidir sobre um quinto do material. */
  artes: string[];
  video?: {
    src: string | null;
    poster: string | null;
    link: string | null;
  } | null;
  versaoAtual: number;
  rodadaPendenteId: string | null;
  /**
   * OS ARQUIVOS DA ENTREGA, quando o cliente decide UM A UM (0186). Com mais
   * de um, a decisão por arquivo toma o lugar dos três botões.
   */
  arquivosParaDecidir?: ArquivoNaDecisao[];
  decididoPor: string | null;
  decididoEm: string | null;
  recebidoEm: string | null;
  producaoEm?: string | null;
  revisaoEm?: string | null;
  decisaoPedidaEm: string | null;
  download: { href: string; nome: string } | null;
  voltar: { href: string; rotulo: string };
  vizinhos: {
    anterior: string | null;
    proximo: string | null;
    /** Qual peça desta sequência é esta — o "3" de "3 de 8" (item 11). */
    posicao: number | null;
    total: number;
  };
  /** O rótulo acessível da navegação entre irmãos. */
  rotuloDosVizinhos: string;
};

export function DetalheDoConteudo({
  modelo,
  versoes,
  comentarios,
  artes,
  agora,
  nomeDaEmpresa,
  comoEquipe,
}: {
  modelo: ModeloDoConteudo;
  versoes: VersaoDoConteudo[];
  comentarios: ComentarioDoConteudo[];
  /** Endereços já assinados, por caminho. */
  artes: Record<string, string>;
  agora: string;
  nomeDaEmpresa: string;
  comoEquipe: boolean;
}) {
  const temPreview =
    Boolean(modelo.video) || modelo.artes.length > 0 || !modelo.aviso;

  const marcadoresDosCards =
    modelo.artes.length > 1
      ? modelo.artes.map(
          (_, i) => comentarios.filter((c) => c.cardIndice === i).length,
        )
      : undefined;

  const composicao =
    modelo.artes.length > 1
      ? { quadros: modelo.artes.length, versaoAtual: modelo.versaoAtual }
      : undefined;

  const textoNaColunaEstreita = modelo.textoAoLado === true && temPreview;
  // SEM ARTE, A PAUTA OCUPA O QUADRO DA ARTE (pedido do usuário): quando a
  // arte chega, ela toma o lugar e a pauta some.
  const pautaNoQuadro =
    !modelo.video && modelo.artes.length === 0 && modelo.texto.titulo === "Pauta";

  const decisoes =
    modelo.rodadaPendenteId && (modelo.arquivosParaDecidir?.length ?? 0) > 1 ? (
      <DecisaoPorArquivo
        // A chave refaz as escolhas quando a rodada muda.
        key={modelo.rodadaPendenteId}
        rodadaId={modelo.rodadaPendenteId}
        arquivos={modelo.arquivosParaDecidir!}
        somenteLeitura={comoEquipe}
      />
    ) : (
      <DecisoesDoConteudo
        rodadaPendenteId={modelo.rodadaPendenteId}
        somenteLeitura={comoEquipe}
        // A escolha texto/arte vale para o post (0173) e para a peça de
        // campanha (0175): nos dois o banco devolve o ajuste a quem refaz.
        comEscolha
        conteudo={modelo.conteudo}
      />
    );

  return (
    <CardSelecionado>
      <div className="space-y-8">
        {/* ------------------------------------------------------- cabeçalho -- */}
        <div className="space-y-4">
          <Link
            href={modelo.voltar.href}
            className="text-text-muted hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors"
          >
            <ArrowLeft aria-hidden className="size-4" />
            {modelo.voltar.rotulo}
          </Link>

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-2">
              <h1 className="text-[clamp(24px,3.4vw,34px)] leading-[1.1] font-bold tracking-[-0.045em] text-balance">
                {modelo.titulo}
              </h1>
              {modelo.linhaDeContexto ? (
                <p className="text-text-muted text-sm">
                  {modelo.linhaDeContexto}
                </p>
              ) : null}
            </div>

            <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
              <div className="flex flex-wrap items-center gap-2">
                {modelo.selo}
                <StatusBadge status={modelo.status} noPortal />
                {modelo.confirmacao}
              </div>
              <NavegacaoEntrePecas
                anterior={modelo.vizinhos.anterior}
                proximo={modelo.vizinhos.proximo}
                posicao={modelo.vizinhos.posicao}
                total={modelo.vizinhos.total}
                rotulo={modelo.rotuloDosVizinhos}
              />
            </div>
          </div>
        </div>

        {/* O AVISO VEM ANTES DO MATERIAL, e não entre ele e os botões: é a
          frase que diz o que está sendo decidido, e ela só serve se for lida
          ANTES. `--warning` e nunca `--danger` — não há erro nenhum aqui, há
          um passo do caminho. */}
        {modelo.aviso ? (
          <p className="bg-warning-soft text-warning rounded-lg px-3.5 py-2.5 text-sm font-semibold">
            {modelo.aviso}
          </p>
        ) : null}

        {/* O ANDAMENTO FICA À ESQUERDA E A PRÉVIA À DIREITA, a partir de `lg` —
            é a referência que o usuário mandou. No celular a ordem do DOM
            manda, e ali a peça vem primeiro: é ela que a pessoa veio ver. */}
        <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4 lg:order-2">
            {temPreview ? (
              <section
                aria-labelledby="previa-do-material"
                className="bg-surface-card rounded-card shadow-cartao space-y-3.5 border p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2
                    id="previa-do-material"
                    className="text-text-secondary text-[11px] font-semibold tracking-wide uppercase"
                  >
                    Prévia
                  </h2>
                  <p className="text-text-muted text-xs tabular-nums">
                    {versoes.length >= modelo.versaoAtual
                      ? `versão ${modelo.versaoAtual} de ${versoes.length}`
                      : versoes.length > 0
                        ? `versão ${modelo.versaoAtual}`
                        : null}
                    {modelo.decisaoPedidaEm
                      ? `${versoes.length > 0 ? " · " : ""}enviada em ${hojeNaAgencia(
                          parseISO(modelo.decisaoPedidaEm),
                        )
                          .slice(5)
                          .split("-")
                          .reverse()
                          .join(
                            "/",
                          )} às ${horaNaAgencia(parseISO(modelo.decisaoPedidaEm))}`
                      : null}
                  </p>
                </div>

                {modelo.video?.src ? (
                  /* O vídeo que mora no Hub aceita o ponto do comentário,
                     com o instante (0176). */
                  <VideoComMarcas
                    src={modelo.video.src}
                    poster={modelo.video.poster}
                    titulo={modelo.titulo}
                  />
                ) : modelo.video ? (
                  <QuadroDeVideo
                    src={modelo.video.src}
                    poster={modelo.video.poster}
                    link={modelo.video.link}
                    titulo={modelo.titulo}
                  />
                ) : (
                  <VisualizadorDeArte
                    vazio={
                      pautaNoQuadro ? <Texto texto={modelo.texto} /> : undefined
                    }
                    marcadores={marcadoresDosCards}
                    imagens={modelo.artes}
                    alt={`Arte de ${modelo.titulo}`}
                  />
                )}

                {modelo.rodadaPendenteId ? (
                  <div className="-mx-4 -mb-4 flex flex-wrap items-center justify-end gap-2 border-t px-4 pt-3.5 pb-4">
                    {decisoes}
                  </div>
                ) : null}
              </section>
            ) : (
              /* SEM PREVIEW, O TEXTO É A PEÇA. É o portão do meio da corrente
               (0076): numa conta que aprova a pauta, o que chegou ao cliente é
               um parágrafo, e ele ocupa a coluna da decisão porque ele É o que
               está sendo decidido. */
              <Texto texto={modelo.texto} />
            )}

            {/* AQUI ELAS CONTINUAM FORA, e a assimetria é a decisão acima: sem
              preview a peça é o `Texto`, que é compartilhado. */}
            {temPreview ? null : decisoes}

            {modelo.download ? (
              <a
                href={modelo.download.href}
                download={modelo.download.nome}
                className="hover:bg-accent border-input bg-card inline-flex min-h-9 items-center gap-2 rounded-md border px-3.5 text-sm font-medium transition-colors"
              >
                <Download aria-hidden className="size-4" />
                Baixar arquivo
              </a>
            ) : null}
          </div>

          <div className="space-y-4 lg:order-1">
            <AndamentoDoMaterial
              status={modelo.status}
              recebidoEm={modelo.recebidoEm}
              producaoEm={modelo.producaoEm}
              revisaoEm={modelo.revisaoEm}
              decisaoPedidaEm={modelo.decisaoPedidaEm}
              decididoEm={modelo.decididoEm}
              decididoPor={modelo.decididoPor}
              propriedades={modelo.propriedades}
              agora={agora}
            />

            {textoNaColunaEstreita && !pautaNoQuadro ? <Texto texto={modelo.texto} /> : null}
          </div>
        </div>

        {/* A DESCRIÇÃO DO ENTREGÁVEL FICA EM LARGURA INTEIRA, e não na coluna de
          340px: ela é uma instrução de produção — a medida da lâmina, o papel,
          o que vai no verso —, e não uma legenda que se lê em paralelo com a
          arte. Espremê-la numa coluna estreita a quebra a cada três palavras. */}
        {!textoNaColunaEstreita && temPreview && !pautaNoQuadro ? (
          <Texto texto={modelo.texto} />
        ) : null}

        <HistoricoDeVersoes
          versoes={versoes}
          artes={artes}
          versaoAtual={modelo.versaoAtual}
          rotuloDoTexto={modelo.texto.titulo}
        />

        <ThreadDeComentarios
          conteudo={modelo.conteudo}
          comentarios={comentarios}
          agora={agora}
          nomeDaEmpresa={nomeDaEmpresa}
          somenteLeitura={comoEquipe}
          composicao={composicao}
        />
      </div>
    </CardSelecionado>
  );
}

function Texto({ texto }: { texto: ModeloDoConteudo["texto"] }) {
  return (
    <section className="bg-surface-card rounded-card shadow-cartao min-w-0 space-y-3 border p-4">
      <h2 className="text-text-secondary text-[11px] font-semibold tracking-wide uppercase">
        {texto.titulo}
      </h2>
      <TextoDoConteudo texto={texto.corpo} rotulo={texto.rotulo} />
    </section>
  );
}

export function dataLonga(iso: string | null): string {
  if (!iso) return "—";
  return format(parseISO(iso), "d 'de' MMMM 'de' yyyy", { locale: ptBR });
}
