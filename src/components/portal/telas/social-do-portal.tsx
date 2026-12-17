import { vertenteDoPortal } from "@/lib/dados/vertentes";
import { relatorioEmBlocosDoMes } from "@/lib/dados/relatorios";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import Link from "next/link";
import { ArrowRight, CalendarX, ChartColumn, Hammer } from "lucide-react";

import { CalendarioDePosts } from "@/components/portal/calendario-de-posts";
import { BandejaSemData } from "@/components/portal/bandeja-sem-data";
import { CabecalhoDoLote } from "@/components/portal/cabecalho-do-lote";
import { CartaoDePost } from "@/components/portal/cartao-de-post";
import { FiltrosDePosts } from "@/components/portal/filtros-de-post";
import { GradeDoFeed } from "@/components/portal/grade-do-feed";
import { NavegacaoDoMes } from "@/components/portal/navegacao-do-mes";
import { EmptyState } from "@/components/shared/empty-state";
import {
  STATUS_DE_CONTEUDO,
  rotuloDoStatus,
} from "@/components/shared/status-badge";
import { enderecoDaArte } from "@/lib/dados/conteudo";
import { conteudosEmProducao } from "@/lib/dados/demandas-do-portal";
import { loteAbertoDoMes, postsDoMes, urlsDasArtes } from "@/lib/dados/posts";
import { prazosDoPortal } from "@/lib/dados/portal";
import {
  ehFaseDoMaterial,
  faseDoMaterial,
  FASES_DO_MATERIAL,
  type FaseDoMaterial,
} from "@/lib/dominio/portal";
import {
  combinaComFiltroDePost,
  mesDe,
  PLATAFORMAS,
  porDia,
  semData,
  type FiltrosDePost,
  type PostDoPortal,
} from "@/lib/dominio/posts";
import { corDoPontoDeStatus } from "@/components/shared/status-badge";
import type {
  ContentStatus,
  PlataformaSocial,
} from "@/lib/supabase/database.types";

export function lerFiltrosDePost(
  params: Record<string, string | string[] | undefined>,
): FiltrosDePost {
  const texto = (chave: string) =>
    typeof params[chave] === "string" ? params[chave] : "";

  const plataforma = texto("plataforma");
  const fase = texto("fase");

  return {
    plataforma: (PLATAFORMAS as readonly string[]).includes(plataforma)
      ? (plataforma as PlataformaSocial)
      : null,
    fase: ehFaseDoMaterial(fase) ? fase : null,
  };
}

function contarPorFase(posts: PostDoPortal[]): Record<FaseDoMaterial, number> {
  const contagens = Object.fromEntries(
    FASES_DO_MATERIAL.map((f) => [f.fase, 0]),
  ) as Record<FaseDoMaterial, number>;

  for (const post of posts) contagens[faseDoMaterial(post.status)] += 1;
  return contagens;
}

