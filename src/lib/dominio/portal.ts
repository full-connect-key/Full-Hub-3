import { FUSO_DA_AGENCIA, hojeNaAgencia } from "@/lib/dominio/datas";
import type {
  ContentStatus,
  StatusRodada,
  TipoDeConteudo,
} from "@/lib/supabase/database.types";

export type TipoDeItem = TipoDeConteudo;

export const ROTULO_DO_TIPO: Record<TipoDeItem, string> = {
  subtask: "Entregável",
  post: "Post",
  deliverable: "Entregável de campanha",
};

export const TIPOS_DE_ITEM: TipoDeItem[] = ["subtask", "post", "deliverable"];

/** Como o item chega na tela do cliente. */
export type ItemDoPortal = {
  /** A rodada, quando existe uma esperando ou já decidida. */
  rodadaId: string | null;
  tipo: TipoDeItem;
  /** O id do conteúdo — a etapa, o post, o entregável. */
  conteudoId: string;
  titulo: string;
  /** A demanda a que ele pertence. Contexto, nunca o item. */
  demanda: string;
  demandaId: string | null;
  clienteId: string;
  cliente: string;
  status: ContentStatus;
  prazo: string | null;
  /** Quando foi enviado para decisão. */
  enviadoEm: string | null;
  miniatura: string | null;
  caminho: string | null;
};

export function statusParaOCliente(entrada: {
  rodada: StatusRodada | null;
  etapaConcluida: boolean;
  aguardandoInformacoes: boolean;
}): ContentStatus {
  if (entrada.rodada === "pendente") return "em_aprovacao";
  if (entrada.rodada === "ajustes_solicitados") return "ajustes";
  if (entrada.rodada === "aprovada") return "aprovado";
  // `rejeitada` entrou na 0032 e só nasce em post. Está aqui porque o tipo
  // passou a permiti-la, e um `default` silencioso mostraria "em produção"
  // para um material que o cliente recusou.
  if (entrada.rodada === "rejeitada") return "rejeitado";
  if (entrada.etapaConcluida) return "aprovado";
  if (entrada.aguardandoInformacoes) return "aguardando_informacoes";
  return "em_producao";
}

export type FaseDoMaterial =
  | "esperando"
  | "producao"
  | "ajustes"
  | "aprovados"
  | "recusados";

export const FASE_DO_STATUS: Record<ContentStatus, FaseDoMaterial> = {
  em_aprovacao: "esperando",
  em_producao: "producao",
  aguardando_informacoes: "producao",
  stand_by: "producao",
  ajustes: "ajustes",
  aprovado: "aprovados",
  rejeitado: "recusados",
};

export const FASES_DO_MATERIAL: {
  fase: FaseDoMaterial;
  rotulo: string;
  rotuloParaEquipe?: string;
  /** Só desenha quando houver material nela. */
  soComItem?: boolean;
}[] = [
  {
    fase: "esperando",
    rotulo: "Esperando você",
    rotuloParaEquipe: "Esperando o cliente",
  },
  { fase: "producao", rotulo: "Em produção" },
  { fase: "ajustes", rotulo: "Em ajustes" },
  { fase: "aprovados", rotulo: "Aprovados" },
  { fase: "recusados", rotulo: "Recusados", soComItem: true },
];

export const PROGRESSO_DO_STATUS: Record<ContentStatus, number> = {
  // Parou esperando alguma coisa — o trabalho mal começou.
  aguardando_informacoes: 10,
  stand_by: 10,
  em_producao: 40,
  // Voltou para a agência depois de uma primeira versão: andou mais que
  // "em produção", e menos que o que está com o cliente.
  ajustes: 65,
  em_aprovacao: 90,
  aprovado: 100,
  rejeitado: 0,
};

export function progressoDoMaterial(status: ContentStatus): number {
  return PROGRESSO_DO_STATUS[status];
}

