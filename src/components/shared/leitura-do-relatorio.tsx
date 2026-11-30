import {
  ArrowUpRight,
  Bookmark,
  Clock,
  ExternalLink,
  Eye,
  Hash,
  MessageCircle,
  MousePointerClick,
  Radio,
  Repeat2,
  Send,
  ThumbsUp,
  TrendingUp,
  UserRound,
  type LucideIcon,
} from "lucide-react";

import { BaixarEmPdf } from "@/components/shared/baixar-em-pdf";
import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import {
  LogoDaRede,
  NOME_DA_REDE,
  ehRede,
} from "@/components/shared/logo-da-rede";
import {
  FORMATOS_DE_CONTEUDO,
  iconeDaMetrica,
  type ChaveDeIcone,
  numeroPorExtenso,
  periodoPorExtenso,
  type BlocoDoRelatorio,
} from "@/lib/dominio/relatorios";

const ICONE_DA_METRICA: Record<ChaveDeIcone, LucideIcon> = {
  curtida: ThumbsUp,
  comentario: MessageCircle,
  salvamento: Bookmark,
  seguidor: UserRound,
  compartilhamento: Send,
  visualizacao: Eye,
  repost: Repeat2,
  alcance: Radio,
  clique: MousePointerClick,
  tempo: Clock,
  numero: Hash,
};

/**
 * A LEITURA DO RELATÓRIO — a mesma no portal do cliente e na prévia da equipe.
 *
 * Sem `"use client"` de propósito: ela não tem estado, então serve à página do
 * portal (servidor) e à prévia do editor (cliente) sem duas cópias.
 */
export function LeituraDoRelatorio({
  cliente,
  titulo,
  subtitulo,
  periodoInicio,
  periodoFim,
  blocos,
  imagens,
}: {
  cliente: string;
  titulo: string;
  subtitulo: string | null;
  periodoInicio: string;
  periodoFim: string;
  blocos: BlocoDoRelatorio[];
  imagens: Record<string, string>;
}) {
  return (
    <article className="space-y-6" data-tour="relatorio-leitura" data-relatorio-leitura>
      <header className="bg-card rounded-2xl border p-6 sm:p-10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="text-text-muted text-sm">{cliente}</p>
          <BaixarEmPdf />
        </div>
        <h2 className="mt-1 text-[clamp(26px,4vw,44px)] leading-[1.05] font-bold tracking-[-0.045em] text-balance">
          {titulo}
        </h2>
        {subtitulo ? <p className="mt-2 text-lg">{subtitulo}</p> : null}
        <p className="text-text-muted mt-4 text-sm">
          {periodoPorExtenso(periodoInicio, periodoFim)}
        </p>
      </header>

      {blocos.map((bloco, i) => (
        <section key={i} className="bg-card rounded-2xl border p-6 sm:p-8">
          <Bloco bloco={bloco} imagens={imagens} />
        </section>
      ))}
    </article>
  );
}

function Titulo({ children }: { children: string }) {
  if (!children) return null;
  return (
    <h3 className="mb-5 text-xl font-bold tracking-[-0.03em] text-balance">
      {children}
    </h3>
  );
}

