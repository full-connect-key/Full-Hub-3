"use client";

import { BolaDePostado } from "@/components/shared/bola-de-postado";
import type { EtapaDoPostExtra } from "@/lib/dados/social-media";
import { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarCheck, CalendarDays, ChartColumn, List, ListChecks } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import {
  ROTULO_DA_MAO,
  ROTULO_DA_PLATAFORMA,
  deslocarMes,
  gradeDoMes,
  maoDoPost,
  rotuloDaData,
} from "@/lib/dominio/posts";
import { GrupoDobravel } from "@/components/shared/grupo-dobravel";
import { cn } from "@/lib/utils";
import type {
  DemandaDoMes,
  PortaoDoMes,
  PostDaAgencia,
  ReferenciaDoPost,
  VersaoDoPost,
} from "@/lib/dados/social-media";
import {
  tomDaCampanha,
  tomDoBullet,
  type CaixinhaDoPost,
  type EtapaDoMes,
} from "@/lib/dominio/posts";

import { EditorDoPost, type QuemLe } from "./editor-do-post";
import { enderecoEDeVideo } from "@/lib/dominio/arquivos";
import { MaisUmPost } from "./mais-um-post";
import type { ComentarioDoConteudo } from "@/lib/dados/conteudo";
import type { RodadaDoHistorico } from "@/lib/aprovacoes/conteudo";
import type { FluxoDeSocial } from "@/lib/dominio/social-flows";

import { IconeDaRede } from "@/components/shared/icone-da-rede";
import { AcoesDoMes } from "./acoes-do-mes";
import { LoteDoMes } from "./lote-do-mes";
import { remarcarPost } from "./acoes";
import {
  DiaQueRecebePost,
  PostArrastavel,
} from "@/components/shared/arrastar-post";
import { NovoPost } from "./novo-post";
import { Voltar } from "@/components/shared/voltar";

const TODOS = "__todos__";

const TOM_DA_MAO: Record<string, string> = {
  briefing: "bg-neutral",
  producao: "bg-blue-strong",
  revisao: "bg-blue-strong",
  com_cliente: "bg-warning",
  encerrado: "bg-success",
};

/** O que a legenda mostra: as cores, com as duas do azul juntas. */
const LEGENDA: { tom: string; rotulo: string }[] = [
  { tom: "bg-neutral", rotulo: "Sem responsável" },
  { tom: "bg-blue-strong", rotulo: "Em produção ou pronto para enviar" },
  { tom: "bg-warning", rotulo: "Com o cliente" },
  { tom: "bg-success", rotulo: "Encerrado" },
];

// UM QUADRADINHO POR REDE (0082), e não um só com as duas siglas dentro: o
// selo tem 20px, e "IGFB" em 9px vira um borrão. Dois selos de 20px lado a
// lado continuam cabendo na linha da lista.
function Selo({ post }: { post: PostDaAgencia }) {
  return (
    <>
      {post.plataformas.map((p) => (
        <span
          key={p}
          aria-hidden
          className="bg-muted text-text-secondary inline-grid size-5 shrink-0 place-items-center rounded text-[9px] font-bold"
          title={ROTULO_DA_PLATAFORMA[p]}
        >
          <IconeDaRede plataforma={p} className="size-3" />
        </span>
      ))}
    </>
  );
}

function SeloProgramado({ horario }: { horario: string | null }) {
  return (
    <span
      className="bg-success-soft text-success inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
      title={
        horario
          ? `Programado para as ${horario}`
          : "Programado — a etapa Programar está concluída"
      }
    >
      <CalendarCheck aria-hidden className="size-3" />
      Programado
    </span>
  );
}

