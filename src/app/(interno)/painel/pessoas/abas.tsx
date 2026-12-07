"use client";

import { Building2, Users } from "lucide-react";

import { BarraDeContexto, type SecaoDoModulo } from "@/components/shared/barra-de-contexto";

import { ABAS, type Aba } from "./vocabulario";

export type { Aba };

const ROTULOS: Record<Aba, { rotulo: string; Icone: typeof Users }> = {
  clientes: { rotulo: "Clientes", Icone: Building2 },
  equipe: { rotulo: "Equipe", Icone: Users },
};

export function AbasDePessoas({ atual, acoes }: { atual: Aba; acoes?: React.ReactNode }) {
  const secoes: SecaoDoModulo<Aba>[] = ABAS.map((aba) => ({ chave: aba, ...ROTULOS[aba] }));

  return (
    <BarraDeContexto
      rotuloAcessivel="Seções de Gestão de Pessoas"
      titulo="Gestão de Pessoas"
      atual={atual}
      secoes={secoes}
      acoes={acoes}
    />
  );
}
