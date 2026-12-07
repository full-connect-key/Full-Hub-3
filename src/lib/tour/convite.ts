import { VERSAO_DO_TOUR, type ProgressoDeTour, type Tour } from "./passos";

export type Convite = "primeiro-acesso" | "lembrete";

export function devoConvidar(
  tourId: string,
  tours: ProgressoDeTour[],
  hoje: string,
): Convite | null {
  const linha = tours.find((t) => t.tourId === tourId);

  // NENHUMA LINHA É O PRIMEIRO ACESSO, e é o caso que o módulo existe para
  // servir. A leitura falha para "nenhuma linha" de propósito (veja
  // `lib/dados/tour.ts`): no pior caso o diálogo volta, que é chato uma vez —
  // o erro contrário esconderia o tutorial de quem acabou de entrar.
  if (!linha) return "primeiro-acesso";

  if (linha.status === "pulado" && linha.finalizadoEm) {
    return diasEntre(linha.finalizadoEm, hoje) === 1 ? "lembrete" : null;
  }

  return null;
}

export function convidaARever(tourId: string, tours: ProgressoDeTour[]): boolean {
  const linha = tours.find((t) => t.tourId === tourId);
  if (!linha || linha.status !== "concluido") return false;
  return linha.versao < (VERSAO_DO_TOUR[tourId] ?? 1);
}

/** Onde a pessoa parou, para o menu de ajuda dizer "retomar" em vez de "fazer". */
export function tourComecado(tourId: string, tours: ProgressoDeTour[]): boolean {
  const linha = tours.find((t) => t.tourId === tourId);
  return Boolean(linha && linha.status === "em_andamento" && linha.passoAtual > 0);
}

export function destaquesDoTour(tour: Tour): string[] {
  const passos = tour.passos;
  if (passos.length < 4) return passos.map((p) => p.titulo);

  const indices = [1, Math.floor(passos.length / 2), passos.length - 1];
  // `Set` porque num tour curto o do meio pode coincidir com o último, e dois
  // cartões iguais lado a lado leem como defeito da tela.
  return [...new Set(indices)].map((i) => passos[i].titulo);
}

/** Dias inteiros entre duas datas em `yyyy-MM-dd`. */
function diasEntre(de: string, ate: string): number {
  const a = Date.parse(`${de.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${ate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}