export function faseDoMaterial(status: ContentStatus): FaseDoMaterial {
  return FASE_DO_STATUS[status];
}

export function ehFaseDoMaterial(valor: string): valor is FaseDoMaterial {
  return FASES_DO_MATERIAL.some((f) => f.fase === valor);
}

/** Os três recortes de prazo do filtro. */
export type FocoDePrazo = "urgente" | "semana" | "adiante";

export const ROTULOS_DE_PRAZO: Record<FocoDePrazo, string> = {
  urgente: "Urgente",
  semana: "Esta semana",
  adiante: "Próximas semanas",
};

export function focoDoPrazo(
  prazo: string | null,
  hoje: string,
  fimDaSemana: string,
): FocoDePrazo {
  if (!prazo) return "adiante";
  if (prazo <= hoje) return "urgente";
  if (prazo <= fimDaSemana) return "semana";
  return "adiante";
}

export function estaVencendo(prazo: string | null, hoje: string): boolean {
  return prazo !== null && prazo <= hoje;
}

export type FiltrosDoPortal = {
  tipo: TipoDeItem | null;
  status: ContentStatus | null;
  prazo: FocoDePrazo | null;
  busca: string;
};

export const SEM_FILTRO: FiltrosDoPortal = {
  tipo: null,
  status: null,
  prazo: null,
  busca: "",
};

export function temFiltro(f: FiltrosDoPortal): boolean {
  return (
    f.tipo !== null ||
    f.status !== null ||
    f.prazo !== null ||
    f.busca.trim() !== ""
  );
}

export function combinaComFiltro(
  item: ItemDoPortal,
  filtros: FiltrosDoPortal,
  hoje: string,
  fimDaSemana: string,
): boolean {
  if (filtros.tipo && item.tipo !== filtros.tipo) return false;
  if (filtros.status && item.status !== filtros.status) return false;
  if (
    filtros.prazo &&
    focoDoPrazo(item.prazo, hoje, fimDaSemana) !== filtros.prazo
  )
    return false;

  const termo = filtros.busca.trim().toLowerCase();
  if (termo) {
    const alvo = `${item.titulo} ${item.demanda} ${item.cliente}`.toLowerCase();
    if (!alvo.includes(termo)) return false;
  }

  return true;
}

export function ordenarPorUrgencia(a: ItemDoPortal, b: ItemDoPortal): number {
  if (a.prazo !== b.prazo) {
    if (!a.prazo) return 1;
    if (!b.prazo) return -1;
    return a.prazo.localeCompare(b.prazo);
  }
  return a.titulo.localeCompare(b.titulo, "pt-BR");
}

export type PassoDoAndamento = {
  rotulo: string;
  estado: "concluido" | "atual" | "futuro";
  /** O instante, quando existe uma coluna que o guarda. */
  quando: string | null;
};

