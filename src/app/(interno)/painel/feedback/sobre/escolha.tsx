"use client";

import { useState } from "react";

import { Switch } from "@/components/ui/switch";
import { chamarEMostrar } from "@/lib/acoes/cliente";

import { escolherReceberFeedback } from "../acoes";

export function EscolhaDeFeedback({ recebe }: { recebe: boolean }) {
  const [ligado, setLigado] = useState(recebe);
  const [salvando, setSalvando] = useState(false);

  async function trocar(valor: boolean) {
    // OTIMISTA E COM VOLTA: o interruptor responde ao toque, e se o banco
    // recusar ele volta. Sem a volta, a tela mostraria uma escolha que não foi
    // gravada — que é a regra de "nenhuma escrita pode falhar em silêncio"
    // vista do lado do estado.
    setLigado(valor);
    setSalvando(true);
    const resultado = await chamarEMostrar(() =>
      escolherReceberFeedback({ receber: valor }),
    );
    setSalvando(false);
    if (!resultado.ok) setLigado(!valor);
  }

  return (
    <div className="bg-card border-border flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
      <div className="min-w-0 flex-1">
        <label
          htmlFor="receber-feedback"
          className="text-text-primary text-sm font-medium"
        >
          Receber o feedback de desenvolvimento
        </label>
        <p className="text-text-muted text-xs">
          Dá para desligar e voltar a qualquer momento. Desligado, nenhum
          relatório sobre você é gerado — nem para a gestão ler.
        </p>
      </div>
      <Switch
        id="receber-feedback"
        checked={ligado}
        disabled={salvando}
        onCheckedChange={(v) => void trocar(v)}
      />
    </div>
  );
}
