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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  rotuloDosDias,
  TETO_DE_PECAS,
  type EtapaQueMultiplica,
  type PecasPorEtapa,
} from "@/lib/dominio/workflows";

export function DialogoDePecas({
  etapas,
  onFechar,
  onConfirmar,
  rotulo = "Aplicar",
}: {
  etapas: EtapaQueMultiplica[];
  onFechar: () => void;
  onConfirmar: (pecas: PecasPorEtapa) => void;
  rotulo?: string;
}) {
  const [numeros, setNumeros] = useState<Record<number, string>>(() =>
    Object.fromEntries(etapas.map((etapa) => [etapa.ordem, String(etapa.quantidade)])),
  );

  function confirmar() {
    const pecas: PecasPorEtapa = {};
    for (const etapa of etapas) {
      /* O CAMPO VAZIO É A SUGESTÃO DO MODELO, e nunca zero: o banco recusa
         zero, e quem apagou o campo para digitar outro número não está
         dizendo "nenhuma peça". */
      const escrito = Number(numeros[etapa.ordem]);
      pecas[etapa.ordem] = Number.isFinite(escrito) && escrito >= 1 ? escrito : etapa.quantidade;
    }
    onConfirmar(pecas);
  }

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto) onFechar();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Quantas peças neste mês?</DialogTitle>
          <DialogDescription>
            {/* A CONCORDÂNCIA É ESCRITA À MÃO, e foi a imagem que pegou: com uma
                etapa só a frase saía "uma etapa que entregam". É o "Carrossei 1"
                que `SINGULAR_DO_TIPO` existe para evitar, na frase que a pessoa
                lê antes de confirmar o número. */}
            Este workflow tem{" "}
            {etapas.length === 1
              ? "uma etapa que entrega"
              : `${etapas.length} etapas que entregam`}{" "}
            mais de uma peça. O número do workflow é a sugestão — confirme o deste mês, e cada
            peça nasce como uma sub-etapa. Onde há dias de disparo, cada uma se chama pelo dia em
            que sai.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-3">
          {etapas.map((etapa) => (
            <li key={etapa.ordem} className="flex items-center justify-between gap-3">
              <Label
                htmlFor={`pecas-de-${etapa.ordem}`}
                className="min-w-0 flex-1 flex-col items-start gap-0 text-sm font-normal"
              >
                {/* O NOME NÃO ENCOLHE ATÉ SUMIR: ele é a única coisa que
                    distingue uma linha da outra, e é a última que pode ceder
                    largura — a lição que esta casa já pagou três vezes. */}
                <span className="block truncate">{etapa.nome}</span>
                {etapa.dias.length > 0 ? (
                  <span className="text-text-muted mt-0.5 block text-xs">
                    {rotuloDosDias(etapa.dias)} ·{" "}
                    {(() => {
                      const escrito = Number(numeros[etapa.ordem]);
                      const quantas =
                        Number.isFinite(escrito) && escrito >= 1 ? escrito : etapa.quantidade;
                      const semanas = Math.ceil(quantas / etapa.dias.length);
                      return `cerca de ${semanas} semana${semanas > 1 ? "s" : ""}`;
                    })()}
                  </span>
                ) : null}
              </Label>
              <Input
                id={`pecas-de-${etapa.ordem}`}
                type="number"
                min={1}
                max={TETO_DE_PECAS}
                className="w-24 shrink-0"
                value={numeros[etapa.ordem] ?? String(etapa.quantidade)}
                onChange={(e) =>
                  setNumeros((atual) => ({ ...atual, [etapa.ordem]: e.target.value }))
                }
              />
            </li>
          ))}
        </ul>

        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button onClick={confirmar}>{rotulo}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
