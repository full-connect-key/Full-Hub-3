export const COMMIT = process.env.NEXT_PUBLIC_COMMIT || "local";

/** ISO do commit, ou string vazia. Serve para a data legível no `title`. */
export const COMMIT_EM = process.env.NEXT_PUBLIC_COMMIT_EM || "";

export function rotuloDaVersao(): string {
  return COMMIT === "local" ? "versão local" : COMMIT;
}

export function quandoFoiPublicado(): string | undefined {
  if (!COMMIT_EM) return undefined;
  const data = new Date(COMMIT_EM);
  if (Number.isNaN(data.getTime())) return undefined;

  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(data);
}
