import "server-only";

import { cache } from "react";

import { assinarArquivos, enderecoDaArte } from "@/lib/dados/conteudo";
import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Client } from "@/lib/supabase/database.types";

export type ClienteComResumo = Client & {
  responsavel: { id: string; nome: string } | null;
  usuariosComAcesso: number;
};

/** Empresas que a pessoa logada enxerga. Usada pelo Portal. */
export const obterMinhasEmpresas = cache(async () => {
  const supabase = await criarClienteServidor();
  const data = ouFalha(
    "os clientes",
    await supabase
      .from("clients")
      .select("id, nome_empresa")
      .eq("ativo", true)
      .order("nome_empresa"),
  );

  return data;
});

export const minhasContas = cache(
  async (): Promise<{ id: string; nome_empresa: string }[]> => {
    const supabase = await criarClienteServidor();
    return ouFalha("as suas contas", await supabase.rpc("minhas_contas")) ?? [];
  },
);

/**
 * QUANTAS COISAS ESPERAM APROVAÇÃO EM CADA CONTA DA PESSOA (0202), por id.
 * Para a bolinha da escolha de conta e do "Trocar de conta".
 */
export const pendenciasDasMinhasContas = cache(
  async (): Promise<Record<string, number>> => {
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("pendencias_das_minhas_contas");
    if (error) {
      console.error("[consulta:as pendências das contas]", error);
      return {};
    }
    return Object.fromEntries((data ?? []).map((l) => [l.client_id, l.pendentes]));
  },
);

export const contatosDasMinhasEmpresas = cache(async (ids: string[]) => {
  if (ids.length === 0) return [];

  const supabase = await criarClienteServidor();
  return ouFalha(
    "o contato das empresas",
    await supabase
      .from("clients")
      .select("id, nome_empresa, nome_contato, email_contato, telefone")
      .in("id", ids)
      .order("nome_empresa"),
  );
});

export const listarClientes = cache(async (): Promise<ClienteComResumo[]> => {
  const supabase = await criarClienteServidor();

  const [resposta0, resposta1] = await Promise.all([
    supabase.from("clients").select("*").order("nome_empresa"),
    supabase.from("client_users").select("client_id, user_id"),
  ]);
  const clientes = ouFalha("as empresas", resposta0);
  const vinculos = ouFalha("os vínculos de acesso", resposta1);

  const idsDeResponsaveis = [
    ...new Set(
      clientes.map((c) => c.responsavel_atendimento_id).filter(Boolean),
    ),
  ] as string[];

  const responsaveis = idsDeResponsaveis.length
    ? ouFalha(
        "os responsáveis de atendimento",
        await supabase
          .from("profiles")
          .select("id, nome")
          .in("id", idsDeResponsaveis),
      )
    : [];

  const porId = new Map(responsaveis.map((p) => [p.id, p]));
  const contagem = new Map<string, number>();
  for (const vinculo of vinculos) {
    contagem.set(vinculo.client_id, (contagem.get(vinculo.client_id) ?? 0) + 1);
  }

  return clientes.map((cliente) => ({
    ...cliente,
    responsavel: cliente.responsavel_atendimento_id
      ? (porId.get(cliente.responsavel_atendimento_id) ?? null)
      : null,
    usuariosComAcesso: contagem.get(cliente.id) ?? 0,
  }));
});

export const logosDasContas = cache(
  async (): Promise<Map<string, string | null>> => {
    const clientes = await listarClientes();
    const assinadas = await assinarArquivos(
      "campanhas-arquivos",
      clientes.map((c) => c.logo_url),
    );
    return new Map(
      clientes.map((c) => [c.id, enderecoDaArte(c.logo_url, assinadas)]),
    );
  },
);

export const obterCliente = cache(
  async (id: string): Promise<Client | null> => {
    const supabase = await criarClienteServidor();
    // `limit(1)` E NÃO `maybeSingle()`: a união de duas formas que ele devolve
    // faz o genérico de `ouFalha` resolver para `never`.
    const [data] = ouFalha(
      "a ficha do cliente",
      await supabase.from("clients").select("*").eq("id", id).limit(1),
    );
    return data ?? null;
  },
);

/** Pessoas do lado do cliente com acesso ao portal desta empresa. */
export const usuariosDoCliente = cache(async (clientId: string) => {
  const supabase = await criarClienteServidor();

  const vinculos = ouFalha(
    "os vínculos da empresa",
    await supabase
      .from("client_users")
      .select("id, user_id, created_at")
      .eq("client_id", clientId),
  );

  if (!vinculos || vinculos.length === 0) return [];

  const perfis = ouFalha(
    "os vínculos da empresa",
    await supabase
      .from("profiles")
      .select("id, nome, email, ativo")
      .in(
        "id",
        vinculos.map((v) => v.user_id),
      ),
  );

  const porId = new Map(perfis.map((p) => [p.id, p]));

  return vinculos
    .map((vinculo) => {
      const perfil = porId.get(vinculo.user_id);
      return perfil
        ? { vinculoId: vinculo.id, vinculadoEm: vinculo.created_at, ...perfil }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
});

export async function vinculosDoCliente(clientId: string) {
  const supabase = await criarClienteServidor();

  const [{ count: acessos }, { count: tasks }] = await Promise.all([
    supabase
      .from("client_users")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId),
    supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId)
      .not("publicada_em", "is", null),
  ]);

  const usuarios = acessos ?? 0;
  const tasksVinculadas = tasks ?? 0;

  // Sprint 5+: campanhas, posts e lançamentos financeiros entram aqui.
  const campanhas = 0;
  const posts = 0;
  const lancamentos = 0;

  const total = usuarios + tasksVinculadas + campanhas + posts + lancamentos;

  return {
    usuarios,
    tasks: tasksVinculadas,
    campanhas,
    posts,
    lancamentos,
    total,
    impedeExclusao: total > 0,
  };
}

export async function identidadeDoPortal(
  clienteId?: string,
): Promise<{
  nome: string;
  capaAssinada: string | null;
  fotoAssinada: string | null;
} | null> {
  const supabase = await criarClienteServidor();

  let consulta = supabase
    .from("clients")
    .select("id, nome_empresa, capa_url, logo_url")
    .eq("ativo", true)
    .order("nome_empresa")
    .limit(1);

  if (clienteId) consulta = consulta.eq("id", clienteId);

  // A LISTA E O PRIMEIRO, e não `maybeSingle()`: sem `clienteId` — que é o
  // caso do cliente, onde quem filtra é o RLS — a pessoa pode responder por
  // duas empresas, e `maybeSingle()` estoura com "mais de uma linha" em vez
  // de devolver alguma. O `limit(1)` já escolheu; aqui só se lê.
  const linhas = ouFalha("a identidade do portal", await consulta);
  const linha = linhas[0];
  if (!linha) return null;

  const assinadas = await assinarArquivos("campanhas-arquivos", [
    linha.capa_url,
    linha.logo_url,
  ]);

  return {
    nome: linha.nome_empresa,
    capaAssinada: enderecoDaArte(linha.capa_url, assinadas),
    fotoAssinada: enderecoDaArte(linha.logo_url, assinadas),
  };
}
