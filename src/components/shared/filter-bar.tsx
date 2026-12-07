"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LogoDaConta } from "@/components/shared/logo-da-conta";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";

export type SelectFilter = {
  id: string;
  label: string;
  value: string;
  options: {
    value: string;
    label: string;
    avatar?: {
      nome: string;
      src: string | null;
      forma?: "pessoa" | "conta";
    };
  }[];
  onChange: (value: string) => void;
  /** Rótulo da opção que não filtra nada. */
  allLabel?: string;
};

export type ChipFilter = {
  id: string;
  label: string;
  active: boolean;
  onToggle: () => void;
};

/** Valor usado para "sem filtro". O Select do Radix não aceita valor vazio. */
export const SEM_FILTRO = "__todos__";

export function FilterBar({
  selects = [],
  chips = [],
  onClear,
  children,
  className,
}: {
  selects?: SelectFilter[];
  chips?: ChipFilter[];
  onClear?: () => void;
  children?: ReactNode;
  className?: string;
}) {
  const algumAtivo =
    selects.some((filtro) => filtro.value !== SEM_FILTRO && filtro.value !== "") ||
    chips.some((chip) => chip.active);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {selects.map((filtro) => (
        <Select key={filtro.id} value={filtro.value || SEM_FILTRO} onValueChange={filtro.onChange}>
          <SelectTrigger size="sm" aria-label={filtro.label}>
            <SelectValue placeholder={filtro.label} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SEM_FILTRO}>{filtro.allLabel ?? filtro.label}</SelectItem>
            {filtro.options.map((opcao) => (
              // `textValue` é obrigatório quando o item deixa de ser texto
              // puro: é por ele que a busca por tecla do Radix acha a opção.
              <SelectItem key={opcao.value} value={opcao.value} textValue={opcao.label}>
                {opcao.avatar ? (
                  <span className="flex items-center gap-2">
                    {opcao.avatar.forma === "conta" ? (
                      <LogoDaConta
                        tamanho="xs"
                        nome={opcao.avatar.nome}
                        src={opcao.avatar.src}
                      />
                    ) : (
                      <UserAvatar
                        size="xs"
                        tooltip={false}
                        name={opcao.avatar.nome}
                        src={opcao.avatar.src}
                      />
                    )}
                    {opcao.label}
                  </span>
                ) : (
                  opcao.label
                )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}

      {chips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          onClick={chip.onToggle}
          aria-pressed={chip.active}
          className={cn(
            "focus-visible:ring-ring/50 inline-flex h-8 items-center rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:ring-[3px] focus-visible:outline-none",
            chip.active
              ? "border-blue-muted bg-accent text-accent-strong"
              : // `border-input` NO DESLIGADO, e é a mesma conta do botão
                // `outline`: sem ele o chip herda `--border` (1,07:1 sobre a
                // página) e o contorno de um controle não se vê. O ligado
                // tem a cor do `--accent` para carregar, e não precisa.
                "border-input text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          )}
        >
          {chip.label}
        </button>
      ))}

      {children}

      {algumAtivo && onClear ? (
        <Button variant="ghost" size="sm" onClick={onClear}>
          <X aria-hidden />
          Limpar filtros
        </Button>
      ) : null}
    </div>
  );
}
