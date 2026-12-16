#!/usr/bin/env node
// check:login — o login é conferido UMA vez por requisição, em
// `obterUsuario()` (lib/auth/dal.ts, via getClaims). `auth.getUser()` vai ao
// servidor de login do Supabase a cada chamada, e espalhado pelas páginas
// foi o que derrubou o site em dezembro/2026. Só a redefinição de senha
// (lib/auth/acoes.ts) precisa dele.
import { execSync } from "node:child_process";

const PERMITIDOS = new Set(["src/lib/auth/acoes.ts"]);
const saida = execSync('git grep -n "auth\\.getUser()" -- src', { encoding: "utf8" }).trim();
const achados = saida
  .split("\n")
  .filter(Boolean)
  .filter((l) => !PERMITIDOS.has(l.split(":")[0]));

if (achados.length) {
  console.error("auth.getUser() fora de lib/auth — use obterUsuario() de @/lib/auth/dal:\n");
  for (const a of achados) console.error(`  FALHA   ${a}`);
  process.exit(1);
}
console.log("Tudo certo.");
