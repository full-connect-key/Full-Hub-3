import { AlertTriangle } from "lucide-react";

export function AvisoDeFeriado({
  data,
  feriados,
  feriadosDoCliente,
}: {
  /** A data escolhida, em `yyyy-MM-dd`, ou vazio. */
  data: string | null | undefined;
  /** O mapa data → nome do feriado da agência, montado por quem renderiza. */
  feriados: Record<string, string>;
  feriadosDoCliente?: Record<string, string>;
}) {
  const nome = data ? feriados[data] : undefined;
  const doCliente = data && !nome ? feriadosDoCliente?.[data] : undefined;
  if (!nome && !doCliente) return null;

  return (
    <p className="text-warning flex items-start gap-1.5 text-xs">
      <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      {nome ? (
        <span>Feriado: {nome} — a equipe não trabalha neste dia.</span>
      ) : (
        <span>
          Feriado do cliente: {doCliente} — a agência trabalha, mas a conta não
          responde neste dia.
        </span>
      )}
    </p>
  );
}

export function mapaDeFeriados(
  lista: { data: string; nome: string }[],
): Record<string, string> {
  const mapa: Record<string, string> = {};
  for (const feriado of lista) mapa[feriado.data] = feriado.nome;
  return mapa;
}
