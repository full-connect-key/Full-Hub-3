import Link from "next/link";
import { hojeNaAgencia, horaNaAgencia } from "@/lib/dominio/datas";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowLeft, Download } from "lucide-react";

import { AndamentoDoMaterial } from "@/components/portal/andamento-do-material";
import { DecisoesDoConteudo } from "@/components/portal/decisoes-do-conteudo";
import { HistoricoDeVersoes } from "@/components/portal/historico-de-versoes";
import { NavegacaoEntrePecas } from "@/components/portal/navegacao-entre-pecas";
import { TextoDoConteudo } from "@/components/portal/texto-do-conteudo";
import { ThreadDeComentarios } from "@/components/portal/thread-de-comentarios";
import { CardSelecionado } from "@/components/portal/card-selecionado";
import {
  DecisaoPorArquivo,
  type ArquivoNaDecisao,
} from "@/components/portal/decisao-por-arquivo";
import { VideoComMarcas } from "@/components/portal/video-com-marcas";
import { VisualizadorDeArte } from "@/components/portal/visualizador-de-arte";
import { QuadroDeVideo } from "@/components/shared/quadro-de-video";
import { StatusBadge } from "@/components/shared/status-badge";
import type {
  ComentarioDoConteudo,
  VersaoDoConteudo,
} from "@/lib/dados/conteudo";
import type { Conteudo } from "@/lib/aprovacoes/conteudo";
import type { ContentStatus } from "@/lib/supabase/database.types";

/**
 * A tela em que o cliente decide sobre UM material.
 *
 * **É uma só, e serve o post e o entregável de campanha.** A razão é a de
 * sempre neste produto: duas telas que fazem a mesma coisa divergem na
 * primeira mudança, e aqui a divergência apareceria no lugar mais caro, que é
 * o botão de aprovar.
 *
 * **O que é compartilhado é a CASCA; o que muda é o modelo.** Cada módulo lê
 * as tabelas dele — post e `posts`, entregável e `deliverables` — e monta este
 * objeto. Tentar compartilhar também a leitura levaria a um `if tipo ===` no
 * meio de cada consulta, que é a duplicação de volta com outro nome.
 *
 * A ordem é a ordem da decisão: arte grande, propriedades, texto, e só então
 * os botões. Botão antes da arte convida a aprovar sem olhar — e o material
 * que volta "aprovado sem ninguém ter visto" é o retrabalho mais caro.
 *
 * **E OS BOTÕES PASSARAM A SER A BARRA DO PÉ DO CARTÃO DA PRÉVIA.** Estava
 * escrito aqui e no corpo do componente que eles ficavam FORA dele, *"porque um
 * cartão dentro de outro faz quem lê encontrar a caixa antes da ação"* — e essa
 * frase é sobre CARTÃO DENTRO DE CARTÃO: uma barra separada por um fio, sem
 * borda, sem raio, sem sombra e sem chão próprio, não é um segundo cartão. A
 * ORDEM, que é o que aquela regra protege, não muda: a barra continua vindo
 * depois da arte. O que se ganha é a peça e a decisão no mesmo objeto — soltos,
 * nada dizia que aquele "Aprovar" é daquela arte, numa tela que navega entre
 * irmãos. A razão inteira mora ao lado da barra, onde ela é desenhada.
 */
