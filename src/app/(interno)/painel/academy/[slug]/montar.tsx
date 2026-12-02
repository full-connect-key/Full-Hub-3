"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Link2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import type { JSONContent } from "@tiptap/react";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EditorRico } from "@/components/shared/editor-rico-tardio";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { chamarAcao } from "@/lib/acoes/cliente";
import {
  BUCKET_DO_ACERVO,
  ROTULOS_DE_AULA,
  TIPOS_DE_AULA,
  ehEnderecoDeFora,
  servicoDoLink,
} from "@/lib/dominio/academy";
import {
  EXTENSOES_DO_FORMATO,
  ROTULOS_DO_FORMATO,
  formatoPeloNome,
} from "@/lib/dominio/ebook-interativo";
import { FUNCOES, rotuloDaFuncao } from "@/lib/dominio/equipe";
import type { ItemAberto } from "@/lib/dados/academy";
import type { AcademyAulaTipo } from "@/lib/supabase/database.types";

import { criarClienteNavegador } from "@/lib/supabase/client";

import {
  anexarArquivo,
  excluirAula,
  excluirItem,
  publicarItem,
  publicarVersao,
  salvarAula,
  salvarItem,
  salvarModulo,
  tirarObrigatoriedade,
  tornarObrigatorio,
} from "../acoes";

export function MontarOItem({ aberto }: { aberto: ItemAberto }) {
  const { item, playbook, arquivo, curso } = aberto;

  return (
    <section className="space-y-4 border-t pt-6">
      <h3 className="text-text-primary text-sm font-semibold">
        Montar este item
      </h3>

      <Propriedades item={item} />
      {playbook ? (
        <NovaVersao
          itemId={item.id}
          proxima={(playbook.versaoCorrente?.numero_versao ?? 0) + 1}
        />
      ) : null}
      <ArquivoDoItem tipo={item.tipo} itemId={item.id} atual={arquivo} />
      {curso ? <MontarCurso itemId={item.id} curso={curso} /> : null}
      <Obrigatoriedade itemId={item.id} />
      <Publicacao item={item} />
    </section>
  );
}

