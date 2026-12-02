"use client";

import { FaixaDeDisponibilidade } from "@/components/shared/faixa-de-disponibilidade";
import { buscarDisponibilidade } from "../../../gestao-tasks/acoes-de-itens";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { EditorRico } from "@/components/shared/editor-rico-tardio";
import {
  EditorDaComposicao,
  totalDaComposicao,
} from "@/components/shared/editor-da-composicao";
import { SecaoDoFormulario } from "@/components/shared/secao-do-formulario";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { chamarAcao } from "@/lib/acoes/cliente";
import {
  arvoreDaComposicao,
  entregaveisDoTemplate,
  FORMATOS_SUGERIDOS,
  ROTULO_DA_CAMPANHA,
  ROTULO_DO_TIPO,
  TIPOS_DE_MATERIAL,
  type LinhaDaComposicao,
  type NoDeModelo,
} from "@/lib/dominio/campanhas";
import type {
  CampaignStatus,
  DeliverableTipo,
} from "@/lib/supabase/database.types";
import type { JSONContent } from "@tiptap/react";
import type { TemplateDeCampanha } from "@/lib/dados/campanhas";

import {
  arvoreDoWorkflowParaCampanha,
  criarCampanha,
} from "../../acoes-de-campanha";

const SEM_MODELO = "__vazio__";

type ItemEmEdicao = {
  chave: string;
  nome: string;
  prazo: string;
  responsavelId: string;
  /** De que tipo é o material (0122). `SEM_TIPO` é um balde de verdade. */
  tipo: string;
};
type NoEmEdicao = ItemEmEdicao & { filhos: ItemEmEdicao[] };

/* O TIPO CADASTRADO NO CATÁLOGO (0170) viaja no mesmo campo do seletor, com
   um prefixo: `cat:Faixa de gôndola`. Na gravação ele vira o balde "outro" do
   enum — que é quem agrupa a árvore — mais o nome escolhido. */
const DO_CATALOGO = "cat:";

function tipoParaGravar(tipo: string): {
  tipo: DeliverableTipo | null;
  tipoNome: string | null;
} {
  if (tipo === SEM_TIPO) return { tipo: null, tipoNome: null };
  if (tipo.startsWith(DO_CATALOGO)) {
    return { tipo: "outro", tipoNome: tipo.slice(DO_CATALOGO.length) };
  }
  return { tipo: tipo as DeliverableTipo, tipoNome: null };
}

const SEM_DONO = "__sem_dono__";
const SEM_TIPO = "__sem_tipo__";
const SEM_VERTENTE = "__sem_vertente__";