export async function SocialDoPortal({
  base,
  clienteId,
  comoEquipe,
  mes,
  visao,
  dia,
  filtros,
}: {
  base: string;
  clienteId: string | null;
  comoEquipe: boolean;
  mes: string;
  visao: "calendario" | "lista" | "feed";
  dia: string | null;
  filtros: FiltrosDePost;
}) {
  const { hoje } = prazosDoPortal();
  const [todos, lote] = await Promise.all([
    postsDoMes(mes, clienteId ?? undefined, await vertenteDoPortal(clienteId)),
    loteAbertoDoMes(mes, clienteId ?? undefined),
  ]);
  const posts = todos.filter((post) => combinaComFiltroDePost(post, filtros));

  const artes = await urlsDasArtes(posts.map((p) => p.thumbnailUrl));
  const doDia = dia ? (porDia(posts).get(dia) ?? []) : [];

  // AS PEÇAS SEM DIA MARCADO, que antes da 0091 não apareciam em lugar
  // nenhum desta tela. `semData()` sai do mesmo `posts` já filtrado: o filtro
  // de fase e de rede vale para elas como para qualquer outra.
  const aindaSemData = semData(posts);
  const datados = posts.filter((p) => p.dataPublicacao);

  // As duas coisas que a faixa de filtros precisa, e as duas saem do MÊS
  // INTEIRO — nunca do que sobrou do filtro.
  const contagens = contarPorFase(todos);
  // `some(includes)` E NAO `some(===)`: uma peca que sai no Instagram e no
  // Facebook poe as DUAS redes na faixa, porque ela esta nas duas.
  const redes = PLATAFORMAS.filter((rede) =>
    todos.some((post) => post.plataformas.includes(rede)),
  );

  const emProducao = await conteudosEmProducao(mes, clienteId);
  // O RELATÓRIO DO MÊS LIGA SOZINHO (decisão do usuário): o relatório em
  // blocos publicado cujo período cruza este mês aparece aqui como atalho.
  const relatorio = await relatorioEmBlocosDoMes(clienteId, mes);

  return (
    <div className="space-y-6">
      <NavegacaoDoMes
        mes={mes}
        mesDeHoje={mesDe(hoje)}
        visao={visao}
        base={base}
      />

      {/* O CABEÇALHO DO LOTE vem ANTES dos filtros, e não depois: ele diz o
          que chegou, e os filtros são como se recorta o que chegou. Depois
          deles, a faixa leria como o resultado de um filtro. */}
      <CabecalhoDoLote lote={lote} />

      {/* A FAIXA "EM PRODUÇÃO" (0161): o que a agência está fazendo para este
          mês e ainda não enviou. Só o tema e a data — sem arte e sem link,
          porque o material continua atrás do envio. */}
      {/* SÓ A CONTAGEM (pedido do usuário: a lista de temas ocupava a tela).
          Um aviso discreto; o material continua atrás do envio. */}
      {emProducao.length > 0 ? (
        <p className="bg-blue-soft text-text-secondary inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm">
          <Hammer aria-hidden className="text-accent-strong size-4" />
          {emProducao.length === 1
            ? "1 peça em produção com a agência"
            : `${emProducao.length} peças em produção com a agência`}
        </p>
      ) : null}

      {/* O RELATÓRIO SAIU DAQUI (0159): ele é uma seção própria do portal,
          "Relatórios", no modelo em blocos — e o do mês volta como atalho. */}
      {relatorio?.publicado ? (
        <Link
          href={`${base}/relatorios/${relatorio.id}`}
          className="bg-surface-card rounded-card shadow-cartao hover:border-accent-strong flex items-center gap-3 border p-4 transition-colors"
        >
          <ChartColumn
            aria-hidden
            className="text-accent-strong size-5 shrink-0"
          />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Relatório do mês</span>
            <span className="text-text-muted block text-sm">
              {relatorio.titulo}
            </span>
          </span>
          <ArrowRight aria-hidden className="text-text-muted size-4 shrink-0" />
        </Link>
      ) : null}

      <FiltrosDePosts
        filtros={filtros}
        contagens={contagens}
        redes={redes}
        comoEquipe={comoEquipe}
      />

      {posts.length === 0 ? (
        <EmptyState
          icon={CalendarX}
          title="Nenhum material neste mês"
          description={
            todos.length > 0
              ? "Nenhum material com esses filtros. Limpe os filtros para ver o resto."
              : comoEquipe
                ? "Este cliente ainda não recebeu material deste mês."
                : "Quando a agência enviar algo para este mês, ele aparece aqui."
          }
        />
      ) : visao === "feed" ? (
        <GradeDoFeed
          posts={posts}
          artes={artes}
          base={base}
          redes={[...new Set(posts.flatMap((p) => p.plataformas))]}
        />
      ) : visao === "lista" ? (
        /* NA LISTA A BANDEJA VAI NO FIM, e no calendário ela vai no topo: aqui
           a ordem é cronológica, e o que não tem data não tem lugar na
           cronologia — pô-las antes do dia 1 diria que elas vêm primeiro. */
        <div className="space-y-6">
          <div className="space-y-3">
            {datados.map((post) => (
              <CartaoDePost
                key={post.id}
                post={post}
                arte={enderecoDaArte(post.thumbnailUrl, artes)}
                base={base}
              />
            ))}
          </div>

          <BandejaSemData posts={aindaSemData} artes={artes} base={base} />
        </div>
      ) : (
        <>
          {/* ACIMA DA GRADE: o cliente entrou aqui para decidir material, e
              uma peça esperando a decisão dele não fica depois de seis semanas
              de calendário. */}
          <BandejaSemData posts={aindaSemData} artes={artes} base={base} />

          <CalendarioDePosts
            mes={mes}
            posts={posts}
            artes={artes}
            base={base}
            hoje={hoje}
            diaAberto={dia}
          />

          {/* A LISTA DO DIA fica abaixo da grade, e não num diálogo: num
              diálogo ela cobriria o calendário, que é o contexto de quem
              acabou de clicar num dia. */}
          {dia ? (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold first-letter:uppercase">
                {format(parseISO(dia), "EEEE, d 'de' MMMM", { locale: ptBR })}
              </h2>

              {doDia.length === 0 ? (
                <p className="text-text-muted text-sm">
                  Nada publicado neste dia.
                </p>
              ) : (
                <div className="space-y-3">
                  {doDia.map((post) => (
                    <CartaoDePost
                      key={post.id}
                      post={post}
                      arte={enderecoDaArte(post.thumbnailUrl, artes)}
                      base={base}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          <Legenda />
        </>
      )}
    </div>
  );
}

function Legenda() {
  // Agrupa pelo que a tela realmente mostra: a classe de cor. A ordem dentro
  // de cada grupo é a de `STATUS_DE_CONTEUDO`, que é a ordem do fluxo.
  const grupos = new Map<string, ContentStatus[]>();
  for (const status of STATUS_DE_CONTEUDO) {
    const cor = corDoPontoDeStatus(status);
    const lista = grupos.get(cor);
    if (lista) lista.push(status);
    else grupos.set(cor, [status]);
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4">
      {[...grupos.entries()].map(([cor, status]) => (
        <span
          key={cor}
          className="text-text-muted flex items-center gap-1.5 text-xs"
        >
          <span aria-hidden className={`size-2 rounded-full ${cor}`} />
          {status.map(rotuloDoStatus).join(" · ")}
        </span>
      ))}
    </div>
  );
}
