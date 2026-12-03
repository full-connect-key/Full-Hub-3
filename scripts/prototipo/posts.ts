/**
 * Versao de prototipo de src/lib/dados/posts.ts.
 *
 * Um mes com os sete status representados, duas versoes num deles e uma
 * conversa curta. A arte sai de /exemplos/, que sao arquivos do proprio site:
 * `urlsDasArtes` nao assina caminho que comeca com "/", entao eles chegam a
 * tela iguais aqui e no app de verdade.
 */
import type { VersaoDoConteudo } from "../../src/lib/dados/conteudo";
import type { PostDoPortal } from "../../src/lib/dominio/posts";

export type { VersaoDoConteudo };

const HOJE = new Date();
const MES = `${HOJE.getFullYear()}-${String(HOJE.getMonth() + 1).padStart(2, "0")}`;
const dia = (n: number) => `${MES}-${String(n).padStart(2, "0")}`;

/**
 * UM INSTANTE RELATIVO, e nunca uma data literal.
 *
 * A escada de andamento do detalhe escreve "hoje 10:40", "ontem 15:05" e
 * "12/11 09:12" — os tres formatos saem de `quandoDoPasso()`, comparando com o
 * dia da agencia. Com carimbo fixo no stub, a imagem mostraria sempre o
 * terceiro, e os dois primeiros nao sairiam em imagem nenhuma: a tela
 * conferida seria a que nao tem a peca nova. E a lição é a dos meses da nota
 * fiscal, que deixaram de ser literais pelo mesmo motivo.
 */
const horasAtras = (n: number) =>
  new Date(HOJE.getTime() - n * 3600000).toISOString();

const VERDE = "c0000000-0000-0000-0000-00000000000a";

// A DEMANDA DO MES. Todo post deste exemplo e do mesmo mes de social, que e o
// que faz o recorte do Sprint 3K funcionar no prototipo: desde ele a lista do
// portal e recortada pela DEMANDA e nao pela data, e um stub sem `mesId`
// deixaria as pecas sem data fora da tela -- exatamente o bug que o sprint
// conserta, reproduzido no protipo.
const MES_ID = "t0000000-0000-0000-0000-0000000000a1";

