"use client";

import { OpcaoDePessoa } from "@/components/shared/opcao-de-pessoa";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, Plus } from "lucide-react";

import { FaixaDeDisponibilidade } from "@/components/shared/faixa-de-disponibilidade";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { chamarAcao } from "@/lib/acoes/cliente";
import {
  EXPLICACAO_DA_MIDIA,
  FORMATOS_SUGERIDOS,
  MIDIAS,
  ROTULO_DA_MIDIA,
} from "@/lib/dominio/posts";
import { SeletorDeRedes } from "@/components/shared/seletor-de-redes";
import type {
  PlataformaSocial,
  PostMidia,
} from "@/lib/supabase/database.types";

import { buscarDisponibilidade } from "../gestao-tasks/acoes-de-itens";
import { abrirPost } from "./acoes";

const SEM_VALOR = "__sem__";

export function NovoPost({
  clientes,
  equipe,
  rotulo,
}: {
  /** O texto do botão. Dentro de um mês aberto, "Post extra". */
  rotulo?: string;
  clientes: { id: string; nome_empresa: string }[];
  equipe: { id: string; nome: string; avatar_url?: string | null }[];
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [salvando, iniciar] = useTransition();

  const [clienteId, setClienteId] = useState<string | null>(null);
  const [tema, setTema] = useState("");
  const [data, setData] = useState("");
  const [horario, setHorario] = useState("");
  const [plataformas, setPlataformas] = useState<PlataformaSocial[]>([
    "instagram",
  ]);
  const [formato, setFormato] = useState("Feed");
  const [midia, setMidia] = useState<PostMidia>("imagem");
  // AS ETAPAS DO POST EXTRA (pedido do usuário): ele corre fora do mês, então
  // cada etapa tem a sua pessoa e o seu dia. Viram uma demanda com as etapas.
  const [etapas, setEtapas] = useState<
    { titulo: string; responsavel_id: string | null; prazo: string }[]
  >(() =>
    ["Pauta", "Conteúdo", "Layout", "Envio", "Programar"].map((titulo) => ({
      titulo,
      responsavel_id: null,
      prazo: "",
    })),
  );
  const [pasta, setPasta] = useState("");
  // OS DIAS DA PESSOA (pedido do usuário): ver quão cheia está a pauta antes
  // de escolher o dia. Uma faixa aberta por vez.
  const [faixaAberta, setFaixaAberta] = useState<number | null>(null);
  const usaEtapas = etapas.some((e) => e.responsavel_id || e.prazo);

  const faltam = [
    clienteId ? null : "o cliente",
    tema.trim().length >= 2 ? null : "o tema",
    data ? null : "a data",
    plataformas.length > 0 ? null : "a rede",
    !usaEtapas || /^https?:\/\//.test(pasta.trim())
      ? null
      : "a pasta de entrega",
  ].filter((f): f is string => f !== null);

  function criar() {
    iniciar(async () => {
      const r = await chamarAcao(() =>
        abrirPost({
          client_id: clienteId,
          tema: tema.trim(),
          data_publicacao: data,
          horario: horario || null,
          plataformas,
          formato: formato || null,
          midia,
          etapas: usaEtapas
            ? etapas.map((e) => ({ ...e, prazo: e.prazo || null }))
            : [],
          pasta_entrega: usaEtapas ? pasta.trim() : null,
        }),
      );
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(r.mensagem);
      setAberto(false);
      setTema("");
      setData("");
      router.push(`/painel/social-media?post=${r.dados}`);
    });
  }

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden className="size-4" />
          {rotulo ?? "Novo post"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Abrir um post</DialogTitle>
          <DialogDescription>
            O briefing é seu; a arte e a legenda são de quem você liberar.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="np-cliente">Cliente</Label>
              <Select
                value={clienteId ?? SEM_VALOR}
                onValueChange={(v) => setClienteId(v)}
              >
                <SelectTrigger
                  aria-label="Cliente"
                  id="np-cliente"
                  className="w-full"
                >
                  <SelectValue placeholder="Escolha o cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clientes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome_empresa}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-tema">Tema</Label>
              <Input
                id="np-tema"
                value={tema}
                onChange={(e) => setTema(e.target.value)}
                placeholder="Promoção de outubro"
              />
            </div>
          </div>

          {/* RADIOGROUP DE CARTÕES e não `<select>`: a diferença entre as três
              é o que faz a pessoa escolher, e um select a esconde atrás do
              clique. É a mesma decisão do tipo de pedido no Full Days. */}
          <div className="space-y-1.5">
            <Label>Mídia</Label>
            <div
              role="radiogroup"
              aria-label="Mídia"
              className="grid gap-2 sm:grid-cols-3"
            >
              {MIDIAS.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={m === midia}
                  onClick={() => setMidia(m)}
                  className={
                    m === midia
                      ? "border-primary bg-blue-soft rounded-xl border-2 p-2.5 text-left"
                      : "border-border hover:border-primary/40 rounded-xl border-2 p-2.5 text-left"
                  }
                >
                  <span className="text-text-primary block text-sm font-medium">
                    {ROTULO_DA_MIDIA[m]}
                  </span>
                  <span className="text-text-secondary mt-0.5 block text-xs">
                    {EXPLICACAO_DA_MIDIA[m]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="text-sm leading-none font-medium">Redes</span>
              <SeletorDeRedes
                valor={plataformas}
                aoMudar={setPlataformas}
                rotulo="Redes deste post"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-formato">Formato</Label>
              <Input
                id="np-formato"
                list="np-formatos"
                value={formato}
                onChange={(e) => setFormato(e.target.value)}
                placeholder="Feed, Stories, Reels…"
              />
              <datalist id="np-formatos">
                {/* A SUGESTAO E A UNIAO das redes marcadas: um post que sai
                    no Instagram e no Facebook aceita formato dos dois. */}
                {[
                  ...new Set(
                    plataformas.flatMap((p) => FORMATOS_SUGERIDOS[p] ?? []),
                  ),
                ].map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="np-data">Publica em</Label>
              <Input
                id="np-data"
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-hora">Horário</Label>
              <Input
                id="np-hora"
                type="time"
                value={horario}
                onChange={(e) => setHorario(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-sm leading-none font-medium">
              Etapas deste post (fora do mês)
            </span>
            <p className="text-text-secondary text-xs">
              Quem faz cada etapa e quando. Preenchidas, viram uma task com
              estas etapas na pauta de cada pessoa.
            </p>
            {etapas.map((etapa, i) => (
              <div key={i} className="space-y-2">
                <div className="grid grid-cols-[1fr_1fr_auto_auto] gap-2">
                  <Input
                    aria-label={`Nome da etapa ${i + 1}`}
                    value={etapa.titulo}
                    onChange={(e) =>
                      setEtapas((l) =>
                        l.map((x, j) =>
                          j === i ? { ...x, titulo: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  {etapa.titulo.trim().toLowerCase() === "envio" ? (
                    <p className="text-text-secondary self-center text-xs">
                      Atendimento da conta
                    </p>
                  ) : (
                    <Select
                      value={etapa.responsavel_id ?? SEM_VALOR}
                      onValueChange={(v) =>
                        setEtapas((l) =>
                          l.map((x, j) =>
                            j === i
                              ? {
                                  ...x,
                                  responsavel_id: v === SEM_VALOR ? null : v,
                                }
                              : x,
                          ),
                        )
                      }
                    >
                      <SelectTrigger
                        aria-label={`Quem faz ${etapa.titulo}`}
                        className="w-full"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SEM_VALOR}>Sem pessoa</SelectItem>
                        {equipe.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            <OpcaoDePessoa pessoa={p} />
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Input
                    type="date"
                    aria-label={`Dia de ${etapa.titulo}`}
                    value={etapa.prazo}
                    onChange={(e) =>
                      setEtapas((l) =>
                        l.map((x, j) =>
                          j === i ? { ...x, prazo: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Ver a pauta de quem faz ${etapa.titulo}`}
                    aria-expanded={faixaAberta === i}
                    disabled={!etapa.responsavel_id}
                    onClick={() => setFaixaAberta((a) => (a === i ? null : i))}
                  >
                    <CalendarDays aria-hidden className="size-4" />
                  </Button>
                </div>
                {faixaAberta === i && etapa.responsavel_id ? (
                  <FaixaDeDisponibilidade
                    userId={etapa.responsavel_id}
                    nome={
                      equipe.find((p) => p.id === etapa.responsavel_id)?.nome ??
                      ""
                    }
                    inicio={etapa.prazo || null}
                    fim={etapa.prazo || null}
                    aoEscolher={(de) => {
                      setEtapas((l) =>
                        l.map((x, j) => (j === i ? { ...x, prazo: de } : x)),
                      );
                      setFaixaAberta(null);
                    }}
                    buscar={buscarDisponibilidade}
                    rotuloDoClique="Clique no dia desta etapa."
                  />
                ) : null}
              </div>
            ))}
            {usaEtapas ? (
              <div className="space-y-1.5">
                <Label htmlFor="np-pasta">Pasta de entrega</Label>
                <Input
                  id="np-pasta"
                  value={pasta}
                  onChange={(e) => setPasta(e.target.value)}
                  placeholder="https://drive.google.com/…"
                />
              </div>
            ) : null}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          {faltam.length > 0 ? (
            <p className="text-text-secondary self-center text-sm">
              Falta {faltam.join(", ")}.
            </p>
          ) : (
            <span />
          )}
          <Button onClick={criar} disabled={salvando || faltam.length > 0}>
            {salvando ? (
              <Loader2 aria-hidden className="size-4 animate-spin" />
            ) : null}
            Abrir post
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
