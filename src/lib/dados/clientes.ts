import "server-only";

import { cache } from "react";

import { assinarArquivos, enderecoDaArte } from "@/lib/dados/conteudo";
import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Client } from "@/lib/supabase/database.types";

/**
 * Consultas de clientes.
 *
 * Os relacionamentos são resolvidos com uma segunda consulta e juntados aqui,
 * em vez de usar o embed do PostgREST. É mais previsível: o embed depende do
 * nome exato da constraint de chave estrangeira e quebra em silêncio quando
 * ela muda de nome numa migration.
 *
 * Nenhuma consulta filtra por usuário: o RLS de `clients` já faz isso — a
 * equipe vê todas, o cliente vê só as vinculadas a ele. Repetir o filtro aqui
 * seria manter a mesma regra em dois lugares.
 */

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

/**
 * TODAS as contas da pessoa, ignorando a escolhida (0192).
 *
 * `obterMinhasEmpresas()` passa pelo RLS e, com uma conta escolhida, devolve
 * só ela. Esta é a lista da tela "Qual conta você quer ver agora?" e a
 * conferência do cookie no layout do portal, que precisam ver as outras.
 */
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

/**
 * O contato que cada empresa do cliente mantém — a tela de Configurações.
 *
 * **Ela existe porque a página lia `clients` direto**, com
 * `const { data } = await supabase...`, e uma leitura assim falha calada: a
 * seção "Dados da empresa" aparecia com o título, o subtítulo e NADA embaixo.
 * Foi a imagem do protótipo que mostrou — lá não há Supabase, a consulta
 * volta vazia, e uma seção vazia lê como tela quebrada. Em produção ela
 * funcionava; o ponto é que o modo de falha era invisível dos dois lados.
 *
 * Ela NÃO substitui `obterMinhasEmpresas()`: aquela responde "de que empresas
 * eu sou", e é a lista que o seletor e os filtros usam. Esta traz as três
 * colunas que só esta tela edita, e o RLS continua sendo quem decide quais
 * linhas voltam.
 */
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

/**
 * O LOGO DE CADA CONTA, assinado, por id.
 *
 * Decisão do usuário: *"utilizar o logo do cliente em todos os locais onde
 * hoje aparecem apenas as iniciais"*. O logo mora no bucket PRIVADO
 * `campanhas-arquivos`, então o endereço tem de ser assinado no servidor —
 * caminho de bucket num `src` é o navegador pedindo ao próprio site e levando
 * 404, que é o bug que `ImagemAssinada` existe para não deixar voltar.
 *
 * **ELA MORA AQUI PORQUE SÃO QUATRO TELAS**, e não mais uma: ela nasceu dentro
 * de `gestao-tasks/page.tsx` como `contasComFoto()` para o filtro de contas, e
 * a lista de Clientes, o índice do Social e a grade de Portais fazem a mesma
 * pergunta. A terceira cópia é onde elas divergem — a história das sete cópias
 * de `abas.tsx`, e a de `ICONE_DA_AREA`, que tinha três e duas já divergidas.
 *
 * **E ELA DEVOLVE UM MAPA E NÃO UMA LISTA**, porque cada uma das quatro telas
 * já tem a conta em mãos com a forma dela: a lista de Clientes tem a linha
 * inteira, o índice do Social tem o `clienteId` de cada mês, o filtro tem a
 * lista ativa. Uma segunda lista de contas obrigaria cada uma a casar duas
 * coleções pelo id — e quem não casasse desenharia o ladrilho vazio.
 *
 * **E ELA É SEPARADA DE `listarClientes()`**, que é a decisão de
 * `clientesComPasta()` palavra por palavra: aquela serve seis telas, e a
 * assinatura é uma ida ao Storage que a maioria não precisa — o seletor de
 * Workflows e o editor de recorrência não desenham logo nenhum. Ela parte de
 * `listarClientes()`, que é `cache`, então não há segunda ida ao BANCO: só a
 * do Storage, numa chamada para a lista inteira.
 *
 * **As INATIVAS entram**, e isso não é zelo: a lista de Clientes as mostra com
 * o selo delas, e um ladrilho que some justamente na conta desativada seria a
 * tela dizendo que ela perdeu a marca junto com o acesso.
 */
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

/**
 * O que impede apagar um cliente de verdade.
 *
 * Regra: QUALQUER vínculo bloqueia. Um cliente com gente acessando o portal ou
 * com task no nome dele não pode sumir do banco — o caminho é desativar, que
 * tira das listas sem perder nada. DELETE só sobra para empresa recém-criada e
 * vazia, cadastrada por engano.
 *
 * Campanhas, posts e lançamentos financeiros chegam em sprints futuros: basta
 * somar a contagem aqui, e a tela passa a barrar sozinha, porque ela só olha
 * para este resultado.
 */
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

/**
 * A identidade visual do portal de uma empresa: capa e foto, assinadas (0063).
 *
 * ---------------------------------------------------------------------------
 * **`clienteId` OPCIONAL, como em todo o resto do Portal.**
 *
 * Para o cliente ele é nulo e quem filtra é o RLS — repetir o filtro aqui
 * seria criar o segundo lugar onde a regra pode divergir, que é a decisão
 * registrada de `lib/dados/portal.ts`. Ele existe para a visualização
 * administrativa, onde quem pergunta é da equipe e enxerga todas.
 * ---------------------------------------------------------------------------
 *
 * **As duas assinadas numa ida só.** O bucket é privado e a URL vale uma hora;
 * duas chamadas seriam duas idas à rede para desenhar um cabeçalho.
 *
 * `enderecoDaArte` e não o mapa direto: nem toda imagem mora no bucket — a do
 * seed é um caminho do próprio site, e assinar um endereço que não é do
 * Storage devolve erro, o que faria a imagem sumir da tela sem nada avisando.
 * É a mesma linha da capa da campanha.
 */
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