function Bloco({
  bloco,
  imagens,
}: {
  bloco: BlocoDoRelatorio;
  imagens: Record<string, string>;
}) {
  switch (bloco.tipo) {
    case "destaques":
      return (
        <>
          <Titulo>{bloco.titulo}</Titulo>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {bloco.itens
              .filter((i) => i.numero || i.legenda)
              .map((item, i) => (
                <div key={i} className="bg-muted rounded-xl p-5">
                  <p className="text-action text-4xl leading-none font-bold tracking-[-0.04em]">
                    {item.numero}
                  </p>
                  <p className="mt-2 font-medium">{item.legenda}</p>
                  {item.texto ? (
                    <p className="text-text-muted mt-1 text-sm">{item.texto}</p>
                  ) : null}
                </div>
              ))}
          </div>
        </>
      );

    case "crescimento":
      return (
        <>
          {ehRede(bloco.rede) ? (
            <p className="text-text-secondary mb-2 flex items-center gap-1.5 text-sm font-medium">
              <LogoDaRede rede={bloco.rede} className="size-5" />
              {NOME_DA_REDE[bloco.rede]}
            </p>
          ) : null}
          <Titulo>{bloco.titulo}</Titulo>
          {bloco.texto ? (
            <p className="text-text-muted mb-5 text-sm whitespace-pre-line">
              {bloco.texto}
            </p>
          ) : null}
          {/* UM LADRILHO POR MÉTRICA — pedido do usuário, com o relatório que
              a agência já entrega como referência: o número do período em
              destaque, o nome da métrica e, embaixo, quanto mudou contra o
              período anterior. Seguidores mostram quantos chegaram; o resto,
              a variação em %. As barras saíram: o número grande já é o
              gráfico. */}
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {bloco.linhas
              .filter((l) => l.metrica && (l.atual > 0 || l.anterior > 0))
              .map((linha, i) => {
                const mudou = mudancaDaLinha(linha);
                return (
                  <div
                    key={i}
                    className="bg-brand-navy flex flex-col items-center gap-1 rounded-2xl px-3 py-5 text-center text-white"
                  >
                    <dd className="text-brand-blue text-[clamp(28px,4vw,44px)] leading-none font-bold tracking-[-0.04em]">
                      {numeroCompacto(linha.atual)}
                    </dd>
                    <dt className="text-sm font-medium">{linha.metrica}</dt>
                    {mudou ? (
                      <>
                        <span
                          className={
                            mudou.tom === "subiu"
                              ? "bg-success-soft text-success mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold"
                              : mudou.tom === "caiu"
                                ? "bg-warning-soft text-warning mt-1 rounded-full px-2 py-0.5 text-xs font-bold"
                                : "bg-muted text-text-secondary mt-1 rounded-full px-2 py-0.5 text-xs font-bold"
                          }
                        >
                          {mudou.tom === "subiu" ? (
                            <TrendingUp className="size-3.5" aria-hidden />
                          ) : null}
                          {mudou.valor}
                        </span>
                        <span className="text-xs opacity-70">{mudou.legenda}</span>
                      </>
                    ) : null}
                  </div>
                );
              })}
          </dl>
        </>
      );

    case "posts":
      return (
        <>
          <Titulo>{bloco.titulo}</Titulo>
          {bloco.rede || bloco.texto ? (
            <p className="text-text-muted mb-5 text-sm whitespace-pre-line">
              {[bloco.rede, bloco.texto].filter(Boolean).join(" · ")}
            </p>
          ) : null}
          <div className="space-y-6">
            {bloco.itens
              .filter((p) => p.nome || p.imagem)
              .map((post, i) => (
                <div
                  key={i}
                  className="grid gap-5 sm:grid-cols-[200px_minmax(0,1fr)]"
                >
                  <div className="bg-muted relative aspect-[4/5] overflow-hidden rounded-xl">
                    {post.imagem && imagens[post.imagem] ? (
                      <ImagemAssinada
                        src={imagens[post.imagem]}
                        alt={post.nome}
                        className="object-cover"
                      />
                    ) : null}
                  </div>
                  <div>
                    {/* A REDE DO CONTEÚDO, com o logo — pedido do usuário. */}
                    {ehRede(post.rede) ? (
                      <p className="text-text-secondary mb-1 flex items-center gap-1.5 text-sm font-medium">
                        <LogoDaRede rede={post.rede} className="size-4" />
                        {NOME_DA_REDE[post.rede]}
                      </p>
                    ) : null}
                    <p className="text-lg font-bold">{post.nome}</p>
                    {post.publicadoEm ? (
                      <p className="text-text-muted text-sm">
                        Publicado em {post.publicadoEm}
                      </p>
                    ) : null}
                    {/* OS NÚMEROS DO CONTEÚDO, um ladrilho por métrica, com o
                        ícone dela. Os dois tons se alternam, como no relatório
                        que a agência já entrega. */}
                    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {post.metricas
                        .filter((m) => m.rotulo && m.valor)
                        .map((m, j) => {
                          const Icone = ICONE_DA_METRICA[iconeDaMetrica(m.rotulo)];
                          const escuro = (j + Math.floor(j / 4)) % 2 === 0;
                          return (
                            <div
                              key={j}
                              className={
                                escuro
                                  ? "bg-foreground text-background flex flex-col items-center gap-1 rounded-2xl p-3 text-center"
                                  : "bg-action-soft text-action flex flex-col items-center gap-1 rounded-2xl p-3 text-center"
                              }
                            >
                              <Icone aria-hidden className="size-6" />
                              <dd className="text-xl leading-none font-bold tracking-[-0.03em]">
                                {m.valor}
                              </dd>
                              <dt className="text-xs">{m.rotulo}</dt>
                            </div>
                          );
                        })}
                    </dl>

                    {post.melhorFormato ? (
                      <div className="bg-foreground text-background mt-4 rounded-2xl p-4">
                        <p className="text-center text-sm font-bold">
                          Qual o melhor formato analisado?
                        </p>
                        <ul className="mt-3 grid gap-2 sm:grid-cols-4">
                          {FORMATOS_DE_CONTEUDO.map((formato) => (
                            <li
                              key={formato}
                              className={
                                formato === post.melhorFormato
                                  ? "bg-action-soft text-action rounded-full px-3 py-1.5 text-center text-sm font-bold"
                                  : "bg-muted text-text-muted rounded-full px-3 py-1.5 text-center text-sm"
                              }
                            >
                              {formato}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {post.grafico && imagens[post.grafico] ? (
                      <figure className="bg-action-soft mt-4 rounded-2xl p-4">
                        <figcaption className="text-action mb-3 text-sm font-bold">
                          {post.graficoTitulo || "Visualizações ao longo do tempo"}
                        </figcaption>
                        <div className="bg-card flex justify-center rounded-xl p-2">
                          <ImagemAssinada
                            emFluxo
                            src={imagens[post.grafico]}
                            alt={post.graficoTitulo || "Gráfico do conteúdo"}
                            className="max-h-72 max-w-full rounded-md"
                          />
                        </div>
                      </figure>
                    ) : null}
                    {post.legenda ? (
                      <p className="mt-4 text-sm whitespace-pre-line">
                        {post.legenda}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
          </div>
        </>
      );

    case "texto":
      return (
        <>
          <Titulo>{bloco.titulo}</Titulo>
          <p className="max-w-[70ch] whitespace-pre-line">{bloco.texto}</p>
        </>
      );

    case "referencias":
      return (
        <>
          <Titulo>{bloco.titulo}</Titulo>
          <div className="grid gap-4 sm:grid-cols-2">
            {bloco.itens
              .filter((r) => r.titulo || r.texto || r.imagem)
              .map((ref, i) => (
                <div key={i} className="bg-muted overflow-hidden rounded-xl">
                  {ref.imagem && imagens[ref.imagem] ? (
                    <div className="relative aspect-video w-full">
                      <ImagemAssinada
                        src={imagens[ref.imagem]}
                        alt={ref.titulo}
                        className="object-cover"
                      />
                    </div>
                  ) : null}
                  <div className="p-4">
                    <p className="font-bold">{ref.titulo}</p>
                    {ref.texto ? (
                      <p className="text-text-muted mt-1 text-sm whitespace-pre-line">
                        {ref.texto}
                      </p>
                    ) : null}
                    {/^https?:\/\//i.test(ref.link) ? (
                      <a
                        href={ref.link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-action mt-2 inline-flex items-center gap-1 text-sm font-medium"
                      >
                        Abrir a referência
                        <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    ) : null}
                  </div>
                </div>
              ))}
          </div>
        </>
      );
  }
}

const COMPACTO = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});
/** "22 mil", "15,1 mil", "876" — o número do ladrilho. */
const numeroCompacto = (n: number): string => COMPACTO.format(n);

const PERCENTUAL = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

/** O que mudou contra o período anterior, já em palavras. */
function mudancaDaLinha(linha: {
  metrica: string;
  anterior: number;
  atual: number;
}): { valor: string; legenda: string; tom: "subiu" | "caiu" | "igual" } | null {
  // Sem período anterior não há com o que comparar.
  if (linha.anterior <= 0) return null;
  const diferenca = linha.atual - linha.anterior;
  const tom = diferenca > 0 ? "subiu" : diferenca < 0 ? "caiu" : "igual";
  const sinal = diferenca > 0 ? "+" : diferenca < 0 ? "−" : "";

  // SEGUIDORES MOSTRAM QUANTOS CHEGARAM: 3 em 22 mil é "+0%", que não diz nada.
  if (/seguidor/i.test(linha.metrica)) {
    return {
      valor: `${sinal}${numeroPorExtenso(Math.abs(diferenca))}`,
      legenda: diferenca >= 0 ? "novos seguidores" : "seguidores a menos",
      tom,
    };
  }
  const percentual = Math.abs((diferenca / linha.anterior) * 100);
  return {
    valor: `${sinal}${PERCENTUAL.format(percentual)}%`,
    legenda: "vs. período anterior",
    tom,
  };
}

/** O cartão de um relatório numa lista — do painel e do portal. */
export function SetaDoCartao() {
  return <ArrowUpRight className="text-text-muted size-4 shrink-0" aria-hidden />;
}
