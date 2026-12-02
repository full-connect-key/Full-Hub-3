"use client";

import { BadgeCheck, ChartColumn, Hourglass, Scale } from "lucide-react";

import { BarraDeContexto, type SecaoDoModulo } from "@/components/shared/barra-de-contexto";
import { ABAS_DE_METRICA, ROTULOS_DE_ABA, type AbaDeMetrica } from "@/lib/dominio/metricas";

const ICONES: Record<AbaDeMetrica, typeof ChartColumn> = {
  producao: ChartColumn,
  tempo: Hourglass,
  equipe: Scale,
  qualidade: BadgeCheck,
};

export function AbasDeMetrica({ atual }: { atual: AbaDeMetrica }) {
  const secoes: SecaoDoModulo<AbaDeMetrica>[] = ABAS_DE_METRICA.map((aba) => ({
    chave: aba,
    rotulo: ROTULOS_DE_ABA[aba],
    Icone: ICONES[aba],
  }));

  return (
    <BarraDeContexto
      rotuloAcessivel="Seções das Métricas"
      titulo="Métricas"
      atual={atual}
      secoes={secoes}
      // O filtro de cliente é só da Produção: a 0035 não recebe cliente nas
      // outras quatro, e levá-lo junto deixaria na URL um parâmetro que a tela
      // ignora — o tipo de coisa que faz alguém mandar um link achando que
      // mandou o recorte.
      limparAoSair={(destino) => (destino === "producao" ? [] : ["cliente"])}
    />
  );
}
