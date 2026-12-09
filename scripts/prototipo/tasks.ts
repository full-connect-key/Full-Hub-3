/**
 * Versao de prototipo de src/lib/dados/tasks.ts.
 *
 * Demandas ficticias no modelo do Sprint 3B: a Task agrupa, e quem tem dono,
 * prazo, tempo e aprovacao e a SUBTAREFA. O conjunto cobre de proposito os
 * quatro casos que a tela precisa saber mostrar:
 *
 *   - etapa sem aprovacao, ja concluida;
 *   - etapa esperando aprovacao interna (a fila do desenvolvedor tem item);
 *   - etapa com aval interno esperando o envio ao cliente;
 *   - etapa bloqueada por dependencia.
 */
import { situacaoDasRodadas } from "../../src/lib/tasks/state-machine";
import { folhas } from "../../src/lib/dominio/tasks";
import { PROFILE_CLIENTE } from "./dados-exemplo";
import { VERTENTES_EXEMPLO } from "./vertentes";
import type {
  EntregaDetalhada as EntregaReal,
  ItemDeCalendario,
  FiltrosDeTask as FiltrosReais,
  Pessoa as PessoaReal,
  RascunhoDaLista as RascunhoReal,
  SubtarefaDetalhada as SubtarefaReal,
  TaskCompleta as TaskCompletaReal,
  TaskDaLista as TaskDaListaReal,
} from "../../src/lib/dados/tasks";
import type {
  ApprovalRound,
  Json,
  SocialFlowPapel,
  TaskReferencia,
} from "../../src/lib/supabase/database.types";

export type FiltrosDeTask = FiltrosReais;
export type Pessoa = PessoaReal;
export type TaskDaLista = TaskDaListaReal;
export type TaskCompleta = TaskCompletaReal;
export type SubtarefaDetalhada = SubtarefaReal;
export type RascunhoDaLista = RascunhoReal;
export type EntregaDetalhada = EntregaReal;
export type { ItemDeCalendario };

const HOJE = new Date();
const dia = (deslocamento: number) => {
  const data = new Date(HOJE);
  data.setDate(data.getDate() + deslocamento);
  return data.toISOString().slice(0, 10);
};

export const ANA: Pessoa = {
  id: "a0000000-0000-0000-0000-000000000001",
  nome: "Ana Souza",
  avatar_url: null,
};
export const DIEGO: Pessoa = {
  id: "a0000000-0000-0000-0000-000000000002",
  nome: "Diego Reis",
  avatar_url: null,
};
export const CARLA: Pessoa = {
  id: "a0000000-0000-0000-0000-000000000003",
  nome: "Carla Nunes",
  avatar_url: null,
};
export const BRUNO: Pessoa = {
  id: "a0000000-0000-0000-0000-000000000004",
  nome: "Bruno Alves",
  avatar_url: null,
};
export const MARINA: Pessoa = {
  id: "a0000000-0000-0000-0000-000000000005",
  nome: "Marina Costa",
  avatar_url: null,
};

const ALFA = {
  id: "c0000000-0000-0000-0000-00000000000a",
  nome_empresa: "Mundo Verde",
};
const BETA = {
  id: "c0000000-0000-0000-0000-00000000000b",
  nome_empresa: "Óptica Visão",
};

const BRIEFING_RICO = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Objetivo" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Anunciar a " },
        {
          type: "text",
          marks: [{ type: "bold" }],
          text: "nova linha de verão",
        },
        { type: "text", text: " com foco em " },
        {
          type: "text",
          // O HEXADECIMAL LITERAL, de proposito: este paragrafo e um briefing
          // ANTERIOR a paleta por token, e ele e o que prova que o documento
          // antigo continua renderizando. O valor e o MESMO que
          // `--rico-vermelho` tem no claro -- entao as duas "cores" sao a
          // mesma cor, e o que as separa e so o tema: esta fica onde esta, a
          // de baixo (`var(--rico-azul)`, na tabela) clareia no escuro.
          //
          // **E O AXE ACUSA ELE NO ESCURO, que e o argumento inteiro da
          // entrega medido por uma ferramenta de fora:** 5,57:1 no claro e
          // 2,75:1 no escuro, sobre `--surface-page`. Nao e para ser
          // "consertado" no exemplo: consertar aqui seria mostrar um
          // documento antigo que esta bem, quando ele nao esta -- e o que o
          // produto pode fazer por ele esta escrito no CLAUDE.md.
          marks: [{ type: "textStyle", attrs: { color: "#b91c1c" } }],
          text: "conversão direta",
        },
        { type: "text", text: "." },
      ],
    },
    {
      type: "heading",
      attrs: { level: 3 },
      content: [{ type: "text", text: "Entregáveis" }],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Carrossel de 5 cartões" }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Story com enquete" }],
            },
          ],
        },
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Legenda com CTA" }],
            },
          ],
        },
      ],
    },
    {
      type: "blockquote",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "O cliente pediu para evitar fundo branco." },
          ],
        },
      ],
    },
    // A CAIXA E A TABELA, que sao o pedido do usuario em imagem.
    //
    // Elas estao no EXEMPLO e nao numa tela de menu aberto, de proposito: o
    // que ele pediu foi poder CONSTRUIR um briefing com box e tabela, entao o
    // que precisa aparecer e o resultado -- o chao da caixa, a borda, o
    // cabecalho da tabela -- e nao a fileira de botoes que os insere. Um menu
    // aberto provaria que o controle existe; isto prova que ele faz alguma
    // coisa, e prova nos DOIS temas de uma vez, que e onde o chao da caixa
    // pode sumir.
    {
      type: "caixaDoBriefing",
      attrs: { tipo: "aviso" },
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              marks: [{ type: "bold" }],
              text: "Prazo da gráfica: ",
            },
            {
              type: "text",
              text: "o arquivo fechado tem que sair até quarta, senão a tiragem vira para a semana seguinte.",
            },
          ],
        },
      ],
    },
    {
      type: "table",
      content: [
        {
          type: "tableRow",
          content: [
            {
              type: "tableHeader",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Peça" }],
                },
              ],
            },
            {
              type: "tableHeader",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Formato" }],
                },
              ],
            },
            {
              type: "tableHeader",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Observação" }],
                },
              ],
            },
          ],
        },
        {
          type: "tableRow",
          content: [
            {
              type: "tableCell",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Carrossel" }],
                },
              ],
            },
            {
              type: "tableCell",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "1080×1350" }],
                },
              ],
            },
            {
              type: "tableCell",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "O último cartão leva o " },
                    {
                      type: "text",
                      // O REALCE, que e a metade "pasteis" do pedido: pastel
                      // como CHAO, com o texto do documento por cima. Pastel
                      // como cor de LETRA e ilegivel por construcao.
                      marks: [
                        {
                          type: "textStyle",
                          attrs: {
                            backgroundColor: "var(--rico-realce-amarelo)",
                          },
                        },
                      ],
                      text: "cupom de 15%",
                    },
                    { type: "text", text: "." },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: "tableRow",
          content: [
            {
              type: "tableCell",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Story" }],
                },
              ],
            },
            {
              type: "tableCell",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "1080×1920" }],
                },
              ],
            },
            {
              type: "tableCell",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      // A COR POR NOME, ao lado do `#dc2626` literal la em
                      // cima: as duas no MESMO documento sao o que prova que
                      // o briefing antigo continua valendo. A de cima nasceu
                      // antes de a paleta virar token e nao foi reescrita; a
                      // de baixo troca com o tema.
                      marks: [
                        {
                          type: "textStyle",
                          attrs: { color: "var(--rico-azul)" },
                        },
                      ],
                      text: "Enquete",
                    },
                    { type: "text", text: " com duas opções de capa." },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

