import { ANCORAS, type Ancora } from "./ancoras";

import type { TourStatus, UserRole } from "@/lib/supabase/database.types";

export type ProgressoDeTour = {
  tourId: string;
  versao: number;
  status: TourStatus;
  passoAtual: number;
  finalizadoEm: string | null;
};

export type TipoDePasso = "explicativo" | "interativo";

export type PassoDoTour = {
  id: string;
  ancora: Ancora;
  titulo: string;
  texto: string;
  tipo: TipoDePasso;
  /** Onde o passo acontece. O tour navega, espera o elemento, e continua. */
  rota?: string;
  opcional?: boolean;
};

export type Tour = {
  id: string;
  versao: number;
  passos: PassoDoTour[];
};

export const TOUR_DO_PAINEL = "painel";
export const TOUR_DO_PORTAL = "portal";

export const VERSAO_DO_TOUR: Readonly<Record<string, number>> = {
  [TOUR_DO_PAINEL]: 1,
  [TOUR_DO_PORTAL]: 1,
};

/** O teto do sprint, e ele é a regra que decide o que entra em cada perfil. */
export const MAXIMO_DE_PASSOS = 12;

export const MAXIMO_DE_TEXTO = 140;

const BASE_DO_PAINEL: PassoDoTour[] = [
  {
    id: "menu",
    ancora: ANCORAS.menu,
    titulo: "Tudo fica aqui",
    texto: "A seção PRINCIPAL é o seu dia a dia; a de Gestão é o que você faz sobre os outros.",
    tipo: "explicativo",
  },
  {
    id: "minhas-tasks",
    ancora: ANCORAS.menuMinhasTasks,
    titulo: "Minhas Tasks",
    texto: "O que está com você. É a tela que você mais vai abrir.",
    tipo: "interativo",
    opcional: true,
  },
  {
    id: "etapa",
    ancora: ANCORAS.etapaDaLista,
    titulo: "O trabalho acontece nas etapas",
    texto: "Cada uma tem um responsável e um prazo — e você vê as suas em destaque.",
    tipo: "explicativo",
    rota: "/painel/minhas-tasks",
    opcional: true,
  },
  {
    id: "calendario",
    ancora: ANCORAS.menuCalendario,
    titulo: "Calendário Full",
    texto: "Seus prazos e os da equipe, no mês.",
    tipo: "explicativo",
    opcional: true,
  },
  {
    id: "full-days",
    ancora: ANCORAS.menuFullDays,
    titulo: "Day Off",
    texto: "Day off, afastamento e ausência pontual são propostos por aqui.",
    tipo: "explicativo",
    opcional: true,
  },
  {
    id: "sino",
    ancora: ANCORAS.sino,
    titulo: "O sino",
    texto: "Quando algo chega para você, aparece aqui.",
    tipo: "explicativo",
  },
  {
    id: "perfil",
    ancora: ANCORAS.menuDoUsuario,
    titulo: "Seu perfil",
    texto: "Foto, senha e seus dados. Vale completar agora.",
    tipo: "explicativo",
  },
];

const PASSOS_DO_ATENDIMENTO: PassoDoTour[] = [
  {
    id: "nova-task",
    ancora: ANCORAS.novaTask,
    titulo: "Você pode abrir demandas",
    texto: "A demanda nasce no clique e salva sozinha, campo a campo.",
    tipo: "interativo",
    rota: "/painel/gestao-tasks",
  },
  {
    id: "solicitacoes",
    ancora: ANCORAS.menuSolicitacoes,
    titulo: "Solicitações",
    texto: "Quando um cliente pede algo pelo portal, chega aqui.",
    tipo: "explicativo",
    opcional: true,
  },
];

const PASSOS_DA_GESTAO: PassoDoTour[] = [
  {
    id: "gestao-tasks",
    ancora: ANCORAS.menuGestaoTasks,
    titulo: "Gestão de Tasks",
    texto: "O trabalho da agência inteira: as demandas, os workflows e a fila de aval.",
    tipo: "explicativo",
    opcional: true,
  },
  {
    id: "aprovacoes-internas",
    ancora: ANCORAS.abaAprovacoesInternas,
    titulo: "Aprovações internas",
    texto: "Nada sai para o cliente sem passar por aqui. O selo conta quantas esperam.",
    tipo: "explicativo",
    rota: "/painel/gestao-tasks",
  },
  {
    id: "pessoas",
    ancora: ANCORAS.menuPessoas,
    titulo: "Clientes e equipe",
    texto: "As empresas e as pessoas da casa, nas duas abas.",
    tipo: "explicativo",
    opcional: true,
  },
  {
    id: "workflows",
    ancora: ANCORAS.abaWorkflows,
    titulo: "Workflows",
    texto: "A cadeia de etapas que toda demanda daquele tipo de trabalho percorre.",
    tipo: "explicativo",
    rota: "/painel/gestao-tasks",
  },
];

