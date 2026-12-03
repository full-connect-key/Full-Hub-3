import {
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  CircleDollarSign,
  ClipboardList,
  FileCheck2,
  Images,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Receipt,
  Boxes,
  ScrollText,
  MessageSquareHeart,
  Sparkles,
  Sun,
  ThumbsUp,
  type LucideIcon,
  UserRound,
  Users,
} from "lucide-react";

import type { UserRole } from "@/lib/supabase/database.types";

export const EQUIPE: UserRole[] = ["colaborador", "desenvolvedor", "socio"];
export const GESTAO: UserRole[] = ["desenvolvedor", "socio"];
export const SOCIO: UserRole[] = ["socio"];

export type MenuSection = "principal" | "gestao";

export const SECTION_LABELS: Record<MenuSection, string> = {
  principal: "Principal",
  gestao: "Gestão",
};

export const SECTION_PILLS: Partial<Record<MenuSection, string>> = {
  gestao: "Admin",
};

export const SECTION_ORDER: MenuSection[] = ["principal", "gestao"];

export type MenuItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  roles: UserRole[];
  section: MenuSection;
  /** Frase mostrada no placeholder do módulo enquanto ele não existe. */
  description: string;
  /** Fora do menu, mas a rota existe e continua validando o perfil. */
  hiddenFromMenu?: boolean;
  exigeAtendimento?: boolean;
  /** Só quem está na lista de acesso do Financeiro (0221). */
  exigeFinanceiro?: boolean;
};

export const MENU: MenuItem[] = [
  // --- Principal -----------------------------------------------------------
  {
    label: "Início",
    href: "/painel",
    icon: LayoutDashboard,
    roles: EQUIPE,
    section: "principal",
    description: "Seus atalhos e o que precisa da sua atenção hoje.",
  },
  {
    label: "Minhas Tasks",
    href: "/painel/minhas-tasks",
    icon: ListChecks,
    roles: EQUIPE,
    section: "principal",
    description: "As tarefas atribuídas a você, com prazo e prioridade.",
  },
  {
    // O RELATÓRIO É UM ITEM PRÓPRIO (0159): ele morava numa aba do Social
    // Media, que saiu da barra — e sem porta ninguém o achava.
    label: "Relatórios",
    href: "/painel/relatorios",
    icon: ChartColumn,
    roles: EQUIPE,
    section: "principal",
    description:
      "Os relatórios de resultado de cada conta, do rascunho à publicação no portal.",
  },
  {
    label: "Social Media",
    href: "/painel/social-media",
    icon: Images,
    roles: EQUIPE,
    section: "principal",
    description: "Os posts da agência, da pauta ao envio ao cliente.",
    hiddenFromMenu: true,
  },
  {
    label: "Campanhas",
    href: "/painel/aprovacoes",
    icon: FileCheck2,
    roles: EQUIPE,
    section: "principal",
    description:
      "As campanhas da agência: o material de cada peça, versão a versão.",
    hiddenFromMenu: true,
  },
  {
    label: "Day Off",
    href: "/painel/full-days",
    icon: Sun,
    roles: EQUIPE,
    section: "principal",
    description: "Combinar períodos fora e responder a quem combinou.",
  },
  {
    label: "Acervo",
    href: "/painel/academy",
    icon: BookOpen,
    roles: EQUIPE,
    section: "principal",
    description: "Trilhas de formação da agência, com o seu progresso.",
  },
  {
    label: "Calendário Full",
    href: "/painel/calendario",
    icon: CalendarDays,
    roles: EQUIPE,
    section: "principal",
    description: "Prazos, publicações e compromissos em uma linha do tempo.",
  },
  {
    // "Recomendações da SEMANA" com "reconhecimento entre colegas" era outro
    // módulo: elogio a quem trabalhou bem. O que o Sprint 9 entregou é um feed
    // de indicações — filme, curso, ferramenta, referência. Dois nomes para
    // coisas diferentes na mesma linha do menu confundem quem procura.
    label: "Recomendações",
    href: "/painel/recomendacoes",
    icon: ThumbsUp,
    roles: EQUIPE,
    section: "principal",
    description:
      "O que a equipe anda indicando: filme, curso, ferramenta, referência.",
  },
  {
    label: "Comodatos",
    href: "/painel/comodatos",
    icon: Boxes,
    roles: EQUIPE,
    section: "principal",
    description: "O equipamento da agência que está com você, e o termo dele.",
  },
  {
    // A nota fiscal DA PESSOA, não o financeiro da agência. Cada um envia a
    // sua e acompanha o pagamento. O financeiro da casa é outro módulo, na
    // Gestão, e só o sócio alcança.
    label: "Notas Fiscais",
    href: "/painel/notas-fiscais",
    icon: Receipt,
    roles: EQUIPE,
    section: "principal",
    description: "Envie sua nota fiscal e acompanhe o pagamento.",
  },

  {
    label: "Meu Perfil",
    href: "/painel/perfil",
    icon: UserRound,
    roles: EQUIPE,
    section: "principal",
    description: "Seus dados de acesso, foto e preferências.",
    hiddenFromMenu: true,
  },

  // --- Gestão --------------------------------------------------------------
  {
    label: "Solicitações",
    href: "/painel/solicitacoes",
    icon: Inbox,
    roles: EQUIPE,
    section: "principal",
    exigeAtendimento: true,
    description:
      "O que os clientes pediram pelo Portal, e o que virou demanda.",
  },
  {
    label: "Portal do Cliente",
    href: "/painel/portais",
    icon: Building2,
    roles: EQUIPE,
    section: "principal",
    description:
      "O portal de cada cliente, em modo leitura, para conferir o que ele enxerga.",
  },
  {
    label: "Feedback",
    href: "/painel/feedback",
    icon: MessageSquareHeart,
    roles: GESTAO,
    section: "gestao",
    hiddenFromMenu: true,
    description:
      "Gere, revise e envie o feedback de desenvolvimento da equipe.",
  },
  {
    label: "Sobre o feedback",
    href: "/painel/feedback/sobre",
    icon: MessageSquareHeart,
    roles: EQUIPE,
    section: "gestao",
    hiddenFromMenu: true,
    description: "Que dados são usados, quem lê antes, e para que serve.",
  },
  {
    label: "Configurações do feedback",
    href: "/painel/feedback/configuracoes",
    icon: MessageSquareHeart,
    roles: SOCIO,
    section: "gestao",
    hiddenFromMenu: true,
    description: "Periodicidade, quem revisa, e se a revisão humana é exigida.",
  },
  {
    // TODA A EQUIPE VÊ (0225); abrir task, social e campanha continua só do
    // Atendimento e da gestão — quem decide é `abre_social()` no banco.
    label: "Gestão de Tasks",
    href: "/painel/gestao-tasks",
    icon: ClipboardList,
    roles: EQUIPE,
    section: "principal",
    description:
      "As demandas da agência, os workflows, as recorrentes e a fila de aval interno.",
  },
  {
    label: "Gestão de Pessoas",
    href: "/painel/pessoas",
    icon: Users,
    roles: GESTAO,
    section: "gestao",
    description: "Quem é da casa e quem é cliente: função, área e acessos.",
  },
  {
    label: "Resumo da Agência",
    href: "/painel/resumo-agencia",
    icon: CalendarCheck,
    roles: GESTAO,
    section: "gestao",
    description:
      "O que saiu, o que ficou para trás, o que espera o cliente e o que vence na próxima semana.",
  },
  {
    label: "Métricas",
    href: "/painel/metricas",
    icon: ChartColumn,
    roles: GESTAO,
    section: "gestao",
    description:
      "Produção, onde o tempo vai, estimativa contra real e quanto a entrega volta.",
  },
  {
    label: "Financeiro",
    href: "/painel/financeiro",
    icon: CircleDollarSign,
    roles: SOCIO,
    exigeFinanceiro: true,
    section: "gestao",
    description:
      "As notas da equipe para conferir e pagar, e os gastos da agência.",
  },
  {
    label: "Auditoria",
    href: "/painel/auditoria",
    icon: ScrollText,
    roles: SOCIO,
    section: "gestao",
    description: "Quem mexeu em acesso, gente, dinheiro e o que foi apagado.",
  },

  // --- Fora do menu --------------------------------------------------------
  {
    label: "Componentes",
    // Sem underline no começo da pasta: no App Router, um diretório iniciado
    // por "_" é privado e não vira rota. O sprint sugeria /painel/_dev/, que
    // não seria acessível.
    href: "/painel/dev/componentes",
    icon: Sparkles,
    roles: GESTAO,
    section: "gestao",
    description: "Demonstração dos componentes compartilhados.",
    hiddenFromMenu: true,
  },
];