export type ModeloDoConteudo = {
  conteudo: Conteudo;
  titulo: string;
  /** A linha embaixo do título: data e hora, ou a linhagem na campanha. */
  linhaDeContexto: string | null;
  status: ContentStatus;
  /** Um selo antes do status — a rede social, no caso do post. */
  selo?: React.ReactNode;
  propriedades: { rotulo: string; valor: string }[];
  /**
   * "Legenda" no post, "Descrição" no entregável.
   *
   * `titulo` é o cabeçalho da seção e o rótulo do histórico de versões;
   * `rotulo` é a mesma palavra em minúscula, que entra no meio das frases
   * ("Copiar legenda", "Ler a descrição inteira").
   */
  texto: { titulo: string; rotulo: string; corpo: string | null };
  /**
   * O texto fica AO LADO da arte, e não abaixo dela (decisão do usuário:
   * *"quero que na visualização do cliente, a legenda apareça ao lado da
   * imagem, para deixar o mais próximo do instagram possível"*).
   *
   * **É uma bandeira do modelo e não o padrão da casca**, porque a razão dela
   * é do POST e não do material em geral: um post é uma arte quadrada com uma
   * legenda ao lado, que é exatamente o arranjo que o cliente vai ver quando
   * a peça for ao ar — e conferir a legenda contra a arte é a decisão que ele
   * veio tomar. O entregável de campanha é um PDF de impressão ou um AI
   * aberto, e a descrição dele é uma instrução de produção: espremê-la numa
   * coluna de 340px ao lado de uma lâmina A5 deitada tira largura da peça
   * para dar a um texto que não se lê em paralelo com ela.
   */
  textoAoLado?: boolean;
  /**
   * O aviso acima do material, quando o que saiu NÃO é o material pronto.
   *
   * ------------------------------------------------------------------------
   * Ele nasceu com o portão do meio da corrente do social (migration 0076):
   * numa conta que aprova a pauta, o primeiro material que chega ao cliente é
   * um parágrafo de texto, semanas antes de existir arte. Sem esta linha a tela
   * abriria igual à de sempre — moldura de arte, legenda, dois botões — e a
   * pessoa aprovaria sem saber o que estava aprovando.
   *
   * **E ele decide se a moldura de arte aparece:** com aviso e sem arte, o
   * quadro é omitido. Aquele quadro diz *"este material ainda não tem arte
   * anexada"*, que é verdade e lê como defeito — e ocupa a primeira dobra
   * inteira para dizer que não há nada ali. Sem o aviso, a moldura fica: aí a
   * ausência de arte É uma falta, e esconder o quadro esconderia a falta.
   * ------------------------------------------------------------------------
   */
  aviso?: string | null;
  /**
   * UM FATO BOM SOBRE A PEÇA, ao lado do status (migration 0111).
   *
   * ------------------------------------------------------------------------
   * Hoje há um: o post já programado na rede. Ele NÃO cabe em `aviso` por
   * duas razões, e as duas são mecânicas antes de serem de tom: `aviso` é
   * `--warning`, que diz "falta um passo" — e aqui não falta nenhum —, e é
   * ele que decide se a moldura de arte aparece, então um aviso numa peça sem
   * arte esconderia a moldura que diz que a arte está faltando.
   *
   * **E ele vem DEPOIS do status, não antes.** Os dois não se repetem: o
   * status é o ciclo com o cliente ("Aprovado" — ele decidiu), e este é o que
   * a agência fez depois da decisão. Lido antes, ele pareceria o estado da
   * peça, e aí a tela teria dois.
   *
   * **O entregável de campanha não preenche este campo**, e a ausência é
   * decisão: a peça de campanha não é agendada em rede nenhuma — ela vai para
   * a gráfica ou para o cliente. É `React.ReactNode` e não `string` pela razão de
   * `selo`: quem sabe desenhar o fato é quem o tem.
   * ------------------------------------------------------------------------
   */
  confirmacao?: React.ReactNode;
  /** A peça, em ordem. Um entregável tem uma; um carrossel tem as que o
   *  cliente vai percorrer antes de decidir — e decidir sobre a primeira,
   *  quando há cinco, é decidir sobre um quinto do material. */
  artes: string[];
  /**
   * O VÍDEO DA PEÇA, quando é vídeo que ela é (0120).
   *
   * **Ele SUBSTITUI o visualizador de arte, e não divide a tela com ele.**
   * `VisualizadorDeArte` é zoom e pan sobre `<img>` — um `.mp4` ali aparece
   * quebrado, que é a razão escrita na 0042 para o vídeo não ter preview. O
   * que muda é a peça, não o arranjo: o quadro fica no mesmo lugar, a legenda
   * continua ao lado, e os botões continuam depois.
   *
   * Nulo em tudo que não é vídeo — e aí nada muda nesta tela.
   */
  video?: {
    src: string | null;
    poster: string | null;
    link: string | null;
  } | null;
  versaoAtual: number;
  rodadaPendenteId: string | null;
  /**
   * OS ARQUIVOS DA ENTREGA, quando o cliente decide UM A UM (0186). Com mais
   * de um, a decisão por arquivo toma o lugar dos três botões.
   */
  arquivosParaDecidir?: ArquivoNaDecisao[];
  decididoPor: string | null;
  decididoEm: string | null;
  /**
   * QUANDO O MATERIAL CHEGOU PARA O CLIENTE — `enviado_em`.
   *
   * **Ele data o primeiro passo da escada de andamento**, e é o único instante
   * desta tela que não vem de uma rodada. Cada módulo o lê da tabela dele:
   * `posts.enviado_em` e `deliverables.enviado_em` — a casca não sabe de qual
   * das duas, que é a razão de ele ser campo do modelo e não parâmetro.
   *
   * Nulo é possível e não é defeito: o material pode ter sido carimbado antes
   * de a coluna existir. O passo aparece cumprido, sem hora — porque tudo o
   * que o cliente enxerga foi enviado (as duas policies exigem `enviado_em`).
   */
  recebidoEm: string | null;
  /**
   * OS DOIS CARIMBOS DA CORRENTE DO MÊS (0154), **opcionais porque só o POST
   * os tem**: o entregável de campanha não tem corrente, e um campo
   * obrigatório ali faria o adaptador dele passar nulo por obrigação em vez de
   * por ausência. Eles vêm de `criacao_e_revisao_das_pecas()`, que devolve só
   * os dois instantes — o cliente não tem policy na corrente e não passa a ter.
   */
  producaoEm?: string | null;
  revisaoEm?: string | null;
  /**
   * Quando a decisão desta rodada foi pedida — `approval_rounds.solicitado_em`.
   *
   * **Pendente ou decidida**: é ela que data o passo "Enviado para a sua
   * decisão", e numa peça já aprovada esse passo é justamente o que alguém
   * volta aqui para conferir — quanto tempo a decisão levou.
   */
  decisaoPedidaEm: string | null;
  /**
   * O arquivo para baixar, quando existe um.
   *
   * **A escolha de resolução não está aqui, e não é esquecimento** — ela é de
   * outro momento do produto. O que existe hoje é o arquivo como ele foi
   * enviado, que é o que resolve o caso mais comum: a pessoa quer mandar a
   * arte para alguém que não tem acesso ao portal.
   */
  download: { href: string; nome: string } | null;
  voltar: { href: string; rotulo: string };
  vizinhos: {
    anterior: string | null;
    proximo: string | null;
    /** Qual peça desta sequência é esta — o "3" de "3 de 8" (item 11). */
    posicao: number | null;
    total: number;
  };
  /** O rótulo acessível da navegação entre irmãos. */
  rotuloDosVizinhos: string;
};

