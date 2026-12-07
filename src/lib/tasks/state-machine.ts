import { DECISOES } from "@/lib/aprovacoes/decisoes";
import type {
  EscopoRodada,
  StatusRodada,
  SubtaskStatus,
  TaskStatus,
  TipoAprovacao,
} from "@/lib/supabase/database.types";

export const STATUS_DE_SUBTAREFA: SubtaskStatus[] = [
  "nao_iniciada",
  "em_andamento",
  "aguardando_informacoes",
  "enviada_aprovacao",
  "em_ajustes",
  "concluida",
];

export const ROTULOS_DE_SUBTAREFA: Record<SubtaskStatus, string> = {
  nao_iniciada: "Não iniciada",
  em_andamento: "Em andamento",
  aguardando_informacoes: "Aguardando informações",
  enviada_aprovacao: "Em aprovação",
  em_ajustes: "Em ajustes",
  concluida: "Concluída",
};

export const EXPLICACAO_DO_STATUS: Record<TaskStatus, string> = {
  nao_iniciada: "Nenhuma subtarefa começou.",
  em_andamento: "Alguma subtarefa está em andamento ou já foi concluída.",
  aguardando_informacoes:
    "Alguma subtarefa está parada esperando informação, e nenhuma está andando.",
  entregue: "Marcado à mão: o material saiu. Não quer dizer que foi aprovado.",
  em_aprovacao: "Existe uma rodada de aprovação esperando decisão.",
  em_ajustes: "Alguma subtarefa voltou com pedido de ajustes.",
  concluido: "Todas as subtarefas concluídas e nenhuma aprovação pendente.",
  // Saiu do produto na 0020. Fica aqui só para o `Record` fechar e para uma
  // linha antiga ter tooltip em vez de vazio — nenhuma lista a oferece, e o
  // trigger recusa gravá-la.
  cancelada: "Status retirado do produto.",
};

export const ROTULO_DA_APROVACAO: Record<TipoAprovacao, string> = {
  interna: "Interna",
  cliente: "Cliente",
};

export const ROTULO_DO_ESCOPO: Record<EscopoRodada, string> = {
  interna: "Interna",
  cliente: "Cliente",
};

const DESTINOS: Record<SubtaskStatus, SubtaskStatus[]> = {
  nao_iniciada: ["em_andamento", "aguardando_informacoes"],
  em_andamento: [
    "aguardando_informacoes",
    "enviada_aprovacao",
    "concluida",
    "nao_iniciada",
  ],
  aguardando_informacoes: ["em_andamento"],
  enviada_aprovacao: ["concluida", "em_ajustes"],
  em_ajustes: ["em_andamento"],
  concluida: ["em_andamento"],
};

export type ContextoDaSubtarefa = {
  status: SubtaskStatus;
  requerAprovacao: boolean;
  tipoAprovacao: TipoAprovacao | null;
  /** Quem está olhando é o responsável por ela? */
  souOResponsavel: boolean;
  /** Quem está olhando é desenvolvedor ou sócio? */
  souGestor: boolean;
  /** A pessoa responde por `is_atendimento()`: pode enviar ao cliente. */
  podeEnviarAoCliente?: boolean;
  entregaDaDemanda?: boolean;
  souDaEquipe?: boolean;
  faseDeSocial?: boolean;
  /** A fase de social que fecha com o envio ao cliente (papel "entrega"). */
  faseDeEntrega?: boolean;
  /** Títulos das dependências que ainda não terminaram. Vazio = liberada. */
  dependenciasAbertas: string[];
  /** Existe rodada esperando decisão? */
  rodadaPendente: boolean;
  /** A rodada atual já passou pelo aval interno? */
  avalInterno: boolean;
  /** Já existe a decisão final do tipo exigido (interna, ou do cliente)? */
  avalFinal: boolean;
  /** A rodada atual já foi enviada ao cliente? */
  enviadaAoCliente: boolean;
};

export type Veredito = { ok: true } | { ok: false; motivo: string };

const SIM: Veredito = { ok: true };
const nao = (motivo: string): Veredito => ({ ok: false, motivo });

