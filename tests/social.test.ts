// Regras do social (mês, fases, portões e envio ao cliente). Rodam sem banco:
//   npm test
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  bloqueioDaCaixinha,
  etapaDaVezDoPost,
  etapaQueRefazOPost,
  faltaParaEnviar,
  maoDoPost,
  podeEnviarAoCliente,
  portaoDoPost,
  type CaixinhaDoPost,
  type EstadoDoPost,
  type EtapaDoMes,
} from "../src/lib/dominio/posts";

function etapa(
  id: string,
  ordem: number,
  papel: EtapaDoMes["papel"],
  extra: Partial<EtapaDoMes> = {},
): EtapaDoMes {
  return {
    id, ordem, titulo: id, responsavelId: null, responsavel: null,
    status: "em_andamento", dataInicio: null, prazo: null,
    estimativaMinutos: null, papel, campo: null, portao: false,
    avisoGeracao: null, feitos: 0, total: 0, ...extra,
  };
}

// O fluxo de Lojas Próprias: Pauta > Conteúdo (junto) > Layout (cliente aprova) > Envio > Programar.
const FLUXO = [
  etapa("Pauta", 10, "producao", { campo: "pauta" }),
  etapa("Conteúdo", 20, "producao", { campo: "legenda", juntoDaAnterior: true }),
  etapa("Layout", 30, "producao", { portao: true }),
  etapa("Envio", 40, "entrega"),
  etapa("Programar", 50, "pos_entrega"),
];

const caixa = (etapaId: string, concluido = true): CaixinhaDoPost => ({
  postId: "p", etapaId, concluido, observacao: null,
});

const post = (extra: Partial<EstadoDoPost> = {}): EstadoDoPost => ({
  responsavelId: "u", enviadoEm: null, status: "em_producao", midia: "imagem",
  videoUrl: null, videoCaminho: null, arteUrl: "a.png", avalInterno: true, ...extra,
});

describe("portões do mês", () => {
  it("o primeiro portão é o Layout; depois dele, a entrega", () => {
    assert.equal(portaoDoPost(FLUXO, 0)?.id, "Layout");
    assert.equal(portaoDoPost(FLUXO, 1)?.id, "Envio");
    assert.equal(portaoDoPost(FLUXO, 2), null);
  });

  it("ajuste na entrega volta para a última fase de produção", () => {
    const envio = FLUXO.find((e) => e.id === "Envio")!;
    assert.equal(etapaQueRefazOPost(FLUXO, envio)?.id, "Layout");
  });
});

describe("a vez do post e as caixinhas", () => {
  it("a etapa da vez é a primeira sem caixinha marcada", () => {
    assert.equal(etapaDaVezDoPost(FLUXO, [caixa("Pauta")], "p")?.id, "Conteúdo");
  });

  it("Conteúdo anda junto com a Pauta: não espera ela fechar", () => {
    const conteudo = FLUXO.find((e) => e.id === "Conteúdo")!;
    assert.equal(bloqueioDaCaixinha(conteudo, FLUXO, [], "p", 0), null);
  });

  it("Layout espera Pauta e Conteúdo", () => {
    const layout = FLUXO.find((e) => e.id === "Layout")!;
    assert.match(bloqueioDaCaixinha(layout, FLUXO, [caixa("Pauta")], "p", 0) ?? "", /Conteúdo/);
  });

  it("depois do portão, a fase espera o cliente aprovar", () => {
    const programar = FLUXO.find((e) => e.id === "Programar")!;
    const todas = ["Pauta", "Conteúdo", "Layout", "Envio"].map((e) => caixa(e));
    assert.match(bloqueioDaCaixinha(programar, FLUXO, todas, "p", 0) ?? "", /cliente ainda não aprovou/);
    assert.equal(bloqueioDaCaixinha(programar, FLUXO, todas, "p", 2), null);
  });
});

describe("envio ao cliente", () => {
  const atendimento = { id: "a", ehGestor: false, ehAtendimento: true };

  it("sem aval interno não vai", () => {
    const v = podeEnviarAoCliente(post({ avalInterno: false }), atendimento);
    assert.equal(v.pode, false);
    assert.match(v.porque ?? "", /aval interno/);
  });

  it("post de imagem sem arte não vai; vídeo precisa do vídeo", () => {
    assert.deepEqual(faltaParaEnviar(post({ arteUrl: null })), ["a arte"]);
    assert.deepEqual(faltaParaEnviar(post({ midia: "video", arteUrl: null })), ["o vídeo"]);
    assert.deepEqual(faltaParaEnviar(post({ midia: "video", videoCaminho: "v.mp4" })), []);
  });

  it("quem não é gestão nem Atendimento não envia", () => {
    const v = podeEnviarAoCliente(post(), { id: "x", ehGestor: false });
    assert.equal(v.pode, false);
  });

  it("Atendimento envia o post pronto", () => {
    assert.equal(podeEnviarAoCliente(post(), atendimento).pode, true);
  });
});

describe("em que mão o post está", () => {
  it("segue briefing → produção → revisão → cliente → encerrado", () => {
    assert.equal(maoDoPost(post({ responsavelId: null, avalInterno: false })), "briefing");
    assert.equal(maoDoPost(post({ avalInterno: false })), "producao");
    assert.equal(maoDoPost(post()), "revisao");
    assert.equal(maoDoPost(post({ enviadoEm: "2027-01-01" })), "com_cliente");
    assert.equal(maoDoPost(post({ status: "aprovado" })), "encerrado");
  });
});
