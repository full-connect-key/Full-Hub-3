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

/**
 * Lê a preferência do menu antes de qualquer pintura.
 *
 * Roda durante a análise do HTML, antes de o React assumir. Sem isso, quem
 * deixou o menu recolhido veria ele aberto por um instante a cada
 * carregamento — e o servidor e o navegador discordariam na hidratação.
 */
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
  // AS DUAS LEITURAS DO TOUR CUSTAM UMA IDA CADA, e o custo está dito: elas
  // acontecem em toda navegação do painel, porque o menu de ajuda precisa dos
  // passos para saber o que oferecer. São uma RPC que devolve um booleano e um
  // `select` de no máximo uma dúzia de linhas pela própria pessoa — e a
  // alternativa, carregá-las sob demanda, exigiria um segundo caminho de
  // leitura para responder a mesma pergunta.
  // TODAS AS LEITURAS DA MOLDURA JUNTAS (refatoração de velocidade): as
  // sugestões e os avais esperavam as outras cinco terminarem.
  const [ficha, avisos, tours, ehAtendimento, pedidosDeNota, sugestoes, avais] = await Promise.all([
    obterMinhaFicha(),
    minhasNotificacoes(),
    meusTours(),
    souDoAtendimento(),
    // A QUINTA LEITURA, e o custo é dito em vez de escondido: ela roda em toda
    // navegação do painel, como as duas do tour acima. É uma RPC `stable` sobre
    // uma tabela pequena, e é ela que faz o aviso aparecer em tempo real sem
    // nada novo no fio — `router.refresh()` remonta este layout, e o pedido
    // chega na renderização de servidor seguinte. Carregá-la sob demanda
    // exigiria um segundo caminho de leitura para a mesma pergunta.
    meuPedidoDeNotaEmAberto(),
    // AS SUGESTÕES só são lidas para a gestão (0158).
    ehGestor(profile.role) ? sugestoesParaLer() : Promise.resolve(null),
    // O AVISO FIXO DE APROVAÇÃO (0178): o que espera o aval de quem está olhando.
    avaisEsperandoPorMim(),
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
    /*
      O PROVEDOR ENVOLVE O LAYOUT INTEIRO, e não cada tela: o tour navega entre
      rotas, e um provedor por página perderia o passo no meio da travessia —
      remontar o provedor é zerar o estado dele. É a mesma razão pela qual
      `AtualizacaoAoVivo` mora aqui: o que ele faz não é específico de tela.
    */
    <ProvedorDoTour>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_DO_MENU }} />

      <div className="bg-surface-page flex min-h-dvh">
        <MenuLateral
          role={profile.role}
          ehAtendimento={ehAtendimento}
          nome={profile.nome}
          cargo={ficha?.cargo ?? null}
          avatarUrl={profile.avatar_url}
        />

        <div className="relative flex min-w-0 flex-1 flex-col">
          {/*
            A MALHA DE COR DO TOPO, da interface "Leve".

            Ela fica ATRÁS de tudo (`z-0`), não recebe clique, e termina em
            220px — a altura da topbar mais o cabeçalho da página. Cobre a
            busca e o título, que são texto grande, e acaba antes de qualquer
            rótulo pequeno. **O alfa dela foi medido e o teto é do LINK**: a
            conta inteira está no `globals.css`, em `--malha-no-pior-caso`.

            E é `absolute` dentro da coluna de conteúdo, não do `body`: a barra
            lateral tem fundo próprio, e uma malha que passasse por baixo dela
            apareceria nas bordas no tema claro.
          */}
          <div
            aria-hidden
            className="malha-do-painel pointer-events-none absolute inset-x-0 top-0 z-0 h-[190px]"
          />

          {/*
            A TOPBAR NÃO CARREGA MAIS O NOME DO MÓDULO, e a busca passou para a
            esquerda. É o desenho aprovado: uma faixa que tem a busca, o sino e
            o avatar, e mais nada.

            O nome não sumiu — DESCEU. Ele é o título grande da página agora,
            escrito por `BarraDeContexto` nas sete telas que tiraram o
            `PageHeader` no Sprint 9 e pelo próprio `PageHeader` no resto. A
            decisão daquele sprint continua valendo palavra por palavra ("o
            nome do módulo aparece uma vez só"); o que mudou foi ONDE essa vez
            acontece.

            E ela deixou de ter fundo e desfoque próprios: sobre a malha, uma
            faixa translúcida criava uma segunda borda horizontal onde o
            desenho não tem nenhuma.

            **Em REPOUSO. Ao rolar ela ganha chão**, e a razão está em
            `TopoDoPainel`: transparente e `sticky`, ela deixava o conteúdo
            subir por baixo e ficar visível nos 64px do topo, preso acima da
            barra de seções, que é opaca. A malha não paga nada por isso —
            quando o chão aparece, ela já saiu da tela.
          */}
          <TopoDoPainel>
            <MenuGaveta role={profile.role} ehAtendimento={ehAtendimento} />
            <BuscaGlobal />

            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              {/*
                NO LAYOUT, e não em cada tela.

                O que o aviso faz é `router.refresh()`, que remonta os Server
                Components da rota atual e preserva o estado do cliente. Como
                não há nada específico de tela nisso, uma cópia por tela seria
                vinte lugares para esquecer um — e a tela esquecida não
                pareceria quebrada, só não se atualizaria.

                Só o Painel. O Portal do Cliente não ouve este canal, e a
                policy da 0057 é o que garante.
              */}
              {/* ELE É MUDO AQUI, por decisão do usuário: *"retirar o botão
                  'Visualização ao vivo' da página inicial"*. O que sai é o
                  desenho — a inscrição no canal, a pausa que junta os avisos e
                  o `router.refresh()` continuam, porque é este componente que
                  os carrega e não há um segundo. A consequência está escrita
                  na prop: uma inscrição que cai deixou de avisar. */}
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
          {/* ----------------------------------------------------------------
              A LARGURA É DE 72rem, E NÃO HÁ MAIS EXCEÇÃO.

              `max-w-6xl` é o que faz as 63 telas terem a mesma medida de
              leitura, e é a única medida que existe aqui.

              **HOUVE UMA SAÍDA, e ela saiu com o único chamador.** Era
              `has-[[data-largo]]:max-w-none`: a tela que marcasse `data-largo`
              em qualquer lugar abaixo daqui perdia o teto, e quem marcava era
              a visão de BOARD de Minhas Tasks — naquele dia ela era `flex`
              com coluna fixa de 288px, e seis colunas davam 1788px. Decisão
              do usuário: *"a visualização de Board está mais expandida que as
              outras 2, deixe padronizado"*. **As duas pontas saem no mesmo
              commit**, que é a regra desta casa: um `has-[]` que nada mais
              aciona é o interruptor que a 0088 deixou para trás e que a 0090
              encontrou filtrando fora as linhas que ela acabara de criar.

              **E a saída NUNCA foi margem negativa**, que é o registro que
              vale para o dia em que uma tela larga voltar. `-mx-4 lg:-mx-8` é
              o caminho que parece óbvio e que a capa do cliente e a barra de
              contexto já pagaram duas vezes: com `mx-auto max-w-6xl`, tirar o
              respiro deixa a faixa mais larga que o conteúdo e ainda longe da
              borda da janela — nem alinhada nem de ponta a ponta, que é a
              única das três que parece defeito. E não é prop no layout porque
              o layout é de servidor e a visão mora na URL de uma tela só.
              ---------------------------------------------------------------- */}
          <main
            /* A EXCEÇÃO DE LARGURA VOLTOU, com UM chamador: o board de Gestão
               de Tasks (`data-largo`). Decisão do usuário: o kanban mostra
               todas as colunas sem rolar para o lado, "mesmo que ocupe mais
               espaço de tela". O board de Minhas Tasks continua na medida
               das outras visões, como ele pediu antes. */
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

      <BoasVindas
        convite={convite}
        primeiroNome={primeiroNome}
        tour={tour}
      />

      {/* O CONVITE DO MÓDULO descobre a tela pela ROTA, então ele mora aqui e
          não em nove páginas — a décima, a que alguém criar depois, nasceria
          sem micro-tour sem nada dizendo. */}
      <ConviteDeMicroTour tours={tours} />

      {/* O QUE FAZ O ACESSO RÁPIDO APRENDER (0142). Ele não desenha nada: o
          que ele faz é anotar qual módulo esta pessoa abriu, para o cartão da
          tela Início ordenar pela frequência dela em vez de uma lista fixa.

          **Aqui e não em cada tela**, pela razão de `AtualizacaoAoVivo` e do
          convite acima — e com uma segunda, que é mecânica: o layout do App
          Router não é remontado ao navegar entre as telas dele, então quem
          sabe que a rota mudou é o `usePathname` dentro dele. */}
      <GravadorDeVisitas />

      {/* O PEDIDO DE NOTA ATRAVESSA O PAINEL (0143), por decisão do usuário:
          *"o aviso deve aparecer em formato de pop-up global, independentemente
          da aba ou página em que o usuário esteja"*. Aqui pela mesma razão dos
          três acima — e com uma própria: é por ser lido no layout que ele
          aparece em tempo real, porque `router.refresh()` remonta este Server
          Component sem a pessoa navegar. */}
      <AvisoDoPedidoDeNota pedidos={pedidosDeNota} hojeISO={hojeNaAgencia()} />
    </ProvedorDoTour>
  );
}
