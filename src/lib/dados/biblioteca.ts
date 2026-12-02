import "server-only";

import { arquivosDasPecas, urlsDosArquivos } from "@/lib/dados/campanhas";
import { assinarArquivos } from "@/lib/dados/conteudo";
import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import { entregasDasEtapas, itensDoPortal } from "@/lib/dados/portal";
import { vertenteDosMateriais, vertentesDasContas } from "@/lib/dados/vertentes";
import type { ArquivoDaBiblioteca } from "@/lib/dominio/biblioteca";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

/**
 * A PASTA de um item: o mês do post (pela data de publicação, que é o `prazo`
 * do post quando não há prazo de aprovação), a campanha da peça, ou a demanda.
 */
function pastaDoItem(item: {
  tipo: string;
  prazo: string | null;
  enviadoEm: string | null;
  demanda: string;
}): string {
  if (item.tipo === "post") {
    const data = item.prazo ?? item.enviadoEm;
    if (!data) return "Social · sem data";
    const mes = format(parseISO(data), "MMMM yyyy", { locale: ptBR });
    return `Social · ${mes.charAt(0).toUpperCase()}${mes.slice(1)}`;
  }
  return item.demanda || "Outros materiais";
}

export async function arquivosDaBiblioteca(
  base: string,
  clienteId?: string,
): Promise<ArquivoDaBiblioteca[]> {
  const aprovados = (await itensDoPortal(clienteId)).filter(
    (item) => item.status === "aprovado",
  );
  if (aprovados.length === 0) return [];

  const porFrente0 = (tipo: string) =>
    aprovados.filter((item) => item.tipo === tipo).map((item) => item.conteudoId);

  const idsDeSubtarefas = porFrente0("subtask");

  const entregas = await entregasDasEtapas(idsDeSubtarefas);

  const idsDeEntregaveis = porFrente0("deliverable");

  const pecas = await arquivosDasPecas(idsDeEntregaveis);

  const porEntregavel = new Map(pecas.map((p) => [p.id, p]));

  const vertentes = await vertenteDosMateriais({
    subtasks: idsDeSubtarefas,
    posts: porFrente0("post"),
    entregaveis: idsDeEntregaveis,
  });

  const nomeDaVertente = new Map(
    [...(await vertentesDasContas([...new Set(aprovados.map((a) => a.clienteId))])).values()]
      .flat()
      .map((v) => [v.id, v.nome]),
  );

  const supabase = await criarClienteServidor();
  const ligadas = idsDeSubtarefas.length
    ? ouFalha(
        "a campanha de cada material",
        await supabase.rpc("campanha_das_etapas", { p_ids: idsDeSubtarefas }),
      )
    : [];
  const campanhaDaEtapa = new Map(ligadas.map((l) => [l.subtask_id, l.campanha]));

  const [dosArquivos, dasEntregas] = await Promise.all([
    urlsDosArquivos(pecas.map((p) => p.arte_url)),
    assinarArquivos("task-arquivos", entregas.map((e) => e.url)),
  ]);

  const endereco = (
    caminho: string | null,
    mapa: Record<string, string>,
  ): string | null => {
    if (!caminho) return null;
    // O ENDEREÇO JÁ PRONTO PASSA DIRETO, que é o caso do link do Drive: o
    // mapa de assinatura só tem o que veio de bucket.
    if (/^https?:\/\//i.test(caminho)) return caminho;
    return mapa[caminho] ?? null;
  };

  const umPorArquivo = (
    base: ArquivoDaBiblioteca,
    item: (typeof aprovados)[number],
  ): ArquivoDaBiblioteca[] => {
    const daEtapa = entregas.filter((e) => e.subtask_id === item.conteudoId);
    if (daEtapa.length <= 1) return [base];
    return daEtapa.map((entrega, i): ArquivoDaBiblioteca => {
      const href = endereco(entrega.url, dasEntregas);
      const nome = entrega.nome ?? `${item.titulo} ${i + 1}`;
      return {
        ...base,
        id: `${base.id}-${i}`,
        titulo: nome,
        contexto: [item.titulo, item.demanda].filter(Boolean).join(" · "),
        miniatura:
          href &&
          /\.(png|jpe?g|webp|gif|avif)$/i.test(entrega.nome ?? entrega.url)
            ? href
            : null,
        arquivo: href ? { href, nome } : null,
      };
    });
  };

  return aprovados.flatMap((item): ArquivoDaBiblioteca[] => {
    const peca =
      item.tipo === "deliverable" ? porEntregavel.get(item.conteudoId) : null;
    const entrega =
      item.tipo === "subtask"
        ? entregas.find((e) => e.subtask_id === item.conteudoId)
        : null;

    const arquivo = peca
      ? (() => {
          const href = endereco(peca.arte_url, dosArquivos);
          return href
            ? { href, nome: peca.arquivo_nome ?? item.titulo }
            : null;
        })()
      : entrega
        ? (() => {
            const href = endereco(entrega.url, dasEntregas);
            return href ? { href, nome: entrega.nome ?? item.titulo } : null;
          })()
        : null;

    const id = `${item.tipo}-${item.conteudoId}`;

    const material: ArquivoDaBiblioteca = {
      id,
      clienteId: item.clienteId,
      // A MESMA CHAVE dos dois lados, e é ela que dispensa um segundo mapa.
      vertenteId: vertentes.get(id) ?? null,
      frente:
        item.tipo === "post"
          ? "social"
          : item.tipo === "deliverable"
            ? "campanha"
            : "demanda",
      titulo: item.titulo,
      contexto: item.demanda || null,
      pasta: (() => {
        const base = pastaDoItem(item);
        const v = vertentes.get(id);
        return item.tipo === "post" && v && nomeDaVertente.has(v)
          ? `${base} · ${nomeDaVertente.get(v)}`
          : base;
      })(),
      enviadoEm: item.enviadoEm,
      // JÁ ASSINADA em `itensDoPortal()`, para as cinco telas de uma vez.
      miniatura: item.miniatura,
      caminho: item.caminho ? `${base}${item.caminho}` : null,
      arquivo,
    };
    if (item.tipo !== "subtask") return [material];

    // O MATERIAL DE UMA DEMANDA LIGADA A UMA CAMPANHA É DA CAMPANHA (0169): a
    // frente muda — então o filtro "Campanhas" o traz — e o nome dela entra
    // no contexto, que é onde a busca procura.
    const campanha = campanhaDaEtapa.get(item.conteudoId);
    const daCampanha: ArquivoDaBiblioteca = campanha
      ? {
          ...material,
          frente: "campanha",
          pasta: campanha,
          contexto: [campanha, material.contexto].filter(Boolean).join(" · "),
        }
      : material;
    return umPorArquivo(daCampanha, item).map((arquivo) =>
      campanha && !(arquivo.contexto ?? "").startsWith(campanha)
        ? { ...arquivo, contexto: `${campanha} · ${arquivo.contexto ?? ""}` }
        : arquivo,
    );
  });
}
