import { podeFinanceiro } from "@/lib/dados/financeiro";
import { AvisoDoPedidoDeNota } from "@/components/painel/aviso-do-pedido-de-nota";
import { BuscaGlobal } from "@/components/painel/busca-global";
import { GravadorDeVisitas } from "@/components/painel/gravador-de-visitas";
import { MenuDoUsuario } from "@/components/painel/menu-do-usuario";
import { MenuGaveta } from "@/components/painel/menu-gaveta";
import { MenuLateral } from "@/components/painel/menu-lateral";
import { SinoDeNotificacoes } from "@/components/painel/sino-de-notificacoes";
import { TopoDoPainel } from "@/components/painel/topo-do-painel";
import { AtualizacaoAoVivo } from "@/components/shared/atualizacao-ao-vivo";
import { BoasVindas } from "@/components/tour/boas-vindas";
import { ConviteDeMicroTour } from "@/components/tour/convite-de-micro-tour";
import { MenuDeAjuda } from "@/components/tour/menu-de-ajuda";
import { ProvedorDoTour } from "@/components/tour/provedor-do-tour";
import { ANCORAS, ancora } from "@/lib/tour/ancoras";
import { exigirEquipe } from "@/lib/auth/dal";
import { obterMinhaFicha } from "@/lib/dados/equipe";
import { souDoAtendimento } from "@/lib/dados/minhas-tasks";
import { meuPedidoDeNotaEmAberto } from "@/lib/dados/notas-fiscais";
import { minhasNotificacoes } from "@/lib/dados/notificacoes";
import { avaisEsperandoPorMim } from "@/lib/dados/aprovacoes";
import { sugestoesParaLer } from "@/lib/dados/sugestoes";
import { AvaisEsperando } from "@/components/painel/avais-esperando";
import { Sugestoes } from "@/components/painel/sugestoes";
import { meusTours } from "@/lib/dados/tour";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import { destinoDoAviso } from "@/lib/dominio/avisos";
import { ehGestor } from "@/lib/auth/roles";
import { convidaARever, devoConvidar, tourComecado } from "@/lib/tour/convite";
import { TOUR_DO_PAINEL, tourDoPainel } from "@/lib/tour/passos";
import { quandoFoiPublicado, rotuloDaVersao } from "@/lib/versao";

const SCRIPT_DO_MENU = `
(function () {
  try {
    var escolha = localStorage.getItem("full-hub:menu");
    document.documentElement.dataset.menu = escolha === "recolhido" ? "recolhido" : "expandido";
  } catch (e) {
    document.documentElement.dataset.menu = "expandido";
  }
})();
`;

// Fora do componente: o valor e fixo desde o build, entao calcular a cada
// render seria trabalho repetido para sempre dar a mesma string.
const publicadoEm = quandoFoiPublicado();
const tituloDaVersao = publicadoEm
  ? `Versão no ar desde ${publicadoEm}`
  : "Build local, fora de um clone do repositório";