export const ROTAS_RENOMEADAS: { de: string; para: string }[] = [
  { de: "/painel/clientes/:id", para: "/painel/pessoas/clientes/:id" },
  { de: "/painel/equipe/:id", para: "/painel/pessoas/equipe/:id" },
  { de: "/painel/clientes", para: "/painel/pessoas?aba=clientes" },
  { de: "/painel/equipe", para: "/painel/pessoas?aba=equipe" },

  { de: "/painel/workflows", para: "/painel/gestao-tasks?aba=workflows" },
  {
    de: "/painel/aprovacoes-internas",
    para: "/painel/gestao-tasks?aba=aprovacoes-internas",
  },
];

export const ROTAS_FUTURAS = [
  "/painel/metricas",
  "/painel/resumo-agencia",
  "/painel/auditoria",
];

export function findMenuItem(href: string): MenuItem | undefined {
  const candidatos = MENU.filter(
    (item) => href === item.href || href.startsWith(`${item.href}/`),
  );
  if (candidatos.length === 0) return undefined;
  return candidatos.reduce((maisEspecifico, item) =>
    item.href.length > maisEspecifico.href.length ? item : maisEspecifico,
  );
}

/** Este perfil pode abrir esta rota? Rota desconhecida é sempre não. */
export function canAccess(role: UserRole, href: string): boolean {
  const item = findMenuItem(href);
  if (!item) return false;
  return item.roles.includes(role);
}

export function getMenuForRole(
  role: UserRole,
  {
    ehAtendimento,
    ehFinanceiro = false,
  }: { ehAtendimento: boolean; ehFinanceiro?: boolean },
): { section: MenuSection; items: MenuItem[] }[] {
  return SECTION_ORDER.map((section) => ({
    section,
    items: MENU.filter(
      (item) =>
        item.section === section &&
        !item.hiddenFromMenu &&
        (!item.exigeAtendimento || ehAtendimento) &&
        (!item.exigeFinanceiro || ehFinanceiro) &&
        item.roles.includes(role),
    ),
  })).filter((grupo) => grupo.items.length > 0);
}
