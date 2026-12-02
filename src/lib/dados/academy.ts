import "server-only";

import { assinarArquivos, enderecoDaArte } from "./conteudo";
import { ouFalha } from "./consulta";

import { cache } from "react";

import {
  BUCKET_DO_ACERVO,
  duracaoSomada,
  ehEstadoDoItem,
  estadoDoCurso,
  estadoDoPlaybook,
  percentual,
} from "@/lib/dominio/academy";
import type { EstadoDoItem } from "@/lib/dominio/academy";
import { criarClienteServidor } from "@/lib/supabase/server";
import type {
  AcademyArquivo,
  AcademyAula,
  AcademyCapitulo,
  AcademyItem,
  AcademyModulo,
  AcademyTipo,
  AcademyVersao,
} from "@/lib/supabase/database.types";

export type ItemDoAcervo = AcademyItem & {
  estado: EstadoDoItem;
  /** Quantos pedaços já foram vistos, e de quantos. Playbook e e-book são 0/1
   *  ou 1/1; o curso é o número de aulas. */
  vistos: number;
  total: number;
  percentual: number;
  duracaoMinutos: number | null;
  /** Obrigatório para quem está pedindo, com o prazo que a conta do banco deu. */
  obrigatorio: boolean;
  prazo: string | null;
  vencido: boolean;
};

type LinhaObrigatoria = {
  item_id: string;
  titulo: string;
  tipo: AcademyTipo;
  slug: string;
  categoria: string | null;
  estado: string;
  prazo: string | null;
  vencido: boolean;
};

export const listarAcervo = cache(async (usuarioId: string): Promise<ItemDoAcervo[]> => {
  const supabase = await criarClienteServidor();

  const itens = ouFalha(
    "o acervo do Full Academy",
    await supabase
      .from("academy_items")
      .select("*")
      .order("ordem")
      .order("titulo"),
  );

  if (itens.length === 0) return [];

  const ids = itens.map((i) => i.id);

  const [versoes, modulos, progresso, obrigatorios] = await Promise.all([
    supabase
      .from("academy_playbook_versoes")
      .select("item_id, numero_versao, exige_releitura")
      .in("item_id", ids)
      .then((r) => ouFalha("as versões dos playbooks", r)),
    supabase
      .from("academy_modulos")
      .select("id, item_id")
      .in("item_id", ids)
      .then((r) => ouFalha("os módulos dos cursos", r)),
    supabase
      .from("academy_progresso")
      .select("item_id, aula_id, concluido, versao_confirmada")
      .eq("user_id", usuarioId)
      .in("item_id", ids)
      .then((r) => ouFalha("o seu progresso no acervo", r)),
    supabase
      .rpc("academy_obrigatorios_de", { p_user: usuarioId })
      .then((r) => ouFalha("os itens obrigatórios para você", r)),
  ]);

  // As aulas vêm pelos módulos, numa ida: o curso não tem `item_id` na aula, e
  // perguntar por item seria uma consulta por curso.
  const aulas =
    modulos.length === 0
      ? []
      : ouFalha(
          "as aulas dos cursos",
          await supabase
            .from("academy_aulas")
            .select("id, modulo_id, duracao_minutos")
            .in(
              "modulo_id",
              modulos.map((m) => m.id),
            ),
        );

  const moduloDoItem = new Map(modulos.map((m) => [m.id, m.item_id]));
  const aulasPorItem = new Map<string, { id: string; duracao_minutos: number | null }[]>();
  for (const aula of aulas) {
    const item = moduloDoItem.get(aula.modulo_id);
    if (!item) continue;
    const lista = aulasPorItem.get(item) ?? [];
    lista.push({ id: aula.id, duracao_minutos: aula.duracao_minutos });
    aulasPorItem.set(item, lista);
  }

  // A versão de releitura é o MAIOR número entre as que exigem releitura, e é
  // a comparação que decide se a pendência volta. Nunca a corrente: uma
  // publicação leve não cobra de novo quem já leu.
  const releituraPorItem = new Map<string, number>();
  for (const v of versoes) {
    if (!v.exige_releitura) continue;
    const atual = releituraPorItem.get(v.item_id) ?? 0;
    if (v.numero_versao > atual) releituraPorItem.set(v.item_id, v.numero_versao);
  }

  const doItem = new Map<string, typeof progresso>();
  for (const p of progresso) {
    const lista = doItem.get(p.item_id) ?? [];
    lista.push(p);
    doItem.set(p.item_id, lista);
  }

  const obrigatorioPorItem = new Map<string, LinhaObrigatoria>(
    (obrigatorios as LinhaObrigatoria[]).map((o) => [o.item_id, o]),
  );

  return itens.map((item) => {
    const linhas = doItem.get(item.id) ?? [];
    const doItemTodo = linhas.find((l) => l.aula_id === null);
    const aulasDele = aulasPorItem.get(item.id) ?? [];

    let estado: EstadoDoItem;
    let vistos = 0;
    let total = 1;

    if (item.tipo === "playbook") {
      estado = estadoDoPlaybook(
        doItemTodo?.versao_confirmada ?? null,
        releituraPorItem.get(item.id) ?? null,
      );
      vistos = estado === "concluido" ? 1 : 0;
    } else if (item.tipo === "curso") {
      total = aulasDele.length;
      vistos = linhas.filter((l) => l.aula_id !== null && l.concluido).length;
      estado = estadoDoCurso(vistos, total);
    } else {
      vistos = doItemTodo?.concluido ? 1 : 0;
      estado = vistos === 1 ? "concluido" : "nao_iniciado";
    }

    const obrigatorio = obrigatorioPorItem.get(item.id);

    return {
      ...item,
      estado,
      vistos,
      total,
      percentual: percentual(vistos, total),
      duracaoMinutos:
        duracaoSomada(aulasDele.map((a) => a.duracao_minutos)) ??
        item.duracao_estimada_minutos,
      obrigatorio: Boolean(obrigatorio),
      prazo: obrigatorio?.prazo ?? null,
      vencido: obrigatorio?.vencido ?? false,
    };
  });
});

