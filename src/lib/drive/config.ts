import "server-only";

function doJson(campo: "client_email" | "private_key"): string {
  const cru = (process.env.API_GOOGLE_DRIVE ?? "").trim();
  if (!cru.startsWith("{")) return "";
  try {
    const valor = (JSON.parse(cru) as Record<string, unknown>)[campo];
    return typeof valor === "string" ? valor : "";
  } catch {
    return "";
  }
}

/** O e-mail da conta de serviço (`...@...iam.gserviceaccount.com`). */
export function contaDeServico(): string {
  return (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || doJson("client_email")).trim();
}

export function chavePrivada(): string {
  return (process.env.GOOGLE_PRIVATE_KEY || doJson("private_key"))
    .replace(/\\n/g, "\n")
    .trim();
}

export function driveCompartilhado(): string {
  return (process.env.GOOGLE_DRIVE_ID ?? "").trim();
}

export function pastaRaiz(): string {
  return (process.env.GOOGLE_DRIVE_PASTA_RAIZ ?? "").trim() || driveCompartilhado();
}

/** Dá para falar com o Drive? */
export function driveConfigurado(): boolean {
  return (
    contaDeServico().length > 0 &&
    chavePrivada().length > 0 &&
    driveCompartilhado().length > 0
  );
}

/** O que falta, para a tela de status dizer qual das três. */
export function faltandoNoDrive(): string[] {
  const faltando: string[] = [];
  if (!contaDeServico()) faltando.push("GOOGLE_SERVICE_ACCOUNT_EMAIL");
  if (!chavePrivada()) faltando.push("GOOGLE_PRIVATE_KEY");
  if (!driveCompartilhado()) faltando.push("GOOGLE_DRIVE_ID");
  return faltando;
}

export function nomeDePasta(bruto: string): string {
  const limpo = bruto
    .replace(/[/\\]/g, "-")
    .replace(/['"]/g, "")
    // Caractere de controle vira espaço: ele não aparece na tela e deixa dois
    // nomes visualmente idênticos serem pastas diferentes.
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    // O Drive aceita até 32.767 caracteres; o limite prático é a tela de quem
    // procura, e uma pasta com duzentos caracteres não cabe em lugar nenhum.
    .slice(0, 120)
    .trim();

  return limpo || "Sem nome";
}

export function escaparParaBusca(valor: string): string {
  return valor.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}