const POSTS: PostDoPortal[] = [
  {
    id: "p1",
    clienteId: VERDE,
    tema: "Promoção de outubro",
    legenda:
      "Corre que acaba! Toda a linha de granolas com 20% até domingo. Aproveite para experimentar os sabores novos — tem castanha, tem cacau, e tem aquele de coco que sai voando toda semana.",
    dataPublicacao: dia(9),
    mesId: MES_ID,
    horario: "12:00",
    // AS DUAS REDES (0082): é o caso que o usuário descreveu, e sem um exemplo
    // dele nenhuma imagem do protótipo mostra o selo duplo.
    plataformas: ["instagram", "facebook"],
    formato: "carrossel",
    midia: "carrossel",
    videoCaminho: null,
    videoUrl: null,
    status: "em_aprovacao",
    arteUrl: "/exemplos/arte-1.svg",
    thumbnailUrl: "/exemplos/arte-1.svg",
    versaoAtual: 2,
    prazoAprovacao: dia(7),
    rodadaPendenteId: "r1",
    decididoPor: null,
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: null,
    programado: false,
    enviadoEm: horasAtras(24 * 6),
    decisaoPedidaEm: horasAtras(30),
  },
  {
    id: "p2",
    clienteId: VERDE,
    tema: "Post institucional do mês",
    legenda: "Quinze anos escolhendo fornecedor por fornecedor.",
    dataPublicacao: dia(12),
    mesId: MES_ID,
    horario: "18:30",
    plataformas: ["linkedin"],
    formato: "feed",
    midia: "imagem",
    videoCaminho: null,
    videoUrl: null,
    status: "em_aprovacao",
    arteUrl: "/exemplos/arte-vertical-1.svg",
    thumbnailUrl: "/exemplos/arte-vertical-1.svg",
    versaoAtual: 1,
    prazoAprovacao: null,
    rodadaPendenteId: "r2",
    decididoPor: null,
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: null,
    programado: false,
    enviadoEm: horasAtras(24 * 6),
    decisaoPedidaEm: horasAtras(30),
  },
  {
    id: "p3",
    clienteId: VERDE,
    tema: "Enquete de sabores",
    legenda: "Qual entra na linha do ano que vem?",
    dataPublicacao: dia(12),
    mesId: MES_ID,
    horario: "09:00",
    plataformas: ["twitter"],
    formato: "story",
    midia: "video",
    videoCaminho: null,
    videoUrl: null,
    status: "em_aprovacao",
    arteUrl: null,
    thumbnailUrl: null,
    versaoAtual: 1,
    prazoAprovacao: null,
    rodadaPendenteId: "r3",
    decididoPor: null,
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: null,
    programado: false,
    enviadoEm: horasAtras(24 * 6),
    decisaoPedidaEm: horasAtras(30),
  },
  {
    id: "p4",
    clienteId: VERDE,
    tema: "Receita da semana",
    legenda: "Panqueca de banana com granola. Cinco minutos.",
    dataPublicacao: dia(16),
    mesId: MES_ID,
    horario: "08:00",
    plataformas: ["instagram"],
    formato: "feed",
    midia: "imagem",
    videoCaminho: null,
    videoUrl: null,
    status: "ajustes",
    arteUrl: "/exemplos/arte-3.svg",
    thumbnailUrl: "/exemplos/arte-3.svg",
    versaoAtual: 2,
    prazoAprovacao: null,
    rodadaPendenteId: null,
    decididoPor: "Joana Prado",
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: new Date(HOJE.getTime() - 4 * 864e5).toISOString(),
    programado: false,
    enviadoEm: horasAtras(24 * 9),
    decisaoPedidaEm: horasAtras(24 * 9),
  },
  {
    id: "p5",
    clienteId: VERDE,
    tema: "Lançamento da granola de cacau",
    legenda: "Chegou. E sim, tem pedaço de cacau de verdade.",
    dataPublicacao: dia(20),
    mesId: MES_ID,
    horario: "19:00",
    plataformas: ["instagram"],
    formato: "carrossel",
    midia: "carrossel",
    videoCaminho: null,
    videoUrl: null,
    status: "aprovado",
    arteUrl: "/exemplos/arte-2.svg",
    thumbnailUrl: "/exemplos/arte-2.svg",
    versaoAtual: 3,
    prazoAprovacao: null,
    rodadaPendenteId: null,
    decididoPor: "Joana Prado",
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: new Date(HOJE.getTime() - 6 * 864e5).toISOString(),
    // A p5 E A UNICA PECA PROGRAMADA DO EXEMPLO, e a p6 -- tambem aprovada --
    // continua sem o selo: com as duas programadas a imagem provaria que o
    // selo aparece, e nao que ele DISTINGUE duas pecas aprovadas. E a razao
    // pela qual o exemplo do calendario tem um evento de cada par da legenda.
    programado: true,
    enviadoEm: horasAtras(24 * 9),
    decisaoPedidaEm: horasAtras(24 * 9),
  },
  {
    id: "p6",
    clienteId: VERDE,
    tema: "Guia de receitas no Pinterest",
    legenda: "Salvou, fez. É simples assim.",
    dataPublicacao: dia(22),
    mesId: MES_ID,
    horario: "15:00",
    plataformas: ["pinterest"],
    formato: "feed",
    midia: "imagem",
    videoCaminho: null,
    videoUrl: null,
    status: "aprovado",
    arteUrl: "/exemplos/arte-larga-1.svg",
    thumbnailUrl: "/exemplos/arte-larga-1.svg",
    versaoAtual: 1,
    prazoAprovacao: null,
    rodadaPendenteId: null,
    decididoPor: "Joana Prado",
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: new Date(HOJE.getTime() - 10 * 864e5).toISOString(),
    programado: false,
    enviadoEm: horasAtras(24 * 9),
    decisaoPedidaEm: horasAtras(24 * 9),
  },
  {
    id: "p7",
    clienteId: VERDE,
    tema: "Comparativo com concorrente",
    legenda: "A gente sabe quem faz melhor.",
    dataPublicacao: dia(24),
    mesId: MES_ID,
    horario: null,
    plataformas: ["instagram"],
    formato: "feed",
    midia: "imagem",
    videoCaminho: null,
    videoUrl: null,
    status: "rejeitado",
    arteUrl: null,
    thumbnailUrl: null,
    versaoAtual: 1,
    prazoAprovacao: null,
    rodadaPendenteId: null,
    decididoPor: "Joana Prado",
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: new Date(HOJE.getTime() - 12 * 864e5).toISOString(),
    programado: false,
    enviadoEm: horasAtras(24 * 9),
    decisaoPedidaEm: horasAtras(24 * 9),
  },
  {
    id: "p8",
    clienteId: VERDE,
    tema: "Card de horário de feriado",
    legenda: null,
    dataPublicacao: dia(18),
    mesId: MES_ID,
    horario: null,
    plataformas: ["facebook"],
    formato: "feed",
    midia: "imagem",
    videoCaminho: null,
    videoUrl: null,
    status: "ajustes",
    arteUrl: null,
    thumbnailUrl: null,
    versaoAtual: 1,
    prazoAprovacao: null,
    rodadaPendenteId: null,
    decididoPor: "Joana Prado",
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: new Date(HOJE.getTime() - 2 * 864e5).toISOString(),
    programado: false,
    enviadoEm: horasAtras(24 * 9),
    decisaoPedidaEm: horasAtras(24 * 9),
  },
  {
    id: "p9",
    clienteId: VERDE,
    tema: "Ação de fim de ano",
    legenda: "Esperando o calendário comercial fechar.",
    dataPublicacao: dia(27),
    mesId: MES_ID,
    horario: null,
    plataformas: ["facebook"],
    formato: "feed",
    midia: "imagem",
    videoCaminho: null,
    videoUrl: null,
    status: "stand_by",
    arteUrl: null,
    thumbnailUrl: null,
    versaoAtual: 1,
    prazoAprovacao: null,
    rodadaPendenteId: null,
    decididoPor: null,
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: null,
    programado: false,
    enviadoEm: horasAtras(24 * 3),
    decisaoPedidaEm: horasAtras(24 * 3),
  },
  // UMA PECA DE VIDEO ESPERANDO A DECISAO, E ELA E A PRIMEIRA DO PROTOTIPO.
  //
  // Nenhuma das oito entradas daqui era `midia: "video"`, e isso e o que fez o
  // furo durar: a 0042 escreveu que "a tela avisa que o link abre fora" e
  // aquele aviso nunca existiu -- nada em `src/components/portal/` lia
  // `video_url` --, mas um post de video chega com `arte_url` nulo, entao o
  // cliente recebia o visualizador de arte VAZIO com os dois botoes de decisao
  // embaixo. As cento e cinquenta imagens mostravam o produto no unico estado
  // em que nenhuma peca e video. E a licao da Optica sem atendente (0062).
  //
  // O VIDEO DELA E ARQUIVO (0120), que e a forma nova. Quem fica com o LINK e
  // o `p3` do stub da agencia: com os dois iguais, a imagem provaria que o
  // quadro aparece e nao que a tela distingue as duas formas.
  {
    id: "p9b",
    clienteId: VERDE,
    tema: "Reels da receita",
    legenda: "A receita da nutricionista em 30 segundos.",
    dataPublicacao: dia(20),
    mesId: MES_ID,
    horario: "18:00",
    plataformas: ["instagram"],
    formato: "Reels",
    midia: "video",
    videoCaminho: `${VERDE}/p9b-reels.mp4`,
    videoUrl: null,
    status: "em_aprovacao",
    arteUrl: null,
    thumbnailUrl: null,
    versaoAtual: 1,
    prazoAprovacao: dia(2),
    rodadaPendenteId: "r-p9b",
    decididoPor: null,
    portaoDoCliente: null,
    textoDoPortao: null,
    decididoEm: null,
    programado: false,
    enviadoEm: horasAtras(20),
    decisaoPedidaEm: horasAtras(20),
  },
  // O PORTAO DO MEIO DA CORRENTE (0076), e ele existe aqui pela razao pela qual
  // o seed tem uma pessoa desligada: sem um post neste estado, a imagem do
  // portal sai no unico arranjo em que a novidade nao aparece. Ele nao tem arte
  // -- e nao e falta: a Pauta e a PRIMEIRA etapa, e a arte nasce duas etapas
  // depois. E o que a tela mostra no lugar dela e o texto da pauta.
  {
    id: "p10",
    clienteId: VERDE,
    tema: "Dia do Cliente",
    legenda: null,
    dataPublicacao: dia(22),
    mesId: MES_ID,
    horario: null,
    plataformas: ["instagram"],
    formato: "feed",
    midia: "carrossel",
    videoCaminho: null,
    videoUrl: null,
    status: "em_aprovacao",
    arteUrl: null,
    thumbnailUrl: null,
    versaoAtual: 1,
    prazoAprovacao: dia(24),
    rodadaPendenteId: "r10",
    decididoPor: null,
    portaoDoCliente: "Pauta",
    textoDoPortao:
      "Carrossel de cinco telas contando a história de três clientes que compram na loja desde a inauguração. Tom de conversa, sem promoção nenhuma — a ideia é a data, não a venda. Fecha com um convite para marcar quem apresentou a marca à pessoa.",
    decididoEm: null,
    programado: false,
    enviadoEm: horasAtras(24 * 6),
    decisaoPedidaEm: horasAtras(30),
  },

  // ----------------------------------------------------------------------
  // AS DUAS PECAS SEM DATA, e sao a razao de o stub existir no Sprint 3K.
  //
  // Elas sao o estado que o bug 1 escondia: a agencia enviou a PAUTA num
  // portao do meio (0076), o cliente precisa decidi-la, e o mes abre em
  // branco (0044) -- entao a peca nao tem data nenhuma. Sem elas aqui, a
  // bandeja "Sem data definida" nao aparece em imagem nenhuma do prototipo,
  // e e a licao da Optica Visao sem atendente (0062): o ambiente mostraria o
  // produto no unico estado em que a correcao nao faz diferenca.
  //
  // DUAS E NAO UMA, pela razao das etapas de exemplo da pilha de avatares:
  // com uma so, a bandeja pareceria um cartao solto e ninguem descobriria que
  // ela e uma lista.
  // ----------------------------------------------------------------------
  {
    id: "p11",
    clienteId: VERDE,
    tema: "Instagram 11 de 12 · pauta para aprovar",
    legenda: null,
    dataPublicacao: null,
    mesId: MES_ID,
    horario: null,
    plataformas: ["instagram"],
    formato: "feed",
    midia: "imagem",
    videoCaminho: null,
    videoUrl: null,
    status: "em_aprovacao",
    arteUrl: null,
    thumbnailUrl: null,
    versaoAtual: 1,
    prazoAprovacao: null,
    rodadaPendenteId: "r11",
    decididoPor: null,
    portaoDoCliente: "Pauta",
    textoDoPortao:
      "Receita da semana com a granola de cacau, em três passos, com a embalagem nova aparecendo no último.",
    decididoEm: null,
    programado: false,
    enviadoEm: horasAtras(24 * 6),
    decisaoPedidaEm: horasAtras(30),
  },
  {
    id: "p12",
    clienteId: VERDE,
    tema: "Instagram 12 de 12 · pauta para aprovar",
    legenda: null,
    dataPublicacao: null,
    mesId: MES_ID,
    horario: null,
    plataformas: ["instagram", "facebook"],
    formato: "feed",
    midia: "imagem",
    videoCaminho: null,
    videoUrl: null,
    status: "em_aprovacao",
    arteUrl: null,
    thumbnailUrl: null,
    versaoAtual: 1,
    prazoAprovacao: null,
    rodadaPendenteId: "r12",
    decididoPor: null,
    portaoDoCliente: "Pauta",
    textoDoPortao:
      "Depoimento de quem trocou o café da manhã, em carrossel de dois slides.",
    decididoEm: null,
    programado: false,
    enviadoEm: horasAtras(24 * 6),
    decisaoPedidaEm: horasAtras(30),
  },
];