export default async function LayoutDoPainel({
  children,
}: LayoutProps<"/painel">) {
  const { email, profile } = await exigirEquipe();
  const [
    ficha,
    avisos,
    tours,
    ehAtendimento,
    pedidosDeNota,
    sugestoes,
    avais,
    ehFinanceiro,
  ] = await Promise.all([
    obterMinhaFicha(),
    minhasNotificacoes(),
    meusTours(),
    souDoAtendimento(),
    meuPedidoDeNotaEmAberto(),
    // AS SUGESTÕES só são lidas para a gestão (0158).
    ehGestor(profile.role) ? sugestoesParaLer() : Promise.resolve(null),
    // O AVISO FIXO DE APROVAÇÃO (0178): o que espera o aval de quem está olhando.
    avaisEsperandoPorMim(),
    podeFinanceiro(),
  ]);

  // O TOUR É MONTADO NO SERVIDOR e desce como dado: `tourDoPainel()` é um
  // módulo compartilhado, então chamá-lo aqui e no cliente daria o mesmo
  // resultado — e descendo pronto, o navegador não precisa saber o perfil nem
  // perguntar ao banco quem é do Atendimento.
  const tour = tourDoPainel({ role: profile.role, ehAtendimento });
  // `hojeNaAgencia()` E NÃO `new Date()`: o container roda em UTC, e às 21h de
  // São Paulo "hoje" já é amanhã lá — o lembrete do dia seguinte apareceria um
  // dia antes para quem abre o painel à noite.
  const convite = devoConvidar(TOUR_DO_PAINEL, tours, hojeNaAgencia());
  const primeiroNome = profile.nome.trim().split(/\s+/)[0] ?? profile.nome;

  return (
    <ProvedorDoTour>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_DO_MENU }} />

      <div className="bg-surface-page flex min-h-dvh">
        <MenuLateral
          role={profile.role}
          ehAtendimento={ehAtendimento}
          ehFinanceiro={ehFinanceiro}
          nome={profile.nome}
          cargo={ficha?.cargo ?? null}
          avatarUrl={profile.avatar_url}
        />

        <div className="relative flex min-w-0 flex-1 flex-col">
          <div
            aria-hidden
            className="malha-do-painel pointer-events-none absolute inset-x-0 top-0 z-0 h-[190px]"
          />

          <TopoDoPainel>
            <MenuGaveta
              role={profile.role}
              ehAtendimento={ehAtendimento}
              ehFinanceiro={ehFinanceiro}
            />
            <BuscaGlobal />

            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <AtualizacaoAoVivo silencioso />
              {/* O `?` FICA AO LADO DO SINO, que é onde o sprint o pede — e
                  antes dele, porque a ordem da topbar é da ajuda para o
                  pessoal: ajuda, avisos, você. */}
              <MenuDeAjuda
                tour={tour}
                rotuloDoTour="o tour do painel"
                comecado={tourComecado(TOUR_DO_PAINEL, tours)}
                convidaARever={convidaARever(TOUR_DO_PAINEL, tours)}
                hrefDosPlaybooks="/painel/academy"
              />
              <Sugestoes paraLer={sugestoes} />
              <AvaisEsperando iniciais={avais} />
              <SinoDeNotificacoes
                notificacoes={avisos.lista.map((aviso) => ({
                  ...aviso,
                  link: destinoDoAviso(aviso.link, ehGestor(profile.role)),
                }))}
                naoLidas={avisos.naoLidas}
              />
              <MenuDoUsuario
                nome={profile.nome}
                email={email}
                role={profile.role}
                avatarUrl={profile.avatar_url}
                hrefDoPerfil="/painel/perfil"
              />
            </div>
          </TopoDoPainel>

          {/* A TERCEIRA ÂNCORA GENÉRICA dos micro-tours: a área de conteúdo
              do módulo. Ela é o passo "é aqui que o trabalho acontece" de
              qualquer um deles, sem um atributo por tela. */}
          <main
            className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 py-6 has-[[data-largo]]:max-w-none lg:px-8 lg:py-8"
            {...ancora(ANCORAS.conteudoDoModulo)}
          >
            {children}
          </main>

          <footer className="text-text-muted relative z-10 px-4 py-6 text-center text-xs lg:px-8">
            Full Hub — Full Connect Key
            {/* De qual commit saiu o que você está vendo.
                Fica só no painel, e não no Portal do Cliente: para a equipe
                é a resposta de "já subiu?"; para o cliente seria uma sigla
                sem significado no rodapé da tela dele. */}
            <span aria-hidden className="mx-1.5 opacity-50">
              ·
            </span>
            <span title={tituloDaVersao} className="font-mono">
              {rotuloDaVersao()}
            </span>
          </footer>
        </div>
      </div>

      <BoasVindas convite={convite} primeiroNome={primeiroNome} tour={tour} />

      {/* O CONVITE DO MÓDULO descobre a tela pela ROTA, então ele mora aqui e
          não em nove páginas — a décima, a que alguém criar depois, nasceria
          sem micro-tour sem nada dizendo. */}
      <ConviteDeMicroTour tours={tours} />

      <GravadorDeVisitas />

      <AvisoDoPedidoDeNota pedidos={pedidosDeNota} hojeISO={hojeNaAgencia()} />
    </ProvedorDoTour>
  );
}
