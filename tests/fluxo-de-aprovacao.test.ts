// Regras do fluxo de aprovação (etapa de demanda). Rodam sem banco:
//   npm test
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  podeMoverTaskPara,
  situacaoDasRodadas,
  type RodadaResumida,
} from "../src/lib/tasks/state-machine";

const r = (
  numero_rodada: number,
  escopo: RodadaResumida["escopo"],
  status: RodadaResumida["status"],
): RodadaResumida => ({ numero_rodada, escopo, status });

describe("situacaoDasRodadas", () => {
  it("sem rodada nenhuma, nada aconteceu", () => {
    const s = situacaoDasRodadas([], "cliente");
    assert.equal(s.rodadaAtual, 0);
    assert.equal(s.avalInterno, false);
    assert.equal(s.avalFinal, false);
    assert.equal(s.enviadaAoCliente, false);
  });

  it("aval interno pendente não conta como aval", () => {
    const s = situacaoDasRodadas([r(1, "interna", "pendente")], "cliente");
    assert.equal(s.rodadaPendente, true);
    assert.equal(s.avalInterno, false);
  });

  it("aprovação só interna fecha o tipo interno, não o do cliente", () => {
    const rodadas = [r(1, "interna", "aprovada")];
    assert.equal(situacaoDasRodadas(rodadas, "interna").avalFinal, true);
    assert.equal(situacaoDasRodadas(rodadas, "cliente").avalFinal, false);
  });

  it("o tipo cliente só fecha com o cliente aprovando", () => {
    const s = situacaoDasRodadas(
      [r(1, "interna", "aprovada"), r(1, "cliente", "aprovada")],
      "cliente",
    );
    assert.equal(s.avalFinal, true);
    assert.equal(s.enviadaAoCliente, true);
  });

  it("vale a rodada mais nova: ajuste na v1 e aval pendente na v2", () => {
    const s = situacaoDasRodadas(
      [
        r(1, "interna", "aprovada"),
        r(1, "cliente", "ajustes_solicitados"),
        r(2, "interna", "pendente"),
      ],
      "cliente",
    );
    assert.equal(s.rodadaAtual, 2);
    assert.equal(s.avalInterno, false);
    assert.equal(s.enviadaAoCliente, false);
    assert.equal(s.rodadaPendente, true);
  });
});

describe("podeMoverTaskPara", () => {
  it("só gestão ou Atendimento mudam o status da task", () => {
    const v = podeMoverTaskPara(
      { status: "em_andamento", souGestorOuAtendimento: false },
      "concluida",
    );
    assert.equal(v.ok, false);
  });

  it("não move para o status em que já está", () => {
    const v = podeMoverTaskPara(
      { status: "concluida", souGestorOuAtendimento: true },
      "concluida",
    );
    assert.equal(v.ok, false);
  });

  it("gestão conclui a task", () => {
    const v = podeMoverTaskPara(
      { status: "em_andamento", souGestorOuAtendimento: true },
      "concluida",
    );
    assert.equal(v.ok, true);
  });
});
