import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * O CHECK VERDE DE "APROVADO E PROGRAMADO" — pedido do usuário: quando o post
 * foi aprovado e a social já programou, um check dentro de uma bola verde na
 * frente dele, para avisar que foi postado.
 *
 * Antes era um ícone de calendário de 12px, da cor do texto de sucesso: quem
 * não procurava não via. A bola cheia se lê de longe, num calendário inteiro.
 */
export function BolaDePostado({ className }: { className?: string }) {
  return (
    <span
      title="Aprovado e programado"
      className={cn(
        "bg-success text-success-foreground inline-flex size-4 shrink-0 items-center justify-center rounded-full",
        className,
      )}
    >
      <Check aria-hidden className="size-3" strokeWidth={3} />
      <span className="sr-only">Aprovado e programado</span>
    </span>
  );
}