function docDeTexto(texto: string | null | undefined): JSONContent | null {
  const linhas = (texto ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (linhas.length === 0) return null;
  return {
    type: "doc",
    content: linhas.map((linha) => ({
      type: "paragraph",
      content: [{ type: "text", text: linha }],
    })),
  };
}

function chave() {
  return Math.random().toString(36).slice(2);
}

function item(nome = "", tipo: string = SEM_TIPO): ItemEmEdicao {
  return { chave: chave(), nome, prazo: "", responsavelId: SEM_DONO, tipo };
}

/** `AAAA-MM-DD` mais N dias, em UTC para não escorregar de fuso. */
function somarDias(data: string, dias: number): string {
  const [ano, mes, dia] = data.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

export function FormularioDeCampanha({
  clientes,
  templates,
  workflows,
  pessoas,
  tipos = [],
  vertentes,
  pedido,
}: {
  clientes: { id: string; nome: string }[];
  templates: TemplateDeCampanha[];
  workflows: { id: string; nome: string; descricao: string | null; etapas: number }[];
  pessoas: { id: string; nome: string; funcao: string | null; avatar?: string | null }[];
  /** O catálogo de tipos de entregável (0167): os da conta e os gerais. */
  tipos?: { nome: string; clienteId: string | null }[];
  vertentes: Record<string, { id: string; nome: string }[]>;
  pedido?: {
    id: string;
    clienteId: string;
    nome: string;
    vertenteId: string | null;
    inicio: string | null;
    fim: string | null;
    briefingTexto: string | null;
    composicao: LinhaDaComposicao[];
  };
}) {
  const router = useRouter();
  const [salvando, salvar] = useTransition();
  // A MONTAGEM DA ÁRVORE TEM TRANSIÇÃO PRÓPRIA, separada do salvamento: as
  // duas acontecem em momentos diferentes, e um `salvando` só deixaria o botão
  // "Criar campanha" em "Salvando…" enquanto a pessoa só escolheu um modelo.
  const [montando, montar] = useTransition();

  // OS CINCO NASCEM DO PEDIDO quando esta tela abriu a partir de um (0138).
  const [clienteId, setClienteId] = useState(pedido?.clienteId ?? "");
  // Os tipos cadastrados que valem para a conta escolhida: os dela e os gerais.
  const tiposDaConta = tipos
    .filter((t) => t.clienteId === null || t.clienteId === clienteId)
    .map((t) => t.nome);
  const [vertenteId, setVertenteId] = useState(
    pedido?.vertenteId ?? SEM_VERTENTE,
  );
  const [nome, setNome] = useState(pedido?.nome ?? "");
  const [dataInicio, setDataInicio] = useState(pedido?.inicio ?? "");
  const [dataFim, setDataFim] = useState(pedido?.fim ?? "");
  const [templateId, setTemplateId] = useState(SEM_MODELO);
  const [status, setStatus] = useState<CampaignStatus>("ativa");
  // A PASTA DE ENTREGA é da Task, e é obrigatória lá desde a 0015
  // (`tasks_exige_pasta_de_entrega`). Como a campanha passa a nascer com uma
  // Task, o campo precisa estar aqui: sem ele o banco recusa a demanda e a
  // campanha nasceria sem o trabalho dela.
  const [linkEntrega, setLinkEntrega] = useState("");
  const [briefing, setBriefing] = useState<JSONContent | null>(
    docDeTexto(pedido?.briefingTexto),
  );
  const [arvore, setArvore] = useState<NoEmEdicao[]>([]);
  const [composicao, setComposicao] = useState<LinhaDaComposicao[]>(
    pedido?.composicao ?? [],
  );

  function escolherCliente(id: string) {
    setClienteId(id);
    setVertenteId(SEM_VERTENTE);
  }

  function gerarDaComposicao() {
    const total = composicao.reduce((soma, l) => soma + l.quantidade, 0);
    if (total === 0) {
      toast.error("Nenhuma quantidade. Some ao menos um material.");
      return;
    }

    if (
      arvore.length > 0 &&
      !window.confirm(
        "Gerar refaz a lista de entregáveis. O que você já ajustou aqui se perde. Gerar mesmo assim?",
      )
    ) {
      return;
    }

    // O MODELO VOLTA A "Montar do zero", e não é cosmético: o seletor acima
    // diria que esta árvore saiu de um modelo que não a produziu, e
    // `templateId` viaja para a action como PROCEDÊNCIA da estrutura.
    setTemplateId(SEM_MODELO);
    plantar(arvoreDaComposicao(composicao));
  }

  function escolherModelo(id: string) {
    const temTrabalho = arvore.length > 0;
    if (
      temTrabalho &&
      !window.confirm(
        "Trocar de workflow refaz a lista de entregáveis. O que você já ajustou aqui se perde. Trocar mesmo assim?",
      )
    ) {
      return;
    }

    setTemplateId(id);

    if (id === SEM_MODELO) {
      setArvore([]);
      return;
    }

    const modelo = templates.find((t) => t.id === id);
    if (modelo) {
      plantar(entregaveisDoTemplate(modelo.estrutura));
      return;
    }

    const workflow = workflows.find((w) => w.id === id);
    if (!workflow) return;

    montar(async () => {
      const r = await chamarAcao(() =>
        arvoreDoWorkflowParaCampanha(id, clienteId || null, dataInicio),
      );
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      plantar(r.dados ?? []);
      if (r.mensagem) toast.success(r.mensagem);
    });
  }

  /** Põe uma árvore de modelo na tela, de qualquer origem. */
  function plantar(nos: NoDeModelo[]) {
    const paraEdicao = (no: NoDeModelo): NoEmEdicao => ({
      ...item(no.nome, no.tipo ?? SEM_TIPO),
      // O RESPONSÁVEL E O PRAZO ENTRAM QUANDO O MODELO OS SABE, e é isso que
      // faz o workflow "aparecer montado completo": o modelo de campanha
      // guarda nomes e deixa os dois em branco, como já deixava.
      responsavelId: no.responsavelId ?? SEM_DONO,
      prazo: no.offsetDias !== null && dataInicio ? somarDias(dataInicio, no.offsetDias) : "",
      filhos: no.filhos.map((filho) => ({
        ...item(filho.nome, filho.tipo ?? SEM_TIPO),
        responsavelId: filho.responsavelId ?? SEM_DONO,
        prazo:
          filho.offsetDias !== null && dataInicio
            ? somarDias(dataInicio, filho.offsetDias)
            : "",
      })),
    });

    setArvore(nos.map(paraEdicao));
  }

  function mudarNo(chaveDoNo: string, mudanca: Partial<ItemEmEdicao>) {
    setArvore((atual) =>
      atual.map((no) => (no.chave === chaveDoNo ? { ...no, ...mudanca } : no)),
    );
  }

  function mudarFilho(
    chaveDoNo: string,
    chaveDoFilho: string,
    mudanca: Partial<ItemEmEdicao>,
  ) {
    setArvore((atual) =>
      atual.map((no) =>
        no.chave !== chaveDoNo
          ? no
          : {
              ...no,
              filhos: no.filhos.map((f) =>
                f.chave === chaveDoFilho ? { ...f, ...mudanca } : f,
              ),
            },
      ),
    );
  }

  function enviar() {
    salvar(async () => {
      const resultado = await chamarAcao(() =>
        criarCampanha({
          // O VÍNCULO COM O PEDIDO, e é ele que faz o cliente saber que a
          // campanha nasceu: `tasks_espelha_no_pedido` move o pedido para "em
          // produção" quando a demanda publicada ganha um `request_id`, que é
          // o ramo que a 0138 acrescentou.
          pedidoId: pedido?.id,
          clienteId,
          nome,
          dataInicio,
          dataFim,
          status,
          linkEntrega,
          briefing,
          // A COMPOSIÇÃO VIAJA À PARTE de `estrutura`, e só o formato e a
          // medida: a QUANTIDADE quem conta é `abrir_campanha()`, das folhas
          // da árvore (0122) — mandá-la daqui seria a segunda verdade sobre
          // quantos materiais a campanha combinou.
          composicao: composicao.map((l) => ({
            tipo: l.tipo,
            formato: l.formato,
            dimensoes: l.dimensoes,
          })),
          templateId: templates.some((t) => t.id === templateId)
            ? templateId
            : null,
          vertenteId: vertenteId === SEM_VERTENTE ? null : vertenteId,
          estrutura: arvore
            // Linha em branco não vira entregável: quem clicou em "adicionar"
            // e desistiu não deve ganhar um material sem nome na campanha.
            .filter((no) => no.nome.trim().length > 0)
            .map((no) => ({
              nome: no.nome,
              prazo: no.prazo || null,
              responsavelId: no.responsavelId === SEM_DONO ? null : no.responsavelId,
              ...tipoParaGravar(no.tipo),
              filhos: no.filhos
                .filter((f) => f.nome.trim().length > 0)
                .map((f) => ({
                  nome: f.nome,
                  prazo: f.prazo || null,
                  responsavelId:
                    f.responsavelId === SEM_DONO ? null : f.responsavelId,
                  ...tipoParaGravar(f.tipo),
                })),
            })),
        }),
      );

      if (resultado.ok) {
        toast.success(resultado.mensagem ?? "Campanha criada.");
        router.push("/painel/aprovacoes");
        router.refresh();
      }
    });
  }

  const frentesDaConta = clienteId ? (vertentes[clienteId] ?? []) : [];
  const total = totalDaComposicao(composicao);

  // A DESCRIÇÃO VEM DA ORIGEM ESCOLHIDA, qualquer das duas. Procurar só em
  // `templates` deixaria a linha de ajuda em branco para todo workflow.
  const escolhido =
    templates.find((t) => t.id === templateId) ??
    workflows.find((w) => w.id === templateId);

  return (
    <div className="space-y-8">
      <SecaoDoFormulario numero={1} titulo="De quem é, e como se chama">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cliente">Cliente</Label>
            <Select value={clienteId} onValueChange={escolherCliente}>
              <SelectTrigger aria-label="Cliente" id="cliente" className="w-full">
                <SelectValue placeholder="Escolha o cliente" />
              </SelectTrigger>
              <SelectContent>
                {clientes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nome">Nome da campanha</Label>
            <Input
              id="nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Wave Outubro Rosa"
            />
          </div>

          {frentesDaConta.length > 0 ? (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="vertente">Frente da conta</Label>
              <Select value={vertenteId} onValueChange={setVertenteId}>
                <SelectTrigger
                  aria-label="Frente da conta"
                  id="vertente"
                  className="w-full sm:max-w-sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_VERTENTE}>Sem frente</SelectItem>
                  {frentesDaConta.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario
        numero={2}
        titulo="Quando acontece, e onde o material vai ficar"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="inicio">Início</Label>
            <Input
              id="inicio"
              type="date"
              value={dataInicio}
              onChange={(e) => setDataInicio(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fim">Encerramento</Label>
            <Input
              id="fim"
              type="date"
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="status">Estado</Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as CampaignStatus)}
            >
              <SelectTrigger aria-label="Estado" id="status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {/* `cancelada` fica de fora: ninguém abre uma campanha
                    cancelada, e oferecer o valor aqui seria oferecer um
                    caminho que só serve para errar. */}
                {(["ativa", "planejamento", "finalizada"] as const).map((s) => (
                  <SelectItem key={s} value={s}>
                    {ROTULO_DA_CAMPANHA[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-text-muted text-sm">
              {status === "ativa"
                ? "O cliente vê a campanha na tela inicial dele assim que ela existir."
                : "Fora de “Ativa”, ela fica no filtro correspondente do portal — o cliente precisa trocar o filtro para vê-la."}
            </p>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="entrega">Pasta de entrega</Label>
            <Input
              id="entrega"
              value={linkEntrega}
              onChange={(e) => setLinkEntrega(e.target.value)}
              placeholder="https://drive.google.com/..."
              inputMode="url"
            />
            <p className="text-text-muted text-sm">
              O endereço do material final. É o que alguém vai procurar semanas
              depois — e é obrigatório.
            </p>
          </div>
        </div>
      </SecaoDoFormulario>

      <SecaoDoFormulario numero={3} titulo="O briefing da campanha">
        <div className="space-y-1.5">
          <EditorRico
            conteudo={briefing}
            onChange={({ json }) => setBriefing(json)}
            placeholder="O objetivo, o público, a mensagem, o que não pode faltar…"
          />
          <p className="text-text-muted text-xs">
            As referências — imagens, PDFs e links — entram no painel da
            campanha, depois de ela nascer.
          </p>
        </div>
      </SecaoDoFormulario>

      {/* A SEÇÃO É COMPARTILHADA COM O PEDIDO DE CAMPANHA DO CLIENTE (0138).
          O que fica aqui é o RODAPÉ, que é o que esta tela faz com a lista:
          montar a árvore. O cliente não monta nada — a árvore é a distribuição
          de trabalho da agência. */}
      <EditorDaComposicao
        numero={4}
        valor={composicao}
        onChange={setComposicao}
        explicacao="Diga quantos de cada tipo a campanha entrega e o Full Hub monta a lista — dez estáticos viram um grupo “Estáticos” com dez peças dentro. Dá para montar a lista à mão embaixo, também."
        rodape={
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" onClick={gerarDaComposicao}>
              Montar a lista
            </Button>
            <p className="text-text-muted text-sm">
              {total === 0
                ? "Todas as quantidades estão em zero."
                : `${total} peça(s) no total.`}
            </p>
          </div>
        }
      />

      <SecaoDoFormulario
        numero={5}
        titulo="O que a campanha entrega, e quem faz cada peça"
        acao={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setArvore((atual) => [...atual, { ...item(), filhos: [] }])
            }
          >
            <Plus aria-hidden className="size-4" />
            Entregável
          </Button>
        }
      >
        <div className="space-y-1.5">
          <Label htmlFor="modelo">Partir de um workflow</Label>
          <Select value={templateId} onValueChange={escolherModelo}>
            <SelectTrigger aria-label="Partir de um workflow" id="modelo" className="w-full sm:max-w-sm">
              <SelectValue placeholder="Escolha um workflow" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_MODELO}>Montar do zero</SelectItem>

              {templates.length > 0 ? (
                <SelectGroup>
                  <SelectLabel>Modelos de campanha</SelectLabel>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ) : null}

              {workflows.length > 0 ? (
                <SelectGroup>
                  <SelectLabel>Workflows</SelectLabel>
                  {workflows.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.nome}
                      {w.etapas > 0
                        ? ` · ${w.etapas} etapa(s)`
                        : " · ainda sem etapas"}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ) : null}
            </SelectContent>
          </Select>
          {montando ? (
            <p className="text-text-muted flex items-center gap-2 text-sm">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Montando a árvore deste workflow…
            </p>
          ) : escolhido?.descricao ? (
            <p className="text-text-muted text-sm">{escolhido.descricao}</p>
          ) : null}
        </div>

        {arvore.length === 0 ? (
          <p className="text-text-muted rounded-xl border border-dashed p-4 text-sm">
            Escolha um workflow acima para carregar a lista pronta, ou acrescente
            os entregáveis um a um. Dá para fazer isso depois também — a
            campanha existe sem eles.
          </p>
        ) : null}

        <ul className="space-y-3">
          {arvore.map((no) => (
            <li key={no.chave} className="bg-surface-card rounded-xl border p-3">
              <Linha
                item={no}
                placeholder="Nome do entregável"
                pessoas={pessoas}
                tiposCadastrados={tiposDaConta}
                aoMudar={(m) => mudarNo(no.chave, m)}
                aoRemover={() =>
                  setArvore((atual) =>
                    atual.filter((outro) => outro.chave !== no.chave),
                  )
                }
              />

              {no.filhos.length > 0 ? (
                <ul className="mt-3 space-y-2 border-t pt-3 pl-3 sm:pl-6">
                  {no.filhos.map((filho) => (
                    <li key={filho.chave}>
                      <Linha
                        item={filho}
                        placeholder="Nome do sub-item"
                        pessoas={pessoas}
                        tiposCadastrados={tiposDaConta}
                        aoMudar={(m) => mudarFilho(no.chave, filho.chave, m)}
                        aoRemover={() =>
                          setArvore((atual) =>
                            atual.map((outro) =>
                              outro.chave !== no.chave
                                ? outro
                                : {
                                    ...outro,
                                    filhos: outro.filhos.filter(
                                      (f) => f.chave !== filho.chave,
                                    ),
                                  },
                            ),
                          )
                        }
                      />
                    </li>
                  ))}
                </ul>
              ) : null}

              {/* SÓ DOIS NÍVEIS: o sub-item não ganha um botão de acrescentar.
                  O banco recusa o neto por trigger, e oferecer aqui um botão
                  que o banco recusa é oferecer um caminho sem saída. */}
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() =>
                  setArvore((atual) =>
                    atual.map((outro) =>
                      outro.chave === no.chave
                        ? { ...outro, filhos: [...outro.filhos, item()] }
                        : outro,
                    ),
                  )
                }
              >
                <Plus aria-hidden className="size-4" />
                Sub-item
              </Button>
            </li>
          ))}
        </ul>
      </SecaoDoFormulario>

      <div className="flex flex-wrap gap-2">
        <Button onClick={enviar} disabled={salvando}>
          {salvando ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : null}
          Criar campanha
        </Button>
        <Button
          variant="ghost"
          onClick={() => router.push("/painel/aprovacoes")}
          disabled={salvando}
        >
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function Linha({
  item: valor,
  placeholder,
  pessoas,
  tiposCadastrados,
  aoMudar,
  aoRemover,
}: {
  item: ItemEmEdicao;
  placeholder: string;
  pessoas: { id: string; nome: string; funcao: string | null; avatar?: string | null }[];
  tiposCadastrados: string[];
  aoMudar: (mudanca: Partial<ItemEmEdicao>) => void;
  aoRemover: () => void;
}) {
  const nome = valor.nome || placeholder;
  const [pautaAberta, setPautaAberta] = useState(false);
  const dono = pessoas.find((p) => p.id === valor.responsavelId) ?? null;

  return (
    <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <Input
        value={valor.nome}
        onChange={(e) => aoMudar({ nome: e.target.value })}
        placeholder={placeholder}
        aria-label={placeholder}
        className="min-w-[10rem] flex-1"
      />

      <Select value={valor.tipo} onValueChange={(v) => aoMudar({ tipo: v })}>
        <SelectTrigger aria-label={`Tipo de ${nome}`} className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {/* "Sem tipo" É UMA OPÇÃO e fica no topo, pela razão de "Sem
              responsável": a peça que ninguém classificou é um balde de
              verdade no relatório, e inventar um valor afirmaria um material
              que ninguém escolheu. */}
          <SelectItem value={SEM_TIPO}>Sem tipo</SelectItem>
          {TIPOS_DE_MATERIAL.map((t) => (
            <SelectItem key={t} value={t}>
              {ROTULO_DO_TIPO[t]}
            </SelectItem>
          ))}
          {/* OS TIPOS QUE A AGÊNCIA CADASTROU para esta conta e para todas. */}
          {tiposCadastrados.map((nomeDoTipo) => (
            <SelectItem key={nomeDoTipo} value={`${DO_CATALOGO}${nomeDoTipo}`}>
              {nomeDoTipo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={valor.responsavelId}
        onValueChange={(v) => aoMudar({ responsavelId: v })}
      >
        <SelectTrigger aria-label={`Responsável por ${nome}`} className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {/* "Sem responsável" É UMA OPÇÃO, e fica no topo. Nem toda peça tem
              dono na abertura — obrigar a escolher faria a pessoa pôr o nome
              de quem estiver mais à mão, que é pior que vazio: um nome errado
              ninguém corrige, um vazio aparece. */}
          <SelectItem value={SEM_DONO}>Sem responsável</SelectItem>
          {pessoas.map((pessoa) => (
            <SelectItem key={pessoa.id} value={pessoa.id}>
              {/* SÓ NOME E FOTO — pedido do usuário: a área ao lado do nome
                  alongava a linha e não ajudava a escolher. */}
              <span className="flex items-center gap-2">
                <UserAvatar
                  name={pessoa.nome}
                  src={pessoa.avatar ?? null}
                  size="xs"
                  tooltip={false}
                />
                {pessoa.nome}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Input
        type="date"
        value={valor.prazo}
        onChange={(e) => aoMudar({ prazo: e.target.value })}
        aria-label={`Prazo de ${nome}`}
        className="w-auto"
      />
      {/* A PAUTA DE QUEM VAI FAZER — pedido do usuário: o calendário de cada
          pessoa ao delegar prazo e responsável, igual ao da abertura de task.
          É a MESMA `FaixaDeDisponibilidade`, com a mesma escala de carga; o
          clique num dia escreve o prazo da peça. */}
      {dono ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={pautaAberta}
          onClick={() => setPautaAberta((a) => !a)}
        >
          <CalendarDays aria-hidden className="size-4" />
          {pautaAberta ? "Esconder a pauta" : "Ver a pauta"}
        </Button>
      ) : null}
      <Button
        variant="ghost"
        size="icon"
        onClick={aoRemover}
        aria-label={`Remover ${nome}`}
      >
        <X aria-hidden className="size-4" />
      </Button>
    </div>
      {dono && pautaAberta ? (
        <FaixaDeDisponibilidade
          userId={dono.id}
          nome={dono.nome}
          inicio={valor.prazo || null}
          fim={null}
          aoEscolher={(de, ate) => aoMudar({ prazo: ate ?? de })}
          buscar={buscarDisponibilidade}
          rotuloDoClique="Clique num dia para marcar o prazo desta peça."
        />
      ) : null}
    </div>
  );
}
