"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { exigirEquipeNaAcao } from "@/lib/acoes/guardas";
import {
  executarAcao,
  falha,
  sucesso,
  type Resultado,
} from "@/lib/acoes/resultado";
import { recusaDeValidacao } from "@/lib/acoes/validacao";
import {
  METRICAS_DO_SOCIAL,
  type MetricaSocial,
} from "@/lib/dominio/relatorio-do-social";
import { PLATAFORMAS } from "@/lib/dominio/posts";
import { criarClienteServidor } from "@/lib/supabase/server";

const ROTA = "/painel/social-media";

const CHAVES_DE_METRICA: readonly string[] = METRICAS_DO_SOCIAL.map(
  (m) => m.chave,
);

const metricaConhecida = z.custom<MetricaSocial>(
  (v) => typeof v === "string" && CHAVES_DE_METRICA.includes(v),
  "Esta métrica não existe no relatório.",
);

const competencia = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "A competência é um mês.");

const valorDaMetrica = z.coerce
  .number()
  .int("O número é inteiro.")
  .min(0, "Um número negativo não é um alcance.")
  .max(2000000000, "Confira o número: ele parece um zero a mais.");

const esquemaDoRelatorio = z.object({
  client_id: z.string().uuid(),
  competencia,
  comentario: z
    .string()
    .trim()
    .max(
      2000,
      "O comentário é a leitura do mês, não o relatório inteiro — guarde-o em algumas frases.",
    )
    .optional()
    .transform((v) => (v?.trim() ? v.trim() : null)),
  numeros: z
    .array(
      z.object({
        plataforma: z.enum(PLATAFORMAS),
        metrica: metricaConhecida,
        valor: valorDaMetrica,
      }),
    )
    .max(
      200,
      "São mais números do que o relatório de um mês tem — confira a chamada.",
    ),
});

export async function salvarRelatorioDoSocial(
  dados: unknown,
): Promise<Resultado> {
  return executarAcao("salvarRelatorioDoSocial", async () => {
    await exigirEquipeNaAcao();

    const validacao = esquemaDoRelatorio.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao(
          "salvarRelatorioDoSocial",
          validacao.error,
          dados,
          "Confira os números.",
          ROTULOS,
        ),
      );

    const { client_id, competencia: mes, comentario, numeros } = validacao.data;
    const supabase = await criarClienteServidor();

    // O `upsert` É A TRAVA, e não um `select` antes: o índice único
    // `(client_id, competencia)` é o que impede dois relatórios do mesmo mês, e
    // duas abas abertas passariam pelas duas consultas antes de qualquer uma
    // gravar — a idempotência da recorrência (0040).
    const { data: relatorio, error: erroDoRelatorio } = await supabase
      .from("social_reports")
      .upsert(
        { client_id, competencia: mes, comentario },
        { onConflict: "client_id,competencia" },
      )
      .select("id")
      .limit(1);

    if (erroDoRelatorio)
      return falha(`Não foi possível salvar: ${erroDoRelatorio.message}`);

    const reportId = relatorio?.[0]?.id;
    if (!reportId) {
      return falha("Quem edita o relatório do social é a equipe da agência.");
    }

    if (numeros.length > 0) {
      const { error } = await supabase.from("social_report_metrics").upsert(
        numeros.map((n) => ({
          report_id: reportId,
          plataforma: n.plataforma,
          metrica: n.metrica,
          valor: n.valor,
          // A FONTE É `manual` porque quem gravou foi uma pessoa. A coluna
          // existe desde o primeiro dia para a integração com as redes não
          // precisar de migration — e para a tela poder dizer de onde veio
          // cada número no dia em que as duas conviverem.
          fonte: "manual" as const,
          updated_at: new Date().toISOString(),
        })),
        { onConflict: "report_id,plataforma,metrica" },
      );
      if (error) return falha(`Não foi possível salvar: ${error.message}`);
    }

    // A LIMPEZA É POR CHAVE COMPOSTA, e o `not.in` do PostgREST não sabe
    // comparar duas colunas de uma vez — então ela é feita em TypeScript sobre
    // o que o banco tem, que é uma lista de dezenas de linhas e não de
    // milhares.
    const { data: existentes, error: erroDaLeitura } = await supabase
      .from("social_report_metrics")
      .select("id, plataforma, metrica")
      .eq("report_id", reportId);

    if (erroDaLeitura)
      return falha(`Não foi possível salvar: ${erroDaLeitura.message}`);

    const enviados = new Set(numeros.map((n) => `${n.plataforma}|${n.metrica}`));
    const sobrando = (existentes ?? [])
      .filter((e) => !enviados.has(`${e.plataforma}|${e.metrica}`))
      .map((e) => e.id);

    if (sobrando.length > 0) {
      const { error } = await supabase
        .from("social_report_metrics")
        .delete()
        .in("id", sobrando);
      if (error)
        return falha(
          `Os números foram salvos, mas ${sobrando.length} que você apagou continuaram lá: ${error.message}`,
        );
    }

    revalidatePath(ROTA);
    return sucesso("Relatório salvo.");
  });
}

const esquemaDaPublicacao = z.object({
  client_id: z.string().uuid(),
  competencia,
  publicar: z.boolean(),
});

export async function publicarRelatorioDoSocial(
  dados: unknown,
): Promise<Resultado> {
  return executarAcao("publicarRelatorioDoSocial", async () => {
    await exigirEquipeNaAcao();

    const validacao = esquemaDaPublicacao.safeParse(dados);
    if (!validacao.success)
      return falha(
        recusaDeValidacao(
          "publicarRelatorioDoSocial",
          validacao.error,
          dados,
          "Confira o mês.",
          ROTULOS,
        ),
      );

    const { client_id, competencia: mes, publicar } = validacao.data;
    const supabase = await criarClienteServidor();

    const { data, error } = await supabase
      .from("social_reports")
      .update({
        // O INSTANTE VEM DAQUI E O GATILHO O SOBRESCREVE com `now()` do
        // servidor; o que esta linha decide é só se ele existe ou não.
        publicado_em: publicar ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("client_id", client_id)
      .eq("competencia", mes)
      .select("id");

    if (error) return falha(`Não foi possível salvar: ${error.message}`);
    if (!data || data.length === 0) {
      // SEM LINHA SÃO DUAS COISAS, e a frase diz as duas: o relatório daquele
      // mês não existe (ninguém digitou nada ainda), ou a RLS recusou. A
      // primeira é o caso comum, e é a que a pessoa tem como resolver.
      return falha(
        "Este mês ainda não tem relatório. Preencha os números e salve antes de publicar.",
      );
    }

    revalidatePath(ROTA);
    return sucesso(
      publicar
        ? "Relatório publicado. O cliente já o vê no portal."
        : "Relatório tirado do ar. Os números ficaram salvos.",
    );
  });
}

/** O rótulo de cada campo, para a recusa de validação falar português. */
const ROTULOS: Record<string, string> = {
  client_id: "conta",
  competencia: "mês",
  comentario: "leitura do mês",
  numeros: "números",
  plataforma: "rede",
  metrica: "métrica",
  valor: "número",
  publicar: "situação",
};