// --- subtarefas -------------------------------------------------------------

type Semente = {
  id: string;
  task_id: string;
  /** A etapa de cima, quando esta é uma sub-etapa. */
  parent_id?: string;
  /** O começo do período da etapa; `prazo` é o fim. */
  data_inicio?: string;
  /** O briefing da etapa, quando alguém escreveu um. */
  descricao_rica?: unknown;
  descricao_texto?: string | null;
  titulo: string;
  ordem: number;
  prazo: string | null;
  responsavel: Pessoa | null;
  status: SubtarefaDetalhada["status"];
  requer_aprovacao: boolean;
  tipo_aprovacao: SubtarefaDetalhada["tipo_aprovacao"];
  estimativa_minutos: number | null;
  tempo_real_minutos: number | null;
  dependeDe?: string;
  rodadas?: {
    numero: number;
    escopo: "interna" | "cliente";
    status: ApprovalRound["status"];
    comentario?: string;
  }[];
  /**
   * O PAPEL DESTA ETAPA NUMA CORRENTE DE SOCIAL (0088), quando ela é uma.
   *
   * Preenchido, `areaDaLinha()` responde "social" e a linha entra no chip
   * daquela área em vez do de Demandas. Sem uma semente com ele a faixa de
   * áreas sai com **Social Media 0** em toda imagem, e nenhuma delas prova a
   * entrega do sprint — que é justamente a fase do mês aparecendo na lista
   * comum, com o cronômetro e a linhagem de toda etapa de demanda. É a lição
   * da pilha de avatares: com zero, a imagem prova só que o chip sabe existir.
   */
  socialPapel?: SocialFlowPapel;
};

