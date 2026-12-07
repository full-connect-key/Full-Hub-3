import type { UserRole } from "@/lib/supabase/database.types";

export const ROTULOS_DE_ROLE: Record<UserRole, string> = {
  cliente: "Cliente",
  colaborador: "Colaborador",
  desenvolvedor: "Desenvolvedor",
  socio: "Sócio",
};

/** Faz parte da equipe da agencia? */
export function ehEquipe(role: UserRole | null | undefined): boolean {
  return role === "colaborador" || role === "desenvolvedor" || role === "socio";
}

/** Tem poder de gestao? */
export function ehGestor(role: UserRole | null | undefined): boolean {
  return role === "desenvolvedor" || role === "socio";
}

export function ehSocio(role: UserRole | null | undefined): boolean {
  return role === "socio";
}

export function ehCliente(role: UserRole | null | undefined): boolean {
  return role === "cliente";
}

/** Para onde a pessoa vai depois de entrar. */
export function rotaInicialDoRole(role: UserRole): string {
  return role === "cliente" ? "/portal" : "/painel";
}

export function exigeTimeoutDeInatividade(role: UserRole): boolean {
  return role === "cliente";
}
