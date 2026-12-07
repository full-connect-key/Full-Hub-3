import { z } from "zod";

import type {
  EscopoRodada,
  StatusRodada,
  TipoDeConteudo,
} from "@/lib/supabase/database.types";

export type Conteudo = { tipo: TipoDeConteudo; id: string };

export const daSubtarefa = (id: string): Conteudo => ({ tipo: "subtask", id });

export const doPost = (id: string): Conteudo => ({ tipo: "post", id });

export const doEntregavel = (id: string): Conteudo => ({
  tipo: "deliverable",
  id,
});

/**
 * O par, pronto para `insert`. Existe para o nome da coluna aparecer em um
 * lugar só — trocá-lo é um `grep` que termina aqui.
 */
export function colunasDoConteudo(conteudo: Conteudo): {
  content_type: TipoDeConteudo;
  content_id: string;
} {
  return { content_type: conteudo.tipo, content_id: conteudo.id };
}

export function aindaNaoTratado(conteudo: Conteudo): string {
  return `Aprovação de ${conteudo.tipo} chega com o módulo dela — hoje passam por aqui etapa de demanda, post e entregável de campanha.`;
}

export type EnvioEscolhido = {
  aprovadorIds: string[];
  mensagem: string | null;
};

export const esquemaDeEnvio = z.object({
  // A LISTA É VALIDADA AQUI E RECUSADA NO BANCO, que é a decisão de sempre: a
  // função confere a pertinência à conta e a lista vazia, e isto escreve a
  // frase que a pessoa lê antes de a requisição sair.
  aprovadorIds: z
    // VAZIA SÓ NA CONTA SEM ACESSO AO PORTAL (0207): o banco recusa a lista
    // vazia quando há alguém para escolher.
    .array(z.string().uuid("Escolha quem vai aprovar.")),
  mensagem: z
    .string()
    .trim()
    .max(2000, "A mensagem passou de 2000 caracteres.")
    .nullable()
    .optional()
    .transform((texto) => (texto && texto.length > 0 ? texto : null)),
});

export const ROTULOS_DO_ENVIO: Record<string, string> = {
  aprovadorIds: "quem vai aprovar",
  mensagem: "mensagem",
};

export type RodadaDoHistorico = {
  id: string;
  numero_rodada: number;
  escopo: EscopoRodada;
  status: StatusRodada;
  solicitado_em: string;
  solicitante: string | null;
  decidido_em: string | null;
  decisor: string | null;
  /** O motivo da DECISÃO — obrigatório nos dois desfechos negativos (0127). */
  comentario: string | null;
  /** O que a agência disse ao MANDAR (0128). Outro fato, outra coluna. */
  mensagem: string | null;
  aprovadores: { id: string; nome: string }[];
};

export function comoHistorico(
  rodadas: {
    id: string;
    numero_rodada: number;
    escopo: EscopoRodada;
    status: StatusRodada;
    solicitado_em: string;
    solicitante: { nome: string } | null;
    decidido_em: string | null;
    decisor: { nome: string } | null;
    comentario: string | null;
    mensagem: string | null;
    aprovadores: { id: string; nome: string }[];
  }[],
): RodadaDoHistorico[] {
  return rodadas.map((r) => ({
    id: r.id,
    numero_rodada: r.numero_rodada,
    escopo: r.escopo,
    status: r.status,
    solicitado_em: r.solicitado_em,
    solicitante: r.solicitante?.nome ?? null,
    decidido_em: r.decidido_em,
    decisor: r.decisor?.nome ?? null,
    comentario: r.comentario,
    mensagem: r.mensagem,
    aprovadores: r.aprovadores.map((p) => ({ id: p.id, nome: p.nome })),
  }));
}
