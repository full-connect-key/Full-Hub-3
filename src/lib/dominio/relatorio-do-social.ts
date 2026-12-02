
import type {
  Database,
  FonteDaMetrica,
  MetricaSocial,
  PlataformaSocial,
} from "@/lib/supabase/database.types";

import {
  competenciaDoMes,
  hojeNaAgencia,
  mesDaCompetencia,
  mesPorExtenso,
} from "./datas";
import { deslocarMes } from "./posts";

export type RelatorioDoSocial =
  Database["public"]["Tables"]["social_reports"]["Row"];
export type NumeroDoRelatorio =
  Database["public"]["Tables"]["social_report_metrics"]["Row"];

export type { FonteDaMetrica, MetricaSocial };

export const METRICAS_DO_SOCIAL: {
  chave: MetricaSocial;
  rotulo: string;
  /** A frase embaixo do campo, na tela de quem digita. */
  ajuda: string;
  /** Total daquele instante (seguidores) em vez de soma do mês. */
  estoque: boolean;
}[] = [
  {
    chave: "alcance",
    rotulo: "Alcance",
    ajuda: "Quantas contas diferentes viram o conteúdo no mês.",
    estoque: false,
  },
  {
    chave: "impressoes",
    rotulo: "Impressões",
    ajuda: "Quantas vezes o conteúdo foi exibido, somando repetições.",
    estoque: false,
  },
  {
    chave: "visualizacoes",
    rotulo: "Visualizações",
    ajuda: "Reproduções de vídeo, Reels e stories.",
    estoque: false,
  },
  {
    chave: "curtidas",
    rotulo: "Curtidas",
    ajuda: "Somando todas as publicações do mês.",
    estoque: false,
  },
  {
    chave: "comentarios",
    rotulo: "Comentários",
    ajuda: "Somando todas as publicações do mês.",
    estoque: false,
  },
  {
    chave: "compartilhamentos",
    rotulo: "Compartilhamentos",
    ajuda: "Quantas vezes alguém enviou o conteúdo adiante.",
    estoque: false,
  },
  {
    chave: "salvamentos",
    rotulo: "Salvamentos",
    ajuda: "Quantas vezes o conteúdo foi salvo para depois.",
    estoque: false,
  },
  {
    chave: "cliques",
    rotulo: "Cliques no link",
    ajuda: "Cliques na bio, no link do story ou no botão.",
    estoque: false,
  },
  {
    chave: "visitas_perfil",
    rotulo: "Visitas ao perfil",
    ajuda: "Quantas vezes alguém abriu o perfil.",
    estoque: false,
  },
  {
    chave: "seguidores",
    rotulo: "Seguidores",
    ajuda: "O total no fim do mês — este é um saldo, não uma soma.",
    estoque: true,
  },
];

export const ROTULO_DA_METRICA = Object.fromEntries(
  METRICAS_DO_SOCIAL.map((m) => [m.chave, m.rotulo]),
) as Record<MetricaSocial, string>;

const ESTOQUE = new Set(
  METRICAS_DO_SOCIAL.filter((m) => m.estoque).map((m) => m.chave),
);

export function ehEstoque(metrica: MetricaSocial): boolean {
  return ESTOQUE.has(metrica);
}

const TODAS: MetricaSocial[] = [
  "alcance",
  "impressoes",
  "visualizacoes",
  "curtidas",
  "comentarios",
  "compartilhamentos",
  "salvamentos",
  "cliques",
  "visitas_perfil",
  "seguidores",
];
for (const m of TODAS) {
  if (!ROTULO_DA_METRICA[m]) {
    throw new Error(
      `A métrica "${m}" existe no enum do banco e não está em METRICAS_DO_SOCIAL.`,
    );
  }
}

/** `2026-10-01` → `2026-10`, que é o `?mes=` do módulo de Social. */
export { competenciaDoMes, mesDaCompetencia, mesPorExtenso };

export function numeroNaTela(valor: number): string {
  return valor.toLocaleString("pt-BR");
}

export type VariacaoDaMetrica = {
  /** A diferença absoluta. Sempre positiva — só o ganho é desenhado. */
  diferenca: number;
  /** A diferença em pontos percentuais, quando o mês anterior não era zero. */
  percentual: number | null;
  /** A frase do selo: "+340 seguidores" ou "+18% no alcance". */
  frase: string;
};

