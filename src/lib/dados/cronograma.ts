import "server-only";

import { campanhasDoCliente, entregaveisDaCampanha } from "@/lib/dados/campanhas";
import { itensDoPortal } from "@/lib/dados/portal";
import { postsDoMes } from "@/lib/dados/posts";
import { emArvore, folhas } from "@/lib/dominio/campanhas";
import type { ItemDoCronograma } from "@/lib/dominio/cronograma";
import { deslocarMes } from "@/lib/dominio/posts";

export async function cronogramaDoMes(
  mes: string,
  base: string,
  clienteId?: string,
): Promise<ItemDoCronograma[]> {
  const primeiro = `${mes}-01`;
  const depoisDoFim = `${deslocarMes(mes, 1)}-01`;
  const noMes = (dia: string | null): dia is string =>
    !!dia && dia >= primeiro && dia < depoisDoFim;

  const [posts, campanhas, materiais] = await Promise.all([
    postsDoMes(mes, clienteId),
    campanhasDoCliente(clienteId),
    itensDoPortal(clienteId),
  ]);

  const itens: ItemDoCronograma[] = [];

  for (const post of posts) {
    const entregue = post.enviadoEm?.slice(0, 10) ?? null;
    if (!noMes(entregue)) continue;
    itens.push({
      id: `post-${post.id}`,
      frente: "social",
      titulo: post.tema,
      contexto: post.dataPublicacao
        ? `vai ao ar em ${post.dataPublicacao.slice(8, 10)}/${post.dataPublicacao.slice(5, 7)}` +
          (post.horario ? ` às ${post.horario}` : "")
        : null,
      dia: entregue,
      status: post.status,
      caminho: `${base}/social-media/${post.id}`,
    });
  }

  const porCampanha = await Promise.all(
    campanhas.map(async (campanha) => ({
      campanha,
      itens: folhas(emArvore(await entregaveisDaCampanha(campanha.id))),
    })),
  );

  for (const { campanha, itens: pecas } of porCampanha) {
    for (const peca of pecas) {
      if (!noMes(peca.prazo)) continue;
      itens.push({
        id: `entregavel-${peca.id}`,
        frente: "campanha",
        titulo: peca.nome,
        contexto: campanha.nome,
        dia: peca.prazo,
        status: peca.status,
        caminho: `${base}/campanhas/${campanha.id}/${peca.id}`,
      });
    }
  }

  for (const material of materiais) {
    if (material.tipo !== "subtask") continue;
    if (!noMes(material.prazo)) continue;
    itens.push({
      id: `material-${material.conteudoId}`,
      frente: "demanda",
      titulo: material.titulo,
      contexto: material.demanda || null,
      dia: material.prazo,
      status: material.status,
      caminho: material.caminho
        ? `${base}${material.caminho}`
        : `${base}/aprovacoes`,
    });
  }

  return itens;
}
