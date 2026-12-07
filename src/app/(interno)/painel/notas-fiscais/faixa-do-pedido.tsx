import { AlertTriangle, BellRing } from "lucide-react";

import { mesPorExtenso, fraseDoPrazo, prazoVencido } from "@/lib/dominio/notas-fiscais";
import type { PedidoDeNota } from "@/lib/dominio/notas-fiscais";

export function FaixaDoPedido({
  pedidos,
  hojeISO,
}: {
  pedidos: PedidoDeNota[];
  hojeISO: string;
}) {
  if (pedidos.length === 0) return null;

  return (
    <div className="space-y-2">
      {pedidos.map((pedido) => {
        const atrasado = prazoVencido(pedido, hojeISO);
        const Icone = atrasado ? AlertTriangle : BellRing;

        return (
          <div
            key={pedido.competencia}
            className="bg-warning-soft text-warning flex items-start gap-2.5 rounded-lg px-3 py-2.5 text-sm"
          >
            <Icone aria-hidden className="mt-0.5 size-4 shrink-0" />
            <p>
              {/* O MÊS VEM PRIMEIRO, porque é o que a pessoa precisa para
                  escolher no seletor logo abaixo. */}
              O Financeiro pediu a sua nota de{" "}
              <strong>{mesPorExtenso(pedido.competencia)}</strong>.{" "}
              {fraseDoPrazo(pedido, hojeISO)}
              {atrasado ? " Pode enviar agora: o atraso não trava a nota." : null}
            </p>
          </div>
        );
      })}
    </div>
  );
}
