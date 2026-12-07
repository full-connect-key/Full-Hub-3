import "server-only";

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export type PreviaDoLink = {
  titulo: string | null;
  descricao: string | null;
  imagem: string | null;
};

const TEMPO_LIMITE = 5000;
/** 512 KB. As metatags vivem no `<head>` — ninguém precisa do corpo inteiro. */
const TETO = 512 * 1024;
const SALTOS = 3;

function ehInterno(ip: string): boolean {
  if (isIP(ip) === 6) {
    const normal = ip.toLowerCase();
    return (
      normal === "::1" ||
      normal === "::" ||
      normal.startsWith("fc") || // único local
      normal.startsWith("fd") ||
      normal.startsWith("fe80") || // link local
      normal.startsWith("::ffff:") // IPv4 disfarçado de IPv6
    );
  }

  const [a, b] = ip.split(".").map(Number);
  if (Number.isNaN(a) || Number.isNaN(b)) return true; // não entendi, não vou
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

/** O endereço é seguro de buscar? Devolve o motivo quando não. */
async function conferir(url: URL): Promise<string | null> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "Só endereços http e https.";
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");

  if (isIP(host)) {
    return ehInterno(host) ? "Endereço de rede interna." : null;
  }

  try {
    // `all: true` PORQUE UM NOME PODE TER VÁRIOS IPs, e basta um interno para
    // o pedido acabar lá dentro — quem escolhe qual usar é o sistema, não nós.
    const enderecos = await lookup(host, { all: true });
    if (enderecos.length === 0) return "Endereço não resolvido.";
    if (enderecos.some((e) => ehInterno(e.address))) {
      return "Endereço de rede interna.";
    }
    return null;
  } catch {
    return "Endereço não resolvido.";
  }
}

/** O conteúdo de uma metatag, por `property` ou por `name`. */
function meta(html: string, chave: string): string | null {
  const padroes = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${chave}["'][^>]*content=["']([^"']*)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${chave}["']`,
      "i",
    ),
  ];

  for (const padrao of padroes) {
    const achado = html.match(padrao);
    if (achado?.[1]) return decodificar(achado[1]).trim() || null;
  }
  return null;
}

function decodificar(texto: string): string {
  return texto
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

async function abrir(
  inicial: URL,
  aceita: string,
): Promise<{ ok: true; resposta: Response; url: URL } | { ok: false; motivo: string }> {
  let url = inicial;

  for (let salto = 0; salto <= SALTOS; salto++) {
    const recusa = await conferir(url);
    if (recusa) return { ok: false, motivo: recusa };

    let resposta: Response;
    try {
      resposta = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TEMPO_LIMITE),
        headers: {
          // O nome do produto, para quem olhar o log do outro lado saber quem
          // bateu.
          "user-agent": "FullHub/1.0 (+prévia de link)",
          accept: aceita,
        },
      });
    } catch {
      return { ok: false, motivo: "O site não respondeu." };
    }

    if (resposta.status >= 300 && resposta.status < 400) {
      const destino = resposta.headers.get("location");
      if (!destino) return { ok: false, motivo: "O site não respondeu." };
      try {
        url = new URL(destino, url);
      } catch {
        return { ok: false, motivo: "O site não respondeu." };
      }
      // O corpo de um 302 não interessa, e deixá-lo pendurado prende o socket
      // até o coletor passar.
      await resposta.body?.cancel().catch(() => {});
      continue;
    }

    if (!resposta.ok) return { ok: false, motivo: "O site não respondeu." };
    return { ok: true, resposta, url };
  }

  // Estourou o teto de saltos: é isto que impede dois endereços apontando um
  // para o outro de prenderem o servidor.
  return { ok: false, motivo: "O site não respondeu." };
}

async function lerAteOTeto(
  resposta: Response,
  teto: number,
): Promise<Uint8Array | null> {
  const leitor = resposta.body?.getReader();
  if (!leitor) return null;

  const pedacos: Uint8Array[] = [];
  let tamanho = 0;
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done || !value) break;
      pedacos.push(value);
      tamanho += value.length;
      if (tamanho >= teto) break;
    }
  } finally {
    await leitor.cancel().catch(() => {});
  }

  const junto = new Uint8Array(Math.min(tamanho, teto));
  let onde = 0;
  for (const p of pedacos) {
    if (onde >= junto.length) break;
    const cabe = Math.min(p.length, junto.length - onde);
    junto.set(p.subarray(0, cabe), onde);
    onde += cabe;
  }
  return junto;
}

export async function buscarMetadados(
  endereco: string,
): Promise<{ ok: true; previa: PreviaDoLink } | { ok: false; motivo: string }> {
  let inicial: URL;
  try {
    inicial = new URL(endereco);
  } catch {
    return { ok: false, motivo: "Endereço inválido." };
  }

  const aberto = await abrir(inicial, "text/html,application/xhtml+xml");
  if (!aberto.ok) return aberto;

  const { resposta, url } = aberto;

  const tipo = resposta.headers.get("content-type") ?? "";
  if (!tipo.includes("html")) {
    await resposta.body?.cancel().catch(() => {});
    return { ok: false, motivo: "O endereço não é uma página." };
  }

  const bytes = await lerAteOTeto(resposta, TETO);
  if (!bytes) return { ok: false, motivo: "O site não respondeu." };

  const html = new TextDecoder().decode(bytes);

  const titulo =
    meta(html, "og:title") ??
    meta(html, "twitter:title") ??
    decodificar(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "").trim() ??
    null;

  const imagem = meta(html, "og:image") ?? meta(html, "twitter:image");

  return {
    ok: true,
    previa: {
      titulo: titulo || null,
      descricao:
        meta(html, "og:description") ??
        meta(html, "twitter:description") ??
        meta(html, "description"),
      // A IMAGEM PODE VIR RELATIVA (`/capa.png`), e uma URL relativa no `src`
      // de um `<img>` do Full Hub apontaria para o Full Hub. Resolver contra
      // a página é o que a faz apontar para o site de onde veio.
      imagem: imagem ? new URL(imagem, url).toString() : null,
    },
  };
}

/** 3 MB. Um poster de filme tem algumas centenas de KB; 40 MB é outra coisa. */
const TETO_DA_IMAGEM = 3 * 1024 * 1024;

const TIPOS_DE_IMAGEM = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

/** A extensão que o arquivo ganha no bucket, a partir do tipo que chegou. */
export function extensaoDoTipo(contentType: string): string {
  const tipo = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (tipo === "image/png") return "png";
  if (tipo === "image/webp") return "webp";
  if (tipo === "image/gif") return "gif";
  return "jpg";
}

export async function baixarImagem(
  endereco: string,
): Promise<{ ok: true; bytes: Uint8Array; tipo: string } | { ok: false; motivo: string }> {
  let inicial: URL;
  try {
    inicial = new URL(endereco);
  } catch {
    return { ok: false, motivo: "Endereço inválido." };
  }

  const aberto = await abrir(inicial, TIPOS_DE_IMAGEM.join(","));
  if (!aberto.ok) return aberto;

  const { resposta } = aberto;

  const bruto = resposta.headers.get("content-type") ?? "";
  const tipo = bruto.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!(TIPOS_DE_IMAGEM as readonly string[]).includes(tipo)) {
    await resposta.body?.cancel().catch(() => {});
    return { ok: false, motivo: "O endereço não é uma imagem." };
  }

  const bytes = await lerAteOTeto(resposta, TETO_DA_IMAGEM);
  if (!bytes || bytes.length === 0) {
    return { ok: false, motivo: "O site não respondeu." };
  }

  return { ok: true, bytes, tipo };
}
