import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { Logo } from "@/components/shared/logo";
import { exigirClienteNaTela } from "@/lib/auth/portal-administrativo";
import { minhasContas, pendenciasDasMinhasContas } from "@/lib/dados/clientes";
import { COOKIE_DA_CONTA, contaValida } from "@/lib/dominio/conta-do-portal";

import { ListaDeContas } from "./lista-de-contas";

export const metadata: Metadata = { title: "Escolher a conta" };

/**
 * "QUAL CONTA VOCÊ QUER VER AGORA?" (0192) — pedido do usuário.
 *
 * Quem administra mais de uma empresa entra com o mesmo e-mail e via tudo
 * misturado. Agora ela cai aqui a cada entrada (o layout do portal manda), e o
 * portal inteiro passa a mostrar só a conta escolhida até ela trocar.
 *
 * **MORA FORA DO GRUPO `(meu)`**, e não é detalhe: o layout de lá é quem manda
 * para cá, e esta tela dentro dele se mandaria para si mesma.
 */
export default async function EscolherConta() {
  await exigirClienteNaTela();

  const [contas, pendentes] = await Promise.all([
    minhasContas(),
    pendenciasDasMinhasContas(),
  ]);
  if (contas.length < 2) redirect("/portal");

  const atual = contaValida((await cookies()).get(COOKIE_DA_CONTA)?.value);

  return (
    <div className="bg-surface-page relative flex min-h-dvh flex-col">
      <div
        aria-hidden
        className="malha-do-painel pointer-events-none absolute inset-x-0 top-0 z-0 h-[170px]"
      />

      <header className="relative z-10 flex h-16 items-center px-4 lg:px-8">
        <Logo tamanho="sm" />
      </header>

      <main className="relative z-10 mx-auto w-full max-w-md flex-1 px-4 py-10">
        <h1 className="text-text-primary text-xl font-semibold">
          Qual conta você quer ver agora?
        </h1>
        <p className="text-text-muted mt-1 text-sm">
          Você tem acesso a {contas.length} contas. O portal mostra uma por
          vez, e você troca quando quiser pelo topo da tela.
        </p>

        <ListaDeContas contas={contas} atual={atual} pendentes={pendentes} />
      </main>
    </div>
  );
}
