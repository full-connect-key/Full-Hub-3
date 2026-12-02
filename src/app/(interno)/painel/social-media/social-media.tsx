"use client";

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
  type CaixinhaDoPost,
  type EtapaDoMes,
} from "@/lib/dominio/posts";

import { EditorDoPost, type QuemLe } from "./editor-do-post";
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

/**
 * A cor da barra de cada post.
 *
 * **SÃO CINCO MÃOS E QUATRO CORES, e a legenda agrupa as duas que dividem o
 * azul** — é a mesma decisão do calendário do portal, que agrupa os sete
 * status em cinco tons. Produção e Revisão são o mesmo trabalho em curso; o
 * que muda é quem está com ele.
 *
 * A primeira versão dava `--accent-strong` à Revisão achando que era um azul
 * diferente. No tema claro ele É `--blue-strong` — o token existe para dizer
 * "o azul legível no tema de agora", e no claro esse azul é justamente o
 * outro. Duas entradas de legenda com a mesma cor são piores que uma: a
 * pessoa procura a diferença, não acha, e passa a desconfiar do resto.
 *
 * **E a cor nunca é o único sinal:** cada card carrega o passo exato no
 * `title` e no rótulo acessível, como os cards do portal.
 */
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

/**
 * "Programado" — e ele só aparece quando é verdade (decisão do usuário).
 *
 * ---------------------------------------------------------------------------
 * **A MARCA JÁ EXISTIA, e o que faltava era ela ser visível.**
 *
 * Concluir a etapa "Programar" da corrente é marcar o post como programado
 * desde a 0045 — mas a corrente mora no painel do post aberto, e a lista
 * mostrava a mesma linha para o post aprovado que ainda não foi agendado e
 * para o que já está na fila da rede. Duas situações opostas com a mesma cara,
 * na tela em que o Social Media confere o mês.
 *
 * **E o par "A programar" NÃO existe**, de propósito: um selo cinza dizendo
 * "a programar" em trinta linhas de um mês recém-aberto é trinta selos que não
 * informam nada. O que se procura aqui é o que JÁ SAIU da fila — a ausência do
 * selo é a resposta para o resto, e é a mesma decisão da matriz do Full Days,
 * que pinta só a exceção.
 * ---------------------------------------------------------------------------
 */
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

