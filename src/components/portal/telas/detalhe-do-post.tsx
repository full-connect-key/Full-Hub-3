import { notFound } from "next/navigation";

import { SeloDeProgramado } from "@/components/portal/selo-de-programado";
import { SelosDasRedes } from "@/components/portal/selo-da-rede";
import {
  DetalheDoConteudo,
  dataLonga,
  type ModeloDoConteudo,
} from "@/components/portal/telas/detalhe-do-conteudo";
import { doPost } from "@/lib/aprovacoes/conteudo";
import { comentariosDe, enderecoDaArte } from "@/lib/dados/conteudo";
import {
  criacaoERevisaoDasPecas,
  obterPost,
  postsDoMesmoMes,
  urlsDasArtes,
  versoesDoPost,
} from "@/lib/dados/posts";
import {
  fraseDoPortao,
  mesDe,
  ROTULO_DA_PLATAFORMA,
  type PostDoPortal,
} from "@/lib/dominio/posts";

/**
 * O post, montado para a tela de decisão.
 *
 * **Aqui não há casca nenhuma: ela é de `DetalheDoConteudo`.** O que este
 * arquivo faz é ler `posts` e traduzir o resultado para o modelo que a casca
 * desenha. O entregável de campanha monta o mesmo modelo a partir de
 * `deliverables`, e é por isso que existe uma tela de detalhe só.
 *
 * O que é específico do post fica visível justamente por estar aqui: a rede
 * como selo, o horário na linha de contexto, o formato entre as propriedades,
 * e a vizinhança contada dentro do MÊS — porque foi de um calendário mensal
 * que a pessoa veio.
 *
 * `somenteLeitura` desliga os botões na visualização da equipe; a recusa de
 * verdade continua sendo `decidir_rodada_do_cliente`, que recusa quem não é o
 * cliente daquela rodada.
 */
