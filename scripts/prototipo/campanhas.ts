/**
 * Versao de prototipo de src/lib/dados/campanhas.ts.
 *
 * Uma Wave no meio do caminho, que e o estado em que a tela tem mais o que
 * mostrar: KV aprovado, Enxoval com uma peca recusada e uma esperando decisao,
 * Feed/Storys pela metade, e um grupo inteiro que o cliente NAO enxerga --
 * porque nada dentro dele foi enviado.
 *
 * O periodo termina em 6 dias de proposito: e o que faz o alerta de prazo
 * aparecer. Com 8 ele nao apareceria, e o caso mais interessante da tela
 * ficaria sem imagem.
 */
import type { VersaoDoConteudo } from "../../src/lib/dados/conteudo";
import type {
  AnaliseDaPeca,
  CampanhaDoPortal,
  EntregavelDoPortal,
} from "../../src/lib/dominio/campanhas";
import type { ComposicaoDaCampanha } from "../../src/lib/dominio/campanhas";
import type { EstruturaDeTemplate } from "../../src/lib/supabase/database.types";

const HOJE = new Date();
const dia = (delta: number) =>
  new Date(HOJE.getTime() + delta * 864e5).toISOString().slice(0, 10);

const VERDE = "c0000000-0000-0000-0000-00000000000a";

const CAMPANHAS: CampanhaDoPortal[] = [
  {
    id: "camp-wave",
    clienteId: VERDE,
    cliente: "Mundo Verde",
    slug: "mundo-verde",
    nome: "Wave Outubro Rosa",
    descricao:
      "A campanha de outubro: KV, enxoval de peças, feed, vídeos e os arquivos do Deskfy.",
    dataInicio: dia(-24),
    dataFim: dia(6),
    status: "ativa",
    // A capa existe numa das tres de proposito: e o lado a lado que mostra
    // o que ela resolve -- na grade, a Wave se acha pela imagem e as outras
    // duas pelo titulo.
    capaUrl: "capas/wave.png",
    capaAssinada: "/exemplos/capa-1.svg",
    taskId: "t-wave",
  },
  {
    // UMA SEGUNDA ATIVA, para a imagem mostrar o que o corte em três escondia:
    // o bloco da tela inicial e uma GRADE, e com uma campanha so ele parece
    // uma linha.
    id: "camp-black",
    clienteId: VERDE,
    cliente: "Mundo Verde",
    slug: "mundo-verde",
    nome: "Black Friday",
    descricao: null,
    dataInicio: dia(-6),
    dataFim: dia(21),
    status: "ativa",
    capaUrl: null,
    capaAssinada: null,
    taskId: null,
  },
  {
    id: "camp-verao",
    clienteId: VERDE,
    cliente: "Mundo Verde",
    slug: "mundo-verde",
    nome: "Linha de Verão",
    descricao: null,
    dataInicio: dia(-90),
    dataFim: dia(-30),
    status: "finalizada",
    capaUrl: null,
    capaAssinada: null,
    taskId: null,
  },
  {
    id: "camp-natal",
    clienteId: VERDE,
    cliente: "Mundo Verde",
    slug: "mundo-verde",
    nome: "Natal 2026",
    descricao: null,
    dataInicio: dia(60),
    dataFim: dia(95),
    status: "planejamento",
    capaUrl: null,
    capaAssinada: null,
    taskId: null,
  },
];

function entregavel(
  parcial: Partial<EntregavelDoPortal> & { id: string; nome: string },
): EntregavelDoPortal {
  return {
    campanhaId: "camp-wave",
    paiId: null,
    descricao: null,
    ordem: 0,
    status: "em_producao",
    prazo: dia(3),
    arteUrl: null,
    thumbnailUrl: null,
    arquivoNome: null,
    versaoAtual: 1,
    enviadoEm: null,
    rodadaPendenteId: null,
    decididoPor: null,
    decididoEm: null,
    motivo: null,
    esperandoDesde: null,
    decisaoPedidaEm: null,
    ...parcial,
  };
}

const ENXOVAL = [
  "Lâmina customizável A5",
  "Precificador editável",
  "Precificador não editável",
  "Banner A5 editável",
  "Banner A5 não editável",
];