function Propriedades({ item }: { item: ItemAberto["item"] }) {
  const router = useRouter();
  const [enviando, começar] = useTransition();
  const [titulo, setTitulo] = useState(item.titulo);
  const [resumo, setResumo] = useState(item.resumo ?? "");
  const [categoria, setCategoria] = useState(item.categoria ?? "");
  const [tags, setTags] = useState(item.tags.join(", "));

  function salvar() {
    começar(async () => {
      const r = await chamarAcao(() =>
        salvarItem(item.id, {
          tipo: item.tipo,
          titulo,
          resumo: resumo || null,
          categoria: categoria || null,
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        }),
      );
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(r.mensagem);
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-card rounded-card shadow-cartao space-y-3 border p-4">
      <h4 className="text-text-primary text-sm font-medium">
        Título e organização
      </h4>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="m-titulo">Título</Label>
          <Input
            id="m-titulo"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="m-resumo">Resumo</Label>
          <Textarea
            id="m-resumo"
            rows={2}
            value={resumo}
            onChange={(e) => setResumo(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="m-categoria">Categoria</Label>
          <Input
            id="m-categoria"
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="m-tags">Etiquetas</Label>
          <Input
            id="m-tags"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
          />
        </div>
      </div>

      <Button size="sm" onClick={salvar} disabled={enviando}>
        Salvar
      </Button>

      {/* O ENDEREÇO NÃO MUDA COM O TÍTULO, e a tela diz: um link colado numa
          conversa continua abrindo depois de alguém renomear o playbook. */}
      <p className="text-text-muted text-xs">
        O endereço continua <code>/painel/academy/{item.slug}</code> mesmo
        trocando o título — é ele que sobrevive num link que alguém já colou.
      </p>
    </div>
  );
}

function NovaVersao({ itemId, proxima }: { itemId: string; proxima: number }) {
  const router = useRouter();
  const [enviando, começar] = useTransition();
  const [conteudo, setConteudo] = useState<{
    json: JSONContent;
    texto: string;
  } | null>(null);
  const [notas, setNotas] = useState("");
  const [releitura, setReleitura] = useState(false);

  function publicar() {
    if (!conteudo) {
      toast.error("Escreva o conteúdo antes de publicar.");
      return;
    }
    começar(async () => {
      const r = await chamarAcao(() =>
        publicarVersao({
          item_id: itemId,
          conteudo_rico: conteudo.json,
          conteudo_texto: conteudo.texto,
          notas_mudanca: notas || null,
          exige_releitura: releitura,
        }),
      );
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(r.mensagem);
        setConteudo(null);
        setNotas("");
        setReleitura(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-card rounded-card shadow-cartao space-y-3 border p-4">
      <h4 className="text-text-primary text-sm font-medium">
        Publicar a versão {proxima}
      </h4>

      <div className="rounded-lg border">
        <EditorRico
          conteudo={null}
          onChange={setConteudo}
          placeholder="O jeito Full de fazer isto…"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="v-notas">O que mudou</Label>
        <Textarea
          id="v-notas"
          rows={2}
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          placeholder="Quem já leu a versão anterior lê isto antes de reler."
        />
      </div>

      <label className="flex items-start gap-2.5">
        <Switch
          checked={releitura}
          onCheckedChange={setReleitura}
          aria-label="Exigir que quem já leu leia de novo"
        />
        <span className="text-sm">
          <span className="text-text-primary font-medium">
            Exigir releitura
          </span>
          <span className="text-text-muted block text-xs">
            Devolve a pendência a todo mundo que já tinha confirmado. Deixe
            desmarcado para correção de texto — senão o aviso vira ruído e
            ninguém mais o lê.
          </span>
        </span>
      </label>

      <Button size="sm" onClick={publicar} disabled={enviando}>
        Publicar versão {proxima}
      </Button>
    </div>
  );
}

function ArquivoDoItem({
  tipo,
  itemId,
  atual,
}: {
  tipo: ItemAberto["item"]["tipo"];
  itemId: string;
  atual: ItemAberto["arquivo"];
}) {
  const ehEbook = tipo === "ebook";
  const router = useRouter();
  const [enviando, começar] = useTransition();
  const [subindo, setSubindo] = useState(false);
  const [modo, setModo] = useState<"arquivo" | "link">("arquivo");
  const [escolhido, setEscolhido] = useState<{
    caminho: string;
    nome: string;
    bytes: number;
  } | null>(null);
  const [link, setLink] = useState("");
  const [nomeDoLink, setNomeDoLink] = useState("");
  const [paginas, setPaginas] = useState("");
  const [notas, setNotas] = useState("");
  const [releitura, setReleitura] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  const formato =
    modo === "link"
      ? "link"
      : !ehEbook
        ? "pdf"
        : escolhido
          ? formatoPeloNome(escolhido.nome)
          : null;
  const proxima = (atual?.versao ?? 0) + 1;

  // O LINK SÓ VALE INTEIRO: endereço de fora E nome. O nome não vem de lugar
  // nenhum — num arquivo ele é o nome do arquivo, aqui é a única coisa que a
  // pessoa que abrir vai ler antes de clicar.
  const servico = ehEnderecoDeFora(link) ? servicoDoLink(link) : null;
  const linkPronto = ehEnderecoDeFora(link) && nomeDoLink.trim().length > 0;
  const prontoParaSalvar = modo === "link" ? linkPronto : Boolean(escolhido);

  async function subir(arquivo: File | undefined) {
    if (!arquivo) return;
    setSubindo(true);
    try {
      const supabase = criarClienteNavegador();
      const extensao = arquivo.name.split(".").pop()?.toLowerCase() ?? "pdf";
      const pasta =
        tipo === "ebook"
          ? "ebooks"
          : tipo === "playbook"
            ? "playbooks"
            : "cursos";
      const caminho = `${pasta}/${itemId}/v${proxima}/${Date.now()}.${extensao}`;

      const { error } = await supabase.storage
        .from(BUCKET_DO_ACERVO)
        .upload(caminho, arquivo, { contentType: arquivo.type });

      if (error) {
        toast.error(`Não foi possível anexar: ${error.message}`);
        return;
      }
      setEscolhido({ caminho, nome: arquivo.name, bytes: arquivo.size });
    } finally {
      setSubindo(false);
    }
  }

  function salvar() {
    if (modo === "link" && !linkPronto) {
      toast.error(
        ehEnderecoDeFora(link)
          ? "Dê um nome ao material antes de salvar."
          : "Cole o endereço começando com https:// antes de salvar.",
      );
      return;
    }
    if (modo === "arquivo" && !escolhido) {
      toast.error("Escolha o arquivo antes de salvar.");
      return;
    }
    const conteudo =
      modo === "link"
        ? {
            url: link.trim(),
            nome: nomeDoLink.trim(),
            tamanho_bytes: null,
            paginas: null,
            formato: "link" as const,
          }
        : {
            url: escolhido!.caminho,
            nome: escolhido!.nome,
            tamanho_bytes: escolhido!.bytes,
            paginas: paginas ? Number(paginas) : null,
            formato: ehEbook
              ? formatoPeloNome(escolhido!.nome)
              : ("pdf" as const),
          };

    começar(async () => {
      const r = await chamarAcao(() =>
        anexarArquivo({
          item_id: itemId,
          ...conteudo,
          versao: proxima,
          notas_mudanca: ehEbook ? notas || null : null,
          exige_releitura: ehEbook ? releitura : false,
        }),
      );
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(r.mensagem);
        setEscolhido(null);
        setLink("");
        setNomeDoLink("");
        setPaginas("");
        setNotas("");
        setReleitura(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-card rounded-card shadow-cartao space-y-3 border p-4">
      <h4 className="text-text-primary text-sm font-medium">
        {ehEbook
          ? atual
            ? `Publicar a versão ${proxima}`
            : "Anexar o conteúdo"
          : atual
            ? `Trocar o anexo (versão ${proxima})`
            : "Anexar um material"}
      </h4>

      {atual ? (
        <p className="text-text-secondary text-xs">
          Hoje {ehEbook ? "este item entrega" : "o anexo é"}{" "}
          <span className="font-medium">{atual.nome}</span> (versão{" "}
          {atual.versao}
          {ehEbook || atual.formato === "link"
            ? `, ${ROTULOS_DO_FORMATO[atual.formato]}`
            : ""}
          ). {modo === "link" ? "Salvar o link" : "Subir outro"} passa a
          entregar o novo — o anterior continua no histórico.
        </p>
      ) : ehEbook ? (
        <p className="text-text-secondary text-xs">
          Um e-book sem conteúdo não tem o que entregar: a tela de quem abrir
          mostra o título e nada mais. Pode ser um arquivo (PDF, e-Pub ou página
          interativa) ou um link — um Google Doc, Slides ou planilha do Drive.
        </p>
      ) : (
        <p className="text-text-secondary text-xs">
          Material de apoio para quem abrir este{" "}
          {tipo === "playbook" ? "playbook" : "curso"} — a apostila, o modelo, a
          planilha, ou o link dela no Drive. Ele não conta como leitura:{" "}
          {tipo === "playbook"
            ? "quem confirma é a versão do texto."
            : "quem conta são as aulas."}
        </p>
      )}

      <div
        role="radiogroup"
        aria-label="Como anexar o material"
        className="bg-card inline-flex gap-1 rounded-lg border p-1"
      >
        {(["arquivo", "link"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={modo === m}
            disabled={subindo || enviando}
            onClick={() => setModo(m)}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              modo === m
                ? "bg-action-soft text-action-text"
                : "text-text-secondary hover:bg-neutral-soft"
            }`}
          >
            {m === "arquivo" ? (
              <Upload aria-hidden className="size-3.5" />
            ) : (
              <Link2 aria-hidden className="size-3.5" />
            )}
            {m === "arquivo" ? "Subir um arquivo" : "Usar um link"}
          </button>
        ))}
      </div>

      {modo === "arquivo" ? (
        <>
          {/* SEM `accept` NO ANEXO, de propósito: um apoio de playbook é um PDF,
              um modelo de planilha ou um .zip de exemplos, e uma lista fechada
              aqui recusaria o caso comum sem dizer por quê. No e-book ela fica,
              porque lá o formato DECIDE qual tela o item vira. */}
          <input
            ref={campo}
            type="file"
            accept={
              ehEbook
                ? `${EXTENSOES_DO_FORMATO.pdf},${EXTENSOES_DO_FORMATO.html_interativo}`
                : undefined
            }
            aria-label={
              ehEbook ? "Arquivo do e-book" : "Arquivo anexado ao item"
            }
            className="sr-only"
            onChange={(e) => void subir(e.target.files?.[0])}
          />

          <div className="flex flex-wrap items-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={subindo || enviando}
              onClick={() => campo.current?.click()}
            >
              <Upload aria-hidden className="size-4" />
              {subindo
                ? "Enviando…"
                : escolhido
                  ? "Escolher outro"
                  : "Escolher o arquivo"}
            </Button>

            <div className="w-32 space-y-1.5">
              <Label htmlFor="e-paginas">Páginas</Label>
              <Input
                id="e-paginas"
                type="number"
                min={1}
                value={paginas}
                onChange={(e) => setPaginas(e.target.value)}
                placeholder="opcional"
              />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="e-link">Endereço</Label>
              <Input
                id="e-link"
                type="url"
                inputMode="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://docs.google.com/…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="e-link-nome">Nome do material</Label>
              <Input
                id="e-link-nome"
                value={nomeDoLink}
                onChange={(e) => setNomeDoLink(e.target.value)}
                placeholder="Como aparece para quem abrir"
              />
            </div>
          </div>

          {servico ? (
            <p className="text-text-muted text-xs">
              Vai aparecer como <span className="font-medium">{servico}</span>,
              com um botão de abrir em nova aba.
            </p>
          ) : link.trim() ? (
            <p className="text-warning text-xs">
              O endereço precisa começar com{" "}
              <span className="font-medium">https://</span>.
            </p>
          ) : null}

          <p className="text-text-secondary text-xs">
            O Full Hub guarda o endereço e quem marcou como lido — ele não copia
            o arquivo nem libera acesso. Confira se o material está
            compartilhado com a equipe no Drive antes de salvar.
          </p>
        </>
      )}

      {escolhido && ehEbook ? (
        <p className="text-text-muted text-xs">
          O Full Hub vai tratar este arquivo como{" "}
          <span className="font-medium">
            {ROTULOS_DO_FORMATO[formato ?? "pdf"]}
          </span>
          {formato === "html_interativo"
            ? " — ele abre dentro do painel, com o progresso de leitura registrado por capítulo."
            : " — ele abre no visualizador, com um botão de baixar."}
        </p>
      ) : null}

      {atual && ehEbook ? (
        <div className="space-y-3 border-t pt-3">
          <div className="space-y-1.5">
            <Label htmlFor="e-notas">O que mudou</Label>
            <Textarea
              id="e-notas"
              rows={2}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Quem já leu a versão anterior lê isto antes de reler."
            />
          </div>

          <label className="flex items-start gap-2.5">
            <Switch
              checked={releitura}
              onCheckedChange={setReleitura}
              aria-label="Exigir que quem já leu leia de novo"
            />
            <span className="text-sm">
              <span className="text-text-primary font-medium">
                Exigir releitura
              </span>
              <span className="text-text-muted block text-xs">
                Devolve a pendência a todo mundo que já tinha confirmado. Deixe
                desmarcado para correção de texto — senão o aviso vira ruído e
                ninguém mais o lê.
              </span>
            </span>
          </label>
        </div>
      ) : null}

      {escolhido ? (
        <p className="text-text-muted text-xs">
          {escolhido.nome} ·{" "}
          {Math.max(1, Math.round(escolhido.bytes / 1024 / 1024))} MB — clique
          em <span className="font-medium">Salvar</span> para ele passar a
          valer.
        </p>
      ) : null}

      <Button
        size="sm"
        onClick={salvar}
        disabled={enviando || subindo || !prontoParaSalvar}
      >
        {modo === "link" ? "Salvar o link" : "Salvar o arquivo"}
      </Button>
    </div>
  );
}

function MontarCurso({
  itemId,
  curso,
}: {
  itemId: string;
  curso: NonNullable<ItemAberto["curso"]>;
}) {
  const router = useRouter();
  const [enviando, começar] = useTransition();
  const [nomeDoModulo, setNomeDoModulo] = useState("");

  function criarModulo() {
    começar(async () => {
      const r = await chamarAcao(() =>
        salvarModulo(null, {
          item_id: itemId,
          titulo: nomeDoModulo,
          ordem: curso.modulos.length * 10,
        }),
      );
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(r.mensagem);
        setNomeDoModulo("");
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-card rounded-card shadow-cartao space-y-4 border p-4">
      <h4 className="text-text-primary text-sm font-medium">Módulos e aulas</h4>

      {curso.modulos.map((modulo) => (
        <NovaAula
          key={modulo.id}
          moduloId={modulo.id}
          titulo={modulo.titulo}
          aulas={modulo.aulas}
        />
      ))}

      <div className="flex flex-wrap items-end gap-2 border-t pt-3">
        <div className="min-w-50 flex-1 space-y-1.5">
          <Label htmlFor="novo-modulo">Novo módulo</Label>
          <Input
            id="novo-modulo"
            value={nomeDoModulo}
            onChange={(e) => setNomeDoModulo(e.target.value)}
            placeholder="O começo"
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={criarModulo}
          disabled={enviando || nomeDoModulo.trim().length < 2}
        >
          <Plus aria-hidden className="size-4" />
          Acrescentar
        </Button>
      </div>
    </div>
  );
}

function NovaAula({
  moduloId,
  titulo,
  aulas,
}: {
  moduloId: string;
  titulo: string;
  aulas: NonNullable<ItemAberto["curso"]>["modulos"][number]["aulas"];
}) {
  const router = useRouter();
  const [enviando, começar] = useTransition();
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<AcademyAulaTipo>("video");
  const [url, setUrl] = useState("");

  function criar() {
    começar(async () => {
      const r = await chamarAcao(() =>
        salvarAula(null, {
          modulo_id: moduloId,
          titulo: nome,
          tipo,
          url: url || null,
          ordem: aulas.length * 10,
        }),
      );
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(r.mensagem);
        setNome("");
        setUrl("");
        router.refresh();
      }
    });
  }

  function apagar(id: string) {
    começar(async () => {
      const r = await chamarAcao(() => excluirAula(id));
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(r.mensagem);
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-card space-y-2 rounded-lg border p-3">
      <p className="text-text-primary text-sm font-medium">{titulo}</p>

      <ul className="divide-border divide-y text-sm">
        {aulas.map((aula) => (
          <li key={aula.id} className="flex items-center gap-2 py-1.5">
            <span className="text-text-secondary min-w-0 flex-1">
              {aula.titulo}
            </span>
            <span className="text-text-muted text-[11px]">
              {ROTULOS_DE_AULA[aula.tipo]}
            </span>
            <button
              type="button"
              onClick={() => apagar(aula.id)}
              disabled={enviando}
              aria-label={`Excluir a aula ${aula.titulo}`}
              className="text-text-muted hover:text-danger"
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1 space-y-1.5">
          <Label htmlFor={`aula-${moduloId}`}>Nova aula</Label>
          <Input
            id={`aula-${moduloId}`}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Por que medir antes de anunciar"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`tipo-${moduloId}`}>Formato</Label>
          <select
            id={`tipo-${moduloId}`}
            value={tipo}
            onChange={(e) => setTipo(e.target.value as AcademyAulaTipo)}
            className="border-input bg-transparent h-9 rounded-md border px-2 text-sm"
          >
            {TIPOS_DE_AULA.map((t) => (
              <option key={t} value={t}>
                {ROTULOS_DE_AULA[t]}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-40 flex-1 space-y-1.5">
          <Label htmlFor={`url-${moduloId}`}>Endereço</Label>
          <Input
            id={`url-${moduloId}`}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={criar}
          disabled={enviando || nome.trim().length < 2}
        >
          <Plus aria-hidden className="size-4" />
          Acrescentar
        </Button>
      </div>
    </div>
  );
}

function Obrigatoriedade({ itemId }: { itemId: string }) {
  const router = useRouter();
  const [enviando, começar] = useTransition();
  const [funcao, setFuncao] = useState("");
  const [dias, setDias] = useState("");

  function tornar() {
    começar(async () => {
      const r = await chamarAcao(() =>
        tornarObrigatorio({
          item_id: itemId,
          funcao: funcao || null,
          prazo_dias_apos_admissao: dias ? Number(dias) : null,
        }),
      );
      if (!r.ok) toast.error(r.error);
      else {
        toast.success(r.mensagem);
        router.refresh();
      }
    });
  }

  return (
    <div className="bg-card rounded-card shadow-cartao space-y-3 border p-4">
      <h4 className="text-text-primary text-sm font-medium">
        Tornar obrigatório
      </h4>

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1 space-y-1.5">
          <Label htmlFor="o-funcao">Para quem</Label>
          <select
            id="o-funcao"
            value={funcao}
            onChange={(e) => setFuncao(e.target.value)}
            className="border-input bg-transparent h-9 w-full rounded-md border px-2 text-sm"
          >
            <option value="">A agência inteira</option>
            {FUNCOES.map((f) => (
              <option key={f} value={f}>
                {rotuloDaFuncao(f)}
              </option>
            ))}
          </select>
        </div>

        <div className="w-40 space-y-1.5">
          <Label htmlFor="o-dias">Prazo (dias de casa)</Label>
          <Input
            id="o-dias"
            type="number"
            min={1}
            value={dias}
            onChange={(e) => setDias(e.target.value)}
            placeholder="sem prazo"
          />
        </div>

        <Button
          size="sm"
          variant="outline"
          onClick={tornar}
          disabled={enviando}
        >
          Marcar
        </Button>
      </div>

      <p className="text-text-muted text-xs">
        O prazo conta a partir da data de admissão da pessoa — quem entrou ontem
        tem o prazo inteiro, e quem está há dois anos já está fora dele se nunca
        leu. Em branco, o item é obrigatório e não vence.
      </p>

      <RegraAtual itemId={itemId} />
    </div>
  );
}

function RegraAtual({ itemId }: { itemId: string }) {
  const router = useRouter();
  const [enviando, começar] = useTransition();
  const [id, setId] = useState("");

  return (
    <details className="text-xs">
      <summary className="text-text-secondary cursor-pointer">
        Tirar uma regra de obrigatoriedade
      </summary>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <div className="min-w-50 flex-1 space-y-1.5">
          <Label htmlFor="o-id">Identificador da regra</Label>
          <Input
            id="o-id"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="o uuid que aparece no acompanhamento"
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={enviando || id.length < 10}
          onClick={() =>
            começar(async () => {
              const r = await chamarAcao(() => tirarObrigatoriedade(id));
              if (!r.ok) toast.error(r.error);
              else {
                toast.success(r.mensagem);
                setId("");
                router.refresh();
              }
            })
          }
        >
          Tirar
        </Button>
      </div>
      <p className="text-text-muted mt-1">
        Este item é do acervo {itemId.slice(0, 8)}…
      </p>
    </details>
  );
}

function Publicacao({ item }: { item: ItemAberto["item"] }) {
  const router = useRouter();
  const [enviando, começar] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        size="sm"
        variant={item.publicado ? "outline" : "default"}
        disabled={enviando}
        onClick={() =>
          começar(async () => {
            const r = await chamarAcao(() =>
              publicarItem(item.id, !item.publicado),
            );
            if (!r.ok) toast.error(r.error);
            else {
              toast.success(r.mensagem);
              router.refresh();
            }
          })
        }
      >
        {item.publicado ? "Voltar a rascunho" : "Publicar no acervo"}
      </Button>

      <ConfirmDialog
        title={`Excluir "${item.titulo}"?`}
        description="O conteúdo, as versões e o progresso de todo mundo saem junto. Não tem volta."
        confirmLabel="Excluir item"
        destructive
        onConfirm={async () => {
          const r = await chamarAcao(() => excluirItem(item.id));
          if (!r.ok) toast.error(r.error);
          else {
            toast.success(r.mensagem);
            router.push("/painel/academy");
          }
        }}
        trigger={
          <Button size="sm" variant="ghost" className="text-danger">
            Excluir
          </Button>
        }
      />
    </div>
  );
}