// ---------------------------------------------------------------------------
// UM ITEM
// ---------------------------------------------------------------------------

export type PlaybookAberto = {
  versaoCorrente: AcademyVersao | null;
  historico: AcademyVersao[];
  versaoConfirmada: number | null;
  versaoDeReleitura: number | null;
};

export type CursoAberto = {
  modulos: (AcademyModulo & { aulas: AcademyAula[] })[];
  vistas: Set<string>;
};

export type ItemAberto = {
  item: AcademyItem;
  estado: EstadoDoItem;
  vistos: number;
  total: number;
  playbook: PlaybookAberto | null;
  arquivo: AcademyArquivo | null;
  arquivoAssinado: string | null;
  interativo: EbookInterativo | null;
  curso: CursoAberto | null;
};

export type EbookInterativo = {
  capitulos: AcademyCapitulo[];
  /** As CHAVES dos capítulos já lidos — é isso que a página entende. */
  lidos: string[];
  /** O que a página chama de `checks`: id do item marcado → 1. */
  checks: Record<string, number>;
  versao: number;
  versaoConfirmada: number | null;
  versaoDeReleitura: number | null;
  notasDaVersao: string | null;
};

async function anexoDoItem(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  itemId: string,
): Promise<{ arquivo: AcademyArquivo | null; arquivoAssinado: string | null }> {
  const arquivos = ouFalha(
    "o anexo do item",
    await supabase
      .from("academy_arquivos")
      .select("*")
      .eq("item_id", itemId)
      .order("created_at", { ascending: false })
      .limit(1),
  );

  const arquivo = arquivos[0] ?? null;
  const assinadas = await assinarArquivos(BUCKET_DO_ACERVO, [arquivo?.url ?? null]);

  return { arquivo, arquivoAssinado: enderecoDaArte(arquivo?.url ?? null, assinadas) };
}

