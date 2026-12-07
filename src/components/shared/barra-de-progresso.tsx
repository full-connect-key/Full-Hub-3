import { cn } from "@/lib/utils";

export function BarraDeProgresso({
  valor,
  total,
  rotulo,
  className,
  tom = "marca",
  rotuloOculto = false,
  nome,
}: {
  valor: number;
  total: number;
  /** O texto ao lado. Sem ele a barra vira enfeite. */
  rotulo: string;
  className?: string;
  /** `sucesso` quando está completa — o verde diz "acabou" sem precisar ler. */
  tom?: "marca" | "sucesso";
  rotuloOculto?: boolean;
  nome?: string;
}) {
  // Total zero daria NaN, que o navegador renderiza como largura inválida.
  const percentual = total > 0 ? Math.round((valor / total) * 100) : 0;

  return (
    <div className={cn("space-y-1", className)}>
      <div
        role="progressbar"
        aria-label={nome ?? "Progresso"}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={valor}
        aria-valuetext={rotulo}
        className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-300",
            tom === "sucesso" ? "bg-success" : "bg-accent-strong",
          )}
          style={{ width: `${percentual}%` }}
        />
      </div>
      {rotuloOculto ? null : (
        <p className="text-text-muted text-xs tabular-nums">{rotulo}</p>
      )}
    </div>
  );
}
