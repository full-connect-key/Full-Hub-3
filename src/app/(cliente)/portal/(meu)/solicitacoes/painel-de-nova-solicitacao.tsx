"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { CampanhaParaEscolher } from "@/lib/dados/campanhas";
import type { RequestType } from "@/lib/supabase/database.types";

import { FormularioDePedido } from "./formulario";

export function PainelDeNovaSolicitacao({
  empresas,
  tipos,
  campanhas,
  base = "/portal",
}: {
  empresas: { id: string; nome_empresa: string }[];
  tipos: RequestType[];
  campanhas: CampanhaParaEscolher[];
  base?: string;
}) {
  const router = useRouter();
  const parametros = useSearchParams();
  const aberto = parametros.get("novo") === "1";

  const campanhaInicial = parametros.get("campanha") ?? undefined;

  function fechar() {
    const outros = new URLSearchParams(parametros);
    outros.delete("novo");
    // A CAMPANHA SAI COM O PAINEL. Ela é o estado DELE, não um filtro da
    // lista: deixá-la no endereço faria o próximo "+ Nova solicitação" abrir
    // já dentro de uma campanha que ninguém escolheu agora.
    outros.delete("campanha");
    const consulta = outros.toString();
    // `scroll: false` porque fechar o painel não é trocar de página: sem ele a
    // lista volta para o topo, e quem estava no fim de quarenta pedidos perde
    // o lugar — a mesma decisão do seletor de visão.
    router.replace(
      `${base}/solicitacoes${consulta ? `?${consulta}` : ""}`,
      { scroll: false },
    );
  }

  return (
    <Sheet open={aberto} onOpenChange={(v) => (v ? null : fechar())}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto p-0 sm:max-w-[540px]"
      >
        <SheetHeader className="px-6 pt-6 pb-2">
          <SheetTitle className="text-xl">Nova solicitação</SheetTitle>
          <SheetDescription>
            Conte o que você precisa. O time recebe assim que você enviar.
          </SheetDescription>
        </SheetHeader>

        <div className="px-6 pb-8">
          <FormularioDePedido
            key={campanhaInicial ?? "solto"}
            empresas={empresas}
            tipos={tipos}
            campanhas={campanhas}
            campanhaInicial={campanhaInicial}
            aoConcluir={() => {
              fechar();
              // A LISTA ATRÁS JÁ ESTÁ EM ORDEM DO MAIS NOVO PARA O MAIS
              // ANTIGO, então o pedido que acabou de nascer aparece no topo
              // assim que o servidor responder.
              router.refresh();
              toast.success("Solicitação enviada", {
                description: "Já está com o time.",
              });
            }}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