export function andamentoDoMaterial(entrada: {
  status: ContentStatus;
  /** Quando o material chegou para o cliente — `enviado_em`. */
  recebidoEm: string | null;
  producaoEm?: string | null;
  /** Quando a peça entrou em REVISÃO — a rodada interna mais recente (0154). */
  revisaoEm?: string | null;
  /** Quando a decisão desta rodada foi pedida — `solicitado_em`. */
  decisaoPedidaEm: string | null;
  /** Quando a última rodada fechada foi decidida. */
  decididoEm: string | null;
  decididoPor?: string | null;
}): PassoDoAndamento[] {
  const fase = FASE_DO_STATUS[entrada.status];
  const esperando = fase === "esperando";
  const decidido = fase === "aprovados" || fase === "ajustes" || fase === "recusados";
  // A BOLA ESTÁ COM A AGÊNCIA: o cliente pediu ajuste e a versão nova ainda
  // não voltou, ou o material reabriu por outro caminho.
  const naAgencia = fase === "producao" || fase === "ajustes";

  const passos: PassoDoAndamento[] = [];

  if (entrada.producaoEm) {
    passos.push({
      rotulo: "Em criação",
      estado: "concluido",
      quando: entrada.producaoEm,
    });
  }

  if (entrada.revisaoEm) {
    passos.push({
      rotulo: "Em revisão",
      estado: "concluido",
      quando: entrada.revisaoEm,
    });
  }

  const mesmoInstante =
    entrada.recebidoEm !== null &&
    entrada.decisaoPedidaEm !== null &&
    entrada.recebidoEm.slice(0, 16) === entrada.decisaoPedidaEm.slice(0, 16);

  if (entrada.recebidoEm && !mesmoInstante) {
    passos.push({
      rotulo: "Recebido",
      estado: "concluido",
      quando: entrada.recebidoEm,
    });
  }

  passos.push(
    {
      // "ENVIADO PARA A SUA DECISÃO" e não "Esperando": o rótulo é lido nos
      // dois tempos — como passo da vez, enquanto a peça espera, e como passo
      // cumprido, depois que ela foi decidida. "Esperando a sua decisão" com
      // um tique verde ao lado é a tela afirmando as duas coisas de uma vez.
      rotulo: "Enviado para a sua decisão",
      estado: esperando ? "atual" : decidido ? "concluido" : "futuro",
      quando: entrada.decisaoPedidaEm ?? entrada.recebidoEm,
    },
    {
      // O RÓTULO É O DESFECHO, e não a palavra "Decidido": quem abre a tela
      // depois de decidir quer ler o que ele decidiu, e "Decidido" manda a
      // pessoa procurar isso no selo de status lá em cima.
      rotulo: rotuloDoDesfecho(entrada.status, entrada.decididoPor ?? null),
      estado: decidido ? "concluido" : "futuro",
      quando: decidido ? entrada.decididoEm : null,
    },
  );

  if (naAgencia) {
    passos.push({
      rotulo: "Em produção com a agência",
      estado: "atual",
      // SEM DATA, e é a ausência honesta: o que a agência faz aqui dentro não
      // tem carimbo que o cliente possa ler. A próxima data que ele vê é a da
      // versão nova, no histórico.
      quando: null,
    });
  }

  return passos;
}

function rotuloDoDesfecho(
  status: ContentStatus,
  quem: string | null,
): string {
  const por = quem ? `por ${quem}` : "por você";
  if (status === "aprovado") return `Aprovado ${por}`;
  if (status === "ajustes") return `Ajustes pedidos ${por}`;
  if (status === "rejeitado") return `Recusado ${por}`;
  return "A sua decisão";
}

export function quandoDoPasso(iso: string, agoraISO: string): string {
  const hora = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_DA_AGENCIA,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));

  // `hojeNaAgencia` responde o DIA DA AGÊNCIA de um instante qualquer — o
  // "hoje" do nome é o caso do argumento padrão. Comparar os dois dias assim
  // é o que faz a virada de meia-noite acontecer em São Paulo e não em UTC.
  const dia = hojeNaAgencia(new Date(iso));
  const hojeDaAgencia = hojeNaAgencia(new Date(agoraISO));

  if (dia === hojeDaAgencia) return `hoje ${hora}`;

  // A conta é em UTC sobre duas datas SIMPLES, como `fimDaSemanaNaAgencia`:
  // não há instante envolvido, só dois dias do calendário.
  const diferenca = Math.round(
    (new Date(`${hojeDaAgencia}T00:00:00Z`).getTime() -
      new Date(`${dia}T00:00:00Z`).getTime()) /
      86400000,
  );
  if (diferenca === 1) return `ontem ${hora}`;

  const [ano, mes, diaDoMes] = dia.split("-");
  if (ano === hojeDaAgencia.slice(0, 4)) return `${diaDoMes}/${mes} ${hora}`;
  return `${diaDoMes}/${mes}/${ano}`;
}
