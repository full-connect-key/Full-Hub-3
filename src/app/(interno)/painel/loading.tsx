import { Skeleton } from "@/components/ui/skeleton";

/**
 * A aba troca na hora do clique; o esqueleto segura o lugar enquanto o
 * servidor monta a tela (antes, o clique parecia não fazer nada).
 */
export default function Carregando() {
  return (
    <div aria-busy="true" aria-label="Carregando" className="space-y-4 p-6">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}
