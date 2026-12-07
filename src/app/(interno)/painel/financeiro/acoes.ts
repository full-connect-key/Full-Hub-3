"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createClient } from "@supabase/supabase-js";

import {
  exigirEquipeNaAcao,
  exigirFinanceiroNaAcao,
} from "@/lib/acoes/guardas";
import { exigirConfigSupabase } from "@/lib/env";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import { lerCSV } from "@/lib/dominio/csv";
import { competenciaDe, lerDinheiro } from "@/lib/dominio/financeiro";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/financeiro";

const MINUTOS_LIBERADO = 30;

/**
 * O SEGUNDO LOGIN DO FINANCEIRO (0221): quem está na lista e não entra direto
 * redigita a senha da conta. A conferência usa um cliente descartável, sem
 * sessão, para não mexer no login de quem está usando o site.
 */
export async function entrarNoFinanceiro(senha: unknown): Promise<Resultado> {
  return executarAcao("entrarNoFinanceiro", async () => {
    const sessao = await exigirEquipeNaAcao();
    if (typeof senha !== "string" || senha.length === 0) {
      return falha("Digite a sua senha.");
    }

    const supabase = await criarClienteServidor();
    const { data: pode } = await supabase.rpc("pode_financeiro");
    if (pode !== true)
      return falha("O Financeiro não está liberado para você.");

    const { url, anonKey } = exigirConfigSupabase();
    const avulso = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error } = await avulso.auth.signInWithPassword({
      email: sessao.email,
      password: senha,
    });
    if (error) return falha("Senha incorreta.");
    await avulso.auth.signOut();

    const ate = new Date(Date.now() + MINUTOS_LIBERADO * 60_000).toISOString();
    const { data: gravado, error: erroGravar } = await criarClienteAdmin()
      .from("financeiro_desbloqueio")
      .upsert({ user_id: sessao.usuarioId, ate })
      .select();
    if (erroGravar || !gravado || gravado.length === 0) {
      return falha("Não consegui liberar o Financeiro agora. Tente de novo.");
    }

    revalidatePath(ROTA);
    return sucesso(`Financeiro liberado por ${MINUTOS_LIBERADO} minutos.`);
  });
}

const esquemaDeLancamento = z.object({
  descricao: z.string().trim().min(2, "Escreva a descrição do gasto."),
  valor: z.number().refine((v) => v !== 0, "O valor não pode ser zero."),
  competencia: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a competência."),
  vencimento: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  pagamento: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  status: z.enum(["previsto", "faturado", "pago", "cancelado"]),
  client_id: z.string().uuid().nullable().optional(),
  category_id: z.string().uuid().nullable().optional(),
  fornecedor: z.string().trim().nullable().optional(),
  observacoes: z.string().trim().nullable().optional(),
});

export async function criarLancamento(
  dados: unknown,
): Promise<Resultado<string>> {
  return executarAcao("criarLancamento", async () => {
    const sessao = await exigirFinanceiroNaAcao();

    const validacao = esquemaDeLancamento.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "criarLancamento",
          validacao.error,
          dados,
          "Confira os dados do gasto.",
        ),
      );
    }
    const entrada = validacao.data;

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("finance_entries")
      .insert({
        ...entrada,
        competencia: competenciaDe(entrada.competencia),
        vencimento: entrada.vencimento ?? null,
        pagamento: entrada.pagamento ?? null,
        client_id: entrada.client_id ?? null,
        category_id: entrada.category_id ?? null,
        fornecedor: entrada.fornecedor || null,
        observacoes: entrada.observacoes || null,
        criado_por: sessao.usuarioId,
      })
      .select("id")
      .single();

    if (error || !data)
      return falha(`Não foi possível lançar: ${error?.message ?? "erro"}`);

    revalidatePath(ROTA);
    return sucesso("Gasto registrado.", data.id);
  });
}

export async function editarLancamento(
  id: string,
  dados: unknown,
): Promise<Resultado> {
  return executarAcao("editarLancamento", async () => {
    await exigirFinanceiroNaAcao();

    const validacao = esquemaDeLancamento.safeParse(dados);
    if (!validacao.success) {
      return falha(
        recusaDeValidacao(
          "editarLancamento",
          validacao.error,
          dados,
          "Confira os dados do gasto.",
        ),
      );
    }
    const entrada = validacao.data;

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("finance_entries")
      .update({
        ...entrada,
        competencia: competenciaDe(entrada.competencia),
        vencimento: entrada.vencimento ?? null,
        pagamento: entrada.pagamento ?? null,
        client_id: entrada.client_id ?? null,
        category_id: entrada.category_id ?? null,
        fornecedor: entrada.fornecedor || null,
        observacoes: entrada.observacoes || null,
      })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data) return falha("O banco recusou. Só o sócio altera gasto.");

    revalidatePath(ROTA);
    return sucesso("Gasto atualizado.");
  });
}

