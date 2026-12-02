import { MailOpen } from "lucide-react";

import { BarraDeProgresso } from "@/components/shared/barra-de-progresso";
import type { LoteDoPortal } from "@/lib/dados/posts";

export function CabecalhoDoLote({ lote }: { lote: LoteDoPortal | null }) {
  if (!lote) return null;

  const pendentes = lote.pecas - lote.decididas;

  return (
    <section
      aria-labelledby="lote-aberto"
      className="border-warning-soft bg-warning-soft space-y-3 rounded-xl border p-4"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <MailOpen
          className="text-warning size-4 shrink-0 self-center"
          aria-hidden
        />
        <h2 id="lote-aberto" className="text-text-primary font-semibold">
          {lote.portao} — aguardando a sua aprovação
        </h2>
        {/* A CONTAGEM NA MESMA LINHA DO TÍTULO, em `tabular-nums`: ela é a
            resposta de "quanto falta", e numa linha própria obrigaria o olho a
            descer para saber se o conjunto está quase fechado. */}
        <p className="text-text-secondary text-sm tabular-nums">
          {lote.pecas} {lote.pecas === 1 ? "peça" : "peças"} ·{" "}
          {lote.decididas} decidida{lote.decididas === 1 ? "" : "s"} ·{" "}
          {pendentes} pendente{pendentes === 1 ? "" : "s"}
        </p>
      </div>

      {/* O RECADO DA AGÊNCIA, quando houve um. É a única coisa do lote que o
          cliente lê que não é número — e é ela que faz o envio parecer uma
          pessoa mandando material em vez de um sistema despejando peças. */}
      {lote.recado ? (
        <p className="text-text-primary text-sm">{lote.recado}</p>
      ) : null}

      <BarraDeProgresso
        valor={lote.decididas}
        total={lote.pecas}
        rotulo={`${lote.decididas} de ${lote.pecas} decididas`}
        rotuloOculto
        nome={`Decisões em ${lote.portao}`}
      />
    </section>
  );
}