export async function DetalheDoPost({
  postId,
  base,
  clienteId,
  comoEquipe,
  nomeDaEmpresa,
  agora,
}: {
  postId: string;
  base: string;
  clienteId: string | null;
  comoEquipe: boolean;
  nomeDaEmpresa: string;
  agora: string;
}) {
  const post = await obterPost(postId, clienteId ?? undefined);

  // 404 E NÃO 403, e é deliberado: para quem não pode ver, o post não existe.
  // Um 403 confirmaria que existe um material com aquele id — que é
  // exatamente o que alguém varrendo uuids quer saber.
  if (!post) notFound();

  // `postsDoMesmoMes` E NAO `postsDoMes(mesDe(data))`: a peca enviada num
  // portao do meio nao tem data (0044, 0076), e `mesDe(null)` estourava. A
  // vizinhanca sai do MES da peca -- `posts.social_task_id` --, que e o mesmo
  // recorte que a listagem passou a usar desde a 0091.
  const [versoes, comentarios, doMes, carimbos] = await Promise.all([
    versoesDoPost(post.id),
    comentariosDe(doPost(post.id)),
    postsDoMesmoMes(post, clienteId ?? undefined),
    criacaoERevisaoDasPecas([post.id]),
  ]);

  // O MES PARA O LINK DE VOLTA sai da primeira vizinha DATADA, e nao do post:
  // ele pode nao ter data nenhuma. Num mes em que nenhuma peca foi datada
  // ainda, o link volta sem o parametro e o calendario abre no mes corrente --
  // o que fica dito em vez de escondido: e o unico estado em que ele nao sabe
  // para onde voltar, e e justamente o mes que a agencia acabou de abrir.
  const mesDaVolta =
    post.dataPublicacao ??
    doMes.find((p) => p.dataPublicacao)?.dataPublicacao ??
    null;

  // OS SLIDES DA VERSÃO CORRENTE, e não só a capa: é o que o cliente percorre
  // antes de decidir. `versoes` já vem da mais nova para a mais velha.
  const daVersao = versoes[0]?.arquivos ?? [];

  const artes = await urlsDasArtes([
    post.arteUrl,
    ...daVersao,
    ...versoes.map((v) => v.arteUrl),
    // O VÍDEO VAI NA MESMA IDA (0120): mesmo bucket, mesma pasta do cliente,
    // e `assinarArquivos` já deduplica e descarta o nulo — uma segunda
    // chamada só para ele seria uma ida ao banco a mais em toda tela de
    // decisão, inclusive nas que não têm vídeo nenhum.
    post.videoCaminho,
  ]);

  // A CAPA ENTRA UMA VEZ SÓ. Ela é o primeiro slide, então mandá-la à frente
  // da lista mostraria a mesma imagem duas vezes no carrossel — e o cliente
  // contaria seis onde há cinco.
  const doCarrossel = daVersao
    .map((caminho) => enderecoDaArte(caminho, artes))
    .filter((u): u is string => !!u);
  const capa = enderecoDaArte(post.arteUrl, artes);

  const { anterior, proximo, posicao, total } = vizinhosDe(post, doMes);

  // O QUE ESTÁ ESPERANDO ELE, quando não é o material pronto (0076). Numa conta
  // que aprova a pauta, o primeiro que chega aqui é um parágrafo de texto — e o
  // que a tela mostra passa a ser ele, com a frase dizendo o que se decide.
  const portao = post.portaoDoCliente;
  // NA PAUTA, A PAUTA OCUPA O LUGAR DA ARTE (pedido do usuário): o cliente
  // decide o texto, e um quadro de arte vazio (ou de vídeo sem arquivo) no
  // lugar dela parecia material faltando.
  const semPeca =
    doCarrossel.length === 0 &&
    !capa &&
    !(post.midia === "video" && post.videoCaminho);
  const artesDoPost = portao
    ? []
    : doCarrossel.length > 0
      ? doCarrossel
      : capa
        ? [capa]
        : [];

  const modelo: ModeloDoConteudo = {
    conteudo: doPost(post.id),
    titulo: post.tema,
    linhaDeContexto:
      dataLonga(post.dataPublicacao) +
      (post.horario ? ` · ${post.horario}` : ""),
    status: post.status,
    selo: <SelosDasRedes plataformas={post.plataformas} />,
    // "PROGRAMADO", quando a peça já está agendada na rede (0111). Ele fica
    // ao lado do status e a `linhaDeContexto` logo abaixo já carrega o dia e
    // o horário — juntos, os três dizem a frase inteira: o cliente aprovou, a
    // agência agendou, e vai ao ar no dia 14 às 18h.
    confirmacao: post.programado ? <SeloDeProgramado /> : null,
    // O tema NÃO se repete aqui: ele é o título da página, logo acima. Um
    // campo que repete o cabeçalho ocupa a linha que o formato ou o prazo
    // poderiam ocupar.
    propriedades: [
      {
        rotulo: "Plataforma",
        valor: post.plataformas.map((p) => ROTULO_DA_PLATAFORMA[p]).join(" + "),
      },
      { rotulo: "Formato", valor: post.formato ?? "—" },
      { rotulo: "Horário", valor: post.horario ?? "A definir" },
      { rotulo: "Versão", valor: String(post.versaoAtual) },
      {
        rotulo: "Prazo para decidir",
        valor: post.prazoAprovacao
          ? dataLonga(post.prazoAprovacao)
          : "Sem prazo definido",
      },
    ],
    // O TEXTO É O DAQUILO QUE ESTÁ SENDO DECIDIDO, e o cabeçalho leva o nome
    // dele: "Legenda" em cima de uma pauta seria a tela dizendo a coisa errada
    // sobre o que a pessoa está lendo. O de-para mora num lugar só, a função
    // `o_que_o_cliente_decide()` — e o vocabulário interno da agência não
    // aparece aqui, que é a regra deste lado do produto.
    // SEM ARTE AINDA, A PAUTA OCUPA O LUGAR DELA (pedido do usuário), com ou
    // sem portão de pauta no fluxo do mês.
    texto:
      !portao && semPeca && post.pauta
        ? { titulo: "Pauta", rotulo: "a pauta", corpo: post.pauta }
        : portao
          ? {
              titulo: portao,
              rotulo: `a ${portao.toLowerCase()}`,
              corpo: post.textoDoPortao,
            }
          : { titulo: "Legenda", rotulo: "a legenda", corpo: post.legenda },
    aviso: portao ? fraseDoPortao(portao) : null,
    // A LEGENDA AO LADO DA ARTE, e só no post — decisão do usuário. É o
    // arranjo do Instagram aberto no computador, e é o que o cliente vai ver
    // quando a peça for ao ar. A explicação inteira mora em `textoAoLado`.
    //
    // **É derivado da ARTE e não uma constante `true`**, porque desde a 0076 o
    // post pode chegar sem arte nenhuma: numa coluna de 340px ao lado de nada, o
    // texto ficaria estreito de graça. Antes da 0076 os dois eram a mesma
    // coisa — post com o cliente sem arte era recusado pelo banco.
    textoAoLado:
      artesDoPost.length > 0 || (post.midia === "video" && !portao && !semPeca),
    artes: artesDoPost,
    // O VÍDEO, pelas duas formas (0120). **A pergunta é a MÍDIA e não a
    // presença do arquivo**: uma peça de vídeo sem nada anexado precisa do
    // quadro que diz isso, e `midia` é o enum que decide qual editor aparece
    // do lado de cá desde a 0042 — é ele a resposta, e não a coluna que por
    // acaso está preenchida.
    video:
      post.midia === "video" && !portao && !semPeca
        ? {
            src: post.videoCaminho ? (artes[post.videoCaminho] ?? null) : null,
            poster: capa,
            link: post.videoUrl,
          }
        : null,
    versaoAtual: post.versaoAtual,
    // O post ainda não oferece download: quem publica é a agência, e o
    // arquivo do cliente é o que vai ao ar, não o que ele guarda. Se um dia
    // fizer sentido, é preencher este campo — a casca já sabe desenhar.
    download: null,
    rodadaPendenteId: post.rodadaPendenteId,
    decididoPor: post.decididoPor,
    decididoEm: post.decididoEm,
    recebidoEm: post.enviadoEm,
    producaoEm: carimbos.get(post.id)?.producaoEm ?? null,
    revisaoEm: carimbos.get(post.id)?.revisaoEm ?? null,
    decisaoPedidaEm: post.decisaoPedidaEm,
    voltar: {
      href: mesDaVolta
        ? `${base}/social-media?mes=${mesDe(mesDaVolta)}`
        : `${base}/social-media`,
      rotulo: "Voltar ao calendário",
    },
    vizinhos: {
      anterior: anterior ? `${base}/social-media/${anterior.id}` : null,
      proximo: proximo ? `${base}/social-media/${proximo.id}` : null,
      posicao,
      total,
    },
    rotuloDosVizinhos: "Outros materiais do mês",
  };

  return (
    <DetalheDoConteudo
      modelo={modelo}
      versoes={versoes}
      comentarios={comentarios}
      artes={artes}
      agora={agora}
      nomeDaEmpresa={nomeDaEmpresa}
      comoEquipe={comoEquipe}
    />
  );
}

