import { cn } from "@/lib/utils";

/**
 * O LOGO DE CADA REDE SOCIAL, desenhado aqui: a biblioteca de ícones do
 * projeto não traz marcas. Cada um é um glifo de uma cor só, que herda a cor
 * do texto — a rede se reconhece pelo desenho, e a tela continua com a paleta
 * dela nos dois temas.
 */
export const REDES = [
  "instagram",
  "facebook",
  "linkedin",
  "twitter",
  "tiktok",
  "youtube",
] as const;

export type Rede = (typeof REDES)[number];

export const NOME_DA_REDE: Record<Rede, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  twitter: "X (Twitter)",
  tiktok: "TikTok",
  youtube: "YouTube",
};

export function ehRede(valor: unknown): valor is Rede {
  return typeof valor === "string" && (REDES as readonly string[]).includes(valor);
}

export function LogoDaRede({
  rede,
  className,
}: {
  rede: Rede;
  className?: string;
}) {
  const comum = {
    viewBox: "0 0 24 24",
    role: "img" as const,
    "aria-label": NOME_DA_REDE[rede],
    className: cn("size-5 shrink-0", className),
  };

  switch (rede) {
    case "instagram":
      return (
        <svg {...comum} fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4.2" />
          <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "facebook":
      return (
        <svg {...comum} fill="currentColor">
          <path d="M13.6 22v-8.2h2.7l.4-3.2h-3.1V8.6c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.6v3.2h2.7V22z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg {...comum} fill="currentColor">
          <rect x="3.5" y="9" width="3.6" height="11.5" />
          <circle cx="5.3" cy="5.2" r="2.1" />
          <path d="M9.8 9h3.4v1.6c.6-1.1 1.9-1.9 3.7-1.9 3.2 0 3.9 2.1 3.9 4.9v6.9h-3.6v-6.1c0-1.5 0-3-1.8-3s-2 1.3-2 2.9v6.2H9.8z" />
        </svg>
      );
    case "twitter":
      return (
        <svg {...comum} fill="currentColor">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg {...comum} fill="currentColor">
          <path d="M16.6 5.8a4.4 4.4 0 0 1-1.1-2.8h-3.2v12.6a2.6 2.6 0 1 1-2.6-2.7c.3 0 .5 0 .8.1V9.8a5.8 5.8 0 1 0 5 5.8V9.1a7.5 7.5 0 0 0 4.4 1.4V7.3a4.4 4.4 0 0 1-3.3-1.5z" />
        </svg>
      );
    case "youtube":
      return (
        <svg {...comum} fill="currentColor">
          <path d="M21.6 7.2a2.700 2.700 0 0 0-1.900-1.900C18 4.800 12 4.800 12 4.800s-6 0-7.700.500a2.700 2.700 0 0 0-1.900 1.900C2 8.900 2 12 2 12s0 3.100.400 4.800a2.700 2.700 0 0 0 1.900 1.900c1.700.500 7.700.500 7.700.500s6 0 7.700-.500a2.700 2.700 0 0 0 1.900-1.900c.400-1.700.400-4.800.400-4.800s0-3.100-.400-4.800zM10 15.200V8.800l5.200 3.200z" />
        </svg>
      );
  }
}