const DA_WAVE: EntregavelDoPortal[] = [
  entregavel({
    id: "d-kv",
    nome: "KV",
    descricao: "A chave visual da campanha.",
    ordem: 0,
    status: "aprovado",
    arteUrl: "/exemplos/arte-1.svg",
    thumbnailUrl: "/exemplos/arte-1.svg",
    arquivoNome: "kv-outubro-rosa.pdf",
    prazo: dia(-19),
    enviadoEm: dia(-20),
    decididoPor: "Joana Prado",
    decididoEm: `${dia(-19)}T14:20:00.000Z`,
    decisaoPedidaEm: `${dia(-20)}T09:00:00.000Z`,
    versaoAtual: 2,
  }),

  entregavel({ id: "d-enxoval", nome: "Enxoval", ordem: 1, prazo: dia(-12) }),

  ...ENXOVAL.map((nome, i) =>
    entregavel({
      id: `d-enx-${i}`,
      nome,
      paiId: "d-enxoval",
      ordem: i,
      prazo: dia(-12),
      arteUrl: "/exemplos/arte-1.svg",
      thumbnailUrl: "/exemplos/arte-1.svg",
      enviadoEm: dia(-10),
      ...(i < 3
        ? {
            status: "aprovado" as const,
            decididoPor: "Joana Prado",
            decididoEm: `${dia(-8)}T10:00:00.000Z`,
            decisaoPedidaEm: `${dia(-9)}T09:00:00.000Z`,
          }
        : i === 3
          ? {
              status: "rejeitado" as const,
              decididoPor: "Joana Prado",
              decididoEm: `${dia(-7)}T16:40:00.000Z`,
              decisaoPedidaEm: `${dia(-8)}T09:00:00.000Z`,
              motivo:
                "O logo ficou pequeno demais no rodapé. Não dá para usar assim.",
            }
          : {
              status: "em_aprovacao" as const,
              rodadaPendenteId: "r-enx-4",
              esperandoDesde: `${dia(-3)}T09:00:00.000Z`,
              decisaoPedidaEm: `${dia(-3)}T09:00:00.000Z`,
            }),
    }),
  ),

  entregavel({ id: "d-feed", nome: "Feed/Storys", ordem: 2, prazo: dia(2) }),

  ...Array.from({ length: 6 }, (_, i) =>
    entregavel({
      id: `d-feed-${i}`,
      nome: `Feed/Story ${i + 1}`,
      paiId: "d-feed",
      ordem: i,
      prazo: dia(2),
      arteUrl: "/exemplos/arte-3.svg",
      thumbnailUrl: "/exemplos/arte-3.svg",
      enviadoEm: dia(-9),
      ...(i < 4
        ? {
            status: "aprovado" as const,
            decididoPor: "Joana Prado",
            decididoEm: `${dia(-6)}T11:30:00.000Z`,
            decisaoPedidaEm: `${dia(-7)}T09:00:00.000Z`,
          }
        : {
            status: "em_aprovacao" as const,
            rodadaPendenteId: `r-feed-${i}`,
            esperandoDesde: `${dia(-2)}T08:15:00.000Z`,
            decisaoPedidaEm: `${dia(-2)}T08:15:00.000Z`,
          }),
    }),
  ),

  entregavel({
    id: "d-tabloide",
    nome: "Tabloide",
    ordem: 3,
    status: "aprovado",
    prazo: dia(-15),
    arteUrl: "/exemplos/arte-2.svg",
    thumbnailUrl: "/exemplos/arte-2.svg",
    arquivoNome: "tabloide-outubro.pdf",
    enviadoEm: dia(-14),
    decididoPor: "Joana Prado",
    decididoEm: `${dia(-11)}T09:05:00.000Z`,
    decisaoPedidaEm: `${dia(-12)}T09:00:00.000Z`,
  }),
];

export async function campanhasDoCliente(
  _clienteId?: string,
): Promise<CampanhaDoPortal[]> {
  return CAMPANHAS;
}

export type CampanhaParaEscolher = {
  id: string;
  nome: string;
  clientId: string;
};

/**
 * As campanhas que o seletor do pedido oferece (0112).
 *
 * Ele FILTRA por status como a consulta de verdade, em vez de devolver as
 * tres: a terceira e `finalizada`, e a imagem do painel precisa mostrar que
 * uma campanha encerrada nao e oferecida -- senao ela prova so que o seletor
 * sabe listar.
 */