export async function abrirItem(
  slug: string,
  usuarioId: string,
): Promise<ItemAberto | null> {
  const supabase = await criarClienteServidor();

  const achados = ouFalha(
    "o item do Full Academy",
    await supabase.from("academy_items").select("*").eq("slug", slug).limit(1),
  );
  const item = achados[0];
  if (!item) return null;

  const progresso = ouFalha(
    "o seu progresso neste item",
    await supabase
      .from("academy_progresso")
      .select("aula_id, capitulo_id, concluido, versao_confirmada")
      .eq("user_id", usuarioId)
      .eq("item_id", item.id),
  );
  // A LINHA DO ITEM INTEIRO AGORA PEDE AS DUAS CONDIÇÕES, e sem a segunda ela
  // acharia a primeira linha de CAPÍTULO — que também tem `aula_id` nulo — e o
  // playbook passaria a ler a versão confirmada de um capítulo que não existe
  // nele. É a mesma segunda condição que o índice da 0102 ganhou.
  const doItemTodo = progresso.find(
    (p) => p.aula_id === null && p.capitulo_id === null,
  );

  if (item.tipo === "playbook") {
    const historico = ouFalha(
      "o histórico de versões",
      await supabase
        .from("academy_playbook_versoes")
        .select("*")
        .eq("item_id", item.id)
        .order("numero_versao", { ascending: false }),
    );
    const releitura =
      historico.filter((v) => v.exige_releitura).map((v) => v.numero_versao)[0] ?? null;
    const confirmada = doItemTodo?.versao_confirmada ?? null;
    const estado = estadoDoPlaybook(confirmada, releitura);

    const anexo = await anexoDoItem(supabase, item.id);

    return {
      item,
      estado,
      vistos: estado === "concluido" ? 1 : 0,
      total: 1,
      playbook: {
        versaoCorrente: historico[0] ?? null,
        historico,
        versaoConfirmada: confirmada,
        versaoDeReleitura: releitura,
      },
      arquivo: anexo.arquivo,
      arquivoAssinado: anexo.arquivoAssinado,
      interativo: null,
      curso: null,
    };
  }

  if (item.tipo === "ebook") {
    const arquivos = ouFalha(
      "o arquivo do e-book",
      await supabase
        .from("academy_arquivos")
        .select("*")
        .eq("item_id", item.id)
        .order("created_at", { ascending: false })
        .limit(1),
    );
    const feito = Boolean(doItemTodo?.concluido);
    const arquivo = arquivos[0] ?? null;

    const assinadas = await assinarArquivos(BUCKET_DO_ACERVO, [arquivo?.url ?? null]);

    // O PDF PARA AQUI, e o `return` adiantado e o que evita quatro consultas
    // para um e-book que nao tem capitulo nenhum.
    if (!arquivo || arquivo.formato !== "html_interativo") {
      return {
        item,
        estado: feito ? "concluido" : "nao_iniciado",
        vistos: feito ? 1 : 0,
        total: 1,
        playbook: null,
        arquivo,
        arquivoAssinado: enderecoDaArte(arquivo?.url ?? null, assinadas),
        interativo: null,
        curso: null,
      };
    }

    const capitulos = ouFalha(
      "os capítulos do e-book",
      await supabase
        .from("academy_ebook_capitulos")
        .select("*")
        .eq("item_id", item.id)
        .order("ordem", { ascending: true }),
    );

    // AS CHAVES, E NÃO OS IDS, é o que volta para a página: o contrato entre
    // os dois lados é a `chave` do capítulo dentro do HTML. Mandar o uuid
    // faria a página procurar um capítulo que ela não tem.
    const porId = new Map(capitulos.map((c) => [c.id, c.chave]));
    const lidos = progresso
      .filter((p) => p.capitulo_id && p.concluido)
      .map((p) => porId.get(p.capitulo_id!))
      .filter((c): c is string => Boolean(c));

    const marcados = ouFalha(
      "os seus checklists do e-book",
      await supabase
        .from("academy_ebook_checklists")
        .select("*")
        .eq("item_id", item.id)
        .eq("versao", arquivo.versao),
    );

    const checks: Record<string, number> = {};
    for (const bloco of marcados) {
      for (const id of bloco.itens_marcados) checks[id] = 1;
    }

    // A VERSÃO DE RELEITURA É A MAIOR MARCADA, e não a mais nova: quem
    // confirmou a v3 não é cobrado pela v2 que exigia releitura, porque a v3
    // veio depois dela. É a mesma conta do playbook, do lado do arquivo.
    const releitura = ouFalha(
      "as versões do e-book",
      await supabase
        .from("academy_arquivos")
        .select("versao")
        .eq("item_id", item.id)
        .eq("exige_releitura", true)
        .order("versao", { ascending: false })
        .limit(1),
    );

    const total = capitulos.length;
    const estado: EstadoDoItem = feito
      ? "concluido"
      : lidos.length > 0
        ? "em_andamento"
        : "nao_iniciado";

    return {
      item,
      estado,
      vistos: feito ? total : lidos.length,
      total: Math.max(total, 1),
      playbook: null,
      arquivo,
      arquivoAssinado: enderecoDaArte(arquivo.url, assinadas),
      interativo: {
        capitulos,
        lidos,
        checks,
        versao: arquivo.versao,
        versaoConfirmada: doItemTodo?.versao_confirmada ?? null,
        versaoDeReleitura: releitura[0]?.versao ?? null,
        notasDaVersao: arquivo.notas_mudanca,
      },
      curso: null,
    };
  }

  const modulos = ouFalha(
    "os módulos do curso",
    await supabase
      .from("academy_modulos")
      .select("*")
      .eq("item_id", item.id)
      .order("ordem"),
  );

  const aulas =
    modulos.length === 0
      ? []
      : ouFalha(
          "as aulas do curso",
          await supabase
            .from("academy_aulas")
            .select("*")
            .in(
              "modulo_id",
              modulos.map((m) => m.id),
            )
            .order("ordem"),
        );

  const vistas = new Set(
    progresso.filter((p) => p.aula_id !== null && p.concluido).map((p) => p.aula_id as string),
  );

  // O ANEXO DO CURSO é a apostila ao lado das aulas, e não uma aula: quem
  // conta progresso aqui são as aulas, e o anexo fica fora da conta de
  // propósito — somá-lo faria "12 de 13" num curso de doze aulas.
  const anexo = await anexoDoItem(supabase, item.id);

  return {
    item,
    estado: estadoDoCurso(vistas.size, aulas.length),
    vistos: vistas.size,
    total: aulas.length,
    playbook: null,
    arquivo: anexo.arquivo,
    arquivoAssinado: anexo.arquivoAssinado,
    interativo: null,
    curso: {
      modulos: modulos.map((m) => ({
        ...m,
        aulas: aulas.filter((a) => a.modulo_id === m.id),
      })),
      vistas,
    },
  };
}

