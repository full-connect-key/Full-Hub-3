import { SITE_URL } from "@/lib/env";

export type Mensagem = {
  assunto: string;
  html: string;
  texto: string;
};

/** Escapa o que vem do banco antes de virar HTML. */
function escapar(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function enderecoDe(rota: string): string {
  return new URL(rota, SITE_URL).toString();
}

function montar({
  assunto,
  titulo,
  linhas,
  acao,
}: {
  assunto: string;
  titulo: string;
  linhas: string[];
  acao?: { rotulo: string; url: string };
}): Mensagem {
  const corpoHtml = linhas
    .map((l) => `<p style="margin:0 0 12px;line-height:1.5">${escapar(l)}</p>`)
    .join("\n");

  const acaoHtml = acao
    ? `<p style="margin:24px 0 0"><a href="${escapar(acao.url)}">${escapar(acao.rotulo)}</a></p>`
    : "";

  const html = [
    `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;max-width:560px">`,
    `<h1 style="font-size:18px;margin:0 0 16px">${escapar(titulo)}</h1>`,
    corpoHtml,
    acaoHtml,
    `<hr style="margin:32px 0 12px;border:0;border-top:1px solid" />`,
    `<p style="margin:0;font-size:13px">Full Hub — Full Connect Key</p>`,
    `</div>`,
  ]
    .filter(Boolean)
    .join("\n");

  const texto = [
    titulo,
    "",
    ...linhas,
    ...(acao ? ["", `${acao.rotulo}: ${acao.url}`] : []),
    "",
    "—",
    "Full Hub — Full Connect Key",
  ].join("\n");

  return { assunto, html, texto };
}

export function materialParaAprovar(dados: {
  titulo: string;
  /** "post" e "material" — a palavra que o cliente usa, nunca "subtarefa". */
  oQueE: string;
  rota: string;
}): Mensagem {
  const url = enderecoDe(dados.rota);
  return montar({
    assunto: `Novo material para aprovar: ${dados.titulo}`,
    titulo: "Tem material esperando você",
    linhas: [
      `A Full Connect Key enviou ${dados.oQueE} para a sua aprovação: “${dados.titulo}”.`,
      "Você pode aprovar, pedir ajustes ou recusar direto no portal.",
    ],
    acao: { rotulo: "Abrir no portal", url },
  });
}

const DECISOES: Record<string, { rotulo: string; frase: string }> = {
  aprovada: { rotulo: "aprovou", frase: "Está liberado para seguir." },
  ajustes_solicitados: {
    rotulo: "pediu ajustes",
    frase: "O material volta para a produção.",
  },
  rejeitada: { rotulo: "recusou", frase: "O material não segue como está." },
};

export function clienteDecidiu(dados: {
  cliente: string;
  titulo: string;
  decisao: string;
  comentario: string | null;
  rota: string;
}): Mensagem {
  const d = DECISOES[dados.decisao] ?? {
    rotulo: "respondeu",
    frase: "Confira no painel.",
  };

  const linhas = [`${dados.cliente} ${d.rotulo} “${dados.titulo}”.`, d.frase];
  // O MOTIVO VAI NO CORPO, e não só no painel: quem recebe um "pediu ajustes"
  // sem saber o que ajustar abre a tela para descobrir uma linha de texto.
  if (dados.comentario) linhas.push(`O que ele escreveu: “${dados.comentario}”`);

  return montar({
    assunto: `${dados.cliente} ${d.rotulo}: ${dados.titulo}`,
    titulo: `O cliente ${d.rotulo}`,
    linhas,
    acao: { rotulo: "Abrir no painel", url: enderecoDe(dados.rota) },
  });
}

export function comentarioNovo(dados: {
  autor: string;
  titulo: string;
  rota: string;
}): Mensagem {
  return montar({
    assunto: `Novo comentário em: ${dados.titulo}`,
    titulo: "Tem comentário novo",
    linhas: [
      `${dados.autor} comentou em “${dados.titulo}”.`,
      "O texto está no portal, junto com o material.",
    ],
    acao: { rotulo: "Ler no portal", url: enderecoDe(dados.rota) },
  });
}