/**
 * O Social Media da agência, nas duas visões.
 *
 * **Lista e calendário são a MESMA rota, e a escolha mora na URL** — como toda
 * listagem do produto. "Olha o dia 15" precisa ser um link, e trocar de visão
 * não pode perder o cliente filtrado.
 *
 * **E o editor é o mesmo componente nas duas.** Na lista ele é a coluna
 * direita; no calendário, o painel. Duas telas parecidas divergiriam na
 * primeira mudança, e a divergência apareceria no botão de enviar.
 */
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
  /**
   * A DEMANDA deste mês, quando há uma — ou seja, quando a barra tem uma
   * empresa escolhida. Nula em "Todos os clientes", onde não existe "o mês":
   * há tantos quantas contas têm social naquela competência.
   *
   * É ela que carrega o `task_id` que as quatro ações do mês recebem. A tela
   * só conhecia `?mes=`, que é uma competência, e era essa a razão pela qual
   * o botão de apagar o mês não tinha o que apagar.
   */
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

  /**
   * A LISTA AGRUPA POR CONTA, e o grupo dobra.
   *
   * Decisão do usuário: *"na aba de Social media, todos os posts abertos ficam
   * em lista, uma lista corrida com os posts, quero que separe por conta, e ao
   * clicar na conta, aparecem os posts em aberto daquela conta"*.
   *
   * **ISTO DESFAZ UM AGRUPAMENTO ANTERIOR, e vale dizer qual.** Ela agrupava
   * por QUEM ESTÁ SEGURANDO — Comigo / Esperando alguém / Fora das minhas mãos
   * —, com o argumento de que era o que fazia a mesma tela servir aos três
   * perfis internos: o colaborador abria e a primeira seção era a dele.
   *
   * **O argumento continuava de pé e a tela deixou de precisar dele por dois
   * caminhos que nasceram depois.** O primeiro é o filtro `foco`, que já tem
   * "só os meus" e "sem dono" na barra acima — um clique, e nenhum cabeçalho.
   * O segundo é que **cada linha já diz a mão**, por extenso, ao lado da data:
   * o fato não morava no cabeçalho, morava nos dois lugares. O que o
   * cabeçalho dava de exclusivo era o relance — em que contas há coisa minha
   * —, e é isso que o "N suas" ao lado do total devolve, inclusive com o grupo
   * fechado.
   *
   * **O QUE A CONTA RESOLVE, e o agrupamento por mão não resolvia:** com dez
   * clientes de social, "Fora das minhas mãos" é uma lista de cento e vinte
   * posts de dez empresas misturados, ordenada por data. Quem abre a tela para
   * conferir o mês de uma conta não tinha recorte nenhum além do filtro de
   * cliente — que troca a tela inteira, em vez de deixar as outras ao lado.
   *
   * **A CHAVE É O ID DA EMPRESA e nunca o nome**, porque é ela que vai para a
   * URL quando o grupo fecha, e dois clientes homônimos viram um grupo só.
   *
   * **AS CONTAS COM COISA MINHA VÊM PRIMEIRO**, e é o que sobra da decisão
   * antiga: a tela continua abrindo no que é meu. Dentro da conta a ordem é a
   * que a consulta entregou — por data —, e meus posts não sobem: dentro de um
   * mês a ordem cronológica é a informação, e reordenar por dono quebraria a
   * leitura "o que vai ao ar quando".
   */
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
      {/* A TRILHA DE VOLTA, e ela é o que faz o mês ser um NÍVEL e não uma
          tela solta.

          Com a aba Posts fora, chegar aqui é sempre ter escolhido uma conta e
          um mês no índice — e sem o caminho de volta a pessoa usaria o botão do
          navegador, que é o que uma tela sem saída ensina. O primeiro elo
          limpa `mes` e `cliente` juntos, porque o índice é o estado SEM os
          dois; o segundo volta ao índice daquela conta, que é onde estão os
          outros meses dela.

          Ela é `<nav>` e não um `PageHeader`: o nome do módulo já está na
          barra de contexto três centímetros acima, e o que falta aqui é o
          caminho — a decisão do Sprint 9, "o nome do módulo aparece uma vez
          só". */}
      <nav
        aria-label="Onde estou"
        className="text-text-muted flex flex-wrap items-center gap-1.5 text-sm"
      >
        {/* A PRIMEIRA CASA DA TRILHA É A SETA PADRÃO DA PLATAFORMA.

            Ela era um `<Link>` próprio com um `ChevronLeft` de 3,5 — o nono
            desenho de seta do produto, e o único que ia para um endereço fixo
            em vez de voltar no histórico. Quem chegava a um mês pela busca
            global clicava aqui e caía no ÍNDICE do Social, não na busca.

            O resto da trilha fica: ela responde "onde estou", que é outra
            pergunta — a seta dá o passo de trás, a trilha dá o nível. */}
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
          {[
            { id: null as string | null, nome: "Todas as vertentes" },
            ...vertentesDoMes,
          ].map((v) => {
            const atual = (parametros.get("vertente") ?? null) === v.id;
            return (
              <Link
                key={v.id ?? "todas"}
                href={comParametro({ vertente: v.id, post: null })}
                aria-current={atual ? "page" : undefined}
                className={cn(
                  "bg-card rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  atual
                    ? "bg-action text-action-foreground border-transparent"
                    : "text-text-secondary hover:bg-muted",
                )}
              >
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
          {quemLe.ehGestor ? (
            <NovoPost clientes={clientes} equipe={equipe} />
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
        /* A COLUNA ESTREITA FICA À ESQUERDA AQUI, e é o contrário de Minhas
           Tasks, do Início e do Full Days — onde os 306px moram à direita.
           A diferença é o que a coluna É: lá ela é um RESUMO, que acompanha o
           que a pessoa veio fazer; aqui ela é o ÍNDICE, e o índice é por onde
           se entra. Invertida, o mês de social abriria com um editor vazio
           ocupando a esquerda e a lista de posts no canto — a tela pedindo uma
           escolha com a escolha fora do caminho do olho. */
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
                  /* "N SUAS" É O QUE SOBRA DO AGRUPAMENTO POR MÃO, e é por
                     isso que ele está no cabeçalho e não numa linha de dentro:
                     o grupo fechado continua respondendo em que contas há
                     coisa esperando por mim. No zero ele não aparece — um "0
                     suas" em nove das dez contas é a mesma linha com um número
                     a mais, e a ausência é a resposta. */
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
                          {p.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.thumbnailUrl}
                              alt=""
                              className="h-full w-full object-cover"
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
                      // `--surface-page` E NÃO `bg-muted/40`: é o tom que o
                      // calendário do portal, o Cronograma e o de Gestão de
                      // Tasks usam para o dia de outro mês, e ele não vem de
                      // opacidade — que dá uma cor que ninguém mediu, e outra
                      // no tema escuro.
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
                              {/* NO CALENDÁRIO O SELO VIRA UM ÍCONE, e não a
                                palavra: a célula de um dia com três posts tem
                                onze pixels de sobra, e "Programado" escrito
                                empurraria o tema para fora. O nome inteiro
                                está no `title` e no rótulo acessível. */}
                              {p.programado ? (
                                <CalendarCheck
                                  aria-hidden
                                  className="text-success ml-auto size-3 shrink-0"
                                />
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

            {/* A FAIXA "SEM DATA AINDA" (0044).
                Ela existe porque o mês passou a abrir em branco: doze posts
                nascem de uma vez e nenhum tem dia. Sem a faixa eles existiriam
                no banco e não apareceriam em tela nenhuma — o pior resultado
                possível, porque ninguém desconfia de uma grade vazia.
                É UMA LISTA ROLÁVEL E NÃO UMA CÉLULA "sem data" NA GRADE: uma
                sexta coluna quebraria a semana, e sessenta posts numa célula
                de calendário empurrariam o mês inteiro para baixo. */}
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

      {/* ENCERRAR O MÊS FICA NO FIM, e é a decisão do detalhe da Task: ação
          que termina alguma coisa não divide a barra com a que começa — no
          meio dos filtros, um botão que apaga dezoito peças ficaria ao lado do
          que cria uma, na faixa onde a pessoa clica sem olhar.

          TRÊS CONDIÇÕES, e cada uma é de natureza diferente:
          — `quemLe.ehGestor`, porque apagar o mês é `is_gestor()` desde a
            0086. Esconder NÃO é a proteção: a action chama
            `exigirGestorNaAcao()` e as três funções conferem no banco. O que
            não desenhar faz é não oferecer o que vai ser recusado;
          — `demanda`, porque sem uma empresa escolhida não existe "o mês":
            há tantos quantas contas têm social naquela competência;
          — e nenhum post aberto, porque o editor já ocupa a coluna da direita
            com a corrente e o envio do mês, e um "Apagar o mês inteiro"
            embaixo dela leria como se fosse sobre a peça que está aberta.

          E ela aparece com o mês VAZIO, de propósito: "abri errado e quero
          desfazer" é o caso que o pedido do usuário descreveu, e é justamente
          o mês sem peça nenhuma. */}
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

/**
 * `MMMM` do date-fns devolve "outubro" em minúscula, porque é assim que o mês
 * se escreve no meio de uma frase. Na trilha ele é o último elo, e elo de
 * trilha começa com maiúscula.
 */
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