export function variacaoDaMetrica(
  metrica: MetricaSocial,
  atual: number,
  anterior: number | null,
): VariacaoDaMetrica | null {
  if (anterior === null) return null;
  const diferenca = atual - anterior;
  if (diferenca <= 0) return null;

  const percentual =
    anterior > 0 ? Math.round((diferenca / anterior) * 100) : null;

  if (ehEstoque(metrica) || percentual === null) {
    return {
      diferenca,
      percentual,
      frase: `+${numeroNaTela(diferenca)}`,
    };
  }
  return { diferenca, percentual, frase: `+${percentual}%` };
}

/** Uma linha do relatório: uma métrica, numa rede, com o mês anterior ao lado. */
export type LinhaDoRelatorio = {
  plataforma: PlataformaSocial;
  metrica: MetricaSocial;
  rotulo: string;
  valor: number;
  fonte: FonteDaMetrica;
  /** O mesmo par no mês anterior PUBLICADO, quando existe. */
  anterior: number | null;
  variacao: VariacaoDaMetrica | null;
};

/** A chave de um par (rede, métrica), que é o `unique` da tabela. */
export function chaveDoNumero(
  plataforma: PlataformaSocial,
  metrica: MetricaSocial,
): string {
  return `${plataforma}|${metrica}`;
}

export function montarRelatorio(
  numeros: NumeroDoRelatorio[],
  anteriores: NumeroDoRelatorio[] = [],
): { plataforma: PlataformaSocial; linhas: LinhaDoRelatorio[] }[] {
  const antes = new Map(
    anteriores.map((n) => [chaveDoNumero(n.plataforma, n.metrica), n.valor]),
  );
  const porRede = new Map<PlataformaSocial, Map<MetricaSocial, NumeroDoRelatorio>>();

  for (const n of numeros) {
    const rede = porRede.get(n.plataforma) ?? new Map();
    rede.set(n.metrica, n);
    porRede.set(n.plataforma, rede);
  }

  const blocos: { plataforma: PlataformaSocial; linhas: LinhaDoRelatorio[] }[] = [];
  for (const [plataforma, rede] of porRede) {
    const linhas: LinhaDoRelatorio[] = [];
    for (const m of METRICAS_DO_SOCIAL) {
      const n = rede.get(m.chave);
      if (!n) continue;
      const anterior = antes.get(chaveDoNumero(plataforma, m.chave)) ?? null;
      linhas.push({
        plataforma,
        metrica: m.chave,
        rotulo: m.rotulo,
        valor: n.valor,
        fonte: n.fonte,
        anterior,
        variacao: variacaoDaMetrica(m.chave, n.valor, anterior),
      });
    }
    if (linhas.length > 0) blocos.push({ plataforma, linhas });
  }
  return blocos;
}

export function publicado(relatorio: RelatorioDoSocial | null): boolean {
  return Boolean(relatorio?.publicado_em);
}

export type EstadoDoRelatorio = "sem_relatorio" | "rascunho" | "publicado";

export function estadoDoRelatorio(
  relatorio: RelatorioDoSocial | null,
): EstadoDoRelatorio {
  if (!relatorio) return "sem_relatorio";
  return relatorio.publicado_em ? "publicado" : "rascunho";
}

/** O par nomeado de cada estado. Nunca opacidade. */
export const TOM_DO_ESTADO_DO_RELATORIO: Record<EstadoDoRelatorio, string> = {
  sem_relatorio: "bg-muted text-neutral",
  rascunho: "bg-warning-soft text-warning",
  publicado: "bg-success-soft text-success",
};

export const ROTULO_DO_ESTADO_DO_RELATORIO: Record<EstadoDoRelatorio, string> = {
  sem_relatorio: "Sem relatório",
  rascunho: "Rascunho",
  publicado: "Publicado",
};

export function mesAnterior(mes: string): string {
  return deslocarMes(mes, -1);
}

export function mesesParaRelatar(agora: Date = new Date()): string[] {
  // O CORRENTE SAI DE `hojeNaAgencia()` e nunca de `toISOString()`: das 21h à
  // meia-noite do dia 30 o mês já virou em UTC, e o seletor abriria no mês que
  // vem — com todo campo em branco, no único dia em que alguém está fechando
  // os números do mês que acabou.
  const corrente = hojeNaAgencia(agora).slice(0, 7);
  return Array.from({ length: 12 }, (_, i) => deslocarMes(corrente, -i));
}