/**
 * O anterior e o próximo, na ordem do calendário.
 *
 * A ordem é a mesma da tela de onde a pessoa veio — data e depois horário —,
 * porque uma segunda ordem aqui faria "próximo" apontar para um post que não
 * era o de baixo na lista.
 */
function vizinhosDe(post: PostDoPortal, doMes: PostDoPortal[]) {
  // AS SEM DATA FICAM NO FIM, e entre elas a ordem é a do tema: é a mesma
  // ordem da bandeja "Sem data definida" e da grade do feed, e três ordens
  // diferentes para a mesma lista fariam "próximo" levar a uma peça que não é
  // a de baixo na tela.
  const ordenados = [...doMes].sort((a, b) => {
    if (!a.dataPublicacao && !b.dataPublicacao)
      return a.tema.localeCompare(b.tema, "pt-BR");
    if (!a.dataPublicacao) return 1;
    if (!b.dataPublicacao) return -1;

    const porData = a.dataPublicacao.localeCompare(b.dataPublicacao);
    if (porData !== 0) return porData;
    return (a.horario ?? "99:99").localeCompare(b.horario ?? "99:99");
  });

  const indice = ordenados.findIndex((p) => p.id === post.id);
  return {
    anterior: indice > 0 ? ordenados[indice - 1] : null,
    proximo:
      indice >= 0 && indice < ordenados.length - 1
        ? ordenados[indice + 1]
        : null,
    // O CONTADOR SAI DAQUI, e não de uma segunda contagem na tela: a ordem e
    // o índice já foram calculados acima, e duas contagens para "qual é esta
    // peça de quantas" divergiriam no dia em que alguém mexesse na ordem de
    // uma delas — e o número está ao lado das setas que usam essa ordem.
    posicao: indice >= 0 ? indice + 1 : null,
    total: ordenados.length,
  };
}
