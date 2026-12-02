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
    textoAoLado:
      artesDoPost.length > 0 || (post.midia === "video" && !portao && !semPeca),
    artes: artesDoPost,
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
