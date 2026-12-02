import type { SocialFlowPapel, TeamFuncao } from "@/lib/supabase/database.types";

export type EtapaDoFluxo = {
  ordem: number;
  nome: string;
  funcao: TeamFuncao;
  papel: SocialFlowPapel;
  aprovacao_cliente: boolean;
  aprovacao_interna: boolean;
  campo: string | null;
};

export type FluxoDeSocial = {
  id: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  etapas: EtapaDoFluxo[];
};

export const ROTULOS_DE_PAPEL: Record<SocialFlowPapel, string> = {
  producao: "Produção",
  entrega: "Entrega ao cliente",
  pos_entrega: "Depois da decisão",
};

/** A frase que explica o papel na tela do editor, embaixo do seletor. */
export const EXPLICACAO_DO_PAPEL: Record<SocialFlowPapel, string> = {
  producao:
    "Trabalho de alguém da equipe. Pode esperar o aval do cliente antes de a etapa seguinte começar.",
  // A ENTREGA É O ÚLTIMO AVAL, E PODE SER O PRÓPRIO TRABALHO — e a frase diz as
  // duas coisas porque a confusão delas é o que travava a tela: quem marca "o
  // cliente aprova" no último elo de produção está dizendo que ele é a entrega,
  // e o produto respondia que faltava uma. Marcar o papel é o que ele queria.
  entrega:
    "O último aval: aprovando esta etapa, o cliente fecha a peça e o que vem depois pode andar. Uma por fluxo — e ela pode ser o próprio trabalho, quando é nele que ele dá a palavra final.",
  pos_entrega:
    "Acontece depois de o cliente aprovar — a programação, por exemplo. Não espera aval dele.",
};

export const PAPEIS_DO_FLUXO: SocialFlowPapel[] = ["producao", "entrega", "pos_entrega"];

export const CAMPOS_DA_ETAPA = [
  { valor: "pauta", rotulo: "A pauta do post" },
  { valor: "legenda", rotulo: "A legenda do post" },
] as const;

export function rotuloDoCampo(campo: string | null): string {
  return CAMPOS_DA_ETAPA.find((c) => c.valor === campo)?.rotulo ?? "Nenhum";
}

export const MOLDE_DO_FLUXO: Omit<EtapaDoFluxo, "ordem">[] = [
  {
    nome: "Pauta",
    funcao: "Social Media",
    papel: "producao",
    aprovacao_cliente: false,
    aprovacao_interna: true,
    campo: "pauta",
  },
  {
    nome: "Conteúdo",
    funcao: "Redator",
    papel: "producao",
    aprovacao_cliente: false,
    aprovacao_interna: true,
    campo: "legenda",
  },
  {
    nome: "Layout",
    funcao: "Design",
    papel: "producao",
    aprovacao_cliente: false,
    aprovacao_interna: true,
    campo: null,
  },
  {
    nome: "Envio",
    funcao: "Gestao",
    papel: "entrega",
    aprovacao_cliente: false,
    aprovacao_interna: true,
    campo: null,
  },
  {
    nome: "Programar",
    funcao: "Social Media",
    papel: "pos_entrega",
    aprovacao_cliente: false,
    aprovacao_interna: true,
    campo: null,
  },
];

const FOLGA_ANTES_DO_MES = 2;
const DIAS_DA_CORRENTE = 30;

function diaSugeridoDaEtapa(mes: string, diasAntesDoMes: number): string {
  if (!Number.isFinite(diasAntesDoMes)) return "";
  const [ano, m] = mes.split("-").map(Number);
  if (!Number.isFinite(ano) || !Number.isFinite(m)) return "";
  const d = new Date(Date.UTC(ano, m - 1, 1));
  d.setUTCDate(d.getUTCDate() - diasAntesDoMes);
  return d.toISOString().slice(0, 10);
}

/** As duas pontas de uma etapa da corrente, em texto de `<input type="date">`. */
export type PeriodoSugerido = { inicio: string; fim: string };

export function periodosSugeridosDoFluxo(
  mes: string,
  etapas: { nome: string }[],
): Record<string, PeriodoSugerido> {
  const total = etapas.length;
  if (total === 0) return {};
  const dias = Math.max(DIAS_DA_CORRENTE, total);
  const fatia = dias / total;
  const antesDoMes = (passos: number) =>
    FOLGA_ANTES_DO_MES + dias - Math.round(passos * fatia);

  return Object.fromEntries(
    etapas.map((e, i) => [
      e.nome,
      {
        inicio: diaSugeridoDaEtapa(mes, antesDoMes(i)),
        fim: diaSugeridoDaEtapa(mes, antesDoMes(i + 1)),
      },
    ]),
  );
}

export function oQueFaltaNoFluxo(etapas: Omit<EtapaDoFluxo, "ordem">[]): string | null {
  if (etapas.length === 0) {
    return "Monte a corrente: o que acontece antes de enviar, a entrega ao cliente, e o que vem depois da decisão dele.";
  }

  const semNome = etapas.find((e) => !e.nome.trim());
  if (semNome) return "Toda etapa precisa de um nome.";

  const nomes = etapas.map((e) => e.nome.trim());
  const repetido = nomes.find((n, i) => nomes.indexOf(n) !== i);
  // O NOME REPETIDO NÃO É DETALHE: `p_prazos` é um mapa POR NOME desde a 0059,
  // e duas etapas homônimas receberiam o mesmo período.
  if (repetido) return `Há duas etapas chamadas "${repetido}".`;

  const entregas = etapas.filter((e) => e.papel === "entrega");
  if (entregas.length === 0) {
    const portao = [...etapas]
      .reverse()
      .find((e) => e.papel === "producao" && e.aprovacao_cliente);

    if (portao) {
      return `Marcar "o cliente aprova" em ${portao.nome} não entrega o material. Se é nela que ele dá a palavra final, mude "O que é" dela para "Entrega ao cliente" — o nome continua o mesmo, e ela segue sendo o trabalho de quem a faz. Se depois dela ainda há um passo em que a gestão confere e manda, é esse passo que é a entrega.`;
    }

    return 'Falta dizer qual etapa é a entrega ao cliente: é nela que o material sai da agência e ele decide. Marque isso em "O que é".';
  }
  if (entregas.length > 1) {
    return `Há ${entregas.length} etapas de entrega, e a entrega é uma só.`;
  }

  const posicaoDaEntrega = etapas.findIndex((e) => e.papel === "entrega");
  const fora = etapas.filter(
    (e, i) =>
      (e.papel === "producao" && i > posicaoDaEntrega) ||
      (e.papel === "pos_entrega" && i < posicaoDaEntrega),
  );
  if (fora.length > 0) {
    return `${fora.map((e) => e.nome).join(", ")} está do lado errado da entrega.`;
  }

  return null;
}

export function funcoesDoFluxo(
  etapas: EtapaDoFluxo[],
): { funcao: TeamFuncao; etapas: string }[] {
  const porFuncao = new Map<TeamFuncao, string[]>();
  for (const e of etapas) {
    const lista = porFuncao.get(e.funcao) ?? [];
    lista.push(e.nome);
    porFuncao.set(e.funcao, lista);
  }
  return [...porFuncao].map(([funcao, nomes]) => ({
    funcao,
    etapas: nomes.join(" e "),
  }));
}
