"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirSessaoNaAcao } from "@/lib/acoes/guardas";
import { executarAcao, falha, sucesso, type Resultado } from "@/lib/acoes/resultado";
import { minhasContas } from "@/lib/dados/clientes";
import { COOKIE_DA_CONTA } from "@/lib/dominio/conta-do-portal";

/**
 * Escolher qual conta o cliente está vendo (0192).
 *
 * **CONFERE ANTES DE GRAVAR**, mesmo que o banco já se defenda: um id de outra
 * empresa no cookie não abre nada — `my_client_ids()` cruza com os vínculos da
 * pessoa —, mas deixaria o portal inteiro vazio, sem dizer por quê.
 *
 * **É COOKIE DE SESSÃO**, sem validade: fecha o navegador, a pergunta volta.
 * Entrar e sair também o apagam (`lib/auth/acoes.ts`).
 */
export async function escolherConta(contaId: unknown): Promise<Resultado> {
  return executarAcao("escolherConta", async () => {
    await exigirSessaoNaAcao();

    const lido = z.string().uuid().safeParse(contaId);
    if (!lido.success) return falha("Escolha uma das suas contas.");

    const contas = await minhasContas();
    const conta = contas.find((c) => c.id === lido.data);
    if (!conta) return falha("Você não tem acesso a esta conta.");

    (await cookies()).set(COOKIE_DA_CONTA, conta.id, {
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      // O NAVEGADOR PRECISA LER: o cliente Supabase de lá manda a conta no
      // cabeçalho de cada consulta. Não é segredo — é um id que o banco cruza
      // com os vínculos da pessoa.
      httpOnly: false,
    });

    revalidatePath("/portal", "layout");
    return sucesso(`Você está vendo ${conta.nome_empresa}.`);
  });
}
