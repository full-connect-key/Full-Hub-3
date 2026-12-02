
export const ANCORAS = {
  // --- o painel, para todo perfil interno ---------------------------------
  menu: "menu",
  menuMinhasTasks: "menu-minhas-tasks",
  etapaDaLista: "etapa-da-lista",
  menuCalendario: "menu-calendario",
  menuFullDays: "menu-full-days",
  sino: "sino",
  menuDoUsuario: "menu-do-usuario",

  // --- quem abre demanda ---------------------------------------------------
  novaTask: "nova-task",
  menuSolicitacoes: "menu-solicitacoes",

  // --- a gestão ------------------------------------------------------------
  menuGestaoTasks: "menu-gestao-tasks",
  abaAprovacoesInternas: "aba-aprovacoes-internas",
  menuPessoas: "menu-pessoas",
  abaWorkflows: "aba-workflows",

  // --- só o sócio ----------------------------------------------------------
  menuFinanceiro: "menu-financeiro",
  menuMetricas: "menu-metricas",
  abaAprovacoesFullDays: "aba-aprovacoes-full-days",

  secoesDoModulo: "secoes-do-modulo",
  acoesDoModulo: "acoes-do-modulo",
  conteudoDoModulo: "conteudo-do-modulo",
  seletorDeVisao: "seletor-de-visao",

  // --- a tela Início -------------------------------------------------------
  primeirosPassos: "primeiros-passos",

  // --- o portal do cliente -------------------------------------------------
  portalPendencias: "portal-pendencias",
  portalCronograma: "portal-cronograma",
  portalMaterial: "portal-material",
  portalDecisoes: "portal-decisoes",
  portalComentarios: "portal-comentarios",
  portalConfiguracoes: "portal-configuracoes",
} as const;

export type Ancora = (typeof ANCORAS)[keyof typeof ANCORAS];

export function ancora(nome: Ancora): { "data-tour": Ancora } {
  return { "data-tour": nome };
}

export function seletorDaAncora(nome: Ancora): string {
  return `[data-tour="${nome}"]`;
}

export const ANCORA_DO_MENU: Readonly<Record<string, Ancora>> = {
  "/painel/minhas-tasks": ANCORAS.menuMinhasTasks,
  "/painel/calendario": ANCORAS.menuCalendario,
  "/painel/full-days": ANCORAS.menuFullDays,
  "/painel/solicitacoes": ANCORAS.menuSolicitacoes,
  "/painel/gestao-tasks": ANCORAS.menuGestaoTasks,
  "/painel/pessoas": ANCORAS.menuPessoas,
  "/painel/financeiro": ANCORAS.menuFinanceiro,
  "/painel/metricas": ANCORAS.menuMetricas,
};
