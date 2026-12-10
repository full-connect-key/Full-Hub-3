"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

export type AreaDoAjuste = "conteudo" | "arte" | "ambos";

const AREAS: [AreaDoAjuste, string][] = [
  ["conteudo", "Conteúdo"],
  ["arte", "Layout"],
  ["ambos", "Conteúdo e layout"],
];

/**
 * QUEM FAZ O AJUSTE pedido no aval interno (0238): a mesma escolha que o
 * cliente tem no portal, com as palavras da equipe. O ajuste volta como etapa
 * para quem faz o conteúdo, para quem faz o layout, ou para os dois.
 */
export function EscolhaDaArea({
  valor,
  aoMudar,
}: {
  valor: AreaDoAjuste | null;
  aoMudar: (area: AreaDoAjuste) => void;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">Qual área faz o ajuste?</p>
      <div
        role="group"
        aria-label="Qual área faz o ajuste"
        className="bg-muted inline-flex flex-wrap rounded-lg p-0.5 text-sm"
      >
        {AREAS.map(([chave, rotulo]) => (
          <button
            key={chave}
            type="button"
            aria-pressed={valor === chave}
            onClick={() => aoMudar(chave)}
            className={
              valor === chave
                ? "bg-action text-action-foreground rounded-md px-3 py-1.5 font-medium"
                : "text-text-secondary rounded-md px-3 py-1.5 font-medium"
            }
          >
            {rotulo}
          </button>
        ))}
      </div>
    </div>
  );
}

/** O pedido de ajuste do aval interno de um post: a área e o motivo. */
export function PedirAjusteInterno({
  aberto,
  aoFechar,
  aoEnviar,
  carregando,
}: {
  aberto: boolean;
  aoFechar: () => void;
  aoEnviar: (motivo: string, area: AreaDoAjuste) => void;
  carregando: boolean;
}) {
  const [motivo, setMotivo] = useState("");
  const [area, setArea] = useState<AreaDoAjuste | null>(null);

  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>O que precisa ser ajustado?</DialogTitle>
          <DialogDescription>
            O ajuste volta como etapa para a área escolhida, com este texto.
          </DialogDescription>
        </DialogHeader>
        <EscolhaDaArea valor={area} aoMudar={setArea} />
        <Textarea
          rows={4}
          value={motivo}
          onChange={(evento) => setMotivo(evento.target.value)}
          placeholder="Trocar a cor do fundo para o azul da marca."
        />
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            disabled={carregando || area === null || motivo.trim().length === 0}
            onClick={() => area && aoEnviar(motivo.trim(), area)}
          >
            Enviar pedido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