export async function excluirLancamento(id: string): Promise<Resultado> {
  return executarAcao("excluirLancamento", async () => {
    await exigirFinanceiroNaAcao();

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("finance_entries")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível excluir: ${error.message}`);
    if (!data) return falha("O banco recusou. Só o sócio exclui gasto.");

    revalidatePath(ROTA);
    return sucesso("Gasto excluído.");
  });
}

export async function marcarComoPago(
  id: string,
  dataISO: string,
): Promise<Resultado> {
  return executarAcao("marcarComoPago", async () => {
    await exigirFinanceiroNaAcao();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataISO))
      return falha("Escolha a data do pagamento.");

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("finance_entries")
      .update({ status: "pago", pagamento: dataISO })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) return falha(`Não foi possível marcar: ${error.message}`);
    if (!data) return falha("O banco recusou. Só o sócio marca pagamento.");

    revalidatePath(ROTA);
    return sucesso("Marcado como pago.");
  });
}

export async function importarLancamentosCSV(
  texto: string,
  competenciaPadrao: string,
): Promise<Resultado<{ criados: number; recusadas: string[] }>> {
  return executarAcao("importarLancamentosCSV", async () => {
    const sessao = await exigirFinanceiroNaAcao();

    const linhas = lerCSV(texto);
    if (linhas.length < 2) {
      return falha("O arquivo precisa do cabeçalho e de pelo menos uma linha.");
    }

    const cabecalho = linhas[0].map((c) =>
      c.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""),
    );
    const coluna = (nome: string) => cabecalho.indexOf(nome);

    const iDescricao = coluna("descricao");
    const iValor = coluna("valor");

    if (iDescricao < 0 || iValor < 0) {
      return falha(
        'O cabeçalho precisa ter pelo menos as colunas "descricao" e "valor". As opcionais são "competencia", "vencimento", "cliente", "categoria" e "fornecedor".',
      );
    }

    const iCompetencia = coluna("competencia");
    const iVencimento = coluna("vencimento");
    const iCliente = coluna("cliente");
    const iCategoria = coluna("categoria");
    const iFornecedor = coluna("fornecedor");

    const supabase = await criarClienteServidor();
    const [{ data: clientes }, { data: categorias }] = await Promise.all([
      supabase.from("clients").select("id, nome_empresa"),
      supabase.from("finance_categories").select("id, nome"),
    ]);

    const chave = (t: string) =>
      t.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const clientePorNome = new Map(
      (clientes ?? []).map((c) => [chave(c.nome_empresa), c.id]),
    );
    // A chave é o NOME e só ele: a categoria deixou de ser tipada na 0095, e
    // um prefixo de tipo aqui nunca casaria com nada — todo gasto importado
    // entraria sem categoria, sem erro nenhum.
    const categoriaPorNome = new Map(
      (categorias ?? []).map((c) => [chave(c.nome), c.id]),
    );

    const paraCriar: Record<string, unknown>[] = [];
    const recusadas: string[] = [];

    for (let i = 1; i < linhas.length; i++) {
      const linha = linhas[i];
      const numero = i + 1;

      const descricao = (linha[iDescricao] ?? "").trim();
      if (descricao.length < 2) {
        recusadas.push(`linha ${numero}: sem descrição`);
        continue;
      }

      const valor = lerDinheiro(linha[iValor] ?? "");
      if (valor === undefined || valor === null || valor === 0) {
        recusadas.push(
          `linha ${numero}: valor "${linha[iValor] ?? ""}" não é um número`,
        );
        continue;
      }

      const competenciaCrua =
        iCompetencia >= 0 ? (linha[iCompetencia] ?? "").trim() : "";
      const competencia = /^\d{4}-\d{2}/.test(competenciaCrua)
        ? competenciaDe(`${competenciaCrua.slice(0, 7)}-01`)
        : competenciaPadrao;

      const vencimentoCru =
        iVencimento >= 0 ? (linha[iVencimento] ?? "").trim() : "";
      const vencimento = /^\d{4}-\d{2}-\d{2}$/.test(vencimentoCru)
        ? vencimentoCru
        : null;

      const nomeDoCliente = iCliente >= 0 ? chave(linha[iCliente] ?? "") : "";
      const nomeDaCategoria =
        iCategoria >= 0 ? chave(linha[iCategoria] ?? "") : "";

      paraCriar.push({
        descricao,
        valor: Math.abs(valor),
        competencia,
        vencimento,
        status: "previsto",
        client_id: nomeDoCliente
          ? (clientePorNome.get(nomeDoCliente) ?? null)
          : null,
        category_id: nomeDaCategoria
          ? (categoriaPorNome.get(nomeDaCategoria) ?? null)
          : null,
        fornecedor:
          iFornecedor >= 0 ? (linha[iFornecedor] ?? "").trim() || null : null,
        criado_por: sessao.usuarioId,
      });
    }

    if (paraCriar.length === 0) {
      return falha(
        `Nenhuma linha pôde ser importada. ${recusadas.slice(0, 5).join("; ")}`,
      );
    }

    const { data, error } = await supabase
      .from("finance_entries")
      .insert(paraCriar as never)
      .select("id");

    if (error) return falha(`Não foi possível importar: ${error.message}`);

    revalidatePath(ROTA);
    const criados = data?.length ?? 0;
    return sucesso(
      recusadas.length === 0
        ? `${criados} gasto(s) importado(s).`
        : `${criados} importado(s), ${recusadas.length} recusada(s): ${recusadas.slice(0, 3).join("; ")}${recusadas.length > 3 ? "…" : ""}`,
      { criados, recusadas },
    );
  });
}
