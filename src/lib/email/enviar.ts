import "server-only";

import { after } from "next/server";

import {
  assuntoDoEnvio,
  chaveDoResend,
  destinoDoEnvio,
  emailConfigurado,
  remetente,
} from "./config";
import type { Mensagem } from "./mensagens";

const ENDPOINT = "https://api.resend.com/emails";

/** Quanto tempo se espera pelo Resend antes de desistir e registrar. */
const TEMPO_LIMITE_MS = 8000;

export type ResultadoDoEnvio = {
  ok: boolean;
  /** O endereço que o Resend recebeu — o de verdade, ou o desvio. */
  para: string;
  /** Foi desviado por não haver `EMAIL_AO_VIVO`? */
  desviado: boolean;
  erro?: string;
};

export async function enviarEmail(
  paraQuem: string,
  mensagem: Mensagem,
): Promise<ResultadoDoEnvio> {
  // A TRAVA VEM ANTES DE TUDO, inclusive de perguntar se há chave. Assim o
  // valor de `para` que sai daqui é o desviado mesmo quando o envio nem
  // acontece — e a checagem consegue medir a decisão sem uma chave de API.
  const destino = destinoDoEnvio(paraQuem);

  if (destino.para.length === 0) {
    return { ok: false, para: destino.para, desviado: destino.desviado, erro: "sem destinatário" };
  }

  if (!emailConfigurado()) {
    return {
      ok: false,
      para: destino.para,
      desviado: destino.desviado,
      erro: "RESEND_API_KEY não configurada",
    };
  }

  const corpo = {
    from: remetente(),
    to: [destino.para],
    subject: assuntoDoEnvio(mensagem.assunto, destino),
    html: mensagem.html,
    text: mensagem.texto,
  };

  try {
    const resposta = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${chaveDoResend()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });

    if (!resposta.ok) {
      const detalhe = await resposta.text().catch(() => "");
      return {
        ok: false,
        para: destino.para,
        desviado: destino.desviado,
        erro: `HTTP ${resposta.status} ${detalhe.slice(0, 300)}`,
      };
    }

    return { ok: true, para: destino.para, desviado: destino.desviado };
  } catch (erro) {
    return {
      ok: false,
      para: destino.para,
      desviado: destino.desviado,
      erro: erro instanceof Error ? erro.message : String(erro),
    };
  }
}

export function despacharEmail(paraQuem: string | string[], mensagem: Mensagem): void {
  const lista = (Array.isArray(paraQuem) ? paraQuem : [paraQuem])
    .map((e) => e.trim())
    .filter(Boolean);

  if (lista.length === 0) return;

  after(async () => {
    for (const endereco of lista) {
      const r = await enviarEmail(endereco, mensagem);
      if (!r.ok) {
        // O LOG É A ÚNICA COISA QUE SOBRA quando o envio falha: a pessoa que
        // clicou já viu "enviado", e o destinatário não tem como saber que
        // faltou um e-mail que ele nunca recebeu.
        console.error(`[email] falhou para ${r.para}: ${r.erro}`);
      }
    }
  });
}

export function avisarDepois(rotulo: string, trabalho: () => Promise<void>): void {
  after(async () => {
    try {
      await trabalho();
    } catch (erro) {
      console.error(`[email:${rotulo}] não deu para avisar:`, erro);
    }
  });
}
