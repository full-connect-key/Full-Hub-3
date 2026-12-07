"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirGestorNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { BUCKET_DA_MARCA } from "@/lib/dados/biblioteca-de-marca";
import { ehLinkDeFora } from "@/lib/dominio/biblioteca-de-marca";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTULOS: Record<string, string> = {
  client_id: "empresa",
  folder_id: "pasta",
  pasta_pai_id: "pasta de cima",
  nome: "nome",
  url: "arquivo",
  descricao: "descrição",
};

/** Revalida as duas rotas do portal de uma vez. */
function revalidar() {
  revalidatePath("/portal", "layout");
}

const nomeDePasta = z
  .string()
  .trim()
  .min(2, "A pasta precisa de um nome.")
  .max(60, "Um nome acima de sessenta caracteres não cabe no cabeçalho da pasta.");

const esquemaDePasta = z.object({
  client_id: z.string().uuid(),
  nome: nomeDePasta,
  /** Nulo é pasta de topo. A 0139 recusa o neto, e a tela não oferece. */
  pasta_pai_id: z.string().uuid().nullable().optional(),
});

const PASSO_DA_ORDEM = 10;

export async function criarPastaDaMarca(dados: unknown): Promise<Resultado> {
  return executarAcao("criarPastaDaMarca", async () => {
    await exigirGestorNaAcao();

    const validacao = esquemaDePasta.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao(
          "criarPastaDaMarca",
          validacao.error,
          dados,
          "Confira o nome da pasta.",
          ROTULOS,
        ),
      );

    const { client_id, nome, pasta_pai_id = null } = validacao.data;

    const supabase = await criarClienteServidor();

    // A ÚLTIMA ORDEM DO MESMO NÍVEL, e não da conta inteira: uma subpasta nova
    // herdaria a ordem da última pasta de topo e nasceria no fim de uma lista
    // de que ela não faz parte.
    const consulta = supabase
      .from("client_folders")
      .select("ordem")
      .eq("client_id", client_id)
      .order("ordem", { ascending: false })
      .limit(1);
    const { data: ultima } = await (pasta_pai_id
      ? consulta.eq("pasta_pai_id", pasta_pai_id)
      : consulta.is("pasta_pai_id", null));

    const { error } = await supabase.from("client_folders").insert({
      client_id,
      nome,
      pasta_pai_id,
      ordem: (ultima?.[0]?.ordem ?? 0) + PASSO_DA_ORDEM,
    });

    // O ÍNDICE ÚNICO FALA EM INGLÊS, e a pessoa não tem o que fazer com
    // "duplicate key value violates unique constraint".
    if (error?.code === "23505")
      return falha(`Já existe uma pasta chamada "${nome}" aqui.`);
    if (error) return falha(`Não foi possível criar a pasta: ${error.message}`);

    revalidar();
    return sucesso("Pasta criada.");
  });
}

export async function renomearPastaDaMarca(dados: unknown): Promise<Resultado> {
  return executarAcao("renomearPastaDaMarca", async () => {
    await exigirGestorNaAcao();

    const esquema = z.object({ id: z.string().uuid(), nome: nomeDePasta });
    const validacao = esquema.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao(
          "renomearPastaDaMarca",
          validacao.error,
          dados,
          "Confira o nome da pasta.",
          ROTULOS,
        ),
      );

    const supabase = await criarClienteServidor();
    // RENOMEAR NÃO MEXE NO ARQUIVO, e é consequência do modelo: o caminho no
    // bucket não carrega o nome da pasta — ele é `{conta}/{uuid}-{nome}`. É por
    // isso que corrigir o nome é um `update` e não mover N objetos, que era o
    // argumento inteiro contra navegar o bucket pelo prefixo.
    const { data, error } = await supabase
      .from("client_folders")
      .update({ nome: validacao.data.nome, updated_at: new Date().toISOString() })
      .eq("id", validacao.data.id)
      .select("id");

    if (error?.code === "23505")
      return falha(`Já existe uma pasta chamada "${validacao.data.nome}" aqui.`);
    if (error) return falha(`Não foi possível renomear: ${error.message}`);
    // SEM LINHA É RECUSA, e não sucesso: a policy barrou, e sem esta pergunta
    // a tela diria "Pronto." sobre um update que não aconteceu.
    if (!data || data.length === 0)
      return falha("Esta pasta não foi renomeada. Só sócio e desenvolvedor mexem no acervo.");

    revalidar();
    return sucesso("Pasta renomeada.");
  });
}

export async function apagarPastaDaMarca(dados: unknown): Promise<Resultado> {
  return executarAcao("apagarPastaDaMarca", async () => {
    await exigirGestorNaAcao();

    const validacao = z.object({ id: z.string().uuid() }).safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao(
          "apagarPastaDaMarca",
          validacao.error,
          dados,
          "Não foi possível identificar a pasta.",
          ROTULOS,
        ),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_folders")
      .delete()
      .eq("id", validacao.data.id)
      .select("id");

    if (error) return falha(`Não foi possível apagar a pasta: ${error.message}`);
    if (!data || data.length === 0)
      return falha("Esta pasta não foi apagada. Só sócio e desenvolvedor mexem no acervo.");

    revalidar();
    return sucesso("Pasta apagada.");
  });
}

