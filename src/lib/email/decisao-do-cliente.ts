import "server-only";

import { criarClienteAdmin, servicoConfigurado } from "@/lib/supabase/admin";

import { titularDoConteudo } from "./conteudo";
import { emailsDaEquipe } from "./destinatarios";
import { avisarDepois, despacharEmail } from "./enviar";
import { clienteDecidiu } from "./mensagens";

export function avisarAgenciaDaDecisao(
  rodadaId: string,
  decisao: string,
  comentario: string | null,
  quemDecidiu: string,
): void {
  if (!servicoConfigurado()) return;

  avisarDepois("decisao", async () => {
    const admin = criarClienteAdmin();

    const { data: rodada } = await admin
      .from("approval_rounds")
      .select("content_type, content_id, solicitado_por")
      .eq("id", rodadaId)
      .maybeSingle();
    if (!rodada) return;

    const { data: pessoa } = await admin
      .from("profiles")
      .select("nome")
      .eq("id", quemDecidiu)
      .maybeSingle();

    const conteudo = await titularDoConteudo(rodada.content_type, rodada.content_id);
    if (!conteudo) return;

    // QUEM ENVIOU E QUEM FEZ. Costumam ser duas pessoas, e estão esperando
    // esta resposta por motivos diferentes: uma para seguir, outra para
    // refazer. Podem ser a mesma desde a 0060 — `emailsDaEquipe` deduplica,
    // senão ela receberia o aviso duas vezes.
    const destinos = await emailsDaEquipe(
      [rodada.solicitado_por, conteudo.responsavelId],
      quemDecidiu,
    );
    if (destinos.length === 0) return;

    despacharEmail(
      destinos,
      clienteDecidiu({
        cliente: pessoa?.nome ?? "O cliente",
        titulo: conteudo.titulo,
        decisao,
        comentario,
        rota: conteudo.rota,
      }),
    );
    // NUNCA DERRUBA A DECISÃO. Ela já está gravada, a resposta já saiu, e o
    // que falha aqui vira linha de log — o sino continua de pé porque é do
    // banco.
  });
}