export async function campanhasParaEscolher(
  _clienteId?: string,
): Promise<CampanhaParaEscolher[]> {
  return CAMPANHAS.filter(
    (c) => c.status === "ativa" || c.status === "planejamento",
  ).map((c) => ({ id: c.id, nome: c.nome, clientId: c.clienteId }));
}

export async function obterCampanha(
  id: string,
  _clienteId?: string,
): Promise<CampanhaDoPortal | null> {
  return CAMPANHAS.find((c) => c.id === id) ?? CAMPANHAS[0] ?? null;
}

export async function entregaveisDaCampanha(
  campanhaId: string,
): Promise<EntregavelDoPortal[]> {
  return campanhaId === "camp-wave" ? DA_WAVE : [];
}

export async function obterEntregavel(
  id: string,
): Promise<EntregavelDoPortal | null> {
  return DA_WAVE.find((d) => d.id === id) ?? null;
}

export type ArquivoParaDecidir = {
  caminho: string;
  nome: string;
  aprovadoAntes: boolean;
};

export async function arquivosParaDecidir(
  entregavelId: string,
  versao: number,
): Promise<ArquivoParaDecidir[]> {
  void entregavelId;
  void versao;
  return [];
}

export async function versoesDoEntregavel(
  id: string,
): Promise<VersaoDoConteudo[]> {
  if (id !== "d-kv") return [];

  return [
    {
      id: "v2",
      numero: 2,
      // TRES ARQUIVOS NA MESMA VERSAO (0053): o JPG de conferencia e os dois
      // que o navegador nao desenha. E o caso que a imagem precisa mostrar --
      // uma entrega de campanha raramente e um arquivo so.
      arquivos: ["/exemplos/arte-1.svg"],
      arteUrl: "/exemplos/arte-1.svg",
      texto: "3 arquivos",
      notas: "Logo maior e a faixa rosa mais alta. O AI vai com as fontes convertidas.",
      quando: new Date(HOJE.getTime() - 20 * 864e5).toISOString(),
      quem: "Bruno Lima",
    },
    {
      id: "v1",
      numero: 1,
      arquivos: [],
      arteUrl: "/exemplos/arte-3.svg",
      texto: "kv-outubro-rosa-v1.pdf",
      notas: "Primeira proposta",
      quando: new Date(HOJE.getTime() - 23 * 864e5).toISOString(),
      quem: "Bruno Lima",
    },
  ];
}

export async function urlsDosArquivos(
  caminhos: (string | null)[],
): Promise<Record<string, string>> {
  // O PROTOTIPO NAO ASSINA NADA -- devolve o proprio caminho, que na tela vira
  // o arquivo de exemplo em `public/`. Um mapa vazio faria a tela cair no
  // `?? url` e dar no mesmo; devolver explicitamente e o que mantem a imagem
  // igual a do app quando alguem trocar esse fallback.
  const mapa: Record<string, string> = {};
  for (const c of caminhos) if (c) mapa[c] = c;
  return mapa;
}

/** A campanha desta demanda -- a Wave e a unica com demanda no exemplo. */
export async function campanhaDaTask(
  taskId: string,
): Promise<{ id: string; nome: string } | null> {
  return taskId === "11111111-1111-1111-1111-111111111111"
    ? { id: "camp-wave", nome: "Wave Outubro Rosa" }
    : null;
}

export type TemplateDeCampanha = {
  id: string;
  nome: string;
  descricao: string | null;
  estrutura: EstruturaDeTemplate;
  clienteId: string | null;
};

export async function templatesDeCampanha(
  _clienteId?: string,
): Promise<TemplateDeCampanha[]> {
  return [
    {
      id: "00000000-0000-0000-0000-0000000000t1",
      nome: "Wave Outubro Rosa",
      descricao: "A estrutura completa de uma Wave.",
      estrutura: [
        { nome: "KV" },
        {
          nome: "Enxoval",
          itens: ENXOVAL.map((nome) => ({ nome })),
        },
        { nome: "Feed/Storys", itens: [], quantidade: 15 },
        { nome: "Tabloide" },
      ],
      clienteId: null,
    },
  ];
}

/**
 * O estado da analise interna de cada peca.
 *
 * O exemplo tem UMA de cada: uma esperando a gestao, uma ja com o aval (que e
 * a que mostra o "Enviar ao cliente" ligado) e o resto sem nada. Com todas
 * iguais a imagem provaria um estado so -- e sao os tres estados que decidem
 * qual botao a tela desenha.
 */
