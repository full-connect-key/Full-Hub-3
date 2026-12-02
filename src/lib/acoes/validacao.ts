import "server-only";

import type { ZodError, ZodIssue } from "zod";

export type RotulosDeCampo = Record<string, string>;

const PARECE_DO_ZOD = /^(Invalid|Too (small|big)|Unrecognized|Required|Expected)\b/;

function caminho(issue: ZodIssue): string {
  return issue.path.map((p) => String(p)).join(".");
}

/** "link_entrega" → "link entrega". Último recurso, quando não há rótulo. */
function legivel(chave: string): string {
  return chave.replace(/[._]/g, " ").trim();
}

function rotuloDe(issue: ZodIssue, rotulos: RotulosDeCampo): string {
  if (issue.path.length === 0) return "";

  const ultima = String(issue.path[issue.path.length - 1]);

  if (issue.path.length === 1) return rotulos[ultima] ?? legivel(ultima);

  // Duas chaves possíveis, e a útil é a segunda: o caminho real traz o índice
  // (`subtarefas.0.titulo`), e um mapa com uma entrada por posição seria um
  // mapa infinito. `subtarefas.titulo` é o que alguém escreve à mão.
  const semIndices = issue.path.filter((p) => typeof p !== "number").join(".");
  const base = rotulos[caminho(issue)] ?? rotulos[semIndices] ?? legivel(ultima);

  // A posição na lista, contada de 1 — ninguém chama a primeira de "zero".
  const indice = issue.path.findIndex((p) => typeof p === "number");
  if (indice <= 0) return base;

  const lista = String(issue.path[indice - 1]);
  const numero = Number(issue.path[indice]) + 1;
  return `${base} (${rotulos[lista] ?? legivel(lista)} ${numero})`;
}

function valorEm(dados: unknown, issue: ZodIssue): unknown {
  let atual: unknown = dados;
  for (const parte of issue.path) {
    if (atual === null || atual === undefined) return undefined;
    if (typeof atual !== "object") return undefined;
    atual = (atual as Record<string | number, unknown>)[parte as string | number];
  }
  return atual;
}

/** O campo não estava lá. String vazia NÃO conta: aí a nossa mensagem serve. */
function ehCampoFaltando(dados: unknown, issue: ZodIssue): boolean {
  if (issue.code !== "invalid_type") return false;
  const valor = valorEm(dados, issue);
  return valor === undefined || valor === null;
}

export function mensagemDeValidacao(
  erro: ZodError,
  dados: unknown,
  fallback: string,
  rotulos: RotulosDeCampo = {},
): string {
  const faltando = erro.issues.filter((i) => ehCampoFaltando(dados, i));

  if (faltando.length > 0) {
    const nomes = [...new Set(faltando.map((i) => rotuloDe(i, rotulos)).filter(Boolean))];
    if (nomes.length === 1) return `Faltou preencher: ${nomes[0]}.`;
    if (nomes.length > 1) {
      const ultimo = nomes.pop();
      return `Faltou preencher: ${nomes.join(", ")} e ${ultimo}.`;
    }
  }

  const issue = erro.issues[0];
  if (!issue) return fallback;

  if (issue.message && !PARECE_DO_ZOD.test(issue.message)) return issue.message;

  // Sobrou texto interno do zod. Não vai para a tela.
  const rotulo = rotuloDe(issue, rotulos);
  return rotulo ? `${fallback} Confira o campo: ${rotulo}.` : fallback;
}

export function recusaDeValidacao(
  acao: string,
  erro: ZodError,
  dados: unknown,
  fallback: string,
  rotulos: RotulosDeCampo = {},
): string {
  console.error(
    `[acao:${acao}] dados recusados pela validacao:`,
    erro.issues.map((i) => ({ campo: caminho(i), code: i.code, message: i.message })),
  );
  return mensagemDeValidacao(erro, dados, fallback, rotulos);
}
