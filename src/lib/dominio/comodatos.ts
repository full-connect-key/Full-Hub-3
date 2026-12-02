import {
  Armchair,
  Camera,
  Aperture,
  HardDrive,
  Headphones,
  Keyboard,
  Laptop,
  Lightbulb,
  Mic,
  Monitor,
  Mouse,
  Package,
  Smartphone,
  Tablet,
  Video,
  type LucideIcon,
} from "lucide-react";

import type {
  AssetEstado,
  AssetEventoTipo,
  AssetStatus,
  AssetTipo,
} from "@/lib/supabase/database.types";

export const BUCKET_DAS_FOTOS = "comodatos-fotos";

export const TIPOS_DE_ASSET = [
  "notebook",
  "desktop",
  "monitor",
  "celular",
  "tablet",
  "camera",
  "lente",
  "microfone",
  "iluminacao",
  "tripe",
  "headset",
  "teclado",
  "mouse",
  "hd_externo",
  "acessorio",
  "outro",
] as const satisfies readonly AssetTipo[];

export const ROTULOS_DE_TIPO: Record<AssetTipo, string> = {
  notebook: "Notebook",
  desktop: "Desktop",
  monitor: "Monitor",
  celular: "Celular",
  tablet: "Tablet",
  camera: "Câmera",
  lente: "Lente",
  microfone: "Microfone",
  iluminacao: "Iluminação",
  tripe: "Tripé",
  headset: "Headset",
  teclado: "Teclado",
  mouse: "Mouse",
  hd_externo: "HD externo",
  acessorio: "Acessório",
  outro: "Outro",
};

export const ICONE_DO_TIPO: Record<AssetTipo, LucideIcon> = {
  notebook: Laptop,
  desktop: Monitor,
  monitor: Monitor,
  celular: Smartphone,
  tablet: Tablet,
  camera: Camera,
  lente: Aperture,
  microfone: Mic,
  iluminacao: Lightbulb,
  tripe: Video,
  headset: Headphones,
  teclado: Keyboard,
  mouse: Mouse,
  hd_externo: HardDrive,
  acessorio: Armchair,
  outro: Package,
};

export const STATUS_DE_ASSET = [
  "disponivel",
  "emprestado",
  "manutencao",
  "baixado",
] as const satisfies readonly AssetStatus[];

export const ROTULOS_DE_STATUS: Record<AssetStatus, string> = {
  disponivel: "Disponível",
  emprestado: "Emprestado",
  manutencao: "Em manutenção",
  baixado: "Baixado",
};

/** O par nomeado, nunca opacidade — a regra do produto para selo de estado. */
export const TOM_DO_STATUS: Record<AssetStatus, string> = {
  disponivel: "bg-success-soft text-success",
  emprestado: "bg-blue-soft text-blue-strong",
  manutencao: "bg-warning-soft text-warning",
  baixado: "bg-neutral-soft text-neutral",
};

export const ESTADOS = ["novo", "bom", "regular", "ruim"] as const satisfies readonly AssetEstado[];

export const ROTULOS_DE_ESTADO: Record<AssetEstado, string> = {
  novo: "Novo",
  bom: "Bom",
  regular: "Regular",
  ruim: "Ruim",
};

export const ROTULOS_DE_EVENTO: Record<AssetEventoTipo, string> = {
  cadastrado: "Cadastrado",
  emprestado: "Entregue",
  aceito: "Recebimento confirmado",
  devolvido: "Devolvido",
  manutencao: "Foi para manutenção",
  baixado: "Baixado",
  problema: "Problema reportado",
  voltou: "Voltou da manutenção",
};

export type SituacaoDaDevolucao = "sem_prazo" | "no_prazo" | "perto" | "atrasada" | "devolvido";

/** Dentro de quantos dias a devolução já pede atenção. */
export const DIAS_PARA_AVISAR = 7;

export function situacaoDaDevolucao(
  comodato: { data_prevista_devolucao: string | null; data_devolucao: string | null },
  hoje: string,
): SituacaoDaDevolucao {
  if (comodato.data_devolucao) return "devolvido";
  if (!comodato.data_prevista_devolucao) return "sem_prazo";
  if (comodato.data_prevista_devolucao < hoje) return "atrasada";

  const limite = new Date(`${hoje}T00:00:00`);
  limite.setDate(limite.getDate() + DIAS_PARA_AVISAR);
  return comodato.data_prevista_devolucao <= limite.toISOString().slice(0, 10)
    ? "perto"
    : "no_prazo";
}

export const TOM_DA_DEVOLUCAO: Record<SituacaoDaDevolucao, string> = {
  sem_prazo: "text-text-muted",
  no_prazo: "text-text-secondary",
  perto: "text-warning",
  atrasada: "text-danger",
  devolvido: "text-text-muted",
};

export const VARIAVEIS_DO_TERMO = [
  { chave: "PESSOA", oQueE: "o nome de quem está com o equipamento" },
  { chave: "EQUIPAMENTO", oQueE: "nome, marca e modelo" },
  { chave: "PATRIMONIO", oQueE: "o código de patrimônio" },
  { chave: "SERIE", oQueE: "o número de série" },
  { chave: "ACESSORIOS", oQueE: "o que foi junto" },
  { chave: "ESTADO", oQueE: "o estado registrado na entrega" },
  { chave: "DATA_ENTREGA", oQueE: "o dia da entrega" },
  { chave: "ACEITE", oQueE: "a linha do aceite — some enquanto ninguém confirmou" },
] as const;

export type ValoresDoTermo = Partial<Record<(typeof VARIAVEIS_DO_TERMO)[number]["chave"], string>>;

export function montarTermo(corpo: string, valores: ValoresDoTermo): string {
  return corpo.replace(/\{\{([A-Z_]+)\}\}/g, (_todo, chave: string) => {
    const valor = valores[chave as keyof ValoresDoTermo];
    return valor && valor.trim() !== "" ? valor : "—";
  });
}

/** A linha do aceite, ou vazio — ela só existe depois que a pessoa confirmou. */
export function linhaDoAceite(aceitoEm: string | null, nome: string): string {
  if (!aceitoEm) return "";
  const d = new Date(aceitoEm);
  const data = d.toLocaleDateString("pt-BR");
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `Recebimento confirmado por ${nome} no Full Hub em ${data} às ${hora}.`;
}

export const CAMPOS_DA_FICHA = [
  { chave: "memoria_ram", rotulo: "Memória RAM", dica: "16 GB" },
  { chave: "processador", rotulo: "Processador", dica: "Intel i7-1165G7" },
  { chave: "placa_de_video", rotulo: "Placa de vídeo", dica: "RTX 3060 6GB" },
  { chave: "armazenamento", rotulo: "Armazenamento", dica: "512 GB SSD" },
] as const;

export type CampoDaFicha = (typeof CAMPOS_DA_FICHA)[number]["chave"];

/** Os tipos em que a ficha é a primeira coisa que alguém pergunta. */
const TIPOS_COM_FICHA: AssetTipo[] = ["notebook", "desktop"];

export function temFichaTecnica(
  tipo: AssetTipo,
  valores: Partial<Record<CampoDaFicha, string | null>>,
): boolean {
  if (TIPOS_COM_FICHA.includes(tipo)) return true;
  return CAMPOS_DA_FICHA.some(({ chave }) => {
    const v = valores[chave];
    return typeof v === "string" && v.trim() !== "";
  });
}
