"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function NomeEditavel({
  valor,
  podeEditar,
  aoGravar,
  rotulo,
  placeholder,
  className,
  autoFocus,
  comoTexto,
}: {
  valor: string;
  podeEditar: boolean;
  /** Devolve a mensagem de erro, ou nada quando gravou. */
  aoGravar: (valor: string) => Promise<string | null>;
  /** O rótulo acessível. O campo não tem `<Label>` ao lado: ele É o nome. */
  rotulo: string;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  /** Como desenhar quando não dá para editar. O padrão é um `<span>`. */
  comoTexto?: (texto: string) => React.ReactNode;
}) {
  const [texto, setTexto] = useState(valor);
  const pendente = useRef<ReturnType<typeof setTimeout> | null>(null);
  // O ÚLTIMO VALOR GRAVADO, e não a prop: entre a gravação e o `refresh` do
  // servidor a prop ainda é a antiga, e sem isto o `blur` seguinte mandaria
  // de novo exatamente o que acabou de ser gravado.
  const gravado = useRef(valor);

  const gravar = useCallback(
    async (novo: string) => {
      const limpo = novo.trim();
      if (limpo === gravado.current.trim()) return;
      gravado.current = limpo;
      const erro = await aoGravar(limpo);
      if (erro) gravado.current = valor;
    },
    [aoGravar, valor],
  );

  useEffect(() => {
    return () => {
      if (pendente.current) clearTimeout(pendente.current);
    };
  }, []);

  if (!podeEditar) {
    return comoTexto ? (
      comoTexto(valor)
    ) : (
      <span className={className}>{valor}</span>
    );
  }

  return (
    <Input
      value={texto}
      autoFocus={autoFocus}
      placeholder={placeholder}
      aria-label={rotulo}
      className={cn(
        "h-auto border-transparent px-2 py-1 shadow-none",
        className,
      )}
      onChange={(e) => {
        const novo = e.target.value;
        setTexto(novo);
        if (pendente.current) clearTimeout(pendente.current);
        pendente.current = setTimeout(() => void gravar(novo), 600);
      }}
      onBlur={() => {
        if (pendente.current) clearTimeout(pendente.current);
        void gravar(texto);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}
