import type { TeamFuncao, UserRole } from "@/lib/supabase/database.types";

export const FUNCOES = [
  "Atendimento",
  "Social Media",
  "Redator",
  "Design",
  "Audiovisual",
  "Trafego",
  "Desenvolvimento",
  "Gestao",
  "Outro",
] as const satisfies readonly TeamFuncao[];

/** O banco guarda sem acento (é um enum); a tela mostra com acento. */
export const ROTULOS_DE_FUNCAO: Record<TeamFuncao, string> = {
  Atendimento: "Atendimento",
  "Social Media": "Social Media",
  Redator: "Redator",
  Design: "Design",
  Audiovisual: "Audiovisual",
  Trafego: "Tráfego",
  Desenvolvimento: "Desenvolvimento",
  Gestao: "Gestão",
  Outro: "Outro",
};

export function rotuloDaFuncao(funcao: TeamFuncao | null): string {
  return funcao ? ROTULOS_DE_FUNCAO[funcao] : "—";
}

/** Perfis de acesso que podem ser atribuídos a alguém da equipe. */
export const ROLES_INTERNOS: UserRole[] = ["colaborador", "desenvolvedor", "socio"];

export function podeConcederRole(quemConcede: UserRole, roleDesejado: UserRole): boolean {
  if (roleDesejado === "socio") return quemConcede === "socio";
  if (roleDesejado === "cliente") return false;
  return quemConcede === "socio" || quemConcede === "desenvolvedor";
}

export const AREA_DA_FUNCAO: Record<TeamFuncao, string> = {
  Atendimento: "Atendimento",
  "Social Media": "Criação",
  Redator: "Criação",
  Design: "Criação",
  Audiovisual: "Audiovisual",
  Trafego: "Mídia",
  Desenvolvimento: "Tecnologia",
  Gestao: "Direção",
  Outro: "Outro",
};

/** A área de quem tem esta função. Nulo vira nulo: ficha sem função não tem área. */
export function areaDaFuncao(funcao: string | null | undefined): string | null {
  if (!funcao) return null;
  return AREA_DA_FUNCAO[funcao as TeamFuncao] ?? "Outro";
}
