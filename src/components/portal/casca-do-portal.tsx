import Link from "next/link";
import { ArrowLeftRight } from "lucide-react";

import { BarraLateralDoPortal } from "@/components/portal/barra-lateral-do-portal";
import { GavetaDoPortal } from "@/components/portal/gaveta-do-portal";
import { MenuDoCliente } from "@/components/portal/menu-do-cliente";
import { SeletorDeEmpresa } from "@/components/portal/seletor-de-empresa";
import { SinoDeNotificacoes } from "@/components/painel/sino-de-notificacoes";
import type { NotificacaoNaTela } from "@/lib/dados/notificacoes";
import { Logo } from "@/components/shared/logo";

export function CascaDoPortal({
  nome,
  email,
  nomeDaEmpresa,
  avatarUrl = null,
  empresas = [],
  empresaSelecionada = null,
  ajuda,
  base = "/portal",
  hrefDosDados = "/portal/configuracoes",
  aviso,
  fotoDaEmpresa = null,
  aprovacoesPendentes = 0,
  podeTrocarDeConta = false,
  avisos,
  barraDeVertente,
  pendentesNasOutras = 0,
  children,
}: {
  /** Quantas coisas esperam aprovação nas OUTRAS contas da pessoa (0202). */
  pendentesNasOutras?: number;
  /** A barra "Vertente" (0201), acima do conteúdo de toda aba. */
  barraDeVertente?: React.ReactNode;
  avisos?: { lista: NotificacaoNaTela[]; naoLidas: number };
  nome: string;
  email: string;
  nomeDaEmpresa: string | null;
  /** A foto de quem está logado. Nulo cai nas iniciais. */
  avatarUrl?: string | null;
  /** Quando há mais de uma, o cabeçalho ganha o seletor no lugar do nome. */
  empresas?: { id: string; nome_empresa: string }[];
  empresaSelecionada?: string | null;
  base?: string;
  /** Para onde vai "Meus dados" no menu do canto. */
  hrefDosDados?: string;
  aviso?: React.ReactNode;
  ajuda?: React.ReactNode;
  fotoDaEmpresa?: string | null;
  /** Quantas esperam a decisão do cliente, para o selo de Aprovações. */
  aprovacoesPendentes?: number;
  /**
   * Quem administra mais de uma conta (0192) vê uma por vez, e troca por aqui:
   * o link volta à tela "Qual conta você quer ver agora?".
   */
  podeTrocarDeConta?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-surface-page flex min-h-dvh flex-col">
      {aviso}

      <div className="flex min-h-0 flex-1">
        <BarraLateralDoPortal
          base={base}
          nome={nome}
          nomeDaEmpresa={nomeDaEmpresa}
          avatarUrl={avatarUrl}
          aprovacoesPendentes={aprovacoesPendentes}
        />

        <div className="relative flex min-w-0 flex-1 flex-col">
          <div
            aria-hidden
            className="malha-do-painel pointer-events-none absolute inset-x-0 top-0 z-0 h-[170px]"
          />

          <header className="relative z-10 flex h-16 shrink-0 items-center gap-2 px-4 lg:px-8">
            <GavetaDoPortal
              base={base}
              nome={nome}
              nomeDaEmpresa={nomeDaEmpresa}
              avatarUrl={avatarUrl}
              aprovacoesPendentes={aprovacoesPendentes}
            />

            {/* O LOGO SÓ NO CELULAR: no desktop a barra lateral já o tem. */}
            <Logo tamanho="sm" assinatura="nenhuma" className="lg:hidden" />

            {/* Com uma empresa só, o nome é um fato e ele já está no pé da
                barra lateral — aqui ele seria a terceira vez na mesma tela.
                Com mais de uma, ele vira ESCOLHA, e escolha pede um controle:
                é a única coisa que a barra lateral não sabe fazer. */}
            {empresas.length > 1 ? (
              <SeletorDeEmpresa
                empresas={empresas}
                selecionada={empresaSelecionada}
              />
            ) : fotoDaEmpresa ? (
              /* A foto fica, mesmo com o nome na barra: ela é a identidade
                 constante, e no celular a barra está fechada. `alt=""` porque
                 o nome da empresa já está escrito na gaveta e no cabeçalho da
                 página — um leitor de tela que o anuncia aqui lê três vezes a
                 mesma coisa. */
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={fotoDaEmpresa}
                alt=""
                className="size-7 shrink-0 rounded-full object-cover"
              />
            ) : null}

            {podeTrocarDeConta ? (
              <Link
                href="/portal/escolher-conta"
                className="text-text-muted hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors"
              >
                <ArrowLeftRight aria-hidden className="size-4" />
                <span className="hidden sm:inline">Trocar de conta</span>
                <span className="sr-only sm:hidden">Trocar de conta</span>
                {pendentesNasOutras > 0 ? (
                  <span
                    className="bg-destructive text-destructive-foreground inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums"
                    title="Esperando aprovação nas suas outras contas"
                  >
                    {pendentesNasOutras}
                    <span className="sr-only"> esperando aprovação nas outras contas</span>
                  </span>
                ) : null}
              </Link>
            ) : null}

            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <SinoDeNotificacoes
                notificacoes={avisos?.lista}
                naoLidas={avisos?.naoLidas}
              />
              {ajuda}
              <MenuDoCliente
                nome={nome}
                email={email}
                avatarUrl={avatarUrl}
                hrefDosDados={hrefDosDados}
              />
            </div>
          </header>

          <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-7 lg:px-9">
            {barraDeVertente}
            {children}
          </main>

          <footer className="text-text-muted relative z-10 px-4 py-6 text-center text-xs lg:px-9">
            Full Hub — Full Connect Key
          </footer>
        </div>
      </div>
    </div>
  );
}