const SEMENTES: Semente[] = [
  // ---------------------------------------------------------------------
  // AS FASES DO MES DE SOCIAL (0088).
  //
  // SAO DUAS E NAO UMA: a fase e do MES, entao a mesma pessoa pode ter duas
  // fases do mesmo mes -- a Pauta e o Programar sao as duas de Social Media --,
  // e com uma so a imagem nao mostra que elas aparecem como DUAS linhas. E a
  // decisao do Sprint 10 ("Minhas Tasks lista ETAPAS"), que esta migration nao
  // muda: o agrupamento mudou de lugar, a linha continua sendo a etapa.
  //
  // E A PAUTA VAI EM ANDAMENTO, com estimativa de um dia inteiro: e a frase do
  // usuario desenhada -- *"a Social Media vai ter um dia para fazer a pauta do
  // mes todo"* -- e e o estado em que o cronometro corre na linha.
  //
  // AS DUAS SAO DA ANA, e nao da Marina, por uma razao do PROTOTIPO e nao do
  // produto: a tela de Minhas Tasks filtra pelo responsavel, e quem o gerador
  // fotografa nela e a socia. Com a Marina as duas linhas existiriam e nao
  // sairiam em imagem nenhuma -- a faixa continuaria dizendo "Social Media 0",
  // que e exatamente o estado que este exemplo existe para desfazer. Numa
  // agencia deste tamanho o perfil de acesso e a funcao nem sempre coincidem,
  // que e a mesma razao pela qual a Carla, do Atendimento, e a Redatora da
  // corrente do seed.
  {
    id: "sm1",
    task_id: "88888888-8888-8888-8888-888888888888",
    titulo: "Pauta",
    ordem: 10,
    data_inicio: dia(-6),
    prazo: dia(-2),
    responsavel: ANA,
    status: "em_andamento",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 480,
    tempo_real_minutos: null,
    socialPapel: "producao",
  },
  {
    id: "sm2",
    task_id: "88888888-8888-8888-8888-888888888888",
    titulo: "Programar",
    ordem: 50,
    prazo: dia(8),
    responsavel: ANA,
    status: "nao_iniciada",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 120,
    tempo_real_minutos: null,
    socialPapel: "pos_entrega",
  },
  // Campanha de Instagram — o caso completo
  {
    id: "s1",
    task_id: "11111111-1111-1111-1111-111111111111",
    titulo: "Criar conceito",
    ordem: 1,
    prazo: dia(-1),
    responsavel: MARINA,
    status: "concluida",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 120,
    tempo_real_minutos: 150,
  },
  {
    id: "s2",
    task_id: "11111111-1111-1111-1111-111111111111",
    titulo: "Criar KV",
    ordem: 2,
    // UMA FAIXA DE TRÊS DIAS, atravessando hoje: é ela que prova no calendário
    // que o chip vai do INÍCIO ao prazo, e não só do prazo.
    data_inicio: dia(-1),
    prazo: dia(1),
    responsavel: BRUNO,
    status: "enviada_aprovacao",
    requer_aprovacao: true,
    tipo_aprovacao: "cliente",
    estimativa_minutos: 240,
    tempo_real_minutos: null,
    dependeDe: "s1",
    rodadas: [
      {
        numero: 1,
        escopo: "interna",
        status: "ajustes_solicitados",
        comentario: "Trocar a cor do fundo para o azul da marca.",
      },
      { numero: 2, escopo: "interna", status: "pendente" },
    ],
  },
  // A ETAPA AGRUPADORA e as sub-etapas dela (migration 0022). Ela existe no
  // protótipo de propósito: é o único jeito de a imagem mostrar que a linha da
  // mãe perde responsável, prazo, relógio e botão, e ganha a soma das filhas.
  // Os campos dela continuam preenchidos aqui — é o que acontece de verdade
  // quando uma etapa que já tinha dono e data ganha a primeira sub-etapa.
  {
    id: "s3",
    task_id: "11111111-1111-1111-1111-111111111111",
    titulo: "Adaptar formatos",
    ordem: 3,
    prazo: dia(4),
    responsavel: MARINA,
    status: "nao_iniciada",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 90,
    tempo_real_minutos: null,
  },
  {
    id: "s3a",
    task_id: "11111111-1111-1111-1111-111111111111",
    parent_id: "s3",
    titulo: "Feed 1:1",
    // A SUB-ETAPA COM BRIEFING, e ela e UMA das tres irmas de proposito.
    //
    // Decisao do usuario: *"quando abro uma subetapa, na subtarefa, preciso
    // poder escrever um briefing, escrever texto, como na etapa normal"*. Com
    // as tres preenchidas, a imagem provaria que o editor aparece; com uma, a
    // imagem prova que ele guarda o que foi escrito E que o campo vazio e o
    // estado normal das outras -- que e a razao do evento de cada par da
    // legenda do calendario.
    descricao_rica: {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Formato " },
            { type: "text", marks: [{ type: "bold" }], text: "1080 × 1080" },
            {
              type: "text",
              text: ". A foto do produto entra sobre o fundo claro, com a marca no canto inferior direito.",
            },
          ],
        },
      ],
    },
    descricao_texto:
      "Formato 1080 × 1080. A foto do produto entra sobre o fundo claro, com a marca no canto inferior direito.",
    ordem: 1,
    prazo: dia(4),
    responsavel: MARINA,
    status: "em_andamento",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 45,
    tempo_real_minutos: null,
    dependeDe: "s2",
  },
  {
    id: "s3b",
    task_id: "11111111-1111-1111-1111-111111111111",
    parent_id: "s3",
    titulo: "Story 9:16",
    ordem: 2,
    prazo: dia(5),
    responsavel: BRUNO,
    status: "nao_iniciada",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 45,
    tempo_real_minutos: null,
    dependeDe: "s2",
  },
  // A SUB-ETAPA SEM DONO, e ela entrou com o seletor de responsavel na linha.
  //
  // Em repouso aquele seletor e TEXTO -- o nome da pessoa, ou "Sem
  // responsavel". Com todas as onze etapas do exemplo tendo dono, a imagem
  // mostraria onze nomes e nada provaria que ali agora se clica: e a licao da
  // Optica Visao sem atendente (0062), e e o estado que a tela precisa ter
  // para a entrega sair em foto.
  //
  // E ela e a TERCEIRA irma debaixo de "Adaptar formatos", de proposito: com
  // duas, arrastar uma para o lugar da outra e uma troca, e a imagem nao
  // distingue "reordenou" de "inverteu". Com tres, a ordem tem como estar
  // errada de mais de um jeito.
  {
    id: "s3c",
    task_id: "11111111-1111-1111-1111-111111111111",
    parent_id: "s3",
    titulo: "Capa do destaque",
    ordem: 3,
    prazo: dia(6),
    responsavel: null,
    status: "nao_iniciada",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 30,
    tempo_real_minutos: null,
    dependeDe: "s2",
  },
  // Reels institucional — etapa com aval interno esperando o envio ao cliente
  {
    id: "s4",
    task_id: "22222222-2222-2222-2222-222222222222",
    titulo: "Roteiro do reels",
    ordem: 1,
    prazo: dia(-2),
    responsavel: CARLA,
    status: "enviada_aprovacao",
    requer_aprovacao: true,
    tipo_aprovacao: "cliente",
    estimativa_minutos: 180,
    tempo_real_minutos: 210,
    rodadas: [{ numero: 1, escopo: "interna", status: "aprovada" }],
  },
  {
    id: "s5",
    task_id: "22222222-2222-2222-2222-222222222222",
    titulo: "Gravação",
    ordem: 2,
    prazo: dia(5),
    responsavel: BRUNO,
    status: "nao_iniciada",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 300,
    tempo_real_minutos: null,
    dependeDe: "s4",
  },
  // Landing page — aprovação interna pendente, do próprio desenvolvedor
  {
    id: "s6",
    task_id: "66666666-6666-6666-6666-666666666666",
    titulo: "Desenvolver landing",
    ordem: 1,
    // ONZE DIAS, e o número é escolhido: uma faixa de oito dias ou mais
    // atravessa a virada da semana QUALQUER que seja o dia de hoje — é a
    // lição das datas calculadas e nunca literais, aplicada a uma largura.
    // Sem ela, o pedaço que continua de uma semana para a outra, com o canto
    // achatado e sem a barra de cor, não sairia em imagem nenhuma.
    data_inicio: dia(-4),
    prazo: dia(6),
    responsavel: DIEGO,
    status: "enviada_aprovacao",
    requer_aprovacao: true,
    tipo_aprovacao: "interna",
    estimativa_minutos: 960,
    tempo_real_minutos: null,
    rodadas: [{ numero: 1, escopo: "interna", status: "pendente" }],
  },
  // Plano de mídia — tudo concluído
  {
    id: "s7",
    task_id: "44444444-4444-4444-4444-444444444444",
    titulo: "Levantamento de verbas",
    ordem: 1,
    prazo: dia(-9),
    responsavel: ANA,
    status: "concluida",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 480,
    tempo_real_minutos: 600,
  },
  // Manual interno — etapa simples, sem aprovação: mostra "Concluir"
  {
    id: "s8",
    task_id: "55555555-5555-5555-5555-555555555555",
    titulo: "Revisar o texto do manual",
    ordem: 1,
    prazo: dia(0),
    responsavel: ANA,
    status: "em_andamento",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 180,
    tempo_real_minutos: null,
  },
  // UMA ETAPA ATRASADA DA ANA, e ela existe pela razao do seed que traz
  // alguem desligada: sem ela o contador "Atrasadas" nasce em zero e o
  // estado mais caro desta tela -- o que a pessoa precisa achar -- nao
  // aparece em imagem nenhuma. Era esse o buraco quando o contador dizia
  // "1 atrasada" e ninguem sabia com que cara ela ficava na lista.
  {
    id: "s11",
    task_id: "55555555-5555-5555-5555-555555555555",
    titulo: "Conferir os anexos do manual",
    ordem: 2,
    prazo: dia(-3),
    responsavel: ANA,
    status: "em_andamento",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 60,
    tempo_real_minutos: null,
  },
  // AS DUAS ETAPAS DA ANA DIVIDEM A DEMANDA COM MAIS ALGUEM, e e o que faz a
  // pilha de avatares aparecer em imagem. Sem uma etapa de outra pessoa nesta
  // demanda, a imagem nao prova que a pilha existe -- prova so que ela sabe
  // sumir, que e a mesma razao pela qual UMA etapa de exemplo e peca de
  // campanha. Duas pessoas e nao uma: com um circulo so ninguem ve que eles se
  // sobrepoem, e o "+N" nunca aparece.
  {
    id: "s12",
    task_id: "55555555-5555-5555-5555-555555555555",
    titulo: "Diagramar o manual",
    ordem: 3,
    prazo: dia(4),
    responsavel: MARINA,
    status: "nao_iniciada",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 120,
    tempo_real_minutos: null,
  },
  // DUAS ETAPAS A MAIS NO MESMO DIA DE `s12`, e elas existem por UMA imagem:
  // o "+N" do calendario so aparece quando um dia passa de tres itens, e o
  // exemplo tinha exatamente tres no dia mais cheio. Sem elas, a entrega nova
  // nao sairia em imagem nenhuma -- a licao da duplicata do Cronograma.
  //
  // E SAO DUAS E NAO UMA: com quatro itens o "+1" aparece e o painel de baixo
  // mostraria uma coluna so; com cinco, o painel prova que ele reparte em
  // colunas e que a contagem do cabecalho conta o DIA inteiro, e nao o que
  // sobrou da celula.
  {
    id: "s12b",
    task_id: "55555555-5555-5555-5555-555555555555",
    titulo: "Fechar o arquivo para a grafica",
    ordem: 5,
    prazo: dia(4),
    responsavel: BRUNO,
    status: "nao_iniciada",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 60,
    tempo_real_minutos: null,
  },
  {
    id: "s12c",
    task_id: "55555555-5555-5555-5555-555555555555",
    titulo: "Conferir a prova de cor",
    ordem: 6,
    prazo: dia(4),
    responsavel: ANA,
    status: "nao_iniciada",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 30,
    tempo_real_minutos: null,
  },
  {
    id: "s13",
    task_id: "55555555-5555-5555-5555-555555555555",
    titulo: "Revisar as imagens do manual",
    ordem: 4,
    prazo: dia(5),
    responsavel: BRUNO,
    status: "nao_iniciada",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 90,
    tempo_real_minutos: null,
  },
  // Vitrine — as duas etapas que dao a cada perfil um botao diferente
  {
    id: "s9",
    task_id: "77777777-7777-7777-7777-777777777777",
    titulo: "Arte da vitrine",
    ordem: 1,
    prazo: dia(2),
    responsavel: MARINA,
    status: "em_andamento",
    requer_aprovacao: true,
    tipo_aprovacao: "interna",
    estimativa_minutos: 240,
    tempo_real_minutos: null,
  },
  {
    id: "s10",
    task_id: "77777777-7777-7777-7777-777777777777",
    titulo: "Impressão",
    ordem: 2,
    prazo: dia(0),
    responsavel: CARLA,
    status: "em_andamento",
    requer_aprovacao: false,
    tipo_aprovacao: null,
    estimativa_minutos: 60,
    tempo_real_minutos: null,
  },
];

