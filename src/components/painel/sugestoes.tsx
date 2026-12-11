"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Check, Lightbulb } from "lucide-react";
import { toast } from "sonner";

import {
  enviarSugestao,
  marcarSugestaoComoVista,
  responderSugestao,
} from "@/app/(interno)/painel/_actions/sugestoes";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { chamarAcao } from "@/lib/acoes/cliente";
import type { SugestaoNaTela } from "@/lib/dados/sugestoes";

export function Sugestoes({
  paraLer,
  souGestor,
}: {
  paraLer: SugestaoNaTela[] | null;
  souGestor: boolean;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [executando, iniciar] = useTransition();
  const [respondendo, setRespondendo] = useState<string | null>(null);
  const [resposta, setResposta] = useState("");

  // O número é o que espera a gestão; quem só sugere não tem o que marcar.
  const novas = souGestor ? (paraLer?.filter((s) => !s.vista).length ?? 0) : 0;

  function responder(id: string) {
    iniciar(async () => {
      const r = await chamarAcao(() => responderSugestao(id, resposta));
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(r.mensagem);
      setRespondendo(null);
      setResposta("");
      router.refresh();
    });
  }

  function enviar() {
    iniciar(async () => {
      const r = await chamarAcao(() => enviarSugestao(texto));
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(r.mensagem);
      setTexto("");
      router.refresh();
    });
  }

  function marcar(id: string) {
    iniciar(async () => {
      const r = await chamarAcao(() => marcarSugestaoComoVista(id));
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="disco-da-topbar relative rounded-full"
          aria-label={novas > 0 ? `Sugestões: ${novas} por ver` : "Sugestões"}
        >
          <Lightbulb aria-hidden />
          {novas > 0 ? (
            <span className="bg-action text-action-foreground absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-medium tabular-nums">
              {novas > 99 ? "99+" : novas}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" aria-label="Sugestões" className="w-80 p-0 sm:w-96">
        <div className="space-y-2 border-b p-3">
          <p className="text-sm font-medium">Sugestões para o Full Hub</p>
          <Textarea
            aria-label="Sua sugestão"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={3}
            maxLength={4000}
            placeholder="O que poderia mudar ou o que está faltando?"
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-text-muted text-xs">Quem lê são os sócios e os desenvolvedores.</p>
            <Button size="sm" disabled={executando || texto.trim().length < 3} onClick={enviar}>
              Enviar
            </Button>
          </div>
        </div>

        {paraLer ? (
          paraLer.length === 0 ? (
            <p className="text-muted-foreground px-3 py-6 text-center text-sm">
              {souGestor
                ? "Nenhuma sugestão ainda."
                : "As suas sugestões e as respostas do Full Hub aparecem aqui."}
            </p>
          ) : (
            <ul className="max-h-80 divide-y overflow-y-auto">
              {paraLer.map((s) => (
                <li key={s.id} className="space-y-1 px-3 py-2.5">
                  <p className="text-text-primary text-sm break-words whitespace-pre-wrap">
                    {s.texto}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-text-muted text-xs">
                      {s.minha ? "Você" : s.autor} ·{" "}
                      {format(parseISO(s.criadaEm), "dd/MM/yy", { locale: ptBR })}
                    </p>
                    {!souGestor ? null : s.vista ? (
                      <span className="text-text-muted inline-flex items-center gap-1 text-xs">
                        <Check aria-hidden className="size-3" />
                        Vista
                      </span>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-6 text-xs"
                        disabled={executando}
                        onClick={() => marcar(s.id)}
                      >
                        Marcar como vista
                      </Button>
                    )}
                  </div>

                  {s.resposta ? (
                    <div className="bg-action-soft space-y-0.5 rounded-lg px-2.5 py-2">
                      <p className="text-action-text text-xs font-semibold">
                        Full Hub
                        {s.respondidaEm
                          ? ` · ${format(parseISO(s.respondidaEm), "dd/MM/yy", { locale: ptBR })}`
                          : ""}
                      </p>
                      <p className="text-text-primary text-sm break-words whitespace-pre-wrap">
                        {s.resposta}
                      </p>
                    </div>
                  ) : null}

                  {souGestor && respondendo === s.id ? (
                    <div className="space-y-1.5">
                      <Textarea
                        aria-label="Resposta do Full Hub"
                        value={resposta}
                        onChange={(e) => setResposta(e.target.value)}
                        rows={3}
                        maxLength={4000}
                        placeholder="A resposta aparece assinada como Full Hub."
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => setRespondendo(null)}
                        >
                          Cancelar
                        </Button>
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          disabled={executando || resposta.trim().length === 0}
                          onClick={() => responder(s.id)}
                        >
                          Responder como Full Hub
                        </Button>
                      </div>
                    </div>
                  ) : souGestor ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-1.5 text-xs"
                      onClick={() => {
                        setRespondendo(s.id);
                        setResposta(s.resposta ?? "");
                      }}
                    >
                      {s.resposta ? "Editar resposta" : "Responder"}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
