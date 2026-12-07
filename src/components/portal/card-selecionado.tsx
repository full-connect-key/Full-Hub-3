"use client";

import { createContext, useContext, useMemo, useState } from "react";

type Foco = {
  /** O quadro em foco, contado de zero. */
  card: number;
  escolher: (indice: number) => void;
  /* O PONTO E O TRECHO (0164). A arte, o texto e a conversa são três
     componentes irmãos: quem clica na arte ou grifa o texto guarda aqui, e a
     conversa lê na hora de enviar. `pinos` faz o caminho contrário — a
     conversa diz à arte quais pontos já existem. */
  marcando: boolean;
  marcar: (ligado: boolean) => void;
  ponto: PontoNaArte | null;
  definirPonto: (ponto: PontoNaArte | null) => void;
  trecho: string | null;
  definirTrecho: (trecho: string | null) => void;
  pinos: Pino[];
  definirPinos: (pinos: Pino[]) => void;
  /** A conversa pede ao vídeo que vá a um instante (clique na marca). */
  tempoPedido: number | null;
  pedirTempo: (segundos: number) => void;
};

export type PontoNaArte = {
  x: number;
  y: number;
  card: number;
  /** O instante, em segundos, quando o material é um vídeo (0176). */
  tempo?: number | null;
};
export type Pino = PontoNaArte & { numero: number };

const ContextoDoCard = createContext<Foco | null>(null);

export function CardSelecionado({ children }: { children: React.ReactNode }) {
  const [card, setCard] = useState(0);
  const [marcando, marcar] = useState(false);
  const [ponto, definirPonto] = useState<PontoNaArte | null>(null);
  const [trecho, definirTrecho] = useState<string | null>(null);
  const [pinos, definirPinos] = useState<Pino[]>([]);
  const [tempoPedido, pedirTempo] = useState<number | null>(null);

  const valor = useMemo<Foco>(
    () => ({
      card,
      escolher: setCard,
      marcando,
      marcar,
      ponto,
      definirPonto,
      trecho,
      definirTrecho,
      pinos,
      definirPinos,
      tempoPedido,
      // Um valor levemente diferente a cada pedido: clicar duas vezes na
      // mesma marca precisa mover o vídeo de novo.
      pedirTempo: (segundos: number) =>
        pedirTempo(segundos + Math.random() / 1000),
    }),
    [card, marcando, ponto, trecho, pinos, tempoPedido],
  );

  return (
    <ContextoDoCard.Provider value={valor}>{children}</ContextoDoCard.Provider>
  );
}

/** O foco compartilhado, ou `null` quando a tela não tem provedor. */
export function useCardSelecionado(): Foco | null {
  return useContext(ContextoDoCard);
}