function montarSubtarefa(semente: Semente): SubtarefaDetalhada {
  const rodadas = (semente.rodadas ?? []).map((r, indice) => ({
    id: `${semente.id}-r${indice}`,
    // (tipo, id) desde a migration 0030. No protótipo tudo e' etapa; post e
    // entregavel chegam com os Sprints 12 e 13.
    content_type: "subtask" as const,
    content_id: semente.id,
    numero_rodada: r.numero,
    escopo: r.escopo,
    status: r.status,
    solicitado_por: semente.responsavel?.id ?? ANA.id,
    solicitado_em: "2026-09-19T10:00:00.000Z",
    decidido_por: r.status === "pendente" ? null : DIEGO.id,
    decidido_em: r.status === "pendente" ? null : "2026-09-19T16:00:00.000Z",
    comentario: r.comentario ?? null,
    // Nulo: a rodada de uma ETAPA de demanda nunca vem de um lote, que é do
    // mês de social (0090).
    lote_id: null,
    // QUEM RECEBEU (0128), e só na rodada de CLIENTE: a rodada interna é
    // decidida pela gestão, e nela a coluna é nula por definição. As etapas
    // do exemplo só têm rodada interna, então as duas saem nulas — quem
    // fotografa o campo cheio é a tela do MODAL de envio.
    aprovador_id: r.escopo === "cliente" ? PROFILE_CLIENTE.id : null,
    ajuste_escopo: null,
    mensagem: null,
    created_at: "2026-09-19T10:00:00.000Z",
  }));

  const dependencia = semente.dependeDe
    ? SEMENTES.find((s) => s.id === semente.dependeDe)
    : undefined;

  const dependeDe = dependencia
    ? [
        {
          id: dependencia.id,
          titulo: dependencia.titulo,
          status: dependencia.status,
        },
      ]
    : [];

  return {
    id: semente.id,
    task_id: semente.task_id,
    parent_id: semente.parent_id ?? null,
    titulo: semente.titulo,
    data_inicio: semente.data_inicio ?? null,
    // O BRIEFING DA ETAPA, e ele e o que a entrega nova desenha.
    //
    // As duas colunas existem em `subtasks` desde o Sprint 3B e
    // `atualizarSubtarefa` sempre as aceitou -- o que faltava era o editor no
    // modal. Sem UMA semente preenchida, o modal sairia em imagem com o campo
    // vazio: a foto provaria que o editor existe e nao que ele guarda alguma
    // coisa. E o estado que a tela precisa ter para a entrega sair em foto.
    descricao_rica: (semente.descricao_rica ?? null) as Json | null,
    aviso_geracao: null,
    descricao_texto: semente.descricao_texto ?? null,
    prazo: semente.prazo,
    responsavel_id: semente.responsavel?.id ?? null,
    prioridade: "normal",
    status: semente.status,
    requer_aprovacao: semente.requer_aprovacao,
    tipo_aprovacao: semente.tipo_aprovacao,
    estimativa_minutos: semente.estimativa_minutos,
    tempo_real_minutos: semente.tempo_real_minutos,
    ordem: semente.ordem,
    // AS TRES SAO O SNAPSHOT DO ELO DO FLUXO (0088), e so a fase de um mes de
    // social as carrega: `social_papel` preenchido e o que faz `areaDaLinha()`
    // responder "social". Nulo e o caso de toda etapa de demanda, que e a
    // maioria deste arquivo.
    social_papel: semente.socialPapel ?? null,
    social_campo: semente.socialPapel === "producao" ? "legenda" : null,
    social_portao: false,
    social_junto_da_anterior: false,
    // Nula, e não `false`: estas são etapas de demanda comum, e a coluna só
    // existe em etapa de mês de social (0090). `false` afirmaria que o aval
    // interno está desligado nelas, que é uma frase sobre o social.
    social_aval_interno: null,
    iniciada_em: null,
    concluida_em:
      semente.status === "concluida" ? "2026-09-20T11:00:00.000Z" : null,
    // O cronometro. Fixo, porque a imagem do prototipo precisa sair igual a
    // cada rodada -- um relogio correndo daria um PNG diferente por captura.
    // A etapa em andamento comeca 47 minutos atras para o selo aparecer
    // rodando; as outras mostram so o acumulado.
    andando_desde:
      semente.status === "em_andamento"
        ? new Date(Date.now() - 47 * 60 * 1000).toISOString()
        : null,
    tempo_medido_segundos: semente.status === "nao_iniciada" ? 0 : 95 * 60,
    cronometro_pausado: false,
    created_at: "2026-09-10T09:05:00.000Z",
    updated_at: "2026-09-19T15:30:00.000Z",
    responsavel: semente.responsavel,
    // A SEGUNDA PESSOA NA ETAPA (0114), e ela esta no "Criar KV" porque e essa
    // a etapa que o prototipo ABRE no painel. Posta em outra, a imagem do
    // painel sairia sem ela -- e provaria so que a linha sabe sumir.
    //
    // E e UMA e nao duas: o que a imagem precisa mostrar e a linha da pessoa
    // com o botao de tirar, mais o seletor de acrescentar embaixo. Duas
    // empilhadas nao provam nada a mais e empurram os campos para baixo.
    outrosResponsaveis: semente.titulo === "Criar KV" ? [MARINA] : [],
    dependeDe,
    dependenciasAbertas: dependeDe
      .filter((d) => d.status !== "concluida")
      .map((d) => d.titulo),
    rodadas: rodadas.map((r) => ({
      ...r,
      solicitante: semente.responsavel,
      decisor: r.decidido_por ? DIEGO : null,
      // QUEM RECEBEU (0128): nulo nas rodadas internas, que são as únicas que
      // as etapas do exemplo têm — a rodada interna é decidida pela gestão. E
      // por isso a lista da 0129 é vazia junto: não há segundo nome onde não
      // há o primeiro, e o histórico diz isso em vez de inventar.
      aprovador: null,
      aprovadores: [],
    })),
    // AS TRÊS FORMAS DE ENTREGA, e as três de propósito (0121).
    //
    // O ARQUIVO CARIMBADO é o que a trava protege: ele já viajou numa rodada,
    // então a linha dele sai SEM o botão de remover. O ARQUIVO SEM CARIMBO é
    // o outro lado da mesma trava — ainda não saiu da agência, e remove. Com
    // só um dos dois a imagem provaria que o botão aparece, ou que ele some,
    // e não que a tela **distingue** as duas — a razão do evento de cada par
    // da legenda do calendário.
    //
    // E o LINK fica, porque era a única forma que existia até aqui: sem ele a
    // imagem mostraria o produto num estado que ele não tem, onde toda
    // entrega é arquivo.
    entregas:
      semente.rodadas && semente.rodadas.length > 0
        ? [
            {
              id: `${semente.id}-e1`,
              subtask_id: semente.id,
              approval_round_id: rodadas[rodadas.length - 1]?.id ?? null,
              tipo: "arquivo" as const,
              url: `entregas/${semente.id}/1758275400-0-${semente.titulo} final.pdf`,
              nome: `${semente.titulo} final.pdf`,
              // DUAS DAS TRES TEM OBSERVACAO (0134), e a do meio nao tem de
              // proposito: com as tres preenchidas a imagem provaria que a
              // nota aparece e nao que a linha SEM nota oferece o botao de
              // escrever uma. E a razao do evento de cada par da legenda do
              // calendario.
              observacao:
                "Este e o arquivo certo para impressao -- o zip ao lado vai so com as fontes.",
              enviado_por: semente.responsavel?.id ?? ANA.id,
              created_at: "2026-09-19T09:50:00.000Z",
              autor: semente.responsavel,
              assinado: "/exemplos/arte-1.svg",
            },
            {
              id: `${semente.id}-e2`,
              subtask_id: semente.id,
              approval_round_id: null,
              tipo: "arquivo" as const,
              url: `entregas/${semente.id}/1758361800-0-fontes.zip`,
              nome: "fontes.zip",
              observacao: null,
              enviado_por: semente.responsavel?.id ?? ANA.id,
              created_at: "2026-09-20T09:50:00.000Z",
              autor: semente.responsavel,
              assinado: "/exemplos/arte-1.svg",
            },
            {
              id: `${semente.id}-e3`,
              subtask_id: semente.id,
              approval_round_id: rodadas[rodadas.length - 1]?.id ?? null,
              tipo: "link" as const,
              url: "https://www.figma.com/file/exemplo",
              nome: `${semente.titulo} v${rodadas.length}`,
              observacao: "O Figma e so para conferir o layout, nao e entrega.",
              enviado_por: semente.responsavel?.id ?? ANA.id,
              created_at: "2026-09-19T09:50:00.000Z",
              autor: semente.responsavel,
              assinado: "https://www.figma.com/file/exemplo",
            },
          ]
        : [],
    ...situacaoDasRodadas(rodadas, semente.tipo_aprovacao),
  };
}

