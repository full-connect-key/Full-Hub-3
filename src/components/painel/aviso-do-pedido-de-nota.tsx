"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Receipt, X } from "lucide-react";

import { dispensarPedidoDeNota } from "@/app/(interno)/painel/notas-fiscais/acoes";
import { Button } from "@/components/ui/button";
import { chamarAcao } from "@/lib/acoes/cliente";
import { fraseDoPrazo, mesPorExtenso } from "@/lib/dominio/notas-fiscais";
import type { PedidoDeNota } from "@/lib/dominio/notas-fiscais";

const ROTA_DAS_NOTAS = "/painel/notas-fiscais";

export function AvisoDoPedidoDeNota({
  pedidos,
  hojeISO,
}: {
  pedidos: PedidoDeNota[];
  hojeISO: string;
}) {
  const caminho = usePathname();

  const [fechados, setFechados] = useState<string[]>([]);

  const abertos = pedidos.filter((pedido) => !fechados.includes(pedido.pedidoId));

  if (abertos.length === 0) return null;
  if (caminho?.startsWith(ROTA_DAS_NOTAS)) return null;

  function dispensar() {
    setFechados((antes) => [...antes, ...abertos.map((p) => p.pedidoId)]);
    for (const pedido of abertos) {
      // SEM `chamarEMostrar`: um toast verde por aviso fechado seria uma
      // segunda interrupção logo depois da que a pessoa acabou de encerrar.
      // A falha vai para o log pelo `executarAcao`, e o preço de uma dispensa
      // perdida é o aviso voltar na próxima navegação.
      void chamarAcao(() => dispensarPedidoDeNota(pedido.pedidoId));
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 top-20 z-40 sm:inset-x-auto sm:right-6 sm:w-[24rem]"
    >
      <div className="bg-warning-soft text-warning shadow-cartao rounded-card flex items-start gap-3 p-4">
        <Receipt aria-hidden className="mt-0.5 size-5 shrink-0" />

        <div className="min-w-0 flex-1 space-y-2">
          <div className="space-y-1">
            {abertos.map((pedido) => (
              <p key={pedido.pedidoId} className="text-sm">
                O Financeiro pediu a sua nota de{" "}
                <strong>{mesPorExtenso(pedido.competencia)}</strong>.{" "}
                {fraseDoPrazo(pedido, hojeISO)}
              </p>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" onClick={dispensar}>
              <Link href={ROTA_DAS_NOTAS}>Enviar a nota</Link>
            </Button>
            <Button size="sm" variant="ghost" onClick={dispensar}>
              Agora não
            </Button>
          </div>

          <p className="text-xs">
            O pedido continua no sino, e na tela de Notas Fiscais.
          </p>
        </div>

        <button
          type="button"
          onClick={dispensar}
          aria-label="Dispensar o aviso"
          className="hover:bg-warning hover:text-warning-foreground -m-1 shrink-0 rounded p-1 transition-colors"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>

    </div>
  );
}
