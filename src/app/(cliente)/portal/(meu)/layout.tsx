import { BarraDeVertente } from "@/components/portal/barra-de-vertente";
import { vertenteEscolhidaNoPortal } from "@/lib/dados/vertentes";
import { minhasNotificacoes } from "@/lib/dados/notificacoes";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { CascaDoPortal } from "@/components/portal/casca-do-portal";
import { Logo } from "@/components/shared/logo";
import { BoasVindas } from "@/components/tour/boas-vindas";
import { MenuDeAjuda } from "@/components/tour/menu-de-ajuda";
import { ProvedorDoTour } from "@/components/tour/provedor-do-tour";
import { exigirAreaDoCliente } from "@/lib/auth/portal-administrativo";
import {
  identidadeDoPortal,
  minhasContas,
  pendenciasDasMinhasContas,
  obterMinhasEmpresas,
} from "@/lib/dados/clientes";
import { COOKIE_DA_CONTA, contaValida } from "@/lib/dominio/conta-do-portal";
import { quantasEsperamDecisao } from "@/lib/dados/portal-aprovacoes";
import { meusTours } from "@/lib/dados/tour";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import { convidaARever, devoConvidar, tourComecado } from "@/lib/tour/convite";
import { TOUR_DO_PORTAL, tourDoPortal } from "@/lib/tour/passos";

export default async function LayoutDoMeuPortal({
  children,
}: LayoutProps<"/portal">) {
  const { sessao, comoEquipe } = await exigirAreaDoCliente();

  if (comoEquipe) {
    return (
      <div className="bg-surface-page relative flex min-h-dvh flex-col">
        <div
          aria-hidden
          className="malha-do-painel pointer-events-none absolute inset-x-0 top-0 z-0 h-[170px]"
        />

        <header className="relative z-10 flex h-16 items-center px-4 lg:px-8">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-3">
            <Logo tamanho="sm" assinatura="nenhuma" />
            <Link
              href="/painel"
              className="text-text-muted hover:text-foreground ml-auto inline-flex items-center gap-1.5 text-sm transition-colors"
            >
              <ArrowLeft aria-hidden className="size-4" />
              Voltar ao painel
            </Link>
          </div>
        </header>

        <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {children}
        </main>

        <footer className="text-text-muted relative z-10 px-4 py-6 text-center text-xs lg:px-8">
          Full Hub
        </footer>
      </div>
    );
  }

  // O TOUR DO PORTAL É SÓ PARA O CLIENTE, e por isso a leitura vem depois do
  // `if (comoEquipe)` acima: quem é da agência abriu `/portal` para escolher
  // um portal, e oferecer a ela o tutorial do cliente numa bifurcação é
  // ensinar uma tela que não é dela.
  const tours = await meusTours();
  const tour = tourDoPortal();
  const convite = devoConvidar(TOUR_DO_PORTAL, tours, hojeNaAgencia());
  const primeiroNome =
    sessao.profile.nome.trim().split(/\s+/)[0] ?? sessao.profile.nome;

  // UMA CONTA POR VEZ (0192): quem tem mais de uma escolhe antes de entrar, e
  // tudo daqui para baixo — a lista de empresas, a identidade, o selo de
  // aprovações — já vem estreitado àquela conta pelo banco.
  const contas = await minhasContas();
  const escolhida = contaValida(
    (await cookies()).get(COOKIE_DA_CONTA)?.value,
  );
  if (contas.length > 1 && !contas.some((c) => c.id === escolhida)) {
    redirect("/portal/escolher-conta");
  }

  const empresas = await obterMinhasEmpresas();

  const [aprovacoesPendentes, avisos] = await Promise.all([
    quantasEsperamDecisao(),
    minhasNotificacoes(),
  ]);
  // SÓ COM UMA EMPRESA. Com duas, o cabeçalho troca o nome pelo seletor, e uma
  // foto ao lado de um controle que lista N empresas diria que ela é de todas.
  const identidade =
    empresas.length === 1 ? await identidadeDoPortal(empresas[0].id) : null;
  // A BARRA DE VERTENTE (0201): só com UMA conta na tela, que é a regra desde
  // a 0192; a escolha mora num cookie e vale para todas as abas.
  const vertente = await vertenteEscolhidaNoPortal(
    empresas.length === 1 ? empresas[0].id : null,
  );
  const nomeDaEmpresa = empresas
    .map((empresa) => empresa.nome_empresa)
    .join(", ");

  return (
    <ProvedorDoTour>
      <CascaDoPortal
        nome={sessao.profile.nome}
        email={sessao.email}
        avatarUrl={sessao.profile.avatar_url}
        nomeDaEmpresa={nomeDaEmpresa || null}
        fotoDaEmpresa={identidade?.fotoAssinada ?? null}
        empresas={empresas}
        podeTrocarDeConta={contas.length > 1}
        pendentesNasOutras={
          contas.length > 1
            ? Object.entries(await pendenciasDasMinhasContas())
                .filter(([id]) => id !== escolhida)
                .reduce((soma, [, n]) => soma + n, 0)
            : 0
        }
        aprovacoesPendentes={aprovacoesPendentes}
        avisos={avisos}
        barraDeVertente={
          <BarraDeVertente
            vertentes={vertente.vertentes.map((v) => ({ id: v.id, nome: v.nome }))}
            escolhida={vertente.escolhida}
          />
        }
        ajuda={
          <MenuDeAjuda
            tour={tour}
            rotuloDoTour="o tour do portal"
            comecado={tourComecado(TOUR_DO_PORTAL, tours)}
            convidaARever={convidaARever(TOUR_DO_PORTAL, tours)}
            hrefDosPlaybooks={null}
          />
        }
      >
        {children}
      </CascaDoPortal>

      <BoasVindas convite={convite} primeiroNome={primeiroNome} tour={tour} />
    </ProvedorDoTour>
  );
}