export function podeIrPara(
  ctx: ContextoDaSubtarefa,
  destino: SubtaskStatus,
): Veredito {
  if (destino === ctx.status) return nao("A subtarefa já está nesse status.");

  if (!DESTINOS[ctx.status].includes(destino)) {
    return nao(
      `Não dá para ir de "${ROTULOS_DE_SUBTAREFA[ctx.status]}" para "${ROTULOS_DE_SUBTAREFA[destino]}".`,
    );
  }

  if (ctx.status === "nao_iniciada" && ctx.dependenciasAbertas.length > 0) {
    return nao(`Aguardando: ${ctx.dependenciasAbertas.join(", ")}.`);
  }

  if (destino === "concluida" && ctx.requerAprovacao && !ctx.avalFinal) {
    const tipo = ctx.tipoAprovacao === "cliente" ? "do cliente" : "interna";
    return nao(
      `Esta subtarefa exige aprovação ${tipo} e não pode ser concluída direto.`,
    );
  }

  if (destino === "enviada_aprovacao" && !ctx.rodadaPendente) {
    return nao("Não existe rodada de aprovação pendente.");
  }

  if (destino === "em_ajustes" && !ctx.rodadaPendente && !ctx.avalInterno) {
    return nao("Nenhuma rodada pediu ajustes.");
  }

  return SIM;
}

// ---------------------------------------------------------------------------
// Os botões
// ---------------------------------------------------------------------------

export type IdDeAcao =
  | "iniciar"
  | "retomar"
  | "aguardar_informacoes"
  | "concluir"
  | "enviar_aprovacao"
  | "aprovar"
  | "solicitar_ajustes"
  | "enviar_cliente"
  | "enviar_ao_atendimento"
  | "entregar_por_fora";

export type AcaoDeSubtarefa = {
  id: IdDeAcao;
  rotulo: string;
  /** `principal` é o botão em destaque da linha; o resto vai no menu. */
  principal: boolean;
  desabilitada: boolean;
  /** Por que está desabilitada, para o tooltip. */
  motivo?: string;
};

export function acoesDaSubtarefa(ctx: ContextoDaSubtarefa): AcaoDeSubtarefa[] {
  const acoes: AcaoDeSubtarefa[] = [];
  const bloqueada = ctx.dependenciasAbertas.length > 0;
  const motivoDoBloqueio = bloqueada
    ? `Aguardando: ${ctx.dependenciasAbertas.join(", ")}`
    : undefined;

  const podeAgir =
    ctx.souOResponsavel || ctx.souGestor || ctx.souDaEquipe === true;

  if (podeAgir) {
    if (ctx.status === "nao_iniciada") {
      acoes.push({
        id: "iniciar",
        rotulo: "Iniciar",
        principal: true,
        desabilitada: bloqueada,
        motivo: motivoDoBloqueio,
      });
    }

    if (
      ctx.status === "em_ajustes" ||
      ctx.status === "aguardando_informacoes"
    ) {
      acoes.push({
        id: "retomar",
        rotulo: "Retomar",
        principal: true,
        desabilitada: false,
      });
    }

    if (ctx.status === "em_andamento") {
      if (ctx.requerAprovacao) {
        acoes.push({
          id: "enviar_aprovacao",
          rotulo: "Pedir aval interno",
          principal: true,
          desabilitada: false,
        });
      } else {
        acoes.push({
          id: "concluir",
          rotulo: "Concluir",
          principal: true,
          // CONCLUIR MARCA TODOS OS POSTS DE UMA VEZ (pedido do usuário); só a
          // fase de entrega continua fechando com o envio ao cliente.
          desabilitada: Boolean(ctx.faseDeEntrega),
          motivo: ctx.faseDeEntrega
            ? "Ela fecha sozinha quando o material for enviado ao cliente."
            : undefined,
        });
      }
      acoes.push({
        id: "aguardar_informacoes",
        rotulo: "Marcar como aguardando informações",
        principal: false,
        desabilitada: false,
      });
    }
  }

  if (
    ctx.status === "enviada_aprovacao" &&
    ctx.rodadaPendente &&
    // SÓ QUANDO A RODADA QUE ESPERA É A INTERNA. Depois do envio, quem decide
    // é o cliente, no portal: o botão "Aprovar" continuava na linha e o
    // clique devolvia "Esta rodada é a do cliente, não a interna" (relato do
    // usuário). Botão que só sabe recusar não se desenha.
    !ctx.enviadaAoCliente &&
    // O AVAL INTERNO TAMBÉM É DO ATENDIMENTO (0168, decisão do usuário).
    (ctx.souGestor || ctx.podeEnviarAoCliente === true)
  ) {
    acoes.push({
      id: "aprovar",
      rotulo: DECISOES.aprovar.rotulo,
      principal: true,
      desabilitada: false,
    });
    acoes.push({
      id: "solicitar_ajustes",
      rotulo: DECISOES.ajustar.rotulo,
      principal: false,
      desabilitada: false,
    });
  }

  if (
    (ctx.souGestor || ctx.podeEnviarAoCliente === true) &&
    ctx.requerAprovacao &&
    ctx.tipoAprovacao === "cliente" &&
    ctx.avalInterno &&
    !ctx.enviadaAoCliente &&
    ctx.status !== "concluida"
  ) {
    acoes.push({
      id: "enviar_cliente",
      rotulo: "Enviar ao cliente",
      principal: true,
      desabilitada: false,
    });
  }

  if (
    ctx.requerAprovacao &&
    ctx.tipoAprovacao === "cliente" &&
    !ctx.enviadaAoCliente &&
    ctx.status !== "concluida" &&
    (ctx.souGestor || ctx.podeEnviarAoCliente === true)
  ) {
    acoes.push({
      id: "entregar_por_fora",
      rotulo: "Entregar por fora do portal",
      principal: false,
      desabilitada: false,
    });
  }

  if (
    ctx.status === "concluida" &&
    !ctx.avalFinal &&
    !ctx.enviadaAoCliente &&
    !ctx.faseDeSocial &&
    // UMA ETAPA SÓ LEVA AO CLIENTE NUMA DEMANDA COMUM — regra do usuário:
    // "somente deve ter enviar ao cliente, em mais de uma etapa, em social,
    // ou em exceções determinadas por workflow". A tela diz qual é a etapa
    // de entrega; sem essa resposta, o atalho não aparece.
    ctx.entregaDaDemanda === true &&
    (ctx.souOResponsavel || ctx.souGestor)
  ) {
    acoes.push({
      id: "enviar_ao_atendimento",
      rotulo: "Enviar ao cliente para aprovação",
      // No MENU da linha, e não como botão: nem toda etapa concluída vai ao
      // cliente (a de conteúdo não vai; a do vídeo vai).
      principal: false,
      desabilitada: false,
    });
  }

  return acoes;
}