export function DetalheDoConteudo({
  modelo,
  versoes,
  comentarios,
  artes,
  agora,
  nomeDaEmpresa,
  comoEquipe,
}: {
  modelo: ModeloDoConteudo;
  versoes: VersaoDoConteudo[];
  comentarios: ComentarioDoConteudo[];
  /** Endereços já assinados, por caminho. */
  artes: Record<string, string>;
  agora: string;
  nomeDaEmpresa: string;
  comoEquipe: boolean;
}) {
  /**
   * HÁ ALGO PARA MOSTRAR NO LUGAR DA PEÇA?
   *
   * A regra é a do campo `aviso`, e ela não muda: com aviso e sem arte, a
   * moldura é omitida — ela diz *"este material ainda não tem arte anexada"*,
   * que é verdade e lê como defeito, e ocuparia a primeira dobra inteira para
   * informar que não há nada ali. Sem o aviso a moldura fica: aí a ausência de
   * arte É uma falta, e esconder o quadro esconderia a falta.
   */
  // O VÍDEO CONTA COMO PREVIEW (0120), e sem esta linha ele cairia no ramo de
  // baixo — o do portão do meio, onde o TEXTO é a peça. Um post de vídeo com
  // legenda mostraria a legenda em largura inteira e o vídeo em lugar nenhum.
  // E A PERGUNTA É SE O MODELO TEM VÍDEO, não se o vídeo tem arquivo: a peça
  // de vídeo sem arquivo anexado precisa do quadro que diz isso, e não do ramo
  // de baixo, onde o TEXTO vira a peça. Esse ramo é do portão do meio (0076),
  // onde a pauta É o material; aqui o material existe e está faltando.
  const temPreview =
    Boolean(modelo.video) || modelo.artes.length > 0 || !modelo.aviso;

  /**
   * QUANTOS COMENTÁRIOS TEM CADA QUADRO — o "indicadores" do pedido (0126).
   *
   * **A conta é na TELA e não no banco**, pela razão de sempre: a lista
   * inteira já está aqui, e uma segunda consulta somando por card daria dois
   * números para o mesmo fato — e o que divergiria é o do selo, que é
   * justamente o que faz alguém clicar.
   *
   * **E ela conta a RAIZ e as RESPOSTAS**, porque o selo responde "tem
   * conversa aqui?" e uma resposta é conversa. Contar só as raízes deixaria um
   * card com três respostas e nenhuma pergunta nova parecendo vazio.
   */
  const marcadoresDosCards =
    modelo.artes.length > 1
      ? modelo.artes.map(
          (_, i) => comentarios.filter((c) => c.cardIndice === i).length,
        )
      : undefined;

  /**
   * A COMPOSIÇÃO, quando a peça é uma — e `undefined` quando não é.
   *
   * **Ela sai de `modelo.artes` e não de `midia`**, e a escolha é o que faz
   * isto valer para post e para entregável sem um `if` por tipo: o que decide
   * se existe card é haver mais de um quadro NA TELA. Um entregável cujos
   * arquivos são o PDF, o AI e o JPG não chega aqui com três artes — `artes`
   * é só o que o visualizador desenha, e `EH_IMAGEM` (0053) já separa isso.
   */
  const composicao =
    modelo.artes.length > 1
      ? { quadros: modelo.artes.length, versaoAtual: modelo.versaoAtual }
      : undefined;

  /**
   * O TEXTO APARECE UMA VEZ SÓ, e em um de três lugares — o que decide é o que
   * ele É naquele material: a legenda ao lado da arte (post), a peça inteira
   * quando não há arte (o portão do meio), ou uma instrução de produção em
   * largura inteira (entregável de campanha).
   */
  const textoNaColunaEstreita = modelo.textoAoLado === true && temPreview;

  // AS DECISÕES SÃO UM ELEMENTO SÓ, DESENHADO EM DOIS LUGARES.
  //
  // Com preview elas são a barra do PÉ do cartão da prévia; sem preview a peça
  // é o `Texto`, que é um componente compartilhado usado em três posições desta
  // mesma tela — pôr a barra dentro dele mexeria nas outras duas. Então o
  // elemento é um, e quem muda é onde ele cai.
  //
  // Escrevê-lo duas vezes seria a segunda cópia dos dois props, e a que
  // divergiria é a do ramo sem preview, que é o portão do meio da corrente
  // (0076) e quase não se abre.
  const decisoes =
    modelo.rodadaPendenteId && (modelo.arquivosParaDecidir?.length ?? 0) > 1 ? (
      <DecisaoPorArquivo
        // A chave refaz as escolhas quando a rodada muda.
        key={modelo.rodadaPendenteId}
        rodadaId={modelo.rodadaPendenteId}
        arquivos={modelo.arquivosParaDecidir!}
        somenteLeitura={comoEquipe}
      />
    ) : (
      <DecisoesDoConteudo
        rodadaPendenteId={modelo.rodadaPendenteId}
        somenteLeitura={comoEquipe}
        // A escolha texto/arte vale para o post (0173) e para a peça de
        // campanha (0175): nos dois o banco devolve o ajuste a quem refaz.
        comEscolha
        conteudo={modelo.conteudo}
      />
    );

  return (
    // O PROVEDOR DO CARD EM FOCO ENVOLVE A TELA INTEIRA (0126).
    //
    // Ele é cliente e os `children` continuam sendo o RSC renderizado no
    // servidor — é por isso que ele pode estar aqui sem puxar o texto e o
    // histórico para o bundle. Quem lê o número são dois: o visualizador, que
    // desenha a faixa, e a thread, que precisa mostrar a conversa do quadro
    // que está em foco. Entre os dois, na ordem da página, ficam o texto e o
    // histórico de versões — então não havia como levantar o estado sem
    // transformar esta página de SERVIDOR em componente de cliente.
    <CardSelecionado>
      <div className="space-y-8">
        {/* ------------------------------------------------------- cabeçalho -- */}
        <div className="space-y-4">
          <Link
            href={modelo.voltar.href}
            className="text-text-muted hover:text-foreground inline-flex items-center gap-1.5 text-sm transition-colors"
          >
            <ArrowLeft aria-hidden className="size-4" />
            {modelo.voltar.rotulo}
          </Link>

          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-2">
              <h1 className="text-[clamp(24px,3.4vw,34px)] leading-[1.1] font-bold tracking-[-0.045em] text-balance">
                {modelo.titulo}
              </h1>
              {modelo.linhaDeContexto ? (
                <p className="text-text-muted text-sm">
                  {modelo.linhaDeContexto}
                </p>
              ) : null}
            </div>

            {/* A PÍLULA DE ESTADO FICA À DIREITA DO TÍTULO, e não acima dele.
              Ela morava na pilha do título, numa linha própria em cima — e ali
              ela era a PRIMEIRA coisa que se lia, antes do nome da peça: a tela
              dizendo em que pé está uma coisa que ela ainda não nomeou. O
              título identifica o material, o estado é o que se consulta DEPOIS
              de reconhecê-lo, e na linha dele os dois se leem de uma vez.

              **O CUSTO ESTÁ DITO:** num celular o `flex-wrap` desce esta coluna
              para baixo do título, então a pílula sai de cima e vai para
              baixo. É a troca certa — o nome da peça é o que a pessoa procura
              primeiro —, e nenhum respiro mágico é acrescentado para disfarçar
              a quebra: `items-baseline` não tem como alinhar duas pilhas de
              bloco, e `items-start` é o que sobra de honesto.

              NAVEGAÇÃO ENTRE IRMÃOS: quem entra para aprovar raramente aprova
              um só. Voltar à lista a cada peça é o atrito que faz a pessoa
              deixar os outros para depois.

              ELA GANHOU PALAVRA, CONTADOR E TECLADO (item 11). Eram dois
              discos com uma seta dentro e mais nada: sem dizer o que fazem,
              sem dizer onde a pessoa está na sequência, e sem saber quantas
              faltam. *"O usuário não deve precisar arrastar a arte para
              navegar"* — e com duas setas mudas a alternativa era voltar à
              lista.

              O CONTADOR FICA NO MEIO, entre as duas, porque é o que elas
              percorrem: "Anterior | 3 de 8 | Próxima" se lê como uma frase. */}
            <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
              <div className="flex flex-wrap items-center gap-2">
                {modelo.selo}
                <StatusBadge status={modelo.status} noPortal />
                {modelo.confirmacao}
              </div>
              <NavegacaoEntrePecas
                anterior={modelo.vizinhos.anterior}
                proximo={modelo.vizinhos.proximo}
                posicao={modelo.vizinhos.posicao}
                total={modelo.vizinhos.total}
                rotulo={modelo.rotuloDosVizinhos}
              />
            </div>
          </div>
        </div>

        {/* ---------------------------------------------- a peça e o andamento --
          DUAS COLUNAS, e a estreita fica à DIREITA — que é a regra escrita do
          produto: a coluna de 340px vai à direita quando ela é um RESUMO, e à
          esquerda quando ela é um ÍNDICE. Aqui ela acompanha o que a pessoa
          veio fazer (em que pé está, qual o prazo, de que campanha é), e quem
          decide é a peça: ela fica na coluna larga, que é onde a decisão
          acontece.

          **E A SEÇÃO "Informações" DEIXOU DE EXISTIR como faixa própria.** As
          cinco linhas dela — campanha, frente, arquivo, versão, prazo —
          moraram numa faixa de largura inteira abaixo da arte, e quem está
          decidindo consulta aquilo JUNTO com o andamento: "esperando desde o
          dia 12" e "prazo dia 14" são a mesma pergunta partida em dois
          lugares da página. Elas são a metade de baixo do cartão de
          andamento.

          A LEGENDA CONTINUA AO LADO DA ARTE no post, e é a decisão do usuário
          que não se desfaz aqui: *"quero que na visualização do cliente, a
          legenda apareça ao lado da imagem, para deixar o mais próximo do
          instagram possível"*. Ela é o primeiro cartão da coluna estreita,
          acima do andamento — a conferência que a pessoa veio fazer é o texto
          contra a arte, e o andamento é consulta. A explicação inteira está em
          `textoAoLado`, lá em cima. */}
        {/* O AVISO VEM ANTES DO MATERIAL, e não entre ele e os botões: é a
          frase que diz o que está sendo decidido, e ela só serve se for lida
          ANTES. `--warning` e nunca `--danger` — não há erro nenhum aqui, há
          um passo do caminho. */}
        {modelo.aviso ? (
          <p className="bg-warning-soft text-warning rounded-lg px-3.5 py-2.5 text-sm font-semibold">
            {modelo.aviso}
          </p>
        ) : null}

        {/* O ANDAMENTO FICA À ESQUERDA E A PRÉVIA À DIREITA, a partir de `lg` —
            é a referência que o usuário mandou. No celular a ordem do DOM
            manda, e ali a peça vem primeiro: é ela que a pessoa veio ver. */}
        <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4 lg:order-2">
            {temPreview ? (
              <section
                aria-labelledby="previa-do-material"
                className="bg-surface-card rounded-card shadow-cartao space-y-3.5 border p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2
                    id="previa-do-material"
                    className="text-text-secondary text-[11px] font-semibold tracking-wide uppercase"
                  >
                    Prévia
                  </h2>
                  {/* "DE N" SÓ QUANDO O TOTAL FECHA COM O NÚMERO DA VERSÃO.
                    `versaoAtual` é um contador da linha e `versoes` é o que o
                    cliente consegue LER — e os dois divergem: a peça pode ter
                    sido reenviada sem versão nova, e a imagem do protótipo
                    saiu dizendo "versão 3 de 2", que é uma contagem que
                    ninguém consegue conferir. Sem o total, "versão 3" continua
                    verdadeiro e não promete um histórico que a tela não tem —
                    e quem quer o histórico tem o botão logo abaixo, com a
                    contagem dele. */}
                  <p className="text-text-muted text-xs tabular-nums">
                    {versoes.length >= modelo.versaoAtual
                      ? `versão ${modelo.versaoAtual} de ${versoes.length}`
                      : versoes.length > 0
                        ? `versão ${modelo.versaoAtual}`
                        : null}
                    {modelo.decisaoPedidaEm
                      ? `${versoes.length > 0 ? " · " : ""}enviada em ${hojeNaAgencia(
                          parseISO(modelo.decisaoPedidaEm),
                        )
                          .slice(5)
                          .split("-")
                          .reverse()
                          .join(
                            "/",
                          )} às ${horaNaAgencia(parseISO(modelo.decisaoPedidaEm))}`
                      : null}
                  </p>
                </div>

                {modelo.video?.src ? (
                  /* O vídeo que mora no Hub aceita o ponto do comentário,
                     com o instante (0176). */
                  <VideoComMarcas
                    src={modelo.video.src}
                    poster={modelo.video.poster}
                    titulo={modelo.titulo}
                  />
                ) : modelo.video ? (
                  <QuadroDeVideo
                    src={modelo.video.src}
                    poster={modelo.video.poster}
                    link={modelo.video.link}
                    titulo={modelo.titulo}
                  />
                ) : (
                  <VisualizadorDeArte
                    marcadores={marcadoresDosCards}
                    imagens={modelo.artes}
                    alt={`Arte de ${modelo.titulo}`}
                  />
                )}

                {/* OS BOTÕES VÊM DEPOIS DA PEÇA, sempre — botão antes da arte
                  convida a aprovar sem olhar, e o material que volta "aprovado
                  sem ninguém ter visto" é o retrabalho mais caro. **Isso
                  continua inteiro**, e é o que permite a reversão abaixo.

                  **ELES PASSARAM A FICAR DENTRO DO CARTÃO DA PRÉVIA, e isto é
                  uma reversão declarada.** Estava escrito aqui, neste lugar:
                  *"Eles ficam FORA do cartão da prévia: um cartão dentro de
                  outro faz quem lê encontrar a caixa antes da ação."* A frase é
                  sobre CARTÃO DENTRO DE CARTÃO, e uma barra separada por um fio
                  no pé do mesmo cartão não é um segundo cartão: não tem borda,
                  não tem raio, não tem sombra e não tem chão próprio. O que a
                  regra protegia era a ORDEM — e a ordem não muda, porque a
                  barra continua vindo depois da arte.

                  **O QUE SE GANHA É A PEÇA E A DECISÃO NO MESMO OBJETO.**
                  Soltos, o cartão da prévia terminava e os botões começavam
                  quatro pixels abaixo, sem nada dizendo que aquele "Aprovar" é
                  daquela arte — numa tela que navega entre irmãos, a dúvida
                  "aprovar o quê?" é exatamente a que não pode existir.

                  **A BARRA NÃO TEM FUNDO, e isso é mecânico antes de ser de
                  desenho:** um chão próprio no pé de uma caixa `rounded-card`
                  esquadraria os dois cantos de baixo contra o raio, e obrigaria
                  um `overflow-hidden` na seção — que cortaria a rolagem
                  horizontal da faixa da composição e o quadro de zoom. O que
                  separa a barra é o FIO, e as margens negativas são o que o
                  fazem atravessar o cartão de ponta a ponta. *Isto não é a
                  margem negativa que a regra da casa recusa:* aquela é sobre
                  faixa de largura inteira contra o `mx-auto max-w-6xl` do
                  `main`; aqui ela é interna a um cartão cujo respiro é meu.

                  **E ELA É CONDICIONADA À RODADA PENDENTE** porque
                  `DecisoesDoConteudo` devolve `null` ANTES de olhar
                  `somenteLeitura`: sem a pergunta aqui, uma peça já decidida
                  sairia com um fio e um respiro soltos no pé do cartão. */}
                {modelo.rodadaPendenteId ? (
                  <div className="-mx-4 -mb-4 flex flex-wrap items-center justify-end gap-2 border-t px-4 pt-3.5 pb-4">
                    {decisoes}
                  </div>
                ) : null}
              </section>
            ) : (
              /* SEM PREVIEW, O TEXTO É A PEÇA. É o portão do meio da corrente
               (0076): numa conta que aprova a pauta, o que chegou ao cliente é
               um parágrafo, e ele ocupa a coluna da decisão porque ele É o que
               está sendo decidido. */
              <Texto texto={modelo.texto} />
            )}

            {/* AQUI ELAS CONTINUAM FORA, e a assimetria é a decisão acima: sem
              preview a peça é o `Texto`, que é compartilhado. */}
            {temPreview ? null : decisoes}

            {modelo.download ? (
              <a
                href={modelo.download.href}
                download={modelo.download.nome}
                className="hover:bg-accent border-input bg-card inline-flex min-h-9 items-center gap-2 rounded-md border px-3.5 text-sm font-medium transition-colors"
              >
                <Download aria-hidden className="size-4" />
                Baixar arquivo
              </a>
            ) : null}
          </div>

          <div className="space-y-4 lg:order-1">
            <AndamentoDoMaterial
              status={modelo.status}
              recebidoEm={modelo.recebidoEm}
              producaoEm={modelo.producaoEm}
              revisaoEm={modelo.revisaoEm}
              decisaoPedidaEm={modelo.decisaoPedidaEm}
              decididoEm={modelo.decididoEm}
              decididoPor={modelo.decididoPor}
              propriedades={modelo.propriedades}
              agora={agora}
            />

            {textoNaColunaEstreita ? <Texto texto={modelo.texto} /> : null}
          </div>
        </div>

        {/* A DESCRIÇÃO DO ENTREGÁVEL FICA EM LARGURA INTEIRA, e não na coluna de
          340px: ela é uma instrução de produção — a medida da lâmina, o papel,
          o que vai no verso —, e não uma legenda que se lê em paralelo com a
          arte. Espremê-la numa coluna estreita a quebra a cada três palavras. */}
        {!textoNaColunaEstreita && temPreview ? (
          <Texto texto={modelo.texto} />
        ) : null}

        <HistoricoDeVersoes
          versoes={versoes}
          artes={artes}
          versaoAtual={modelo.versaoAtual}
          rotuloDoTexto={modelo.texto.titulo}
        />

        <ThreadDeComentarios
          conteudo={modelo.conteudo}
          comentarios={comentarios}
          agora={agora}
          nomeDaEmpresa={nomeDaEmpresa}
          somenteLeitura={comoEquipe}
          composicao={composicao}
        />
      </div>
    </CardSelecionado>
  );
}

/**
 * A legenda, a descrição, ou a pauta — num cartão.
 *
 * **Escrito uma vez e posicionado três**, porque as três posições são o MESMO
 * conteúdo em papéis diferentes. Três cópias do bloco divergiriam na primeira
 * mudança, e a que divergiria é a do portão do meio: a que aparece só nas
 * contas que aprovam a pauta antes da produção.
 */
function Texto({ texto }: { texto: ModeloDoConteudo["texto"] }) {
  return (
    <section className="bg-surface-card rounded-card shadow-cartao min-w-0 space-y-3 border p-4">
      <h2 className="text-text-secondary text-[11px] font-semibold tracking-wide uppercase">
        {texto.titulo}
      </h2>
      <TextoDoConteudo texto={texto.corpo} rotulo={texto.rotulo} />
    </section>
  );
}

export function dataLonga(iso: string | null): string {
  if (!iso) return "—";
  return format(parseISO(iso), "d 'de' MMMM 'de' yyyy", { locale: ptBR });
}
