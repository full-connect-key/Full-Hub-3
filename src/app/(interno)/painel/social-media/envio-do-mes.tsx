"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { CircleAlert, Send } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SeletorDeAprovadores } from "@/components/shared/seletor-de-aprovadores";
import { Textarea } from "@/components/ui/textarea";
import { chamarAcao } from "@/lib/acoes/cliente";
import { daSubtarefa } from "@/lib/aprovacoes/conteudo";
import type { PortaoDoMes } from "@/lib/dados/social-media";
import {
  quemPodeAprovar,
  type QuemPodeAprovar,
} from "@/app/(interno)/painel/_actions/aprovadores";
import { enviarMesAoCliente } from "./acoes";

export function EnvioDoMes({
  taskId,
  portao,
}: {
  taskId: string;
  portao: PortaoDoMes;
}) {
  const [recado, setRecado] = useState("");
  const [enviando, comecarTransicao] = useTransition();
  const [quem, setQuem] = useState<QuemPodeAprovar | null>(null);
  const [aprovadorIds, setAprovadorIds] = useState<string[]>([]);

  const etapaId = portao.etapa?.id;

  useEffect(() => {
    if (!etapaId) return;
    let valeAinda = true;
    void (async () => {
      const r = await chamarAcao(() => quemPodeAprovar(daSubtarefa(etapaId)));
      if (!valeAinda || !r.ok || !r.dados) return;
      setQuem(r.dados);
      // UM APROVADOR SÓ JÁ VEM ESCOLHIDO, que é a decisão do modal: pedir o
      // clique num seletor de uma opção é pedir uma decisão que não existe.
      setAprovadorIds(
        r.dados.aprovadores.length === 1 ? [r.dados.aprovadores[0].id] : [],
      );
    })();
    return () => {
      valeAinda = false;
    };
  }, [etapaId]);

  if (!portao.etapa) return null;

  const semNinguem = quem !== null && quem.aprovadores.length === 0;
  // O ENVIO LEVA AS PRONTAS (0229) — pedido do usuário: "precisa ser
  // individual". Antes uma peça sem aval segurava o mês inteiro; agora só
  // trava quando NENHUMA pode ir, e as demais saem num envio seguinte.
  const prontas = Math.max(0, portao.pecas - portao.falta.length);
  const impedido =
    prontas === 0 ||
    // CONTA SEM ACESSO TAMBÉM RECEBE (0207): por enquanto só sobe o
    // histórico, e o material fica no portal esperando quem entrar.
    (!semNinguem && aprovadorIds.length === 0);

  const rotulo =
    portao.etapa.papel === "entrega"
      ? "Enviar o mês ao cliente"
      : `Enviar a ${portao.etapa.titulo} ao cliente`;

  function enviar() {
    comecarTransicao(async () => {
      const r = await chamarAcao(() =>
        enviarMesAoCliente(taskId, portao.etapa!.id, recado, aprovadorIds),
      );
      if (r.ok) {
        setRecado("");
        toast.success(r.mensagem);
      } else {
        toast.error(r.error);
      }
    });
  }

  return (
    <section className="space-y-2" aria-labelledby="envio-do-mes">
      <h3
        id="envio-do-mes"
        className="text-text-secondary text-[11px] font-bold tracking-wider uppercase"
      >
        Envio ao cliente
      </h3>

      {semNinguem ? (
        <div className="bg-warning-soft space-y-1.5 rounded-lg px-3 py-2">
          <p className="text-warning flex items-start gap-2 text-xs font-semibold">
            <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />A{" "}
            {quem?.empresa} ainda não tem ninguém com acesso ao portal.
          </p>
          <p className="text-text-secondary text-xs">
            Dá para enviar mesmo assim: o material fica no portal, esperando
            quem tiver acesso.
          </p>
          <Link
            href="/painel/pessoas?aba=clientes"
            className="text-accent-strong block text-xs font-medium hover:underline"
          >
            Dar acesso em Gestão de Pessoas › Clientes
          </Link>
        </div>
      ) : (
        <div className="space-y-1">
          {/* É `<span>` E NÃO `<Label htmlFor>`: o alvo é um grupo de botões,
              e um `<label>` só nomeia campo de formulário. */}
          <span className="text-text-secondary block text-xs font-medium">
            Quem vai aprovar
          </span>
          <SeletorDeAprovadores
            id="aprovador-do-mes"
            pessoas={quem?.aprovadores ?? []}
            valor={aprovadorIds}
            aoMudar={setAprovadorIds}
            desabilitado={enviando || quem === null}
          />
          <p className="text-text-muted text-xs">
            {aprovadorIds.length > 1
              ? "São quem recebe o aviso. Qualquer pessoa da empresa continua podendo responder."
              : "É quem recebe o aviso. Qualquer pessoa da empresa continua podendo responder."}
          </p>
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor="recado-do-lote" className="text-xs">
          Um recado junto (opcional)
        </Label>
        <Textarea
          id="recado-do-lote"
          value={recado}
          onChange={(e) => setRecado(e.target.value)}
          disabled={enviando || impedido}
          rows={2}
          placeholder="Ex.: as duas de campanha vêm na semana que vem."
          className="text-sm"
        />
      </div>

      <Button
        onClick={enviar}
        disabled={enviando || impedido}
        className="w-full"
      >
        <Send aria-hidden />
        {rotulo}
        {prontas > 0 ? ` (${prontas})` : ""}
      </Button>

      {/* ZERO PEÇA DESLIGA O BOTÃO COM A RAZÃO ESCRITA, em vez de esconder:
          um botão que some ensina que não existe; um desligado que diz *"todas
          as peças já estão com o cliente"* ensina em que pé o mês está. É a
          decisão do "Enviar ao cliente" desligado do próprio módulo. */}
      {portao.pecas === 0 ? (
        <p className="text-text-muted text-xs">
          Todas as peças desta fase já estão com o cliente.
        </p>
      ) : !semNinguem &&
        aprovadorIds.length === 0 &&
        prontas > 0 ? (
        <p className="text-text-muted text-xs">Escolha quem vai aprovar.</p>
      ) : null}

      {portao.falta.length > 0 ? (
        // MINIMIZADO, E O CLIQUE EXPANDE (pedido do usuário): a lista de
        // peças pendentes ocupava a coluna inteira.
        <details className="bg-warning-soft rounded-lg px-3 py-2">
          <summary className="text-warning flex cursor-pointer list-none items-start gap-2 text-xs font-semibold">
            <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
            {portao.falta.length === 1
              ? prontas > 0
                ? "Uma peça ainda não pode ir; ela fica para um próximo envio:"
                : "Uma peça ainda não pode ir:"
              : prontas > 0
                ? `${portao.falta.length} peças ainda não podem ir; elas ficam para um próximo envio:`
                : `${portao.falta.length} peças ainda não podem ir:`}
            <span className="ml-auto font-normal underline">Ver</span>
          </summary>
          <ul className="mt-1.5 space-y-1">
            {portao.falta.map((f) => (
              <li key={f.postId} className="text-xs">
                <Link
                  href={`/painel/social-media?post=${f.postId}`}
                  className="text-accent-strong block font-medium hover:underline"
                >
                  {f.tema}
                </Link>
                <span className="text-text-secondary">{f.motivo}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