/**
 * O status da agrupadora é CALCULADO pelas filhas, como no Postgres
 * (`status_calculado_da_subtarefa`, migration 0022).
 *
 * Sem isto a imagem do protótipo mentia: "Adaptar formatos" aparecia como
 * *Não iniciada* com uma sub-etapa em andamento dentro dela. No banco quem
 * escreve é o trigger; aqui não há trigger, e uma semente com o status
 * digitado à mão ia direto para a tela.
 */
function comStatusCalculado(subs: SubtarefaDetalhada[]): SubtarefaDetalhada[] {
  return subs.map((sub) => {
    const filhas = subs.filter((f) => f.parent_id === sub.id);
    if (filhas.length === 0) return sub;

    const concluidas = filhas.filter((f) => f.status === "concluida").length;
    const andando = filhas.filter((f) =>
      ["em_andamento", "enviada_aprovacao", "em_ajustes"].includes(f.status),
    ).length;
    const esperando = filhas.filter(
      (f) => f.status === "aguardando_informacoes",
    ).length;

    const status =
      concluidas === filhas.length
        ? "concluida"
        : andando > 0
          ? "em_andamento"
          : esperando > 0
            ? "aguardando_informacoes"
            : concluidas > 0
              ? "em_andamento"
              : "nao_iniciada";

    return { ...sub, status };
  });
}

export const SUBTAREFAS: SubtarefaDetalhada[] = comStatusCalculado(
  SEMENTES.map(montarSubtarefa),
);

// --- tasks ------------------------------------------------------------------

const BASE = {
  briefing_rico: null,
  briefing_texto: null,
  status_manual: false,
  // A exigencia de aprovacao e o link de entrega vem do Sprint 9. O padrao e
  // "nenhuma", que e o mesmo do banco: demanda que nao exige aval encerra
  // quando o Atendimento disser.
  link_entrega: null,
  task_type_id: null,
  workflow_snapshot: null,
  concluida_em: null,
  recurrence_id: null,
  social_do_mes: null,
  request_id: null,
  // NENHUMA DEMANDA DO EXEMPLO PEDE CAMPANHA (0153), e é o default do banco.
  // Quem mostra a marca ligada é a tela da campanha no portal, e no dia em que
  // ela sair em imagem a semente sobrescreve este `false` — como `status_manual`
  // faz logo acima: com toda demanda marcada, a imagem provaria que a caixa
  // existe e não que ela sabe ficar desmarcada.
  campanha_pedida: false,
  campanha_id: null,
  criado_por: CARLA.id,
  created_at: "2026-09-10T09:00:00.000Z",
  updated_at: "2026-09-19T15:30:00.000Z",
};

type SementeDeTask = {
  id: string;
  client_id: string;
  cliente: { id: string; nome_empresa: string };
  /**
   * A COMPETÊNCIA, quando esta demanda é um MÊS DE SOCIAL — `AAAA-MM-01`,
   * como a coluna `tasks.social_do_mes` desde a 0061.
   *
   * É ela que dá endereço à porta do Social Media na linha: com nulo,
   * `destinoDaEtapa()` devolve nulo e a pílula não é desenhada — então sem
   * esta semente a entrega do sprint não sai em imagem nenhuma. É a lição da
   * duplicata do Cronograma: um ambiente de exemplo que mostra o produto num
   * estado que ele não tem esconde uma classe inteira de bug.
   */
  social_do_mes?: string;
  titulo: string;
  prioridade: TaskDaLista["prioridade"];
  status: TaskDaLista["status"];
  data_inicio: string;
  data_fim: string | null;
  briefing_rico?: unknown;
  briefing_texto?: string | null;
  /**
   * O status desta demanda foi marcado à MÃO, e o cálculo parou nela (0025).
   *
   * **UMA das demandas do exemplo, e não todas**: a marca "à mão" é a exceção
   * que o board e a Lista pintam, e com todas marcadas a imagem provaria que
   * ela aparece — não que ela distingue uma demanda parada na mão das que
   * acompanham as etapas. É a razão do evento de cada par da legenda do
   * calendário, e a da peça programada no Social.
   */
  status_manual?: boolean;
  concluida_em?: string | null;
  /** A vertente da conta (0118). Ausente é a demanda que ninguém classificou. */
  vertente_id?: string | null;
};

