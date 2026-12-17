import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehGestor } from "@/lib/auth/roles";
import { listarClientes, logosDasContas } from "@/lib/dados/clientes";
import {
  mesesComRelatorioPublicado,
  relatorioEmBlocosDoMes,
} from "@/lib/dados/relatorios";
import { listarEquipeAtiva } from "@/lib/dados/equipe";
import { souDaSocial, souDoAtendimento } from "@/lib/dados/minhas-tasks";
import {
  demandaDoMes,
  vertentesDoMesDeSocial,
  filaDaAgencia,
  mesesDeSocialDaAgencia,
  obterPostDaAgencia,
  ondeMoraOPost,
  postsDoMesDaAgencia,
  postsSemData,
  type SituacaoDoMes,
  portaoDoMes,
  extrasSemMes,
} from "@/lib/dados/social-media";
import { fluxosDeSocial } from "@/lib/dados/social-flows";
import {
  estadoDosRelatorios,
  redesDoMes,
  relatorioDoMes,
} from "@/lib/dados/relatorio-do-social";
import { mesesParaRelatar, publicado } from "@/lib/dominio/relatorio-do-social";
import { AbasDoSocial, type AbaDoSocial } from "./abas";
import { IndiceDoSocial } from "./indice-do-social";
import { FluxosDeSocial } from "./fluxos-de-social";
import { RelatorioDoSocialNaTela } from "./relatorio-do-social";

import { driveConfigurado } from "@/lib/drive/config";
import { SocialMedia } from "./social-media";
import { campanhasParaEscolher } from "@/lib/dados/campanhas";

export const metadata: Metadata = { title: "Social Media" };

type Parametros = Record<string, string | string[] | undefined>;

