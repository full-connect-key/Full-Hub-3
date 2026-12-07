import "server-only";

import { randomInt } from "node:crypto";

const LETRAS = "abcdefghjkmnpqrtuvwxyz";
const DIGITOS = "234679";

function sortear(alfabeto: string, quantos: number): string {
  let saida = "";
  for (let i = 0; i < quantos; i += 1) {
    saida += alfabeto[randomInt(alfabeto.length)];
  }
  return saida;
}

export function gerarSenhaProvisoria(): string {
  return [sortear(LETRAS, 4), sortear(LETRAS, 4), sortear(DIGITOS, 4)].join("-");
}