const SEMENTES_DE_TASK: SementeDeTask[] = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    client_id: ALFA.id,
    cliente: ALFA,
    titulo: "Campanha de Instagram — linha de verão",
    // A VERTENTE DO EXEMPLO É "Lojas Próprias" (0118): ela é a mais curta das
    // cinco que cabem no selo do board, e a outra demanda classificada leva a
    // mais longa — é esse par que mostra o truncamento de verdade.
    vertente_id: "ee000000-0000-0000-0000-000000000002",
    prioridade: "alta",
    status: "em_aprovacao",
    data_inicio: dia(-6),
    data_fim: dia(8),
    briefing_rico: BRIEFING_RICO,
    briefing_texto:
      "Anunciar a nova linha de verão com foco em conversão direta.",
  },
  {
    id: "22222222-2222-2222-2222-222222222222",
    client_id: BETA.id,
    cliente: BETA,
    titulo: "Reels institucional",
    prioridade: "urgente",
    status: "em_aprovacao",
    status_manual: true,
    data_inicio: dia(-10),
    data_fim: dia(5),
  },
  {
    id: "44444444-4444-4444-4444-444444444444",
    client_id: BETA.id,
    cliente: BETA,
    titulo: "Plano de mídia do trimestre",
    prioridade: "baixa",
    status: "concluido",
    data_inicio: dia(-30),
    data_fim: dia(-8),
    concluida_em: "2026-09-16T17:20:00.000Z",
  },
  {
    id: "55555555-5555-5555-5555-555555555555",
    client_id: ALFA.id,
    cliente: ALFA,
    titulo: "Revisar o manual de atendimento",
    // A MAIS LONGA DAS CINCO, de propósito: é ela que faz o selo do board
    // truncar na imagem, e é o truncamento que o `title` existe para cobrir.
    vertente_id: "ee000000-0000-0000-0000-000000000004",
    prioridade: "baixa",
    status: "em_andamento",
    data_inicio: dia(-2),
    data_fim: dia(20),
  },
  {
    id: "66666666-6666-6666-6666-666666666666",
    client_id: ALFA.id,
    cliente: ALFA,
    titulo: "Landing page da promoção",
    prioridade: "alta",
    status: "em_aprovacao",
    data_inicio: dia(-4),
    data_fim: dia(10),
  },
  {
    id: "77777777-7777-7777-7777-777777777777",
    client_id: BETA.id,
    cliente: BETA,
    titulo: "Vitrine de outubro",
    prioridade: "normal",
    status: "entregue",
    data_inicio: dia(-14),
    data_fim: dia(-1),
  },
  // AS DUAS DEMANDAS QUE FALTAVAM, e elas entraram com as cores de status. Os
  // exemplos cobriam CINCO dos sete valores de `task_status` --
  // `aguardando_informacoes` e `em_ajustes` nao existiam em demanda nenhuma --,
  // e sao justamente duas das que ganharam cor propria: a Lista sairia em
  // imagem com o lima novo e SEM o laranja e o vermelho.
  //
  // E a imagem e a unica conferencia que esta mudanca tem: cor de caixa nao e
  // tipo, nao e arvore de acessibilidade, e o `check:cores` mede o par e nao
  // se ele aparece. E a licao da Optica Visao sem atendente (0062) -- um
  // ambiente de exemplo que mostra o produto no unico estado em que a entrega
  // nao existe esconde a entrega inteira.
  {
    id: "7a000000-0000-0000-0000-000000000001",
    client_id: ALFA.id,
    cliente: ALFA,
    titulo: "Catálogo de verão — falta a lista de produtos",
    prioridade: "normal",
    status: "aguardando_informacoes",
    data_inicio: dia(-6),
    data_fim: dia(8),
  },
  {
    id: "7a000000-0000-0000-0000-000000000002",
    client_id: BETA.id,
    cliente: BETA,
    titulo: "Banner da fachada — o cliente pediu outra foto",
    prioridade: "alta",
    status: "em_ajustes",
    data_inicio: dia(-9),
    data_fim: dia(2),
  },
  // A DEMANDA DO MES DE SOCIAL (0088), que e a entrega do sprint vista desta
  // tela: depois que a fase virou subtarefa, ela aparece aqui pelo caminho de
  // toda etapa de demanda -- com prazo, cronometro, o botao certo e a linhagem
  // `Mundo Verde · Social de Outubro › Layout`.
  //
  // Sem ela o chip "Social Media" sai em ZERO em toda imagem, e nenhuma prova
  // o que o sprint fez: prova so que o chip sabe existir. E a licao da pilha
  // de avatares e da Optica Visao sem responsavel de atendimento (0062).
  {
    id: "88888888-8888-8888-8888-888888888888",
    client_id: ALFA.id,
    cliente: ALFA,
    // O DIA 1, como a coluna de verdade. É ele mais o cliente que montam o
    // endereço do mês — `?aba=social&mes=2026-10&cliente=…` —, que é o par do
    // índice único da 0061 e exatamente o que o módulo abre.
    social_do_mes: "2026-10-01",
    titulo: "Social · Outubro/2026 de Mundo Verde",
    prioridade: "normal",
    status: "em_andamento",
    data_inicio: dia(-6),
    data_fim: dia(8),
  },
];

function montarTask(semente: SementeDeTask): TaskDaLista {
  // SÓ AS FOLHAS, como `enriquecer()` faz de verdade. Sem o filtro, a imagem
  // do protótipo mostrava "1 de 5 concluídas" no cabeçalho e "1 de 4" na
  // lista de etapas logo abaixo — a agrupadora contada duas vezes, que é
  // exatamente o que a regra existe para evitar.
  const minhas = folhas(SUBTAREFAS.filter((s) => s.task_id === semente.id));
  const equipe: Pessoa[] = [];
  for (const sub of minhas) {
    if (sub.responsavel && !equipe.some((p) => p.id === sub.responsavel!.id)) {
      equipe.push(sub.responsavel);
    }
  }

  const emAberto = minhas
    .filter((s) => s.status !== "concluida" && s.prazo)
    .map((s) => s.prazo!);
  const estimativa = minhas.reduce(
    (total, s) => total + (s.estimativa_minutos ?? 0),
    0,
  );
  const real = minhas.reduce(
    (total, s) => total + (s.tempo_real_minutos ?? 0),
    0,
  );

  return {
    ...BASE,
    id: semente.id,
    client_id: semente.client_id,
    // A VERTENTE DO EXEMPLO VEM DA SEMENTE, e nem toda tem: a conta sem
    // vertente cadastrada e a demanda antiga que ninguem classificou sao
    // estados de verdade do produto, e uma imagem em que TODA linha tem
    // vertente provaria que o selo aparece, nao que ele sabe faltar.
    vertente_id: semente.vertente_id ?? null,
    escopo_item_id: null,
    vertente: semente.vertente_id
      ? (() => {
          const v = VERTENTES_EXEMPLO.find((x) => x.id === semente.vertente_id);
          return v ? { id: v.id, nome: v.nome, ativa: v.ativa } : null;
        })()
      : null,
    titulo: semente.titulo,
    // O STATUS PARADO NA MÃO vem da semente e sobrescreve o `false` de `BASE`.
    status_manual: semente.status_manual ?? false,
    // No protótipo tudo já nasce publicado: rascunho é a tela de quem está
    // montando, e nenhuma das imagens mostra esse momento.
    publicada_em: "2026-09-10T09:00:00.000Z",
    // Toda demanda do exemplo CONTA no resumo (0123), que e o default do
    // banco e o caso comum. Quem mostra o `false` e a lista de recorrencias,
    // onde o selo decide algo -- aqui ele nao e desenhado em lugar nenhum.
    conta_no_resumo: true,
    interna: false,
    migrada: false,
    // A COMPETÊNCIA VEM DA SEMENTE, e sobrescreve o nulo de `BASE`: ela é o
    // que dá endereço à porta do Social Media na linha. Nem toda demanda tem,
    // e é o certo — uma demanda comum não é mês de social nenhum.
    social_do_mes: semente.social_do_mes ?? null,
    arquivada_em: null,
    social_flow_id: null,
    // No protótipo nenhum mês de social é montado por aqui, então o mês nunca
    // anda em paralelo: o padrão do produto é andar junto (0090).
    social_paralelo: false,
    briefing_rico: (semente.briefing_rico ??
      null) as TaskDaLista["briefing_rico"],
    briefing_texto: semente.briefing_texto ?? null,
    prioridade: semente.prioridade,
    status: semente.status,
    data_inicio: semente.data_inicio,
    data_fim: semente.data_fim,
    concluida_em: semente.concluida_em ?? null,
    cliente: semente.cliente,
    equipe,
    subtarefasTotal: minhas.length,
    subtarefasConcluidas: minhas.filter((s) => s.status === "concluida").length,
    estimativaMinutos: estimativa > 0 ? estimativa : null,
    tempoRealMinutos: real > 0 ? real : null,
    proximoPrazo: emAberto.sort()[0] ?? null,
    aprovacaoPendenteEm:
      minhas.find((s) => s.rodadas.some((r) => r.status === "pendente"))
        ?.titulo ?? null,
    temSubtarefaEmAjustes: minhas.some((s) => s.status === "em_ajustes"),
  };
}

