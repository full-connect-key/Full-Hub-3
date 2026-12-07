"use client";

import { Check } from "lucide-react";

import type { AprovadorDaConta } from "@/app/(interno)/painel/_actions/aprovadores";
import { cn } from "@/lib/utils";

export function SeletorDeAprovadores({
  pessoas,
  valor,
  aoMudar,
  desabilitado,
  id,
  rotulo = "Quem vai aprovar",
}: {
  pessoas: AprovadorDaConta[];
  /** Os ids escolhidos, NA ORDEM em que foram escolhidos. */
  valor: string[];
  aoMudar: (ids: string[]) => void;
  desabilitado?: boolean;
  id?: string;
  rotulo?: string;
}) {
  function alternar(pessoaId: string) {
    aoMudar(
      valor.includes(pessoaId)
        ? valor.filter((x) => x !== pessoaId)
        : [...valor, pessoaId],
    );
  }

  return (
    <div
      id={id}
      role="group"
      aria-label={rotulo}
      className="flex flex-wrap items-center gap-1.5"
    >
      {pessoas.map((pessoa) => {
        const marcada = valor.includes(pessoa.id);
        return (
          <button
            key={pessoa.id}
            type="button"
            disabled={desabilitado}
            onClick={() => alternar(pessoa.id)}
            aria-pressed={marcada}
            className={cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-input bg-card px-3 text-sm transition-colors disabled:opacity-50",
              // O HOVER DO CHIP SOLTO NÃO É `bg-accent`, e a razão é que ele é
              // o chão do chip MARCADO: com os dois iguais, passar o mouse num
              // chip desmarcado o faz parecer escolhido — a cor dizendo duas
              // coisas, que é o que o `DropdownMenuItem` verde da 0127 recusou.
              marcada
                ? "border-accent-strong bg-accent text-accent-foreground font-medium"
                : "hover:bg-muted",
            )}
          >
            {/* O ÍCONE É O SEGUNDO SINAL, e não o único: `aria-pressed` diz o
                estado a quem usa leitor de tela, o par de cor diz a quem vê, e
                o visto diz a quem não separa os dois tons — a regra do chip do
                calendário, onde a cor nunca é o único sinal. */}
            {marcada ? <Check aria-hidden="true" className="size-3.5" /> : null}
            {pessoa.nome}
          </button>
        );
      })}
    </div>
  );
}