export async function minhaAnotacao(
  itemId: string,
  aulaId: string | null,
  usuarioId: string,
): Promise<string> {
  const supabase = await criarClienteServidor();
  let consulta = supabase
    .from("academy_anotacoes")
    .select("texto")
    .eq("user_id", usuarioId)
    .eq("item_id", itemId);
  consulta = aulaId ? consulta.eq("aula_id", aulaId) : consulta.is("aula_id", null);

  const linhas = ouFalha("a sua anotação", await consulta.limit(1));
  return linhas[0]?.texto ?? "";
}

// ---------------------------------------------------------------------------
// A BUSCA DO MÓDULO
// ---------------------------------------------------------------------------

export type AchadoDaBusca = ItemDoAcervo & {
  /** O trecho onde o termo casou, com reticências. `null` quando casou só no
   *  título — aí a tela mostra o resumo. */
  trecho: string | null;
};

// ---------------------------------------------------------------------------
// A GESTÃO
// ---------------------------------------------------------------------------

export type LinhaDoAcompanhamento = {
  user_id: string;
  pessoa: string;
  funcao: string | null;
  item_id: string;
  item: string;
  tipo: AcademyTipo;
  estado: EstadoDoItem;
  prazo: string | null;
  vencido: boolean;
};

export async function acompanhamentoDaEquipe(): Promise<LinhaDoAcompanhamento[]> {
  const supabase = await criarClienteServidor();
  const linhas = ouFalha(
    "o acompanhamento da formação",
    await supabase.rpc("academy_acompanhamento"),
  );
  return linhas.map((l) => ({ ...l, estado: ehEstadoDoItem(l.estado) }));
}

