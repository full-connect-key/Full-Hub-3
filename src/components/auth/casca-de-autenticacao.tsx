"use client";

import { createContext, useContext, useState } from "react";

import { FundoDaPorta } from "@/components/auth/fundo-da-porta";
import { SimboloDaMarca } from "@/components/shared/logo";
import { cn } from "@/lib/utils";

type Publico = "colaborador" | "cliente";

const ContextoDoPublico = createContext<{
  publico: Publico;
  escolher: (p: Publico) => void;
} | null>(null);

const FRASES: Record<Publico, string> = {
  colaborador: "Use o e-mail que a Full cadastrou para você.",
  cliente: "O que a Full está produzindo para você espera do outro lado.",
};

export function SeletorDePublico({ className }: { className?: string }) {
  const contexto = useContext(ContextoDoPublico);
  if (!contexto) return null;

  const { publico, escolher } = contexto;

  return (
    <div
      role="group"
      aria-label="Quem está entrando"
      className={cn(
        "bg-auth-pill border-vidro-borda flex gap-1 rounded-full border p-1",
        className,
      )}
    >
      {(
        [
          ["cliente", "Cliente"],
          ["colaborador", "Colaborador"],
        ] as const
      ).map(([valor, rotulo]) => (
        <button
          key={valor}
          type="button"
          onClick={() => escolher(valor)}
          aria-pressed={publico === valor}
          className={cn(
            "flex-1 rounded-full px-3 py-[10px] text-[13.5px] font-medium transition-colors",
            publico === valor
              ? "bg-brand-blue text-brand-foreground"
              : "text-auth-apoio hover:text-auth-texto",
          )}
        >
          {rotulo}
        </button>
      ))}
    </div>
  );
}

/**
 * A frase que o seletor troca. Fora do login ela não existe — as outras três
 * telas não têm seletor, e uma frase que nunca muda não precisa de contexto.
 */
export function FraseDoPublico() {
  const contexto = useContext(ContextoDoPublico);
  return (
    <p className="text-auth-apoio mt-[11px] text-sm leading-relaxed">
      {FRASES[contexto?.publico ?? "colaborador"]}
    </p>
  );
}

export function CascaDeAutenticacao({
  children,
}: {
  children: React.ReactNode;
}) {
  // Colaborador abre a tela porque é quem entra todo dia; o cliente entra uma
  // vez por semana. A escolha não é lembrada de propósito: guardá-la no
  // navegador faria a tela abrir com a frase do outro público num computador
  // compartilhado, que é justamente onde o cliente costuma entrar.
  const [publico, escolher] = useState<Publico>("colaborador");

  return (
    <ContextoDoPublico.Provider value={{ publico, escolher }}>
      <div className="bg-auth-fundo relative flex min-h-dvh items-center justify-center px-4 py-7">
        <FundoDaPorta />

        <main className="relative w-full max-w-[452px]">
          <div className="bg-vidro border-vidro-borda vidro-da-porta flex flex-col gap-[22px] rounded-[22px] border px-6 pt-[34px] pb-[30px] text-center backdrop-blur-[32px] backdrop-saturate-150 sm:gap-[26px] sm:rounded-[26px] sm:px-[42px] sm:pt-[46px] sm:pb-[38px]">
            <SimboloDaMarca
              sobreEscuro
              className="simbolo-da-porta mx-auto size-13 sm:size-[62px]"
            />
            {children}
          </div>
        </main>
      </div>
    </ContextoDoPublico.Provider>
  );
}