export const TASKS: TaskDaLista[] = SEMENTES_DE_TASK.map(montarTask);

export async function enriquecer(): Promise<TaskDaLista[]> {
  return TASKS;
}

export async function listarTasks(
  filtros: FiltrosDeTask = {},
): Promise<TaskDaLista[]> {
  return TASKS.filter((task) => {
    if (filtros.cliente && task.client_id !== filtros.cliente) return false;
    if (filtros.vertente && task.vertente_id !== filtros.vertente) return false;
    if (filtros.prioridade && task.prioridade !== filtros.prioridade)
      return false;
    if (filtros.status && task.status !== filtros.status) return false;
    if (filtros.responsavel) {
      const minhas = SUBTAREFAS.filter(
        (s) =>
          s.task_id === task.id && s.responsavel_id === filtros.responsavel,
      );
      if (minhas.length === 0) return false;
    }
    if (filtros.soAtrasadas) {
      const viva = task.status !== "concluido" && task.status !== "cancelada";
      if (!viva || !task.proximoPrazo || task.proximoPrazo >= dia(0))
        return false;
    }
    return true;
  });
}

// OS NÚMEROS SAEM DA LISTA, como no módulo de verdade: com um valor fixo aqui
// a imagem do protótipo mostraria "2 atrasadas" acima de um board que pode ter
// outra quantidade — exatamente o bug que a mudança desfez.
export function contarDemandas(tasks: TaskDaLista[], hoje: string) {
  let abertas = 0;
  let atrasadas = 0;
  let concluidasNoMes = 0;
  const primeiroDoMes = `${hoje.slice(0, 7)}-01`;

  for (const task of tasks) {
    if (task.status !== "concluido") abertas += 1;
    const viva = task.status !== "concluido" && task.status !== "cancelada";
    if (viva && task.proximoPrazo && task.proximoPrazo < hoje) atrasadas += 1;
    if (
      task.status === "concluido" &&
      task.concluida_em &&
      task.concluida_em.slice(0, 10) >= primeiroDoMes
    ) {
      concluidasNoMes += 1;
    }
  }

  return { abertas, atrasadas, concluidasNoMes };
}

export async function demandasDaAba(filtros: FiltrosDeTask = {}) {
  const hoje = dia(0);
  const todas = await listarTasks({ ...filtros, soAtrasadas: false });
  const viva = (t: TaskDaLista) =>
    t.status !== "concluido" && t.status !== "cancelada";

  return {
    tasks: filtros.soAtrasadas
      ? todas.filter(
          (t) => viva(t) && t.proximoPrazo !== null && t.proximoPrazo < hoje,
        )
      : todas,
    contadores: contarDemandas(todas, hoje),
  };
}

export async function obterTask(id: string): Promise<TaskCompleta | null> {
  const task = TASKS.find((t) => t.id === id);
  if (!task) return null;

  return {
    ...task,
    autor: CARLA,
    tipo: null,
    subtarefas: SUBTAREFAS.filter((s) => s.task_id === id),
    // O HISTORICO DO EXEMPLO EXERCITA OS CINCO RAMOS DA TELA, e eram dois
    // eventos ate aqui -- os dois com autor, os dois sem mudanca de status e
    // os dois em dias diferentes, com data LITERAL. Quer dizer que o
    // agrupamento por dia com mais de um evento, as duas pilulas de status, a
    // linha que um gatilho escreveu (sem rosto) e os cabecalhos "Hoje" e
    // "Ontem" nao sairiam em imagem nenhuma.
    //
    // E AS DATAS SAO CALCULADAS, que e a licao dos meses da nota fiscal: um
    // "2026-09-10" escrito a mao nunca e hoje, e a imagem sai igual sem nada
    // reclamar.
    historico: [
      {
        id: "h5",
        task_id: id,
        subtask_id: null,
        approval_round_id: null,
        acao: "status_da_task",
        de_valor: "em_andamento",
        para_valor: "em_aprovacao",
        autor_id: ANA.id,
        detalhes: null,
        created_at: `${dia(0)}T14:32:00.000Z`,
        autor: ANA,
      },
      {
        id: "h4",
        task_id: id,
        subtask_id: null,
        approval_round_id: null,
        acao: "entrega_anexada",
        de_valor: null,
        para_valor: "kv-aprovado.pdf",
        autor_id: BRUNO.id,
        detalhes: null,
        created_at: `${dia(0)}T11:05:00.000Z`,
        autor: BRUNO,
      },
      {
        // SEM AUTOR: quem escreveu foi `subtasks_registra_status` (0035), e a
        // linha diz "O Full Hub" e nao desenha rosto nenhum.
        id: "h3",
        task_id: id,
        subtask_id: null,
        approval_round_id: null,
        acao: "status_da_etapa",
        de_valor: "nao_iniciada",
        para_valor: "em_andamento",
        autor_id: null,
        detalhes: null,
        created_at: `${dia(-1)}T16:20:00.000Z`,
        autor: null,
      },
      {
        id: "h2",
        task_id: id,
        subtask_id: null,
        approval_round_id: null,
        acao: "enviada_para_aprovacao",
        de_valor: null,
        para_valor: "Rodada 1",
        autor_id: BRUNO.id,
        detalhes: null,
        created_at: `${dia(-9)}T10:00:00.000Z`,
        autor: BRUNO,
      },
      {
        id: "h1",
        task_id: id,
        subtask_id: null,
        approval_round_id: null,
        acao: "task_criada",
        de_valor: null,
        para_valor: task.titulo,
        autor_id: CARLA.id,
        detalhes: null,
        created_at: `${dia(-18)}T09:00:00.000Z`,
        autor: CARLA,
      },
    ] as TaskCompleta["historico"],
    referencias:
      id === "11111111-1111-1111-1111-111111111111"
        ? ([
            {
              id: "r1",
              task_id: id,
              tipo: "link",
              url: "https://www.figma.com/file/exemplo",
              titulo: "Figma da campanha",
              arquivo_nome: null,
              adicionado_por: ANA.id,
              created_at: "2026-09-10T10:00:00.000Z",
            },
            {
              id: "r2",
              task_id: id,
              tipo: "arquivo",
              url: `${id}/moodboard.pdf`,
              titulo: "moodboard.pdf",
              arquivo_nome: "moodboard.pdf",
              adicionado_por: ANA.id,
              created_at: "2026-09-10T10:02:00.000Z",
            },
          ] as TaskCompleta["referencias"])
        : [],
    comentarios:
      id === "11111111-1111-1111-1111-111111111111"
        ? ([
            {
              id: "c1",
              task_id: id,
              subtask_id: null,
              approval_round_id: null,
              autor_id: ANA.id,
              texto:
                "@Bruno o cliente pediu para evitar fundo branco nos cartões.",
              interno: true,
              resposta_a: null,
              created_at: "2026-09-18T14:10:00.000Z",
              autor: ANA,
            },
            {
              id: "c2",
              task_id: id,
              subtask_id: null,
              approval_round_id: null,
              autor_id: BRUNO.id,
              texto: "Anotado. Vou testar com o degradê da marca.",
              interno: true,
              resposta_a: "c1",
              created_at: "2026-09-18T14:25:00.000Z",
              autor: BRUNO,
            },
          ] as TaskCompleta["comentarios"])
        : [],
  };
}