export async function analiseDosEntregaveis(
  itens: { id: string; versaoAtual: number }[],
): Promise<Map<string, AnaliseDaPeca>> {
  const mapa = new Map<string, AnaliseDaPeca>();
  itens.forEach((item, i) => {
    mapa.set(item.id, {
      pendente: i === 1,
      aprovado: i === 0,
      // A TERCEIRA PECA VOLTOU COM AJUSTE PEDIDO, e ela existe na imagem pela
      // razao das outras duas: e o estado que a 0079 consertou, e sem um
      // exemplo dele a imagem nao prova que a faixa ambar com o recado existe
      // -- prova so que ela sabe sumir.
      ajuste:
        i === 2
          ? {
              recusada: false,
              comentario:
                "O logo no rodape ficou pequeno e a foto do topo esta cortando a cabeca. Troca as duas e manda de novo.",
              quando: "2027-03-12T14:20:00.000Z",
            }
          : null,
    });
  });
  return mapa;
}

/** O arquivo de cada peca, para a biblioteca. */
export async function arquivosDasPecas(
  ids: string[],
): Promise<{ id: string; arte_url: string | null; arquivo_nome: string | null }[]> {
  const todos = DA_WAVE.map((peca) => ({
    id: peca.id,
    arte_url: peca.arteUrl,
    arquivo_nome: peca.arquivoNome,
  }));
  return todos.filter((p) => ids.includes(p.id));
}

/**
 * A COMPOSIÇÃO DA WAVE (migration 0122).
 *
 * **O que a escolha dos números prova, e é por isso que eles não são
 * redondos:**
 *
 *  * um tipo com `criadas` ABAIXO de `planejada` (os estáticos, 8 de 10),
 *    senão a faixa âmbar "faltam montar" e a célula colorida não sairiam em
 *    imagem nenhuma — e elas são a razão de a tabela existir;
 *  * um tipo COMPLETO (os carrosséis), senão a imagem mostraria uma campanha
 *    que só atrasa, e a célula sem cor não teria com o que ser comparada;
 *  * um tipo com `planejada` ZERO e peça criada (os banners), que é a peça
 *    classificada depois da abertura: ela só aparece por causa do
 *    `full outer join`, e sem ela a imagem passaria com um `left join`;
 *  * um tipo PLANEJADO E SEM NENHUMA PEÇA (as landing pages), que é o outro
 *    lado do mesmo join — e a linha que diz "isto foi combinado e ninguém
 *    começou";
 *  * e um com peça EM AJUSTES, senão a última coluna sairia só com travessão.
 */
/*
 * E O FORMATO VEM EM ALGUMAS E NÃO EM TODAS (0125), pela razão do evento de
 * cada par da legenda do calendário: com todos preenchidos a imagem provaria
 * que a linha de especificação aparece, e não que ela sabe FALTAR — que é o
 * estado de toda campanha anterior à migration. A do estático tem as duas
 * pontas, a do story só o formato, e três não têm nada.
 */
const COMPOSICAO_DA_WAVE: ComposicaoDaCampanha[] = [
  { tipo: "estatico", planejada: 10, criadas: 8, produzidas: 6, entregues: 5, aprovadas: 3, emAjustes: 1, formato: "Feed", dimensoes: "1080x1350" },
  { tipo: "carrossel", planejada: 5, criadas: 5, produzidas: 5, entregues: 4, aprovadas: 4, emAjustes: 0, formato: null, dimensoes: null },
  { tipo: "video", planejada: 3, criadas: 3, produzidas: 1, entregues: 0, aprovadas: 0, emAjustes: 0, formato: "Reels", dimensoes: "9:16" },
  { tipo: "story", planejada: 15, criadas: 15, produzidas: 12, entregues: 10, aprovadas: 9, emAjustes: 1, formato: "Story", dimensoes: null },
  { tipo: "banner", planejada: 0, criadas: 2, produzidas: 2, entregues: 2, aprovadas: 2, emAjustes: 0, formato: null, dimensoes: null },
  { tipo: "landing", planejada: 1, criadas: 0, produzidas: 0, entregues: 0, aprovadas: 0, emAjustes: 0, formato: null, dimensoes: null },
];

