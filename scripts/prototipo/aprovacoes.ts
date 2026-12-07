/**
 * Versao de prototipo de src/lib/dados/aprovacoes.ts.
 *
 * A fila do desenvolvedor com os casos que ela precisa mostrar: um item
 * esperando decisao, um ja com aval interno esperando o envio, e um em que o
 * proprio desenvolvedor e o responsavel -- que desde a migration 0029 aparece
 * COM os botoes, porque a gestao decide inclusive o proprio trabalho.
 */
import type {
  FilaDeAprovacoes,
  ItemDaFila,
} from "../../src/lib/dados/aprovacoes";

import { BRUNO, CARLA, DIEGO, SUBTAREFAS } from "./tasks";

export type { FilaDeAprovacoes, ItemDaFila };

/** A linha antes do prazo da conta, igual à do módulo de verdade. */
type ItemSemPrazo = Omit<ItemDaFila, "diasParada" | "atrasada">;

const AGORA = Date.now();
const horasAtras = (h: number) => new Date(AGORA - h * 3600_000).toISOString();

/**
 * O prazo combinado com cada conta (0064), e ele é DIFERENTE entre as duas de
 * propósito: com um prazo só, a imagem não mostraria que o mesmo tempo parado
 * acende o alerta numa conta e não na outra — que é a razão de o prazo ser por
 * conta e não uma constante.
 */
const PRAZO_DA_CONTA: Record<string, number> = {
  "cli-verde": 3,
  "cli-optica": 1,
};

function comPrazo<T extends { desde: string; clienteId: string | null }>(
  item: T,
) {
  const dias = Math.floor(
    (AGORA - new Date(item.desde).getTime()) / 86_400_000,
  );
  const combinado = item.clienteId ? (PRAZO_DA_CONTA[item.clienteId] ?? 3) : 3;
  return { ...item, diasParada: Math.max(dias, 0), atrasada: dias > combinado };
}

/**
 * `minhas`: só as contas em que a pessoa é o Atendimento responsável
 * (`clients.responsavel_atendimento_id`); `gerais`: a agência toda.
 */
export async function filaDeAprovacoes(
  escopo: "minhas" | "gerais" = "gerais",
): Promise<FilaDeAprovacoes> {
  void escopo;
  const kv = SUBTAREFAS.find((s) => s.titulo === "Criar KV")!;
  const landing = SUBTAREFAS.find((s) => s.titulo === "Desenvolver landing")!;
  const roteiro = SUBTAREFAS.find((s) => s.titulo === "Roteiro do reels")!;

  const anexosDe = (
    entregas: {
      id: string;
      nome: string | null;
      url: string;
      observacao: string | null;
    }[],
  ) =>
    entregas.map((e) => ({
      id: e.id,
      nome: e.nome ?? "Entrega",
      url: e.url,
      observacao: e.observacao,
    }));

  const fila: {
    esperando: ItemSemPrazo[];
    prontasParaOCliente: ItemSemPrazo[];
  } = {
    esperando: [
      {
        rodadaId: "rod-kv",
        tipo: "subtask",
        contentId: kv.id,
        numeroRodada: 2,
        titulo: kv.titulo,
        contexto: "em Campanha de Instagram — linha de verão",
        rota: `/painel/gestao-tasks/${kv.task_id}`,
        cliente: "Mundo Verde",
        clienteId: "cli-verde",
        responsavel: BRUNO,
        tipoAprovacao: "cliente",
        desde: horasAtras(26),
        anexos: anexosDe(kv.entregas),
      },
      // O POST NA FILA, e ele precisa estar no protótipo: a imagem é onde se
      // confere que as duas linhas convivem sem o selo virar enfeite.
      {
        rodadaId: "rod-post",
        tipo: "post",
        contentId: "post-carrossel",
        numeroRodada: 3,
        titulo: "Carrossel: 5 pontos da COF",
        contexto: "instagram · 14/10",
        rota: "/painel/social-media?post=post-carrossel",
        cliente: "Óptica Visão",
        clienteId: "cli-optica",
        responsavel: CARLA,
        tipoAprovacao: "cliente",
        desde: horasAtras(9),
        anexos: [
          {
            id: "arte-carrossel",
            nome: "Arte",
            url: "https://exemplo.invalid/arte.png",
            observacao: null,
          },
        ],
      },
      {
        rodadaId: "rod-landing",
        tipo: "subtask",
        contentId: landing.id,
        numeroRodada: 1,
        titulo: landing.titulo,
        contexto: "em Landing page da promoção",
        rota: `/painel/gestao-tasks/${landing.task_id}`,
        cliente: "Mundo Verde",
        clienteId: "cli-verde",
        responsavel: DIEGO,
        tipoAprovacao: "interna",
        desde: horasAtras(5),
        anexos: anexosDe(landing.entregas),
      },
    ],
    prontasParaOCliente: [
      {
        rodadaId: null,
        tipo: "subtask",
        contentId: roteiro.id,
        numeroRodada: 1,
        titulo: roteiro.titulo,
        contexto: "em Reels institucional",
        rota: `/painel/gestao-tasks/${roteiro.task_id}`,
        cliente: "Óptica Visão",
        clienteId: "cli-optica",
        responsavel: CARLA,
        tipoAprovacao: "cliente",
        desde: horasAtras(4),
        anexos: anexosDe(roteiro.entregas),
      },
      // UM POST JÁ COM AVAL, esperando só o envio -- que é o estado que nunca
      // era alcançável antes desta mudança.
      {
        rodadaId: null,
        tipo: "post",
        contentId: "post-estatico",
        numeroRodada: 1,
        titulo: "Antes de assinar: o que entender",
        contexto: "linkedin · 17/10",
        rota: "/painel/social-media?post=post-estatico",
        cliente: "Mundo Verde",
        clienteId: "cli-verde",
        responsavel: BRUNO,
        tipoAprovacao: "cliente",
        desde: horasAtras(2),
        anexos: [
          {
            id: "arte-estatico",
            nome: "Arte",
            url: "https://exemplo.invalid/arte2.png",
            // A arte de um POST nao e linha de `subtask_entregas`: o anexo e
            // sintetico, e nao ha nota de ninguem para mostrar (0134).
            observacao: null,
          },
        ],
      },
    ],
  };

  return {
    esperando: fila.esperando.map(comPrazo),
    prontasParaOCliente: fila.prontasParaOCliente.map(comPrazo),
  };
}

/* O aviso fixo de aval (0178): o prototipo nao tem nada esperando, para as
   imagens das outras telas nao ganharem um cartao por cima. */
export type AvalEsperando = {
  rodadaId: string;
  tipo: "subtask" | "post" | "deliverable";
  titulo: string;
  cliente: string;
  contexto: string;
  quem: string;
  quemAvatar: string | null;
  quando: string;
  link: string;
};

export async function avaisEsperandoPorMim(): Promise<AvalEsperando[]> {
  return [];
}