export function SocialMedia({
  posts,
  semData,
  aberto,
  versoes,
  etapas,
  caixinhas,
  portaoDoMes,
  portaoDaDemanda = null,
  etapasExtra = [],
  campanhasDaConta = [],
  aprovacoesDoCliente,
  referencias,
  comentarios,
  historico,
  agora,
  clientes,
  equipe,
  fluxos,
  driveLigado = false,
  quemLe,
  mes,
  demanda,
  relatorioDoMes = null,
  vertentesDoMes = [],
}: {
  /** As vertentes com social neste mês da conta (0200): o seletor do mês. */
  vertentesDoMes?: { id: string; nome: string }[];
  posts: PostDaAgencia[];
  /** Os que ninguém datou ainda. Só o calendário os recebe aqui; na lista eles já vêm no topo de `posts` — ver page.tsx. */
  semData: PostDaAgencia[];
  aberto: PostDaAgencia | null;
  versoes: VersaoDoPost[];
  /** As etapas do MÊS do post aberto. Vazio quando nenhum está aberto. */
  etapas: EtapaDoMes[];
  /** As caixinhas do post aberto. */
  caixinhas: CaixinhaDoPost[];
  /** O portão da vez do mês do post aberto. Nulo no post avulso. */
  portaoDoMes: PortaoDoMes | null;
  /** O portão do mês escolhido, para enviar tudo sem abrir um post. */
  portaoDaDemanda?: PortaoDoMes | null;
  /** As etapas do post extra (0212). */
  etapasExtra?: EtapaDoPostExtra[];
  /** As campanhas abertas da conta do post, para escolher com um clique. */
  campanhasDaConta?: string[];
  /** Rodadas de cliente já aprovadas do post aberto — o `k` do portão. */
  aprovacoesDoCliente: number;
  referencias: ReferenciaDoPost[];
  /** A conversa da peça aberta — a da peça e a de cada card (0126). */
  comentarios: ComentarioDoConteudo[];
  historico: RodadaDoHistorico[];
  /** O instante do servidor, para o tempo relativo não divergir na hidratação. */
  agora: string;
  clientes: { id: string; nome_empresa: string }[];
  equipe: { id: string; nome: string }[];
  /** A integração com o Drive está ligada? Decide o botão "Criar no Drive". */
  /** Os fluxos de social ATIVOS, com a corrente de cada um (0087). */
  fluxos: FluxoDeSocial[];
  driveLigado?: boolean;
  quemLe: QuemLe;
  mes: string;
  demanda: DemandaDoMes | null;
  /**
   * O relatório em blocos cujo período cruza este mês — liga sozinho, pedido
   * do usuário. Nulo quando a conta ainda não tem relatório do mês.
   */
  relatorioDoMes?: { id: string; titulo: string; publicado: boolean } | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  const visao =
    parametros.get("visao") === "calendario" ? "calendario" : "lista";
  const cliente = parametros.get("cliente") ?? TODOS;
  const foco = parametros.get("foco") ?? "todos";

  function comParametro(mudancas: Record<string, string | null>) {
    const destino = new URLSearchParams(parametros.toString());
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor === null) destino.delete(chave);
      else destino.set(chave, valor);
    }
    return `${pathname}?${destino.toString()}`;
  }

  function abrir(id: string) {
    router.push(comParametro({ post: id }), { scroll: false });
  }

  const grupos = useMemo(() => {
    const porConta = new Map<
      string,
      { id: string; titulo: string; itens: PostDaAgencia[]; meus: number }
    >();

    for (const p of posts) {
      let conta = porConta.get(p.clienteId);
      if (!conta) {
        conta = { id: p.clienteId, titulo: p.cliente, itens: [], meus: 0 };
        porConta.set(p.clienteId, conta);
      }
      conta.itens.push(p);
      if (p.responsavelId === quemLe.id) conta.meus += 1;
    }

    return [...porConta.values()].sort((a, b) => {
      if (a.meus > 0 !== b.meus > 0) return a.meus > 0 ? -1 : 1;
      return a.titulo.localeCompare(b.titulo, "pt-BR");
    });
  }, [posts, quemLe.id]);

  const porDia = useMemo(() => {
    // O SEM DATA FICA DE FORA DO CALENDÁRIO, e não numa célula qualquer: não
    // existe dia onde ele caiba. Ele aparece na faixa abaixo da grade, que é
    // onde alguém vai buscá-lo justamente para escolher o dia.
    const mapa = new Map<string, PostDaAgencia[]>();
    for (const p of posts) {
      if (!p.dataPublicacao) continue;
      const atual = mapa.get(p.dataPublicacao) ?? [];
      atual.push(p);
      mapa.set(p.dataPublicacao, atual);
    }
    return mapa;
  }, [posts]);

  const editor = aberto ? (
    <EditorDoPost
      campanhasSugeridas={[
        ...new Set([
          ...campanhasDaConta,
          ...posts.map((p) => p.campanha).filter((c): c is string => !!c),
        ]),
      ].sort()}
      // `key` E NAO `useEffect`: trocar de post remonta o editor, e os campos
      // nascem com o valor do post novo. Ressincronizar por efeito dispara
      // renderizacao em cascata e sobrescreve o que a pessoa digitou.
      key={aberto.id}
      post={aberto}
      versoes={versoes}
      etapas={etapas}
      caixinhas={caixinhas}
      portaoDoMes={portaoDoMes}
      etapasExtra={etapasExtra}
      aprovacoesDoCliente={aprovacoesDoCliente}
      referencias={referencias}
      comentarios={comentarios}
      historico={historico}
      agora={agora}
      equipe={equipe}
      quemLe={quemLe}
      compacto={visao === "calendario"}
      aoFechar={() =>
        router.push(comParametro({ post: null }), { scroll: false })
      }
    />
  ) : null;

  const nomeDaConta =
    clientes.find((c) => c.id === cliente)?.nome_empresa ?? null;

  return (
    <div className="space-y-4">
      <nav
        aria-label="Onde estou"
        className="text-text-muted flex flex-wrap items-center gap-1.5 text-sm"
      >
        <Voltar
          para={comParametro({
            mes: null,
            cliente: null,
            post: null,
            foco: null,
          })}
          rotulo="Social"
          className="text-accent-strong -ms-1 font-semibold"
        />
        {nomeDaConta ? (
          <>
            <span aria-hidden>›</span>
            <Link
              href={comParametro({ mes: null, post: null, foco: null })}
              className="hover:text-text-primary"
              scroll={false}
            >
              {nomeDaConta}
            </Link>
          </>
        ) : null}
        <span aria-hidden>›</span>
        <span className="text-text-primary font-semibold">
          {comInicialMaiuscula(
            format(parseISO(`${mes}-01`), "MMMM 'de' yyyy", { locale: ptBR }),
          )}
        </span>
      </nav>

      {relatorioDoMes ? (
        <Link
          href={`/painel/relatorios/${relatorioDoMes.id}`}
          className="bg-surface-card hover:border-accent-strong inline-flex w-fit items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors"
        >
          <ChartColumn aria-hidden className="text-accent-strong size-4" />
          Relatório do mês: {relatorioDoMes.titulo}
          {relatorioDoMes.publicado ? null : (
            <span className="text-text-muted">(rascunho)</span>
          )}
        </Link>
      ) : null}

      {vertentesDoMes.length > 0 ? (
        <nav
          aria-label="Vertente"
          className="flex flex-wrap items-center gap-1.5"
        >
          {/* SEM "TODAS": cada vertente é uma rede social diferente, e a lista
              e o calendário não misturam as duas (pedido do usuário). */}
          {vertentesDoMes.map((v) => {
            const atual =
              (parametros.get("vertente") ?? vertentesDoMes[0].id) === v.id;
            return (
              <Link
                key={v.id}
                href={comParametro({ vertente: v.id, post: null })}
                aria-current={atual ? "page" : undefined}
                className={cn(
                  "bg-card rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  atual
                    ? "bg-action text-action-foreground border-transparent"
                    : "text-text-secondary hover:bg-muted",
                  "inline-flex items-center gap-1.5",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-2 rounded-full",
                    atual
                      ? "bg-action-foreground"
                      : tomDoBullet(
                          v.nome,
                          vertentesDoMes.map((x) => x.nome),
                        ),
                  )}
                />
                {v.nome}
              </Link>
            );
          })}
        </nav>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Visão">
          <ul className="bg-muted inline-flex gap-1 rounded-xl p-1">
            {(
              [
                ["lista", "Lista", List],
                ["calendario", "Calendário", CalendarDays],
              ] as const
            ).map(([chave, rotulo, Icone]) => (
              <li key={chave}>
                <Link
                  href={comParametro({ visao: chave })}
                  aria-current={visao === chave ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm transition-colors",
                    visao === chave
                      ? "bg-surface-card text-text-primary font-medium shadow-sm"
                      : "text-text-secondary hover:text-text-primary",
                  )}
                >
                  <Icone aria-hidden className="size-4" />
                  {rotulo}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {visao === "calendario" ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" asChild>
              <Link
                href={comParametro({ mes: deslocarMes(mes, -1) })}
                aria-label="Mês anterior"
              >
                ‹
              </Link>
            </Button>
            <span className="min-w-36 text-center text-sm font-semibold">
              {format(parseISO(`${mes}-01`), "MMMM 'de' yyyy", {
                locale: ptBR,
              })}
            </span>
            <Button variant="ghost" size="sm" asChild>
              <Link
                href={comParametro({ mes: deslocarMes(mes, 1) })}
                aria-label="Próximo mês"
              >
                ›
              </Link>
            </Button>
          </div>
        ) : null}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select
            value={cliente}
            onValueChange={(v) =>
              router.push(comParametro({ cliente: v === TODOS ? null : v }), {
                scroll: false,
              })
            }
          >
            <SelectTrigger className="w-44" aria-label="Cliente">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos os clientes</SelectItem>
              {clientes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome_empresa}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={foco}
            onValueChange={(v) =>
              router.push(comParametro({ foco: v === "todos" ? null : v }), {
                scroll: false,
              })
            }
          >
            <SelectTrigger className="w-40" aria-label="Foco">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todo mundo</SelectItem>
              <SelectItem value="meus">Meus posts</SelectItem>
              <SelectItem value="sem_dono">Sem responsável</SelectItem>
              <SelectItem value="ocultos">Ocultos</SelectItem>
            </SelectContent>
          </Select>

          {/* "ABRIR O MÊS" SAIU DAQUI e ficou no índice, que é a porta do
              módulo desde que a aba Posts saiu. O que fica é o post AVULSO —
              o story que o cliente pediu hoje —, e ele fica aqui porque é
              aqui que alguém está quando pensa nele. */}
          {/* A TASK DO MÊS, a um clique (pedido do usuário): as etapas, os
              prazos e a equipe do social moram nela. */}
          {demanda ? (
            <Button variant="outline" asChild>
              <Link href={`/painel/gestao-tasks/${demanda.taskId}`}>
                <ListChecks aria-hidden className="size-4" />
                Ver a task
              </Link>
            </Button>
          ) : null}
          {demanda && quemLe.abreSocial ? (
            <MaisUmPost taskId={demanda.taskId} />
          ) : null}
          {quemLe.ehGestor || quemLe.abreSocial ? (
            // DENTRO DE UM MÊS ABERTO o botão diz "Post extra": ao lado de
            // "Adicionar post ao mês", "Novo post" parecia a mesma coisa.
            <NovoPost
              clientes={clientes}
              equipe={equipe}
              rotulo={demanda ? "Post extra" : undefined}
            />
          ) : null}
        </div>
      </div>

      {posts.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Nenhum post por aqui"
          description={
            quemLe.ehGestor
              ? "Abra um post, escolha a mídia e libere para quem vai produzir."
              : "Quando a gestão liberar um post para você, ele aparece aqui — e o sino avisa."
          }
        />
      ) : visao === "lista" ? (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
          <div className="space-y-4">
            {grupos.map((grupo) => (
              <GrupoDobravel
                key={grupo.id}
                chave={grupo.id}
                titulo={grupo.titulo}
                contagem={grupo.itens.length}
                parametro="contasFechadas"
                extra={
                  grupo.meus > 0 ? (
                    <span className="text-accent-strong font-normal tabular-nums">
                      {/* O PONTO SEPARA OS DOIS NÚMEROS. Sem ele a linha sai
                          "Óptica Visão 2 1 sua", e dois algarismos colados se
                          leem como um — foi a imagem do protótipo que mostrou. */}
                      <span aria-hidden className="text-text-muted">
                        ·{" "}
                      </span>
                      {grupo.meus === 1 ? "1 sua" : `${grupo.meus} suas`}
                    </span>
                  ) : null
                }
              >
                {/* CADA POST É UM CARTÃO SOLTO, e não uma faixa dentro de uma
                    caixa com fios. É o argumento da lista de Minhas Tasks: num
                    contêiner único o que se lê primeiro é a CAIXA, e aqui cada
                    linha é um trabalho separado, com dono e data próprios. */}
                <ul className="space-y-1.5">
                  {grupo.itens.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => abrir(p.id)}
                        aria-current={aberto?.id === p.id ? "true" : undefined}
                        className={cn(
                          "bg-surface-card rounded-card shadow-cartao flex w-full items-center gap-2.5 border p-2.5 text-left transition-colors",
                          aberto?.id === p.id
                            ? "border-accent-strong bg-blue-soft"
                            : "hover:bg-muted",
                        )}
                      >
                        <span className="bg-muted size-10 shrink-0 overflow-hidden rounded-md">
                          {/* A CAPA É O PRIMEIRO SLIDE, seja imagem ou vídeo: num
                              carrossel que começa por vídeo, o quadro inicial
                              dele (era desenhado como imagem, e saía quebrado). */}
                          {p.thumbnailUrl && enderecoEDeVideo(p.thumbnailUrl) ? (
                            <video
                              src={`${p.thumbnailUrl}#t=0.1`}
                              preload="metadata"
                              muted
                              playsInline
                              aria-hidden
                              className="pointer-events-none h-full w-full object-cover"
                            />
                          ) : p.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.thumbnailUrl}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : p.videoAssinado ? (
                            // SEM CAPA, O PRIMEIRO FRAME DO VÍDEO: `#t=0.1`
                            // com `preload="metadata"` faz o navegador
                            // desenhar o quadro inicial sem baixar o vídeo.
                            <video
                              src={`${p.videoAssinado}#t=0.1`}
                              preload="metadata"
                              muted
                              playsInline
                              aria-hidden
                              className="pointer-events-none h-full w-full object-cover"
                            />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-text-primary block truncate text-[13.5px] font-bold tracking-[-0.015em]">
                            {p.tema}
                          </span>
                          <span className="text-text-secondary mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                            {p.campanha ? (
                              <EtiquetaDeCampanha nome={p.campanha} />
                            ) : null}
                            <Selo post={p} />
                            {rotuloDaData(
                              p.dataPublicacao
                                ? format(parseISO(p.dataPublicacao), "dd/MM")
                                : null,
                            )}{" "}
                            · {ROTULO_DA_MAO[maoDoPost(p)].toLowerCase()}
                            {p.programado ? (
                              <SeloProgramado horario={p.horario} />
                            ) : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </GrupoDobravel>
            ))}
          </div>

          <div className="bg-surface-card rounded-card shadow-cartao border p-4 lg:p-5">
            {editor ?? (
              <p className="text-text-secondary py-12 text-center text-sm">
                Escolha um post à esquerda.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "grid gap-4 items-start",
            aberto ? "xl:grid-cols-[minmax(0,1fr)_400px]" : "",
          )}
        >
          <div>
            <div className="rounded-card shadow-cartao grid grid-cols-7 gap-px overflow-hidden border bg-[var(--border)]">
              {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
                <div
                  key={d}
                  className="bg-muted text-text-secondary p-1.5 text-center text-[10px] tracking-wide uppercase"
                >
                  {d}
                </div>
              ))}
              {gradeDoMes(mes).map((dia) => {
                const doDia = porDia.get(dia) ?? [];
                const doMes = dia.startsWith(mes);
                return (
                  <DiaQueRecebePost
                    key={dia}
                    dia={dia}
                    remarcar={remarcarPost}
                    className={cn(
                      "bg-surface-card min-h-24 p-1.5",
                      doMes ? "" : "bg-surface-page",
                    )}
                  >
                    <p className="text-text-secondary mb-1 text-[11px]">
                      {Number(dia.slice(8))}
                    </p>
                    <ul className="space-y-1">
                      {doDia.map((p) => (
                        <li key={p.id}>
                          <PostArrastavel id={p.id}>
                            <button
                              type="button"
                              onClick={() => abrir(p.id)}
                              title={`${p.tema} — ${p.cliente} · ${ROTULO_DA_MAO[maoDoPost(p)]}${p.responsavel ? ` · com ${p.responsavel}` : ""}${p.programado ? " · programado" : ""}`}
                              className="border-input bg-card hover:bg-muted flex w-full items-center gap-1.5 rounded-md border px-1 py-0.5 text-left"
                            >
                              <span
                                aria-hidden
                                className={cn(
                                  "h-5 w-1 shrink-0 rounded-sm",
                                  TOM_DA_MAO[maoDoPost(p)],
                                )}
                              />
                              <span className="text-text-primary truncate text-[11px]">
                                {p.tema}
                              </span>
                              {p.campanha ? (
                                <span
                                  aria-hidden
                                  title={p.campanha}
                                  className={cn(
                                    "size-2 shrink-0 rounded-full border",
                                    tomDaCampanha(p.campanha),
                                  )}
                                />
                              ) : null}
                              {p.programado ? (
                                <BolaDePostado className="ml-auto" />
                              ) : null}
                              {p.aguardandoMaterial ? (
                                <span
                                  title="Aguardando material"
                                  className="text-warning ml-auto text-[10px] font-semibold"
                                >
                                  aguarda material
                                </span>
                              ) : null}
                              {/* O PASSO EXATO, para quem não distingue as cores
                                e para quem usa leitor de tela. A barra diz o
                                grupo; isto diz qual dos dois. */}
                              <span className="sr-only">
                                {p.cliente}, {ROTULO_DA_MAO[maoDoPost(p)]}
                                {p.programado ? ", programado" : ""}
                                {p.responsavel ? `, com ${p.responsavel}` : ""}
                              </span>
                            </button>
                          </PostArrastavel>
                        </li>
                      ))}
                    </ul>
                  </DiaQueRecebePost>
                );
              })}
            </div>

            {/* A LEGENDA É DA CORRENTE, e não do status: o que a pessoa
                procura no calendário da agência é em que mão o post está. */}
            <ul className="text-text-secondary mt-3 flex flex-wrap gap-3 text-xs">
              {LEGENDA.map((item) => (
                <li key={item.rotulo} className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className={cn("size-2.5 rounded-sm", item.tom)}
                  />
                  {item.rotulo}
                </li>
              ))}
            </ul>

            {semData.length > 0 ? (
              <section className="border-border mt-4 border-t pt-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-text-secondary text-[11px] font-bold tracking-wider uppercase">
                    Sem data ainda
                  </h3>
                  <span className="text-text-muted text-xs tabular-nums">
                    {semData.length}
                  </span>
                </div>
                <ul className="mt-2 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">
                  {semData.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => abrir(p.id)}
                        className="bg-surface-card shadow-cartao hover:bg-muted flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors"
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "size-2 rounded-sm",
                            TOM_DA_MAO[maoDoPost(p)],
                          )}
                        />
                        <span className="text-text-primary max-w-44 truncate">
                          {p.tema}
                        </span>
                        <span className="text-text-muted inline-flex gap-0.5">
                          {p.plataformas.map((r) => (
                            <IconeDaRede
                              key={r}
                              plataforma={r}
                              className="size-3"
                            />
                          ))}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          {/* O PAINEL EMPURRA, não cobre. Coberto, ele comia sábado e domingo
              — foi a imagem da proposta que mostrou. */}
          {editor ? (
            <aside className="bg-surface-card rounded-card shadow-cartao border p-4 xl:sticky xl:top-20">
              {editor}
            </aside>
          ) : null}
        </div>
      )}

      {(quemLe.ehGestor || quemLe.ehAtendimento) && demanda && !aberto ? (
        <LoteDoMes taskId={demanda.taskId} portao={portaoDaDemanda} />
      ) : null}
      {(quemLe.ehGestor || quemLe.ehAtendimento) && demanda && !aberto ? (
        <AcoesDoMes
          podeApagar={quemLe.ehGestor}
          taskId={demanda.taskId}
          rotulo={demanda.titulo}
          arquivadaEm={demanda.arquivadaEm}
        />
      ) : null}
    </div>
  );
}

function comInicialMaiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** A etiqueta da campanha do post (0203), com a cor que sai do nome. */
function EtiquetaDeCampanha({ nome }: { nome: string }) {
  return (
    <span
      className={cn(
        "text-text-primary max-w-40 truncate rounded px-1.5 py-0.5 text-[10.5px] font-semibold",
        tomDaCampanha(nome),
      )}
      title={`Campanha: ${nome}`}
    >
      {nome}
    </span>
  );
}
