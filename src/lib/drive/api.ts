import "server-only";

import { createSign } from "node:crypto";

import {
  chavePrivada,
  contaDeServico,
  driveCompartilhado,
  driveConfigurado,
  escaparParaBusca,
  nomeDePasta,
} from "./config";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_URL = "https://www.googleapis.com/drive/v3/files";
const TIPO_PASTA = "application/vnd.google-apps.folder";

const ESCOPO = "https://www.googleapis.com/auth/drive.file";

const TEMPO_LIMITE_MS = 10000;

/** O token dura uma hora; guardar evita uma ida ao Google por pasta criada. */
let tokenEmCache: { valor: string; expiraEm: number } | null = null;

function base64url(entrada: Buffer | string): string {
  return Buffer.from(entrada)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function token(): Promise<string> {
  const agora = Math.floor(Date.now() / 1000);

  // 60 segundos de folga: um token que expira no meio da requisição volta
  // como 401, e o erro fala de autorização e não de relógio.
  if (tokenEmCache && tokenEmCache.expiraEm > agora + 60) return tokenEmCache.valor;

  const cabecalho = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const corpo = base64url(
    JSON.stringify({
      iss: contaDeServico(),
      scope: ESCOPO,
      aud: TOKEN_URL,
      iat: agora,
      exp: agora + 3600,
    }),
  );

  const assinatura = createSign("RSA-SHA256")
    .update(`${cabecalho}.${corpo}`)
    .sign(chavePrivada());

  const jwt = `${cabecalho}.${corpo}.${base64url(assinatura)}`;

  const resposta = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
  });

  if (!resposta.ok) {
    throw new Error(
      `Google recusou a conta de serviço: HTTP ${resposta.status} ${(await resposta.text()).slice(0, 300)}`,
    );
  }

  const dados = (await resposta.json()) as { access_token: string; expires_in: number };
  tokenEmCache = { valor: dados.access_token, expiraEm: agora + dados.expires_in };
  return dados.access_token;
}

export type PastaNoDrive = { id: string; url: string };

function urlDaPasta(id: string): string {
  return `https://drive.google.com/drive/folders/${id}`;
}

export async function acharPasta(
  nome: string,
  dentroDe: string,
): Promise<PastaNoDrive | null> {
  const consulta = [
    `name = '${escaparParaBusca(nomeDePasta(nome))}'`,
    `'${escaparParaBusca(dentroDe)}' in parents`,
    `mimeType = '${TIPO_PASTA}'`,
    "trashed = false",
  ].join(" and ");

  const url = new URL(DRIVE_URL);
  url.searchParams.set("q", consulta);
  url.searchParams.set("fields", "files(id,name)");
  url.searchParams.set("pageSize", "1");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");
  url.searchParams.set("corpora", "drive");
  url.searchParams.set("driveId", driveCompartilhado());

  const resposta = await fetch(url, {
    headers: { Authorization: `Bearer ${await token()}` },
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
  });

  if (!resposta.ok) {
    throw new Error(
      `Drive recusou a busca: HTTP ${resposta.status} ${(await resposta.text()).slice(0, 300)}`,
    );
  }

  const dados = (await resposta.json()) as { files?: { id: string }[] };
  const achada = dados.files?.[0];
  return achada ? { id: achada.id, url: urlDaPasta(achada.id) } : null;
}

/** Cria a pasta. Não pergunta se já existe — quem pergunta é quem chama. */
export async function criarPasta(
  nome: string,
  dentroDe: string,
): Promise<PastaNoDrive> {
  const url = new URL(DRIVE_URL);
  url.searchParams.set("fields", "id");
  url.searchParams.set("supportsAllDrives", "true");

  const resposta = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await token()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: nomeDePasta(nome),
      mimeType: TIPO_PASTA,
      parents: [dentroDe],
    }),
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
  });

  if (!resposta.ok) {
    throw new Error(
      `Drive recusou criar a pasta: HTTP ${resposta.status} ${(await resposta.text()).slice(0, 300)}`,
    );
  }

  const dados = (await resposta.json()) as { id: string };
  return { id: dados.id, url: urlDaPasta(dados.id) };
}

export async function acharOuCriarPasta(
  nome: string,
  dentroDe: string,
): Promise<PastaNoDrive> {
  if (!driveConfigurado()) {
    throw new Error("Google Drive não configurado.");
  }

  return (await acharPasta(nome, dentroDe)) ?? (await criarPasta(nome, dentroDe));
}
