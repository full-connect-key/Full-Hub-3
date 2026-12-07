import {
  BadgeCheck,
  CalendarRange,
  ChartColumn,
  FolderOpen,
  Home,
  Megaphone,
  MessageSquarePlus,
  Settings,
  Share2,
  type LucideIcon,
} from "lucide-react";

export type ItemDoPortal = {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
  foraDaBarra?: boolean;
};

export const NAVEGACAO_DO_PORTAL: ItemDoPortal[] = [
  {
    label: "Início",
    href: "/portal",
    icon: Home,
    description: "O panorama do que está acontecendo na sua conta.",
  },
  {
    label: "Solicitações",
    href: "/portal/solicitacoes",
    icon: MessageSquarePlus,
    description: "O que você pediu para a agência, e em que pé está.",
  },
  {
    label: "Social Media",
    href: "/portal/social-media",
    icon: Share2,
    description: "Os conteúdos das suas redes, para acompanhar e aprovar.",
  },
  {
    label: "Campanhas",
    href: "/portal/campanhas",
    icon: Megaphone,
    description: "Suas campanhas, o que já foi aprovado e o que espera você.",
  },
  {
    label: "Cronograma",
    href: "/portal/cronograma",
    icon: CalendarRange,
    description: "O que acontece em cada dia do mês, nas três frentes.",
  },
  {
    label: "Relatórios",
    href: "/portal/relatorios",
    icon: ChartColumn,
    description: "Os resultados de cada período, com a leitura da agência.",
  },
  {
    // A BIBLIOTECA É A ÚLTIMA DAS SEÇÕES DE MATERIAL, e a posição é a da
    // pergunta: as de cima são sobre o que está acontecendo, esta é sobre o
    // que já aconteceu. Quem a abre não está trabalhando — está procurando um
    // arquivo de semanas atrás.
    label: "Biblioteca",
    href: "/portal/biblioteca",
    icon: FolderOpen,
    description: "Tudo o que você já aprovou, para baixar depois.",
  },
  {
    label: "Aprovações",
    href: "/portal/aprovacoes",
    icon: BadgeCheck,
    description: "O que a agência enviou para a sua aprovação.",
  },
  {
    label: "Configurações",
    href: "/portal/configuracoes",
    icon: Settings,
    description: "Seus dados de contato e preferências de acesso.",
    foraDaBarra: true,
  },
];

export function acharItemDoPortal(pathname: string): ItemDoPortal | undefined {
  const candidatos = NAVEGACAO_DO_PORTAL.filter(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  if (candidatos.length === 0) return undefined;
  return candidatos.reduce((maior, item) => (item.href.length > maior.href.length ? item : maior));
}

export function navegacaoComBase(base: string): ItemDoPortal[] {
  if (base === "/portal") return NAVEGACAO_DO_PORTAL;
  return NAVEGACAO_DO_PORTAL.map((item) => ({
    ...item,
    href: item.href === "/portal" ? base : `${base}${item.href.slice("/portal".length)}`,
  }));
}
