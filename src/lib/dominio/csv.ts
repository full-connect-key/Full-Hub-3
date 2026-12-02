export function linhaCSV(campos: (string | number | null | undefined)[]): string {
  return campos
    .map((campo) => {
      if (campo === null || campo === undefined) return "";
      const texto = String(campo);
      if (/[";\n]/.test(texto)) return `"${texto.replace(/"/g, '""')}"`;
      return texto;
    })
    .join(";");
}

export function montarCSV(cabecalho: string[], linhas: (string | number | null)[][]): string {
  return "﻿" + [linhaCSV(cabecalho), ...linhas.map(linhaCSV)].join("\n");
}

export function lerCSV(texto: string): string[][] {
  const limpo = texto.replace(/^﻿/, "").replace(/\r\n?/g, "\n").trim();
  if (limpo === "") return [];

  const primeiraLinha = limpo.split("\n")[0];
  const separador =
    (primeiraLinha.match(/;/g) ?? []).length >= (primeiraLinha.match(/,/g) ?? []).length ? ";" : ",";

  const linhas: string[][] = [];
  let campos: string[] = [];
  let atual = "";
  let dentroDeAspas = false;

  for (let i = 0; i < limpo.length; i++) {
    const c = limpo[i];

    if (dentroDeAspas) {
      if (c === '"') {
        if (limpo[i + 1] === '"') {
          atual += '"';
          i++;
        } else {
          dentroDeAspas = false;
        }
      } else {
        atual += c;
      }
      continue;
    }

    if (c === '"') dentroDeAspas = true;
    else if (c === separador) {
      campos.push(atual);
      atual = "";
    } else if (c === "\n") {
      campos.push(atual);
      linhas.push(campos);
      campos = [];
      atual = "";
    } else {
      atual += c;
    }
  }

  campos.push(atual);
  linhas.push(campos);

  return linhas.filter((linha) => linha.some((campo) => campo.trim() !== ""));
}

export function baixarCSV(conteudo: string, nome: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.click();
  URL.revokeObjectURL(url);
}
