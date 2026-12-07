import type { ReactNode } from "react";

import type { ColunaDoQuadro } from "@/lib/dominio/solicitacoes";

const PILULA_DA_COLUNA: Record<string, string> = {
  nova: "bg-status-marca text-status-marca-foreground",
  analise: "bg-status-marca text-status-marca-foreground",
  em_analise: "bg-status-atencao text-status-atencao-foreground",
  ajustes: "bg-status-atencao text-status-atencao-foreground",
  em_andamento: "bg-status-laranja text-status-laranja-foreground",
  producao: "bg-status-laranja text-status-laranja-foreground",
  concluida: "bg-status-positivo text-status-positivo-foreground",
  entregue: "bg-status-positivo text-status-positivo-foreground",
  recusada: "bg-status-negativo text-status-negativo-foreground",
  recusado: "bg-status-negativo text-status-negativo-foreground",
};

export function QuadroDePedidos<T>({
  colunas,
  itens,
  colunaDe,
  idDe,
  card,
  teto,
}: {
  colunas: ColunaDoQuadro[];
  itens: T[];
  /** Em que coluna este item cai. */
  colunaDe: (item: T) => string;
  idDe: (item: T) => string;
  card: (item: T) => ReactNode;
  /** Quantos cards uma coluna `encerrada` desenha. */
  teto: number;
}) {
  const porColuna = new Map<string, T[]>(colunas.map((c) => [c.chave, []]));
  for (const item of itens) porColuna.get(colunaDe(item))?.push(item);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {colunas.map((coluna) => {
        const todos = porColuna.get(coluna.chave) ?? [];

        // A COLUNA ENCERRADA MOSTRA OS MAIS NOVOS, e é por isso que o teto
        // corta o fim e não o começo: a lista chega na ordem que a tela
        // escolheu, e `encerrada` diz que, nesta coluna, aquela ordem é a
        // inversa da que interessa.
        const ordenados = coluna.encerrada ? [...todos].reverse() : todos;
        const visiveis = coluna.encerrada
          ? ordenados.slice(0, teto)
          : ordenados;
        const cortados = todos.length - visiveis.length;

        return (
          <section
            key={coluna.chave}
            aria-labelledby={`coluna-${coluna.chave}`}
            /* `min-w-0` porque uma célula de grade não encolhe abaixo do
               conteúdo dela por padrão: sem isso, um título comprido num card
               empurra a coluna e desalinha as outras quatro. É a coluna de
               domingo do Cronograma pela enésima vez. */
            className="bg-muted flex min-w-0 flex-col rounded-2xl p-2.5"
          >
            <header className="flex items-center justify-between gap-2 px-0.5 pb-3">
              <h3
                id={`coluna-${coluna.chave}`}
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  PILULA_DA_COLUNA[coluna.chave] ?? "bg-card text-text-secondary"
                }`}
              >
                {coluna.titulo}
              </h3>
              {/* A CONTAGEM É DA COLUNA INTEIRA, nunca do que o teto deixou
                  desenhado: ela é o número que a pessoa reconcilia com a
                  lista, e cortá-la junto esconderia o corte. */}
              <span className="bg-card text-text-secondary rounded-full px-2 py-0.5 text-xs font-bold tabular-nums">
                {todos.length}
              </span>
            </header>

            <ul className="flex min-w-0 flex-col gap-2.5 px-0.5 pb-1">
              {visiveis.length === 0 ? (
                <li className="text-text-muted bg-card rounded-card border border-dashed px-2 py-5 text-center text-xs font-semibold">
                  {coluna.vazio}
                </li>
              ) : (
                visiveis.map((item) => <li key={idDe(item)}>{card(item)}</li>)
              )}

              {cortados > 0 ? (
                <li className="text-text-muted px-1.5 pt-0.5 text-xs font-medium">
                  e mais {cortados}{" "}
                  {cortados === 1 ? "pedido antes" : "pedidos antes"}
                </li>
              ) : null}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