/**
 * O RECORTE E O MES DA DEMANDA, e nao a data (Sprint 3K).
 *
 * `p.dataPublicacao.startsWith(mes)` era o stub reproduzindo o bug: as duas
 * pecas sem data ficariam de fora, e a imagem do prototipo mostraria a tela
 * como ela era antes da correcao.
 */
export async function postsDoMes(
  mes: string,
  _clienteId?: string,
  _vertenteId?: string | null,
): Promise<PostDoPortal[]> {
  return POSTS.filter(
    (p) => p.mesId === MES_ID || (p.dataPublicacao?.startsWith(mes) ?? false),
  );
}

/**
 * O LOTE ABERTO do mes de exemplo.
 *
 * Ele EXISTE no prototipo, e e deliberado: a faixa some quando o lote fechou,
 * entao um stub devolvendo nulo mostraria a tela no unico estado em que o
 * cabecalho nao aparece -- e o Sprint 3K inteiro e sobre essa faixa. E a licao
 * da Optica Visao sem atendente (0062).
 *
 * As duas pecas sem data sao as duas pendentes: doze decididas de catorze.
 */
export type MesDoPortal = {
  mes: string;
  pecas: number;
  esperando: number;
};

export type LoteDoPortal = {
  portao: string;
  recado: string | null;
  pecas: number;
  decididas: number;
};