/*
 * O BRIEFING DO EXEMPLO, e ele e CHEIO de proposito: a secao some quando nao
 * ha briefing e nao ha quem o escreva, entao um exemplo vazio fotografaria a
 * ausencia dela. O estado vazio tem tela propria.
 *
 * DESDE A 0136 ELE E PROSA e nao sete campos, porque o briefing voltou a ser
 * o da DEMANDA (`tasks.briefing_rico`): o stub tem que devolver o par
 * rico/texto que a tela desenha, senao a imagem mostraria a caixa vazia numa
 * campanha que tem briefing escrito.
 */
const BRIEFING_DA_WAVE = {
  rico: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Vender o combo de verao nas lojas proprias e no e-commerce, com foco nas duas semanas que antecedem o feriado.",
          },
        ],
      },
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "O publico sao maes de 30 a 45 anos, moradoras da zona sul, que ja compraram na loja fisica pelo menos uma vez. A mensagem: o verao comeca em casa, e a Mundo Verde leva.",
          },
        ],
      },
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Nao usar a palavra promocao (o juridico barra fora de periodo oficial) e nao mostrar crianca sem autorizacao de imagem.",
          },
        ],
      },
    ],
  },
  texto:
    "Vender o combo de verao nas lojas proprias e no e-commerce, com foco nas duas semanas que antecedem o feriado. O publico sao maes de 30 a 45 anos, moradoras da zona sul, que ja compraram na loja fisica pelo menos uma vez. A mensagem: o verao comeca em casa, e a Mundo Verde leva. Nao usar a palavra promocao e nao mostrar crianca sem autorizacao de imagem.",
};

export async function briefingDaCampanha(
  _campanhaId: string,
): Promise<{ rico: unknown; texto: string } | null> {
  return BRIEFING_DA_WAVE;
}

export async function briefingsParaCopiar(
  _clienteId: string,
  _excetoId?: string,
): Promise<{ id: string; nome: string }[]> {
  // DUAS E NÃO ZERO: com a lista vazia o seletor "partir do briefing de outra
  // campanha" não é desenhado, e a peça nova não sairia em imagem nenhuma.
  return [
    { id: "camp-2", nome: "Wave Inverno 2026" },
    { id: "camp-3", nome: "Dia das Mães 2026" },
  ];
}

export async function composicaoDaCampanha(
  campanhaId: string,
): Promise<ComposicaoDaCampanha[]> {
  // SÓ A WAVE TEM COMPOSIÇÃO, de propósito: a campanha anterior à 0122 não
  // tem nenhuma, e é esse o estado em que a seção inteira some. Sem as duas,
  // a imagem provaria que o painel aparece e não que ele sabe faltar.
  return campanhaId === "camp-wave" ? COMPOSICAO_DA_WAVE : [];
}

/* A demanda dentro da campanha (0166). */
export type DemandaLigada = { id: string; titulo: string; status: string };

export async function campanhasDaConta(
  clienteId: string,
): Promise<{ id: string; nome: string }[]> {
  void clienteId;
  return [{ id: "ca000000-0000-0000-0000-000000000001", nome: "Verão Mais Saudável" }];
}

export async function demandasLigadas(
  campanhaId: string,
): Promise<DemandaLigada[]> {
  void campanhaId;
  return [];
}

export async function demandasParaLigar(
  clienteId: string,
): Promise<{ id: string; titulo: string }[]> {
  void clienteId;
  return [];
}

export type EtapaDaCampanhaNoPortal = {
  id: string;
  paiId: string | null;
  nome: string;
  status: string;
  prazo: string | null;
  enviado: boolean;
};

export async function andamentoDaCampanhaNoPortal(
  campanhaId: string,
): Promise<EtapaDaCampanhaNoPortal[]> {
  void campanhaId;
  return [];
}

export type TipoDeEntregavel = {
  id: string;
  clienteId: string | null;
  cliente: string | null;
  nome: string;
  ativo: boolean;
};

export async function tiposDeEntregavel(): Promise<TipoDeEntregavel[]> {
  return [
    { id: "7e000000-0000-0000-0000-000000000001", clienteId: null, cliente: null, nome: "Wobbler", ativo: true },
    { id: "7e000000-0000-0000-0000-000000000002", clienteId: "c1000000-0000-0000-0000-000000000001", cliente: "Mundo Verde", nome: "Faixa de gôndola", ativo: true },
  ];
}
