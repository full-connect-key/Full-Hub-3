#!/usr/bin/env node
// check:funcoes — toda função `security definer` criada a partir da 0249 tem
// de sair fechada para quem não fez login, na MESMA migration:
//   revoke ... on function public.<nome>(...) from public, anon;
// A 0248 fechou as antigas de uma vez; esta conferência impede que voltem a
// nascer abertas. Exceção: a função usada dentro de uma policy de tabela que o
// visitante consulta precisa ficar aberta — marque com
//   -- ABERTA AO VISITANTE: <nome> (motivo)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PASTA = "supabase/migrations";
const A_PARTIR_DE = 249;

const problemas = [];
for (const arquivo of readdirSync(PASTA).sort()) {
  const numero = Number(arquivo.slice(0, 4));
  if (!Number.isFinite(numero) || numero < A_PARTIR_DE) continue;
  const sql = readFileSync(join(PASTA, arquivo), "utf8");
  const semComentarios = sql.replace(/--[^\n]*/g, "");

  const criadas = [
    ...semComentarios.matchAll(
      /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?([a-z_0-9]+)"?\s*\(([\s\S]*?)\$\$/gi,
    ),
  ].filter((m) => /security\s+definer/i.test(m[2]));

  for (const [, nome] of criadas) {
    const liberada = new RegExp(`--\\s*ABERTA AO VISITANTE:\\s*${nome}\\b`, "i").test(sql);
    const revogada = new RegExp(
      `revoke[^;]*on\\s+function\\s+(?:public\\.)?"?${nome}"?\\s*\\([^;]*from[^;]*anon`,
      "i",
    ).test(semComentarios);
    if (!revogada && !liberada) problemas.push(`${arquivo}: ${nome}()`);
  }
}

if (problemas.length) {
  console.error("Função security definer aberta para quem não fez login:\n");
  for (const p of problemas) console.error(`  FALHA   ${p}`);
  console.error(
    "\nAcrescente na mesma migration: revoke all on function public.<nome>(...) from public, anon;" +
      "\n(ou, se uma policy a usa numa tabela lida sem login: -- ABERTA AO VISITANTE: <nome> (motivo))",
  );
  process.exit(1);
}
console.log("Tudo certo.");
