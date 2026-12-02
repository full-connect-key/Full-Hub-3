import {
  CalendarClock,
  Check,
  Clock,
  FileText,
  History,
  Layers,
  Megaphone,
  Paperclip,
  Share2,
  type LucideIcon,
} from "lucide-react";

import {
  andamentoDoMaterial,
  quandoDoPasso,
  type PassoDoAndamento,
} from "@/lib/dominio/portal";
import type { ContentStatus } from "@/lib/supabase/database.types";

const ICONE_DA_PROPRIEDADE: Record<string, LucideIcon> = {
  Plataforma: Share2,
  Formato: FileText,
  Horário: Clock,
  Versão: History,
  "Prazo para decidir": CalendarClock,
  Prazo: CalendarClock,
  Campanha: Megaphone,
  Frente: Layers,
  Arquivo: Paperclip,
};

export function AndamentoDoMaterial({
  status,
  recebidoEm,
  producaoEm,
  revisaoEm,
  decisaoPedidaEm,
  decididoEm,
  decididoPor,
  propriedades,
  agora,
}: {
  status: ContentStatus;
  recebidoEm: string | null;
  producaoEm?: string | null;
  revisaoEm?: string | null;
  decisaoPedidaEm: string | null;
  decididoEm: string | null;
  decididoPor: string | null;
  propriedades: { rotulo: string; valor: string }[];
  agora: string;
}) {
  const passos = andamentoDoMaterial({
    status,
    recebidoEm,
    producaoEm,
    revisaoEm,
    decisaoPedidaEm,
    decididoEm,
    decididoPor,
  });

  return (
    <section
      aria-labelledby="andamento-do-material"
      className="bg-surface-card rounded-card shadow-cartao border p-4"
    >
      <h2
        id="andamento-do-material"
        className="text-text-secondary text-[11px] font-semibold tracking-wide uppercase"
      >
        Andamento
      </h2>

      <ol className="mt-3.5">
        {passos.map((passo, indice) => (
          <Passo
            key={passo.rotulo}
            passo={passo}
            ultimo={indice === passos.length - 1}
            agora={agora}
          />
        ))}
      </ol>

      {propriedades.length > 0 ? (
        <dl className="mt-1 grid gap-y-2.5 border-t pt-4">
          {propriedades.map((linha) => {
            const Icone = ICONE_DA_PROPRIEDADE[linha.rotulo];

            return (
              <div
                key={linha.rotulo}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
              >
                <dt className="text-text-muted flex items-baseline gap-1.5 text-sm">
                  {Icone ? (
                    <Icone
                      aria-hidden
                      className="size-4 shrink-0 self-center"
                    />
                  ) : (
                    <span aria-hidden className="w-4 shrink-0" />
                  )}
                  {linha.rotulo}
                </dt>
                <dd className="min-w-0 text-sm font-medium">{linha.valor}</dd>
              </div>
            );
          })}
        </dl>
      ) : null}
    </section>
  );
}

const ESTADO_POR_EXTENSO: Record<PassoDoAndamento["estado"], string> = {
  concluido: "Concluído:",
  atual: "Agora:",
  futuro: "Ainda não aconteceu:",
};

function Passo({
  passo,
  ultimo,
  agora,
}: {
  passo: PassoDoAndamento;
  ultimo: boolean;
  agora: string;
}) {
  return (
    <li className="flex gap-3">
      <div className="flex flex-col items-center">
        <Marcador estado={passo.estado} />
        {/* O fio é VERDE depois de um passo concluído e neutro depois do
            atual: o caminho já percorrido se lê de relance, como na
            referência que o usuário mandou. */}
        {ultimo ? null : (
          <span
            aria-hidden
            className={
              passo.estado === "concluido"
                ? "bg-success w-0.5 flex-1"
                : "bg-border w-0.5 flex-1"
            }
          />
        )}
      </div>

      <div className={ultimo ? "min-w-0 pt-1" : "min-w-0 pt-1 pb-5"}>
        <p
          className={
            passo.estado === "futuro"
              ? "text-text-muted text-sm"
              : "text-sm font-semibold"
          }
        >
          <span className="sr-only">{ESTADO_POR_EXTENSO[passo.estado]} </span>
          {passo.rotulo}
        </p>
        {/* A DATA SÓ APARECE QUANDO EXISTE UMA, e o traço é só do passo que
            ainda não aconteceu. São dois fatos diferentes: "aconteceu e o
            produto não guarda a hora" não é "não aconteceu", e escrever o
            mesmo traço nos dois juntaria os dois num só. */}
        {passo.quando ? (
          <p className="text-text-muted text-xs tabular-nums">
            {quandoDoPasso(passo.quando, agora)}
          </p>
        ) : passo.estado === "futuro" ? (
          <p aria-hidden className="text-text-muted text-xs">
            —
          </p>
        ) : null}
      </div>
    </li>
  );
}

function Marcador({ estado }: { estado: PassoDoAndamento["estado"] }) {
  if (estado === "concluido") {
    return (
      <span className="bg-success text-success-foreground flex size-7 shrink-0 items-center justify-center rounded-full">
        <Check aria-hidden className="size-4" strokeWidth={3} />
      </span>
    );
  }

  // O PASSO DE AGORA é o disco azul com o halo — o único da escada que pede
  // atenção. Par nomeado: `--action-foreground` sobre `--action`, e o halo é
  // `--action-soft`, nunca opacidade.
  if (estado === "atual") {
    return (
      <span className="bg-action text-action-foreground ring-action-soft flex size-7 shrink-0 items-center justify-center rounded-full ring-4">
        <span aria-hidden className="size-2.5 rounded-full bg-current" />
      </span>
    );
  }

  return (
    <span
      aria-hidden
      className="bg-card border-input size-7 shrink-0 rounded-full border-2"
    />
  );
}