export async function loteAbertoDoMes(
  _mes: string,
  _clienteId?: string,
): Promise<LoteDoPortal | null> {
  return {
    portao: "Pauta",
    recado:
      "Mandei a pauta das duas últimas peças do mês. Nas outras, é só conferir a arte.",
    pecas: 14,
    decididas: 12,
  };
}

/**
 * OS MESES DE SOCIAL QUE CHEGARAM, para o bloco da tela inicial do portal.
 *
 * DOIS MESES E NAO UM, e so o primeiro espera: e a razao da peca combinada e
 * da Optica Visao sem atendente (0062) -- com um mes so, a imagem nao prova
 * que o bloco filtra o que ja foi decidido, prova so que ele desenha um
 * cartao. O mes de tras tem as doze pecas decididas e nao aparece.
 *
 * E O MES DO EXEMPLO E O CORRENTE, calculado de `HOJE` e nao escrito: um mes
 * literal sai da janela que a aba de Social abre e o botao levaria a um mes
 * vazio na imagem -- e a lição das notas fiscais de 2027, que deixaram de ser
 * literais quando o botao passou a depender da janela de doze meses.
 */
export async function mesesDeSocialDoCliente(
  _clienteId?: string,
): Promise<MesDoPortal[]> {
  const mes = (deslocamento: number) => {
    const d = new Date(HOJE.getFullYear(), HOJE.getMonth() + deslocamento, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };
  return [
    { mes: mes(0), pecas: 14, esperando: 2 },
    { mes: mes(-1), pecas: 12, esperando: 0 },
  ];
}

/** A vizinhanca do detalhe: tudo do mesmo mes de exemplo. */
export async function postsDoMesmoMes(
  _post: PostDoPortal,
  _clienteId?: string,
): Promise<PostDoPortal[]> {
  return POSTS;
}

export async function obterPost(
  id: string,
  _clienteId?: string,
): Promise<PostDoPortal | null> {
  return POSTS.find((p) => p.id === id) ?? POSTS[0] ?? null;
}

export async function versoesDoPost(
  postId: string,
): Promise<VersaoDoConteudo[]> {
  if (postId !== "p1" && postId !== "p5") return [];

  return [
    {
      id: "v2",
      numero: 2,
      arquivos: [
        "/exemplos/arte-1.svg",
        "/exemplos/arte-2.svg",
        "/exemplos/arte-3.svg",
      ],
      arteUrl: "/exemplos/arte-1.svg",
      texto: "Corre que acaba! Toda a linha de granolas com 20% até domingo.",
      notas: "Logo maior e tempo de preparo na legenda",
      quando: new Date(HOJE.getTime() - 2 * 864e5).toISOString(),
      quem: "Bruno Lima",
    },
    {
      id: "v1",
      numero: 1,
      arquivos: [],
      arteUrl: "/exemplos/arte-3.svg",
      texto: "Corre que acaba!",
      notas: "Primeira arte",
      quando: new Date(HOJE.getTime() - 5 * 864e5).toISOString(),
      quem: "Bruno Lima",
    },
  ];
}

export async function urlsDasArtes(
  caminhos: (string | null)[],
): Promise<Record<string, string>> {
  // DEVOLVE O PROPRIO CAMINHO, como o stub de campanhas ja fazia: as artes de
  // exemplo moram em `public/`, e um mapa vazio so funcionava porque toda tela
  // que o lia caia num `?? url`. Quem NAO cai e a biblioteca -- ela procura o
  // endereco no mapa, e com o mapa vazio a miniatura some de toda peca de
  // social na imagem.
  const mapa: Record<string, string> = {};
  for (const c of caminhos) {
    if (!c) continue;
    // O VIDEO APONTA PARA UM ARQUIVO DE VERDADE, e e a unica traducao deste
    // stub. As artes de exemplo ja sao caminhos de `public/` -- o proprio
    // valor serve --, e o caminho do video imita o de producao
    // (`{client_id}/...mp4`), que nao existe em `public/`: sem esta linha o
    // `<video>` sairia preto com o icone de midia quebrada, que e justamente o
    // estado que a imagem do protototipo existe para nao mostrar.
    mapa[c] = c.endsWith(".mp4") ? "/exemplos/video-1.mp4" : c;
  }
  return mapa;
}

export function enderecoDaArte(
  caminho: string | null,
  assinadas: Record<string, string>,
): string | null {
  if (!caminho) return null;
  return assinadas[caminho] ?? caminho;
}

/**
 * Os dois carimbos da corrente (0154). So a p1 e a p6 os carregam, de
 * proposito: com todas preenchidas a imagem provaria que os dois passos
 * aparecem, e nao que a escada sabe faltar com eles -- que e o estado de toda
 * peca anterior a corrente mensal.
 */
export async function criacaoERevisaoDasPecas(
  ids: string[],
): Promise<
  Map<string, { producaoEm: string | null; revisaoEm: string | null }>
> {
  const mapa = new Map<
    string,
    { producaoEm: string | null; revisaoEm: string | null }
  >();
  for (const id of ids) {
    if (id === "p1" || id === "p6") {
      mapa.set(id, {
        producaoEm: horasAtras(24 * 9),
        revisaoEm: horasAtras(24 * 7),
      });
    }
  }
  return mapa;
}