const PASSOS_DO_SOCIO: PassoDoTour[] = [
  {
    id: "aprovacoes-internas",
    ancora: ANCORAS.abaAprovacoesInternas,
    titulo: "Aprovações internas",
    texto: "Nada sai para o cliente sem passar por aqui. O selo conta quantas esperam.",
    tipo: "explicativo",
    rota: "/painel/gestao-tasks",
  },
  {
    id: "financeiro",
    ancora: ANCORAS.menuFinanceiro,
    titulo: "Financeiro",
    texto: "As notas da equipe e os gastos da casa. Só você alcança esta tela.",
    tipo: "explicativo",
    opcional: true,
  },
  {
    id: "aprovacoes-full-days",
    ancora: ANCORAS.abaAprovacoesFullDays,
    titulo: "Quem responde aos períodos",
    texto: "Day off e ausência esperam a sua resposta nesta aba.",
    tipo: "explicativo",
    rota: "/painel/full-days",
  },
  {
    id: "metricas",
    ancora: ANCORAS.menuMetricas,
    titulo: "Métricas",
    texto: "Produção, prazo, estimativa e qualidade da entrega, no período que você escolher.",
    tipo: "explicativo",
    opcional: true,
  },
];

export function tourDoPainel(quem: {
  role: UserRole;
  ehAtendimento: boolean;
}): Tour {
  const extras =
    quem.role === "socio"
      ? PASSOS_DO_SOCIO
      : quem.role === "desenvolvedor"
        ? PASSOS_DA_GESTAO
        : quem.ehAtendimento
          ? PASSOS_DO_ATENDIMENTO
          : [];

  return {
    id: TOUR_DO_PAINEL,
    versao: VERSAO_DO_TOUR[TOUR_DO_PAINEL],
    passos: [...BASE_DO_PAINEL, ...extras],
  };
}

const PASSOS_DO_PORTAL: PassoDoTour[] = [
  {
    id: "pendencias",
    ancora: ANCORAS.portalPendencias,
    titulo: "O que espera você",
    texto: "Tudo o que a agência enviou e ainda não teve resposta aparece aqui.",
    tipo: "explicativo",
  },
  {
    id: "cronograma",
    ancora: ANCORAS.portalCronograma,
    rota: "/portal/cronograma",
    titulo: "Quando sai o quê",
    texto:
      "O mês inteiro numa grade: o que vai ao ar, o que tem prazo, e em que pé está cada coisa.",
    tipo: "explicativo",
    opcional: true,
  },
  {
    id: "material",
    ancora: ANCORAS.portalMaterial,
    titulo: "Abra um material",
    texto: "A arte abre grande, com zoom de verdade — dá para ler o rodapé pequeno.",
    tipo: "interativo",
    opcional: true,
  },
  {
    id: "decisoes",
    ancora: ANCORAS.portalDecisoes,
    titulo: "Três respostas possíveis",
    texto: "Aprovar, recusar ou pedir ajustes. Pedir ajustes é o caminho mais comum.",
    tipo: "explicativo",
    opcional: true,
  },
  {
    id: "comentarios",
    ancora: ANCORAS.portalComentarios,
    titulo: "Comentários",
    texto: "Escreva aqui o que precisa mudar. A equipe que produziu é quem lê.",
    tipo: "explicativo",
    opcional: true,
  },
  {
    id: "configuracoes",
    ancora: ANCORAS.portalConfiguracoes,
    // "SEUS DADOS", e não "Configurações": o caminho até a tela é este menu, e
    // é o rótulo que ele usa. Um balão dizendo "Configurações" apontando para
    // um menu escrito "Meus dados" manda a pessoa procurar a palavra errada.
    titulo: "Seus dados",
    texto: "Aqui ficam seus dados, seus avisos por e-mail e quem mais da sua empresa tem acesso.",
    tipo: "explicativo",
  },
];

export function tourDoPortal(): Tour {
  return {
    id: TOUR_DO_PORTAL,
    versao: VERSAO_DO_TOUR[TOUR_DO_PORTAL],
    passos: PASSOS_DO_PORTAL,
  };
}

const TODOS_OS_TOURS: Tour[] = [
  tourDoPainel({ role: "colaborador", ehAtendimento: false }),
  tourDoPainel({ role: "colaborador", ehAtendimento: true }),
  tourDoPainel({ role: "desenvolvedor", ehAtendimento: true }),
  tourDoPainel({ role: "socio", ehAtendimento: true }),
  tourDoPortal(),
];

for (const tour of TODOS_OS_TOURS) {
  if (tour.passos.length > MAXIMO_DE_PASSOS) {
    throw new Error(
      `O tour "${tour.id}" tem ${tour.passos.length} passos, e o teto é ${MAXIMO_DE_PASSOS}. ` +
        "Um passo a mais não dá erro em lugar nenhum: ele vira desistência no acompanhamento.",
    );
  }

  const ids = new Set<string>();
  for (const passo of tour.passos) {
    // ID REPETIDO É PIOR QUE ID ERRADO: os dois passos gravariam a mesma linha
    // em `passos_pulados`, e o acompanhamento não teria como dizer qual deles
    // a pessoa pulou.
    if (ids.has(passo.id)) {
      throw new Error(`O tour "${tour.id}" tem dois passos com o id "${passo.id}".`);
    }
    ids.add(passo.id);

    if (passo.texto.length > MAXIMO_DE_TEXTO) {
      throw new Error(
        `O passo "${passo.id}" do tour "${tour.id}" tem ${passo.texto.length} caracteres, ` +
          `e o teto é ${MAXIMO_DE_TEXTO}. Balão não é documentação — isso é Acervo.`,
      );
    }
  }
}
