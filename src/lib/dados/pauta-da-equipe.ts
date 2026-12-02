import "server-only";

import { cache } from "react";

import { ouFalha } from "@/lib/dados/consulta";
import { MINIMO_PARA_BUSCAR } from "@/lib/dominio/busca";
import { hojeNaAgencia, segundaDaSemana, somarDias } from "@/lib/dominio/datas";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type DiaDaCarga = {
  /** `AAAA-MM-DD`. */
  dia: string;
  minutos: number;
  etapas: number;
  /** A pessoa está fora neste dia — day off, afastamento ou ausência pontual. */
  ausente: boolean;
};

export type PessoaNaPauta = {
  id: string;
  nome: string;
  avatar_url: string | null;
  /** O expediente dela, por dia. 540 minutos é o padrão da casa (0081). */
  capacidadeMinutos: number;
  /** Um por dia útil da semana, na ordem de `dias`. */
  dias: DiaDaCarga[];
};

export type CargaDaEquipe = {
  /** Os cinco dias úteis, de segunda a sexta. */
  dias: string[];
  /** O dia de hoje, quando ele cai nesta semana — a coluna que a grade marca. */
  hoje: string | null;
  pessoas: PessoaNaPauta[];
};

export const cargaDaEquipeNaSemana = cache(
  async (): Promise<CargaDaEquipe | null> => {
    const supabase = await criarClienteServidor();

    // O FUSO É O DA AGÊNCIA, e não o do processo: o container roda em UTC, e
    // das 21h à meia-noite "hoje" já é amanhã — numa segunda-feira à noite a
    // grade abriria na semana seguinte.
    const hoje = hojeNaAgencia();
    const segunda = segundaDaSemana(hoje);
    const dias = [0, 1, 2, 3, 4].map((n) => somarDias(segunda, n));
    const sexta = dias[4];

    const { data: carga, error } = await supabase.rpc("carga_da_equipe", {
      p_inicio: segunda,
      p_fim: sexta,
    });

    if (error) {
      console.error("[consulta:carga da equipe]", error);
      return null;
    }

    const membros = ouFalha(
      "equipe da pauta",
      await supabase
        .from("team_members")
        .select("user_id, capacidade_minutos_dia, ativo")
        .eq("ativo", true),
    );

    if (membros.length === 0) return { dias, hoje: dias.includes(hoje) ? hoje : null, pessoas: [] };

    const perfis = ouFalha(
      "perfis da pauta da equipe",
      await supabase
        .from("profiles")
        .select("id, nome, avatar_url, ativo")
        .in(
          "id",
          membros.map((m) => m.user_id),
        ),
    );

    const porId = new Map(perfis.filter((p) => p.ativo).map((p) => [p.id, p]));

    // A CARGA DE CADA PESSOA EM CADA DIA, indexada pelo par. A função devolve
    // uma linha por pessoa por dia útil, então o mapa é a forma de a grade
    // perguntar sem varrer a lista cinco vezes por pessoa.
    const porPessoaEDia = new Map<string, DiaDaCarga>();
    for (const linha of carga ?? []) {
      porPessoaEDia.set(`${linha.user_id}|${linha.dia}`, {
        dia: linha.dia,
        minutos: linha.minutos_comprometidos,
        etapas: linha.etapas,
        ausente: linha.ausente,
      });
    }

    const pessoas = membros
      .map((membro) => {
        const perfil = porId.get(membro.user_id);
        if (!perfil) return null;
        return {
          id: perfil.id,
          nome: perfil.nome,
          avatar_url: perfil.avatar_url,
          capacidadeMinutos: membro.capacidade_minutos_dia,
          dias: dias.map(
            (dia) =>
              porPessoaEDia.get(`${perfil.id}|${dia}`) ?? {
                dia,
                minutos: 0,
                etapas: 0,
                ausente: false,
              },
          ),
        };
      })
      .filter((p): p is PessoaNaPauta => p !== null)
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    return { dias, hoje: dias.includes(hoje) ? hoje : null, pessoas };
  },
);

/** O status da etapa, como o banco o devolve — nunca `string`: `StatusBadge`
 * pede o tipo, e um `string` aqui obrigaria a tela a converter. */
type StatusDaSubtarefa = Database["public"]["Enums"]["subtask_status"];

export type EtapaAchada = {
  subtaskId: string;
  taskId: string;
  etapa: string;
  demanda: string;
  cliente: string | null;
  status: StatusDaSubtarefa;
  prazo: string | null;
  pessoas: { id: string; nome: string; avatar_url: string | null }[];
};

export type BuscaNaPauta = {
  termo: string;
  achadas: EtapaAchada[];
  /** Quantas ETAPAS casaram no total — o número ANTES do corte. */
  total: number;
};

export async function acharEtapaPeloTitulo(
  termo: string,
  limite = 40,
): Promise<BuscaNaPauta> {
  const limpo = termo.trim();

  // O PISO É CONFERIDO DOS DOIS LADOS, e aqui ele poupa a ida ao banco: a
  // função também devolve vazio com menos de duas letras, então quem montar a
  // chamada à mão recebe a mesma resposta.
  if (limpo.length < MINIMO_PARA_BUSCAR) {
    return { termo: limpo, achadas: [], total: 0 };
  }

  const supabase = await criarClienteServidor();

  const linhas = ouFalha(
    "busca na pauta da equipe",
    await supabase.rpc("pauta_por_titulo", {
      p_termo: limpo,
      p_limite: limite,
    }),
  );

  // UMA ENTRADA POR ETAPA, na ordem em que o banco devolveu -- `Map` preserva
  // a ordem de insercao, e e ela que carrega o `strpos` e o prazo.
  const porEtapa = new Map<string, EtapaAchada>();
  let total = 0;

  for (const linha of linhas ?? []) {
    total = linha.total;

    const achada = porEtapa.get(linha.subtask_id) ?? {
      subtaskId: linha.subtask_id,
      taskId: linha.task_id,
      etapa: linha.etapa,
      demanda: linha.demanda,
      cliente: linha.cliente,
      status: linha.status,
      prazo: linha.prazo,
      pessoas: [],
    };

    if (linha.pessoa_id && linha.pessoa) {
      achada.pessoas.push({
        id: linha.pessoa_id,
        nome: linha.pessoa,
        avatar_url: linha.avatar_url,
      });
    }

    porEtapa.set(linha.subtask_id, achada);
  }

  return { termo: limpo, achadas: [...porEtapa.values()], total };
}
