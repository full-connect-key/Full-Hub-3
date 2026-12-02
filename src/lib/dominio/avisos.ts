const TASK = /^\/painel\/gestao-tasks\/([0-9a-f-]{36})/;

export function destinoDoAviso(
  link: string | null,
  souGestor: boolean,
): string | null {
  if (!link || souGestor) return link;

  const task = TASK.exec(link);
  if (task) return `/painel/minhas-tasks?task=${task[1]}`;

  // A lista de demandas e a fila de aval são da gestão: sem id para abrir, o
  // lugar de quem executa é a própria pauta.
  if (link.startsWith("/painel/gestao-tasks")) return "/painel/minhas-tasks";

  return link;
}
