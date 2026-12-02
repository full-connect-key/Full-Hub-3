"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { JSONContent } from "@tiptap/core";
import {
  CircleHelp,
  Megaphone,
  Paperclip,
  Printer,
  Share2,
  Video,
  X,
} from "lucide-react";

import { abrirSolicitacao } from "@/app/(cliente)/portal/_actions/solicitacoes";
import { EditorDaComposicao } from "@/components/shared/editor-da-composicao";
import { EditorRico } from "@/components/shared/editor-rico-tardio";
import type { LinhaDaComposicao } from "@/lib/dominio/campanhas";
import { SecaoDoFormulario } from "@/components/shared/secao-do-formulario";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { chamarEMostrar } from "@/lib/acoes/cliente";
import type { CampanhaParaEscolher } from "@/lib/dados/campanhas";
import { camposDoRoteiro, respostasQueFaltam } from "@/lib/dominio/solicitacoes";
import type { RequestType } from "@/lib/supabase/database.types";

import { subirAnexoDoPedido } from "./subir-anexo";

/** O teto é do banco; a tela conta para não oferecer um caminho sem saída. */
const TETO_DE_ARQUIVOS = 10;

const ICONES = { Share2, Megaphone, Printer, Video, CircleHelp } as const;

export function FormularioDePedido({
  empresas,
  tipos,
  campanhas,
  campanhaInicial,
  aoConcluir,
}: {
  empresas: { id: string; nome_empresa: string }[];
  tipos: RequestType[];
  campanhas: CampanhaParaEscolher[];
  /** A campanha que já vem escolhida, quando o pedido nasce de dentro de uma. */
  campanhaInicial?: string;
  aoConcluir?: (id: string) => void;
}) {
  const router = useRouter();
  const [executando, comecar] = useTransition();

  const tipoDeCampanha = tipos.find((t) => t.frente === "campanha")?.id ?? "";

  const [clienteId, setClienteId] = useState(empresas[0]?.id ?? "");
  const [tipoId, setTipoId] = useState<string>(
    campanhaInicial ? tipoDeCampanha : "",
  );
  const [campanhaId, setCampanhaId] = useState<string>(campanhaInicial ?? "");
  const [titulo, setTitulo] = useState("");
  const briefing = useRef<{ json: JSONContent | null; texto: string }>({
    json: null,
    texto: "",
  });
  const [quando, setQuando] = useState("");
  const [campanhaInicio, setCampanhaInicio] = useState("");
  const [campanhaFim, setCampanhaFim] = useState("");
  const [composicao, setComposicao] = useState<LinhaDaComposicao[]>([]);
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [arquivos, setArquivos] = useState<File[]>([]);
  const campo = useRef<HTMLInputElement>(null);
  const [tentou, setTentou] = useState(false);

  const tipo = tipos.find((t) => t.id === tipoId) ?? null;
  const campos = camposDoRoteiro(tipo?.campos_json);

  const frente = tipo?.frente ?? null;

  const ehCampanha = frente === "campanha";

  const daEmpresa = campanhas.filter((c) => c.clientId === clienteId);
  const campanhaEscolhida = daEmpresa.some((c) => c.id === campanhaId)
    ? campanhaId
    : "";

  const campanhaValida = ehCampanha ? campanhaEscolhida : "";

  const faltando = [
    ...(titulo.trim().length < 3 ? ["o nome do pedido"] : []),
    ...respostasQueFaltam(campos, respostas),
  ];

  function responder(chave: string, valor: string) {
    setRespostas((atual) => ({ ...atual, [chave]: valor }));
  }

  function enviar() {
    if (faltando.length > 0) {
      setTentou(true);
      return;
    }
    const texto = briefing.current.texto.trim();
    comecar(async () => {
      const r = await chamarEMostrar(() =>
        abrirSolicitacao({
          client_id: clienteId,
          request_type_id: tipoId || null,
          campaign_id: campanhaValida || null,
          // A FRENTE VIAJA COMO NULO no tipo que não tem lado, e ela não é
          // mais uma escolha desta tela: ela é o `frente` do tipo escolhido.
          frente,
          // A VERTENTE SAIU DA TELA e o campo continua no esquema: quem
          // classifica o trabalho é o Atendimento, na demanda (0118).
          vertente_id: null,
          titulo,
          // AS DUAS COLUNAS ANDAM JUNTAS, e o TEXTO decide se há briefing: um
          // documento vazio do TipTap ainda é um parágrafo, e guardá-lo é
          // guardar o formato do nada.
          descricao: texto || null,
          briefing_rico: texto ? briefing.current.json : null,
          respostas,
          data_desejada: quando,
          campanha_inicio: ehCampanha ? campanhaInicio : null,
          campanha_fim: ehCampanha ? campanhaFim : null,
          composicao: ehCampanha ? composicao : null,
        }),
      );
      if (!r.ok || !r.dados) return;

      for (const arquivo of arquivos) {
        const anexo = await subirAnexoDoPedido({
          clientId: clienteId,
          pedidoId: r.dados,
          arquivo,
        });
        if (!anexo.ok) {
          toast.error(
            `O pedido foi enviado, mas "${arquivo.name}" não subiu: ${
              anexo.erro ?? "tente anexar de novo na tela do pedido."
            }`,
          );
        }
      }

      // QUEM DECIDE O DESFECHO É QUEM ABRIU O FORMULÁRIO. No painel lateral
      // ele fecha e a lista atrás ganha a linha nova no topo; sem `aoConcluir`
      // — se um dia ele voltar a morar numa rota — o caminho é a tela do
      // pedido, que é onde se anexa mais arquivo e se conversa.
      if (aoConcluir) {
        aoConcluir(r.dados);
        return;
      }
      router.push(`/portal/solicitacoes/${r.dados}`);
    });
  }

  return (
    <div className="space-y-8">
      <SecaoDoFormulario numero={1} titulo="O que você precisa">
        <div className="space-y-1.5">
          <Label htmlFor="pedido-titulo">Em uma linha, o que é *</Label>
          <Input
            id="pedido-titulo"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Arte para o Dia das Mães"
          />
        </div>

        {empresas.length > 1 ? (
          <div className="space-y-1.5">
            <Label htmlFor="pedido-empresa">Para qual empresa</Label>
            <Select value={clienteId} onValueChange={setClienteId}>
              <SelectTrigger
                aria-label="Empresa"
                id="pedido-empresa"
                className="w-full"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {empresas.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.nome_empresa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="pedido-briefing">Briefing</Label>
          {/* O `id` fica no invólucro e o `<Label>` aponta para ele: o campo
              de verdade é o `contenteditable` do TipTap, que não é um
              elemento de formulário — um `htmlFor` para ele não nomeia nada.
              Quem nomeia é o `aria-label` que o editor desenha dentro. */}
          <div id="pedido-briefing">
            <EditorRico
              onChange={({ json, texto }) => {
                briefing.current = { json, texto };
              }}
              placeholder="O que é, para que serve, onde vai ser usado, o que não pode faltar. Dá para usar tabela, destaque e caixa."
            />
          </div>
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario numero={2} titulo="Que tipo de trabalho é">
        {/* `role="radiogroup"` no invólucro porque os cartões são
            `role="radio"`: um radio sem o grupo por perto é um papel sem pai,
            e o leitor de tela anuncia "opção 1 de 1" em cada um deles. */}
        <div
          role="radiogroup"
          aria-label="Tipo de pedido"
          className="grid grid-cols-2 gap-2"
        >
          {tipos.map((t) => {
            const Icone = ICONES[t.icone as keyof typeof ICONES] ?? CircleHelp;
            const escolhido = t.id === tipoId;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={escolhido}
                // CLICAR NO CARTÃO ESCOLHIDO O DESFAZ, e é o que faz o tipo
                // ser de verdade opcional: sem isso, quem clica por engano não
                // tem como voltar ao estado sem tipo — e volta a ser cobrado
                // pelas perguntas de um trabalho que não é o dele.
                onClick={() => {
                  const proximo = escolhido ? "" : t.id;
                  setTipoId(proximo);
                  // SAIR DA FRENTE CAMPANHA APAGA A CAMPANHA, senão o envio
                  // carregaria uma campanha num pedido que diz outra coisa —
                  // a contradição que o ramo 3 do gatilho recusa, e que
                  // alcança também a frente em branco.
                  const frenteNova =
                    tipos.find((x) => x.id === proximo)?.frente ?? null;
                  if (frenteNova !== "campanha") setCampanhaId("");
                }}
                className={
                  escolhido
                    ? "border-accent-strong bg-accent rounded-lg border p-3 text-left"
                    : "hover:bg-accent rounded-lg border p-3 text-left transition-colors"
                }
              >
                <Icone aria-hidden className="text-accent-strong mb-1 size-5" />
                <p className="text-sm font-medium">{t.nome}</p>
              </button>
            );
          })}
        </div>

        {ehCampanha && daEmpresa.length === 0 ? (
          <p className="text-text-muted text-sm">
            Esta empresa não tem campanha aberta no momento — a gente organiza
            isso por aqui depois de ler o seu pedido.
          </p>
        ) : null}

        {ehCampanha && daEmpresa.length > 0 ? (
          <div className="space-y-1.5">
            <Label htmlFor="pedido-campanha">De que campanha é</Label>
            <Select
              value={campanhaEscolhida || "nenhuma"}
              onValueChange={(v) => setCampanhaId(v === "nenhuma" ? "" : v)}
            >
              <SelectTrigger
                aria-label="Campanha"
                id="pedido-campanha"
                className="w-full"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nenhuma">
                  Nenhuma, é uma campanha nova
                </SelectItem>
                {daEmpresa.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {campos.length > 0 ? (
          <section className="bg-card space-y-4 rounded-lg border p-4">
            <h3 className="text-sm font-semibold">Sobre este material</h3>

            {campos.map((c) => {
              const id = `roteiro-${c.chave}`;
              const valor = respostas[c.chave] ?? "";

              return (
                <div key={c.chave} className="space-y-1.5">
                  <Label htmlFor={id}>
                    {c.rotulo}
                    {c.obrigatorio ? " *" : ""}
                  </Label>

                  {c.tipo === "escolha" && c.opcoes?.length ? (
                    <Select
                      value={valor}
                      onValueChange={(v) => responder(c.chave, v)}
                    >
                      <SelectTrigger
                        aria-label={c.rotulo}
                        id={id}
                        className="w-full"
                      >
                        <SelectValue placeholder="Escolha" />
                      </SelectTrigger>
                      <SelectContent>
                        {c.opcoes.map((o) => (
                          <SelectItem key={o} value={o}>
                            {o}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : c.tipo === "texto_longo" ? (
                    <Textarea
                      id={id}
                      rows={3}
                      value={valor}
                      onChange={(e) => responder(c.chave, e.target.value)}
                    />
                  ) : (
                    <Input
                      id={id}
                      type={c.tipo === "data" ? "date" : "text"}
                      value={valor}
                      onChange={(e) => responder(c.chave, e.target.value)}
                    />
                  )}

                  {c.ajuda ? (
                    <p className="text-muted-foreground text-xs">{c.ajuda}</p>
                  ) : null}
                </div>
              );
            })}
          </section>
        ) : null}
      </SecaoDoFormulario>

      <SecaoDoFormulario numero={3} titulo="Referências">
        <div className="space-y-2">
          <Label htmlFor="pedido-arquivos">Imagens e arquivos</Label>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={arquivos.length >= TETO_DE_ARQUIVOS}
              onClick={() => campo.current?.click()}
            >
              <Paperclip aria-hidden />
              Escolher arquivos
            </Button>

            <input
              ref={campo}
              id="pedido-arquivos"
              type="file"
              multiple
              // `sr-only` esconde da vista e NÃO da árvore de acessibilidade —
              // por isso o `aria-label`: sem ele o campo é anunciado como
              // "editar" e mais nada.
              aria-label="Escolher imagens e arquivos para anexar"
              className="sr-only"
              onChange={(e) => {
                const escolhidos = Array.from(e.target.files ?? []);
                // O CORTE AVISA, em vez de descartar calado: cada arquivo foi
                // escolhido por uma pessoa, e sumir com o décimo primeiro faria
                // ela achar que mandou o que não chegou. É a decisão do teto de
                // anexos do banco, que recusa em vez de cortar.
                const cabem = TETO_DE_ARQUIVOS - arquivos.length;
                if (escolhidos.length > cabem) {
                  toast.error(
                    `São até ${TETO_DE_ARQUIVOS} arquivos por pedido. Entraram os ${cabem} primeiros.`,
                  );
                }
                setArquivos((atual) => [...atual, ...escolhidos.slice(0, cabem)]);
                e.target.value = "";
              }}
            />

            <span className="text-muted-foreground text-xs">
              {arquivos.length} de {TETO_DE_ARQUIVOS}
            </span>
          </div>

          {arquivos.length > 0 ? (
            <ul className="space-y-1">
              {arquivos.map((a, i) => (
                <li
                  key={`${a.name}-${i}`}
                  className="bg-neutral-soft flex items-center gap-2 rounded-lg px-3 py-2 text-sm"
                >
                  <Paperclip
                    aria-hidden
                    className="text-muted-foreground size-4 shrink-0"
                  />
                  <span className="min-w-0 flex-1 truncate">{a.name}</span>
                  <button
                    type="button"
                    aria-label={`Tirar ${a.name} da lista`}
                    className="text-muted-foreground hover:text-danger transition-colors"
                    onClick={() =>
                      setArquivos((atual) => atual.filter((_, j) => j !== i))
                    }
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            // A FRASE DEIXOU DE DIZER PARA QUE SERVE O ANEXO. Ela era "o que
            // ajudar a gente a entender o que você quer", e é o caso que o
            // usuário nomeou: *"esses textinhos parecem indiretas"*. O que
            // sobra é a lista das coisas que cabem ali.
            <p className="text-muted-foreground text-xs">
              Print, foto, a arte de referência, um PDF.
            </p>
          )}
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario numero={4} titulo="Para quando">
        {ehCampanha ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pedido-campanha-inicio">
                  A campanha começa
                </Label>
                <Input
                  id="pedido-campanha-inicio"
                  type="date"
                  value={campanhaInicio}
                  onChange={(e) => setCampanhaInicio(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pedido-campanha-fim">e encerra</Label>
                <Input
                  id="pedido-campanha-fim"
                  type="date"
                  value={campanhaFim}
                  onChange={(e) => setCampanhaFim(e.target.value)}
                />
              </div>
            </div>
            {/* O PERÍODO INVERTIDO APARECE ANTES DO CLIQUE, e o `check` do
                banco é quem vale: é quase sempre um número trocado, e a
                recusa que chega depois do envio manda a pessoa procurar qual
                dos dois campos está errado. */}
            {campanhaInicio && campanhaFim && campanhaFim < campanhaInicio ? (
              <p className="text-warning text-sm" role="status">
                O encerramento está antes do início.
              </p>
            ) : null}
            <p className="text-muted-foreground text-xs">
              Não é o prazo combinado. A gente olha o pedido e responde por
              aqui com as datas que dá para assumir.
            </p>
          </>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="pedido-quando">A data que ajudaria você</Label>
            <Input
              id="pedido-quando"
              type="date"
              value={quando}
              onChange={(e) => setQuando(e.target.value)}
              className="w-full sm:w-52"
            />
            <p className="text-muted-foreground text-xs">
              Não é o prazo combinado. A gente olha o pedido e responde por
              aqui com a data que dá para assumir.
            </p>
          </div>
        )}
      </SecaoDoFormulario>

      {ehCampanha ? (
        <EditorDaComposicao
          numero={5}
          valor={composicao}
          onChange={setComposicao}
          explicacao="Se você já sabe, diga quantos de cada tipo a campanha precisa — dez estáticos, quinze stories. Dá para deixar em branco e combinar com a gente na conversa."
        />
      ) : null}

      {/* A FRASE NOMEIA O QUE FALTA, e não diz "preencha os obrigatórios".
          É a decisão da recusa da 0023, que conta quantas faltam e diz QUAIS:
          dizer o nome é a diferença entre um aviso e uma instrução. */}
      {tentou && faltando.length > 0 ? (
        <p className="text-warning text-sm" role="status">
          Falta preencher: {faltando.join(", ")}.
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          onClick={() => router.back()}
          disabled={executando}
        >
          Cancelar
        </Button>
        <Button onClick={enviar} disabled={executando || !clienteId}>
          {/* O BOTÃO DIZ QUE ESTÁ ENVIANDO, e não só fica desabilitado.
              Com anexo, o envio é o pedido mais uma ida ao bucket por
              arquivo — tempo suficiente para quem clicou achar que o clique
              não pegou e clicar de novo. */}
          {executando ? "Enviando…" : "Enviar solicitação"}
        </Button>
      </div>

      <p className="text-muted-foreground text-xs">
        Depois de enviar você pode anexar mais arquivos e conversar com a gente
        na tela do pedido.
      </p>
    </div>
  );
}