export async function itensDoCalendario(
  filtros: FiltrosDeTask = {},
): Promise<ItemDeCalendario[]> {
  const tasks = await listarTasks(filtros);
  const itens: ItemDeCalendario[] = [];

  // A linha da Demanda saiu daqui junto com o produto: `tasks.data_fim` é
  // `max(prazo das folhas)`, então ela caía no mesmo dia que a última etapa.
  // O post e o entregável sairam depois, com a decisao de o calendario mostrar
  // so o que e job interno -- e o stub nunca os produziu, que e por que a
  // imagem nao mostrava o que o usuario estava vendo.

  for (const sub of SUBTAREFAS) {
    const mae = tasks.find((t) => t.id === sub.task_id);
    if (!mae || !sub.prazo) continue;
    if (filtros.responsavel && sub.responsavel_id !== filtros.responsavel)
      continue;
    itens.push({
      chave: `subtarefa-${sub.id}`,
      tipo: "subtarefa",
      taskId: sub.task_id,
      titulo: sub.titulo,
      demanda: mae.titulo,
      inicio: sub.data_inicio,
      prazo: sub.prazo,
      prioridade: sub.prioridade,
      status: mae.status,
      concluida: sub.status === "concluida",
      responsavel: sub.responsavel,
      cliente: mae.cliente?.nome_empresa ?? null,
    });
  }

  // A CAMPANHA, que e a unica origem que sobrou ao lado da etapa -- e sem ela
  // a legenda mostraria o quadrado pontilhado escrito "Campanha" com nenhum
  // chip pontilhado na grade, que e a legenda ensinando errado. Ela nao tem
  // responsavel (o encerramento nao e trabalho de ninguem) e some quando
  // alguem filtra por pessoa, como no produto.
  if (!filtros.responsavel) {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + 9);
    itens.push({
      chave: "campanha-cmp1",
      tipo: "campanha",
      taskId: "cmp1",
      titulo: "Wave Saúde do Homem",
      demanda: null,
      inicio: null,
      prazo: fecha.toISOString().slice(0, 10),
      prioridade: "normal",
      status: "em_andamento",
      concluida: false,
      responsavel: null,
      cliente: "Mundo Verde",
      href: "/painel/aprovacoes/campanhas/cmp1",
    });
  }

  return itens.sort((a, b) => a.prazo.localeCompare(b.prazo));
}

export async function urlsDosArquivos(
  caminhos: string[],
): Promise<Record<string, string>> {
  const mapa: Record<string, string> = {};
  for (const caminho of caminhos) mapa[caminho] = "#";
  return mapa;
}

/**
 * Os rascunhos, na versao de prototipo (migration 0028).
 *
 * Um, e nao zero: a Gestao de Tasks ganhou o grupo RASCUNHOS, e um prototipo
 * sem nenhum nao mostraria que ele existe.
 */
export async function meusRascunhos(): Promise<RascunhoDaLista[]> {
  return [
    {
      id: "cccccccc-0000-0000-0000-0000000000r1",
      titulo: "Campanha de fim de ano — Mundo Verde",
      cliente: "Mundo Verde",
      subtarefas: 2,
      updated_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    },
  ];
}

/**
 * O aviso do sexto dia — vazio de proposito.
 *
 * O prototipo desenha as telas do produto em uso, e rascunho prestes a expirar
 * e estado de excecao. Quem quiser a imagem desse aviso troca o array por uma
 * linha; e por isso que a funcao existe em vez de o bloco ser recortado.
 */
export async function rascunhosAExpirar(): Promise<
  { id: string; titulo: string }[]
> {
  return [];
}

/**
 * As referências da demanda, para o painel da campanha (0125).
 *
 * **DUAS E NÃO ZERO**, e uma delas é ARQUIVO: com a lista vazia a seção sai
 * com o estado vazio, e a imagem provaria que ela sabe sumir em vez de
 * provar que ela lista — e sem um arquivo a miniatura não aparece em imagem
 * nenhuma.
 */
export async function referenciasDaDemanda(taskId: string): Promise<{
  referencias: TaskReferencia[];
  urls: Record<string, string>;
}> {
  const referencias: TaskReferencia[] = [
    {
      id: "ref-brief-1",
      task_id: taskId,
      tipo: "link",
      url: "https://www.figma.com/file/wave-verao-referencias",
      titulo: "Painel de referência no Figma",
      arquivo_nome: null,
      adicionado_por: ANA.id,
      created_at: new Date().toISOString(),
    },
    {
      id: "ref-brief-2",
      task_id: taskId,
      tipo: "arquivo",
      url: "exemplos/arte-vertical.svg",
      titulo: "Moodboard do verão",
      arquivo_nome: "moodboard-verao.png",
      adicionado_por: ANA.id,
      created_at: new Date().toISOString(),
    },
  ];

  return {
    referencias,
    urls: { "exemplos/arte-vertical.svg": "/exemplos/arte-vertical.svg" },
  };
}

export type { DemandaLigada } from "../../src/lib/dados/tasks";

export async function demandasLigadasACampanhaDaTask(
  taskId: string,
): Promise<import("../../src/lib/dados/tasks").DemandaLigada[]> {
  void taskId;
  return [];
}

export async function postDoExtra(taskId: string): Promise<string | null> {
  void taskId;
  return null;
}
