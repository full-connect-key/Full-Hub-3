import {
  Circle,
  CircleCheck,
  CircleDot,
  CirclePause,
  CircleQuestionMark,
  CircleSlash,
  CircleX,
  Hourglass,
  RotateCcw,
  Send,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

export type StatusConteudo =
  | "aguardando_informacoes"
  | "em_producao"
  | "em_aprovacao"
  | "ajustes"
  | "aprovado"
  | "rejeitado"
  | "stand_by";

export type StatusTask =
  | "nao_iniciada"
  | "em_andamento"
  | "aguardando_informacoes"
  | "entregue"
  | "em_aprovacao"
  | "em_ajustes"
  | "concluido"
  // Saiu do produto na 0020, e o valor continua no enum do Postgres porque
  // apagar valor de enum em uso e migration arriscada. Fica no TIPO e no mapa
  // de rotulos para uma linha antiga renderizar em vez de quebrar a tela --
  // mas nao entra em `STATUS_DE_TASK`, que e o que alimenta selo e filtro.
  | "cancelada";

export type StatusSubtarefa =
  | "nao_iniciada"
  | "em_andamento"
  | "aguardando_informacoes"
  | "enviada_aprovacao"
  | "em_ajustes"
  | "concluida";

export type Status = StatusConteudo | StatusTask | StatusSubtarefa;

type Tom =
  | "neutro"
  | "marca"
  | "laranja"
  | "atencao"
  | "positivo"
  | "lima"
  | "negativo"
  | "pausado";

const PONTO: Record<Tom, string> = {
  neutro: "bg-neutral",
  marca: "bg-accent-strong",
  laranja: "bg-laranja",
  atencao: "bg-warning",
  positivo: "bg-success",
  lima: "bg-lima",
  negativo: "bg-danger",
  pausado: "bg-neutral",
};

export function corDoPontoDeStatus(status: Status): string {
  return PONTO[STATUS[status]?.tom ?? "neutro"];
}

export function classesDoChipDeStatus(status: Status): string {
  return TONS[STATUS[status]?.tom ?? "neutro"];
}

const TONS: Record<Tom, string> = {
  neutro: "bg-neutral-soft text-neutral border-transparent",
  marca: "bg-accent text-accent-foreground border-blue-muted",
  laranja: "bg-laranja-soft text-laranja border-transparent",
  atencao: "bg-warning-soft text-warning border-transparent",
  positivo: "bg-success-soft text-success border-transparent",
  lima: "bg-lima-soft text-lima border-transparent",
  negativo: "bg-danger-soft text-danger border-transparent",
  pausado: "bg-transparent text-muted-foreground border-border border-dashed",
};

const TONS_CHEIOS: Record<Tom, string> = {
  neutro: TONS.neutro,
  marca: "bg-status-marca text-status-marca-foreground",
  laranja: "bg-status-laranja text-status-laranja-foreground",
  atencao: "bg-status-atencao text-status-atencao-foreground",
  positivo: "bg-status-positivo text-status-positivo-foreground",
  lima: "bg-status-lima text-status-lima-foreground",
  negativo: "bg-status-negativo text-status-negativo-foreground",
  pausado: TONS.pausado,
};

const HOVER_CHEIO: Record<Tom, string> = {
  neutro: "",
  marca: "group-hover:bg-status-marca-hover",
  laranja: "group-hover:bg-status-laranja-hover",
  atencao: "group-hover:bg-status-atencao-hover",
  positivo: "group-hover:bg-status-positivo-hover",
  lima: "group-hover:bg-status-lima-hover",
  negativo: "group-hover:bg-status-negativo-hover",
  pausado: "",
};

const ICONE: Record<Status, LucideIcon> = {
  // Conteúdo
  aguardando_informacoes: CircleQuestionMark,
  em_producao: CircleDot,
  em_aprovacao: Hourglass,
  ajustes: RotateCcw,
  aprovado: CircleCheck,
  rejeitado: CircleX,
  stand_by: CirclePause,
  // Task
  nao_iniciada: Circle,
  em_andamento: CircleDot,
  entregue: Send,
  em_ajustes: RotateCcw,
  concluido: CircleCheck,
  cancelada: CircleSlash,
  // Subtarefa
  enviada_aprovacao: Hourglass,
  concluida: CircleCheck,
};

export function iconeDoStatus(status: Status): LucideIcon {
  return ICONE[status] ?? Circle;
}

export function classesDaCaixaDeStatus(status: Status): string {
  const tom = STATUS[status]?.tom ?? "neutro";
  return `${TONS_CHEIOS[tom]} ${HOVER_CHEIO[tom]}`.trim();
}

const STATUS: Record<Status, { label: string; tom: Tom }> = {
  aguardando_informacoes: { label: "Aguardando informações", tom: "laranja" },
  em_producao: { label: "Em produção", tom: "marca" },
  em_aprovacao: { label: "Aguardando aprovação", tom: "atencao" },
  ajustes: { label: "Ajustes", tom: "atencao" },
  aprovado: { label: "Aprovado", tom: "positivo" },
  rejeitado: { label: "Rejeitado", tom: "negativo" },
  stand_by: { label: "Stand by", tom: "pausado" },
  nao_iniciada: { label: "Não iniciada", tom: "neutro" },
  em_andamento: { label: "Em andamento", tom: "marca" },
  entregue: { label: "Entregue", tom: "lima" },
  // VERMELHO, e aqui ele esta livre: `rejeitado` so existe no fluxo do
  // cliente, entao no fluxo da task o vermelho nao concorre com nada. Era
  // ambar, dividido com "Entregue".
  em_ajustes: { label: "Em ajuste", tom: "negativo" },
  concluido: { label: "Concluído", tom: "positivo" },
  cancelada: { label: "Cancelada", tom: "pausado" },
  enviada_aprovacao: { label: "Em aprovação", tom: "atencao" },
  concluida: { label: "Concluída", tom: "positivo" },
};

export function StatusBadge({
  status,
  className,
  noPortal = false,
}: {
  status: Status;
  className?: string;
  /** No portal, o material esperando o cliente diz que foi liberado a ele. */
  noPortal?: boolean;
}) {
  const definicao =
    noPortal && status === "em_aprovacao"
      ? { ...STATUS[status], label: "Liberado para sua aprovação" }
      : STATUS[status];

  if (!definicao) {
    return (
      <span
        className={cn(
          "inline-flex w-fit items-center rounded-md border px-2 py-0.5 text-xs font-medium",
          TONS.neutro,
          className,
        )}
      >
        {status}
      </span>
    );
  }

  const Icone = ICONE[status];

  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONS_CHEIOS[definicao.tom],
        className,
      )}
    >
      {Icone ? <Icone aria-hidden className="size-3 shrink-0" /> : null}
      {definicao.label}
    </span>
  );
}

/** Para montar filtros sem repetir a lista de status em cada tela. */
export const STATUS_DE_CONTEUDO: StatusConteudo[] = [
  "aguardando_informacoes",
  "em_producao",
  "em_aprovacao",
  "ajustes",
  "aprovado",
  "rejeitado",
  "stand_by",
];

export function rotuloDoStatus(status: Status): string {
  return STATUS[status]?.label ?? status;
}

/** As classes do selo CHEIO de um status, para quem desenha o próprio gatilho. */
export function classeCheiaDoStatus(status: Status): string {
  const definicao = STATUS[status];
  return definicao ? TONS_CHEIOS[definicao.tom] : TONS.neutro;
}