const esquemaDeArquivo = z.object({
  folder_id: z.string().uuid(),
  nome: z
    .string()
    .trim()
    .min(2, "O arquivo precisa de um nome.")
    .max(120, "Um nome acima de cento e vinte caracteres não cabe no cartão."),
  url: z
    .string()
    .trim()
    .min(1, "Falta o arquivo ou o endereço.")
    .refine(
      (valor) => ehLinkDeFora(valor) || !/^[a-z][a-z0-9+.-]*:/i.test(valor),
      "Um endereço precisa começar com http:// ou https://.",
    ),
  descricao: z
    .string()
    .trim()
    .max(300, "A descrição passa de trezentos caracteres.")
    .optional()
    // VAZIO VIRA NULO, pela regra do briefing: guardar uma string em branco é
    // guardar o formato do nada, e a tela teria de perguntar as duas coisas.
    .transform((valor) => (valor ? valor : null)),
  tamanho: z.number().int().nonnegative().nullable().optional(),
});

export async function anexarArquivoDaMarca(dados: unknown): Promise<Resultado> {
  return executarAcao("anexarArquivoDaMarca", async () => {
    const sessao = await exigirGestorNaAcao();

    const validacao = esquemaDeArquivo.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao(
          "anexarArquivoDaMarca",
          validacao.error,
          dados,
          "Confira o arquivo.",
          ROTULOS,
        ),
      );

    const { folder_id, nome, url, descricao, tamanho = null } = validacao.data;

    const supabase = await criarClienteServidor();
    const { data: ultimo } = await supabase
      .from("client_files")
      .select("ordem")
      .eq("folder_id", folder_id)
      .order("ordem", { ascending: false })
      .limit(1);

    // `client_id` NÃO VIAJA, e nem poderia: `client_files_herda_a_conta`
    // escreve a conta a partir da pasta, e a coluna fica fora de `Insert` no
    // tipo — o que é consequência não se digita.
    const { error } = await supabase.from("client_files").insert({
      folder_id,
      nome,
      url,
      descricao,
      // LINK NÃO TEM TAMANHO, e nulo é a resposta honesta: um documento do
      // Drive muda de peso sem ninguém avisar.
      tamanho: ehLinkDeFora(url) ? null : tamanho,
      ordem: (ultimo?.[0]?.ordem ?? 0) + PASSO_DA_ORDEM,
      enviado_por: sessao.usuarioId,
    });

    if (error) return falha(`Não foi possível anexar: ${error.message}`);

    revalidar();
    return sucesso(ehLinkDeFora(url) ? "Link anexado." : "Arquivo anexado.");
  });
}

export async function renomearArquivoDaMarca(dados: unknown): Promise<Resultado> {
  return executarAcao("renomearArquivoDaMarca", async () => {
    await exigirGestorNaAcao();

    const esquema = esquemaDeArquivo
      .pick({ nome: true, descricao: true })
      .extend({ id: z.string().uuid() });
    const validacao = esquema.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao(
          "renomearArquivoDaMarca",
          validacao.error,
          dados,
          "Confira o nome do arquivo.",
          ROTULOS,
        ),
      );

    const supabase = await criarClienteServidor();
    // `url` NÃO ESTÁ AQUI, de propósito: trocar o endereço por baixo de um
    // arquivo que o cliente já baixou é trocar o material sem deixar rastro —
    // a decisão de `post_referencias`, que não tem policy de UPDATE. Trocou o
    // arquivo, anexa outro e apaga este.
    const { data, error } = await supabase
      .from("client_files")
      .update({ nome: validacao.data.nome, descricao: validacao.data.descricao })
      .eq("id", validacao.data.id)
      .select("id");

    if (error) return falha(`Não foi possível renomear: ${error.message}`);
    if (!data || data.length === 0)
      return falha("Este arquivo não foi alterado. Só sócio e desenvolvedor mexem no acervo.");

    revalidar();
    return sucesso("Arquivo atualizado.");
  });
}

export async function apagarArquivoDaMarca(dados: unknown): Promise<Resultado> {
  return executarAcao("apagarArquivoDaMarca", async () => {
    await exigirGestorNaAcao();

    const validacao = z.object({ id: z.string().uuid() }).safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao(
          "apagarArquivoDaMarca",
          validacao.error,
          dados,
          "Não foi possível identificar o arquivo.",
          ROTULOS,
        ),
      );

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("client_files")
      .delete()
      .eq("id", validacao.data.id)
      .select("url");

    if (error) return falha(`Não foi possível apagar: ${error.message}`);
    if (!data || data.length === 0)
      return falha("Este arquivo não foi apagado. Só sócio e desenvolvedor mexem no acervo.");

    const caminho = data[0]?.url;
    if (caminho && !ehLinkDeFora(caminho)) {
      const { error: doBucket } = await supabase.storage
        .from(BUCKET_DA_MARCA)
        .remove([caminho]);
      // NENHUMA ESCRITA FALHA CALADA, e o mínimo aqui é o log: um objeto que
      // ficou para trás não aparece em tela nenhuma, e sem esta linha a única
      // pista seria o painel do Supabase.
      if (doBucket) console.error("[storage:apagar-marca]", doBucket);
    }

    revalidar();
    return sucesso("Arquivo apagado.");
  });
}