/** O destino de cada ação que muda o status da subtarefa direto. */
export const DESTINO_DA_ACAO: Partial<Record<IdDeAcao, SubtaskStatus>> = {
  iniciar: "em_andamento",
  retomar: "em_andamento",
  aguardar_informacoes: "aguardando_informacoes",
  concluir: "concluida",
  enviar_aprovacao: "enviada_aprovacao",
};

// ---------------------------------------------------------------------------
// A Task
// ---------------------------------------------------------------------------

export type ContextoDaTask = {
  status: TaskStatus;
  souGestorOuAtendimento: boolean;
};

export function podeMoverTaskPara(
  ctx: ContextoDaTask,
  destino: TaskStatus,
): Veredito {
  if (destino === ctx.status) return nao("A Task já está nesse status.");

  if (!ctx.souGestorOuAtendimento) {
    return nao("Mudar o status da Task é da gestão ou do Atendimento.");
  }

  return SIM;
}

// ---------------------------------------------------------------------------
// Leitura das rodadas
// ---------------------------------------------------------------------------

export type RodadaResumida = {
  numero_rodada: number;
  escopo: EscopoRodada;
  status: StatusRodada;
};

export type SituacaoDasRodadas = {
  /** O número da rodada em curso. 0 quando ainda não houve nenhuma. */
  rodadaAtual: number;
  /** Alguma rodada esperando decisão. */
  rodadaPendente: boolean;
  /** A rodada atual já passou pelo aval interno. */
  avalInterno: boolean;
  /** Já existe a decisão final que o tipo exige. */
  avalFinal: boolean;
  /** A rodada atual já foi enviada ao cliente. */
  enviadaAoCliente: boolean;
};

export function situacaoDasRodadas(
  rodadas: RodadaResumida[],
  tipo: TipoAprovacao | null,
): SituacaoDasRodadas {
  if (rodadas.length === 0) {
    return {
      rodadaAtual: 0,
      rodadaPendente: false,
      avalInterno: false,
      avalFinal: false,
      enviadaAoCliente: false,
    };
  }

  const rodadaAtual = Math.max(...rodadas.map((r) => r.numero_rodada));
  const daAtual = rodadas.filter((r) => r.numero_rodada === rodadaAtual);

  const interna = daAtual.find((r) => r.escopo === "interna");
  const doCliente = daAtual.find((r) => r.escopo === "cliente");

  const avalInterno = interna?.status === "aprovada";
  const avalFinal =
    tipo === "cliente" ? doCliente?.status === "aprovada" : avalInterno;

  return {
    rodadaAtual,
    rodadaPendente: rodadas.some((r) => r.status === "pendente"),
    avalInterno,
    avalFinal,
    enviadaAoCliente: doCliente !== undefined,
  };
}
