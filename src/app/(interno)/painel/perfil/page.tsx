import type { Metadata } from "next";

import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ROTULOS_DE_ROLE } from "@/lib/auth/roles";
import { minhaEscolhaDeFeedback } from "@/lib/dados/feedback";
import { obterColaborador } from "@/lib/dados/equipe";
import { rotuloDaFuncao } from "@/lib/dominio/equipe";

import { FormularioDoPerfil, TrocaDeSenha } from "./formulario";
import { EscolhaDeFeedback } from "../feedback/sobre/escolha";

export const metadata: Metadata = { title: "Meu perfil" };

function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{rotulo}</dt>
      <dd className="mt-0.5 text-sm">{valor}</dd>
    </div>
  );
}

export default async function PaginaDoMeuPerfil() {
  const sessao = await exigirAcessoARota("/painel/perfil");
  const [pessoa, escolha] = await Promise.all([
    obterColaborador(sessao.usuarioId),
    minhaEscolhaDeFeedback(),
  ]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <PageHeader
        title="Meu perfil"
        actions={<Badge variant="secondary">{ROTULOS_DE_ROLE[sessao.profile.role]}</Badge>}
      />

      <div className="space-y-6">
          <FormularioDoPerfil profile={sessao.profile} />

          <section className="bg-card rounded-card shadow-cartao border p-5">
            <h2 className="mb-4 text-sm font-semibold">Sua ficha na agência</h2>
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <Campo rotulo="Cargo" valor={pessoa?.membro?.cargo ?? "—"} />
              <Campo rotulo="Área" valor={pessoa?.membro?.area ?? "—"} />
              <Campo rotulo="Função" valor={rotuloDaFuncao(pessoa?.membro?.funcao ?? null)} />
              <Campo rotulo="Perfil de acesso" valor={ROTULOS_DE_ROLE[sessao.profile.role]} />
            </dl>
            <p className="text-muted-foreground mt-4 text-xs">
              Precisa alterar algum desses? Fale com a gestão.
            </p>
          </section>

          <section className="bg-card rounded-card shadow-cartao border p-5">
            <h2 className="mb-2 text-sm font-semibold">
              Feedback de desenvolvimento
            </h2>
            <p className="text-muted-foreground mb-4 text-xs">
              Um retrato do seu próprio trabalho, a partir dos números do
              sistema. Não é avaliação de desempenho, nota nem ranking, e a
              comparação é sempre com o seu período anterior — nunca com colegas.
            </p>
            <EscolhaDeFeedback recebe={escolha.recebe} />
            <p className="text-muted-foreground mt-3 text-xs">
              <Link
                href="/painel/feedback/sobre"
                className="text-accent-strong hover:underline"
              >
                Quais dados são usados, quem lê antes, e o seu histórico
              </Link>
            </p>
          </section>

          <TrocaDeSenha />
      </div>
    </div>
  );
}