function texto(p: Parametros, chave: string): string | undefined {
  const v = p[chave];
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

async function Conteudo({ parametros }: { parametros: Parametros }) {
  const sessao = await exigirAcessoARota("/painel/social-media");
  const souGestor = ehGestor(sessao.profile.role);

  const visao =
    texto(parametros, "visao") === "calendario" ? "calendario" : "lista";
  const mesEscolhido = texto(parametros, "mes");
  const mes = mesEscolhido ?? new Date().toISOString().slice(0, 7);
  const clienteId = texto(parametros, "cliente");
  // SEM VERTENTE ESCOLHIDA, ENTRA NA PRIMEIRA: a conta com mais de uma
  // vertente no mês nunca mostra as duas misturadas (pedido do usuário).
  const vertentesDoMes = clienteId
    ? await vertentesDoMesDeSocial(mes, clienteId)
    : [];
  const vertenteId =
    texto(parametros, "vertente") ??
    (mesEscolhido ? vertentesDoMes[0]?.id : undefined);
  const focoPedido = texto(parametros, "foco") ?? "todos";
  // "OCULTOS" NÃO É UM FOCO DE RESPONSÁVEL: busca como "todos" e mostra só as
  // pautas ocultas; nos outros focos elas ficam de fora (0258).
  const verOcultos = focoPedido === "ocultos";
  const foco = (verOcultos ? "todos" : focoPedido) as
    | "todos"
    | "meus"
    | "sem_dono";
  const postId = texto(parametros, "post");

  const filtros = { clienteId, foco, usuarioId: sessao.usuarioId, vertenteId };

  const [doMes, semData, clientes, equipe, aberto, fluxos, demanda] =
    await Promise.all([
      visao === "calendario" || mesEscolhido
        ? postsDoMesDaAgencia(mes, filtros)
        : filaDaAgencia(filtros),
      // OS SEM DATA: no calendário viram a faixa "Sem data ainda"; na lista do
      // mês vêm no topo, como vinham na fila, porque o post que ninguém datou
      // é o que alguém precisa pegar.
      visao === "calendario" || mesEscolhido
        ? postsSemData(clienteId, mes, vertenteId)
        : Promise.resolve([]),
      listarClientes(),
      listarEquipeAtiva(),
      postId ? obterPostDaAgencia(postId) : Promise.resolve(null),
      // SÓ OS ATIVOS: o diálogo oferece o que dá para aplicar, e um fluxo
      // desativado é um que a agência tirou do ar sem apagar — oferecê-lo
      // abriria um mês com a corrente que ela aposentou.
      fluxosDeSocial({ apenasAtivos: true }),
      clienteId
        ? demandaDoMes(mes, clienteId, vertenteId)
        : Promise.resolve(null),
    ]);
  const naLista = visao === "lista" && mesEscolhido !== undefined;
  const daVez = <T extends { oculto: boolean }>(l: T[]) =>
    l.filter((p) => p.oculto === verOcultos);
  const posts = naLista ? daVez([...semData, ...doMes]) : daVez(doMes);

  return (
    <SocialMedia
      posts={posts}
      semData={naLista ? [] : daVez(semData)}
      aberto={aberto?.post ?? null}
      versoes={aberto?.versoes ?? []}
      etapas={aberto?.etapas ?? []}
      caixinhas={aberto?.caixinhas ?? []}
      portaoDoMes={aberto?.portao ?? null}
      etapasExtra={aberto?.etapasExtra ?? []}
      campanhasDaConta={
        aberto
          ? (await campanhasParaEscolher(aberto.post.clienteId)).map(
              (c) => c.nome,
            )
          : []
      }
      portaoDaDemanda={
        demanda && !aberto ? await portaoDoMes(demanda.taskId) : null
      }
      aprovacoesDoCliente={aberto?.aprovacoesDoCliente ?? 0}
      referencias={aberto?.referencias ?? []}
      comentarios={aberto?.comentarios ?? []}
      historico={aberto?.historico ?? []}
      // O "AGORA" DESCE DO SERVIDOR, que é a regra escrita da thread: com
      // `new Date()` dentro do componente de cliente, o SSR renderiza "há 2
      // horas" e o navegador, noutro fuso ou um segundo depois, recalcula
      // outra coisa na hidratação.
      agora={new Date().toISOString()}
      clientes={clientes
        .filter((c) => c.ativo)
        .map((c) => ({ id: c.id, nome_empresa: c.nome_empresa }))}
      equipe={equipe.map((p) => ({
        id: p.id,
        nome: p.nome,
        avatar_url: p.avatar_url,
      }))}
      // `driveConfigurado()` é `server-only` e desce como prop: valor
      // exportado de arquivo cliente não vale no servidor, e o contrário
      // também não atravessa — a checagem mora aqui e o booleano viaja.
      fluxos={fluxos}
      driveLigado={driveConfigurado()}
      quemLe={{
        id: sessao.usuarioId,
        ehGestor: souGestor,
        // SÓ COM O MÊS ABERTO: é a única tela onde a pergunta tem uso.
        ehAtendimento:
          souGestor || (demanda ? await souDoAtendimento() : false),
        abreSocial: await souDaSocial(),
      }}
      mes={mes}
      demanda={demanda}
      vertentesDoMes={vertentesDoMes}
      relatorioDoMes={
        clienteId ? await relatorioEmBlocosDoMes(clienteId, mes) : null
      }
    />
  );
}

async function Fluxos() {
  const sessao = await exigirAcessoARota("/painel/social-media");
  const [lista, atendimento] = await Promise.all([
    fluxosDeSocial(),
    souDoAtendimento(),
  ]);

  return (
    <FluxosDeSocial
      fluxos={lista}
      podeEditar={ehGestor(sessao.profile.role) || atendimento}
    />
  );
}

async function Relatorios({ parametros }: { parametros: Parametros }) {
  await exigirAcessoARota("/painel/social-media");

  const contas = (await listarClientes())
    .filter((c) => c.ativo)
    .map((c) => ({ id: c.id, nome_empresa: c.nome_empresa }));

  const conta =
    contas.find((c) => c.id === texto(parametros, "cliente")) ?? null;

  const meses = mesesParaRelatar();
  const pedido = texto(parametros, "mes");
  const mes = pedido && meses.includes(pedido) ? pedido : meses[0];

  // SEM CONTA ESCOLHIDA NÃO HÁ CONSULTA NENHUMA, e não é só economia: as duas
  // leituras recortam por `client_id`, então chamá-las com nulo seria pedir ao
  // banco o relatório de ninguém. A tela desenha os dois seletores e a frase.
  if (!conta) {
    return (
      <RelatorioDoSocialNaTela
        contas={contas}
        clienteId={null}
        nomeDaConta={null}
        mes={mes}
        relatorio={null}
        numeros={[]}
        anteriores={[]}
        redes={[]}
      />
    );
  }

  const [{ relatorio, numeros, anteriores }, redes] = await Promise.all([
    relatorioDoMes(conta.id, mes),
    redesDoMes(conta.id, mes),
  ]);

  return (
    <RelatorioDoSocialNaTela
      contas={contas}
      clienteId={conta.id}
      nomeDaConta={conta.nome_empresa}
      mes={mes}
      relatorio={relatorio}
      numeros={numeros}
      anteriores={anteriores}
      redes={redes}
    />
  );
}

async function Indice({ parametros }: { parametros: Parametros }) {
  await exigirAcessoARota("/painel/social-media");

  const pedida = texto(parametros, "situacao");
  const situacao: SituacaoDoMes =
    pedida === "concluidos" || pedida === "arquivados" || pedida === "todos"
      ? pedida
      : "producao";

  const conta = texto(parametros, "cliente") ?? null;

  // TRÊS CONSULTAS SAÍRAM DAQUI, e é consequência de a abertura do mês ter
  // virado tela: clientes, equipe e fluxos alimentavam o diálogo, e o índice
  // as carregava em toda visita para um diálogo que quase ninguém abria. Agora
  // elas são de `/painel/social-media/abrir`, que é quem as usa.
  const [meses, podeAbrirMes, logos, clientesDoPost, equipeDoPost, extras] =
    await Promise.all([
      mesesDeSocialDaAgencia(situacao, conta ?? undefined),
      // QUEM ABRE O MÊS É `is_atendimento()` desde a 0046, e a pergunta vai ao
      // BANCO pela mesma função que a policy usa — perfil de acesso e função na
      // agência são coisas diferentes, e o colaborador do Atendimento abre o mês.
      // Desde a 0219 a Social também abre.
      souDaSocial(),
      // O LOGO DE CADA CONTA, assinado — o ladrilho do cartão desenhava as
      // INICIAIS, por uma função própria que era a mesma conta de `iniciaisDe()`
      // escrita duas vezes. A assinatura é uma ida ao Storage a mais nesta aba,
      // e é por isso que ela não mora dentro de `listarClientes()`.
      logosDasContas(),
      // O POST AVULSO NO ÍNDICE (pedido do usuário: posts extras de uma conta).
      listarClientes(),
      listarEquipeAtiva(),
      situacao === "producao" || situacao === "todos"
        ? extrasSemMes()
        : Promise.resolve([]),
    ]);

  const ids = meses.map((m) => m.clienteId);
  const [estados, emBlocos] = await Promise.all([
    estadoDosRelatorios(ids),
    mesesComRelatorioPublicado(ids),
  ]);

  return (
    <IndiceDoSocial
      meses={meses}
      situacao={situacao}
      contaFixada={conta}
      podeAbrirMes={podeAbrirMes}
      clientes={clientesDoPost}
      extras={extras}
      equipe={equipeDoPost}
      logos={Object.fromEntries(logos)}
      // O QUE ATRAVESSA É UM BOOLEANO POR MÊS, e não a linha: `publicado()` é
      // a mesma pergunta que a policy do cliente faz, e respondê-la aqui é o
      // que impede a tela de ter uma segunda definição de "publicado".
      relatorios={Object.fromEntries([
        ...[...estados].map(([chave, linha]) => [chave, publicado(linha)]),
        ...[...emBlocos].map((chave) => [chave, true]),
      ])}
    />
  );
}

export default async function PaginaDeSocialMedia({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const sessao = await exigirAcessoARota("/painel/social-media");
  const parametros = await searchParams;
  const souGestor = ehGestor(sessao.profile.role);

  const podeFluxos = souGestor || (await souDoAtendimento());
  const pedida = texto(parametros, "aba");
  // O RELATÓRIO VIROU MÓDULO PRÓPRIO (0159): o endereço antigo leva ao novo.
  if (pedida === "relatorios") redirect("/painel/relatorios");
  const aba: AbaDoSocial =
    pedida === "fluxos" && podeFluxos
      ? "fluxos"
      : pedida === "relatorios"
        ? "relatorios"
        : "social";

  const mesAberto = aba === "social" ? texto(parametros, "mes") : undefined;

  const postPedido = aba === "social" ? texto(parametros, "post") : undefined;
  if (postPedido && !mesAberto) {
    const onde = await ondeMoraOPost(postPedido);
    if (onde) {
      const destino = new URLSearchParams({
        cliente: onde.clienteId,
        mes: onde.mes,
        post: postPedido,
      });
      // A VISÃO VIAJA quando ela veio no link, e não é zelo: o link do
      // calendário do Calendário Full manda `?visao=calendario`, e perdê-la
      // aqui abriria a lista para quem clicou numa grade de dias.
      const visao = texto(parametros, "visao");
      if (visao) destino.set("visao", visao);
      redirect(`/painel/social-media?${destino.toString()}`);
    }
  }

  return (
    <div className="space-y-6">
      <AbasDoSocial atual={aba} souGestor={podeFluxos} />

      {aba === "fluxos" ? (
        <Suspense fallback={<LoadingSkeleton variant="table" rows={4} />}>
          <Fluxos />
        </Suspense>
      ) : aba === "relatorios" ? (
        <Suspense
          key={JSON.stringify(parametros)}
          fallback={<LoadingSkeleton variant="table" rows={5} />}
        >
          <Relatorios parametros={parametros} />
        </Suspense>
      ) : mesAberto ? (
        <Suspense
          key={JSON.stringify(parametros)}
          fallback={<LoadingSkeleton variant="table" rows={6} />}
        >
          <Conteudo parametros={parametros} />
        </Suspense>
      ) : (
        <Suspense
          key={JSON.stringify(parametros)}
          fallback={<LoadingSkeleton variant="table" rows={5} />}
        >
          <Indice parametros={parametros} />
        </Suspense>
      )}
    </div>
  );
}
