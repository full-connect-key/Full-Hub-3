import "server-only";

import { ouFalha } from "./consulta";

import {
  POR_GRUPO,
  MINIMO_PARA_BUSCAR,
  TIPOS_DA_BUSCA,
  agruparBusca,
  type GrupoDaBusca,
  type ResultadoDaBusca,
  type TipoDaBusca,
} from "@/lib/dominio/busca";
import { criarClienteServidor } from "@/lib/supabase/server";

export async function buscarNaPlataforma(termo: string): Promise<GrupoDaBusca[]> {
  const limpo = termo.trim();
  // A MESMA CONTA QUE O BANCO FAZ, pelo mesmo número: `MINIMO_PARA_BUSCAR` mora
  // em `lib/dominio/` justamente porque os dois lados perguntam. Sem este
  // `return`, cada tecla viraria uma ida ao banco para receber vazio.
  if (limpo.length < MINIMO_PARA_BUSCAR) return [];

  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "a busca na plataforma",
    await supabase.rpc("busca_global", { p_termo: limpo, p_limite: POR_GRUPO }),
  );

  const conhecidos: ResultadoDaBusca[] = [];
  for (const linha of linhas) {
    if (!(TIPOS_DA_BUSCA as readonly string[]).includes(linha.tipo)) {
      console.error(
        `[consulta:a busca na plataforma] tipo desconhecido "${linha.tipo}" — ` +
          "a 0073 devolve um ramo que lib/dominio/busca.ts não declara.",
      );
      continue;
    }
    conhecidos.push({ ...linha, tipo: linha.tipo as TipoDaBusca });
  }

  return agruparBusca(conhecidos);
}
