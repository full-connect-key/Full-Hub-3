import { notFound } from "next/navigation";

import { ehKV, visiveisNoPortal } from "@/lib/dominio/campanhas";
import {
  DetalheDoConteudo,
  dataLonga,
  type ModeloDoConteudo,
} from "@/components/portal/telas/detalhe-do-conteudo";
import { doEntregavel } from "@/lib/aprovacoes/conteudo";
import {
  entregaveisDaCampanha,
  obterCampanha,
  obterEntregavel,
  urlsDosArquivos,
  versoesDoEntregavel,
  arquivosParaDecidir,
} from "@/lib/dados/campanhas";
import { comentariosDe, enderecoDaArte } from "@/lib/dados/conteudo";
import { emArvore, type EntregavelDoPortal } from "@/lib/dominio/campanhas";

export async function DetalheDoEntregavel({
  entregavelId,
  campanhaId,
  base,
  clienteId,
  comoEquipe,
  nomeDaEmpresa,
  agora,
}: {
  entregavelId: string;
  campanhaId: string;
  base: string;
  clienteId: string | null;
  comoEquipe: boolean;
  nomeDaEmpresa: string;
  agora: string;
}) {
  const [item, campanha] = await Promise.all([
    obterEntregavel(entregavelId),
    obterCampanha(campanhaId, clienteId ?? undefined),
  ]);

  // 404 E NÃO 403, como no post. E a checagem da campanha não é zelo a mais:
  // sem ela, o id de um entregável de OUTRA campanha do mesmo cliente abriria
  // por esta rota, com o cabeçalho dizendo uma campanha e o conteúdo sendo de
  // outra.
  if (!item || !campanha || item.campanhaId !== campanha.id) notFound();
  // A peça oculta do portal não abre no portal, nem pelo endereço direto.
  if (item.visivelNoPortal === false) notFound();

  const [versoes, comentarios, irmaos, paraDecidir] = await Promise.all([
    // Antes de liberada, nenhuma imagem da peça chega ao cliente.
    item.enviadoEm ? versoesDoEntregavel(item.id) : Promise.resolve([]),
    comentariosDe(doEntregavel(item.id)),
    entregaveisDaCampanha(campanha.id).then(visiveisNoPortal),
    item.enviadoEm
      ? arquivosParaDecidir(item.id, item.versaoAtual)
      : Promise.resolve([]),
  ]);

  const arquivos = await urlsDosArquivos([
    item.enviadoEm ? item.arteUrl : null,
    ...versoes.map((v) => v.arteUrl),
    // TODOS os arquivos de cada versão, e não só a capa: ver `artesDaVersao`.
    ...versoes.flatMap((v) => v.arquivos),
  ]);

  const arquivo = enderecoDaArte(
    item.enviadoEm ? item.arteUrl : null,
    arquivos,
  );

  const artesDaVersao = (
    versoes.find((v) => v.numero === item.versaoAtual)?.arquivos ?? []
  )
    .map((caminho) => enderecoDaArte(caminho, arquivos))
    .filter((endereco): endereco is string => Boolean(endereco));
  const arvore = emArvore(irmaos);
  const grupo = item.paiId
    ? (irmaos.find((i) => i.id === item.paiId) ?? null)
    : null;

  const { anterior, proximo, posicao, total } = vizinhosDe(
    item,
    grupo
      ? (arvore.find((no) => no.item.id === grupo.id)?.filhos ?? [])
      : arvore.map((no) => no.item),
  );

  const linkDo = (vizinho: EntregavelDoPortal | null) =>
    vizinho ? `${base}/${campanha.id}/${vizinho.id}` : null;

  const modelo: ModeloDoConteudo = {
    conteudo: doEntregavel(item.id),
    titulo: item.nome,
    // A LINHAGEM, e não a data: um entregável não tem data de publicação, e o
    // que situa a pessoa é de que campanha e de que frente ele veio.
    linhaDeContexto: grupo ? `${campanha.nome} › ${grupo.nome}` : campanha.nome,
    status: item.status,
    propriedades: [
      { rotulo: "Campanha", valor: campanha.nome },
      ...(grupo ? [{ rotulo: "Frente", valor: grupo.nome }] : []),
      { rotulo: "Arquivo", valor: item.arquivoNome ?? "—" },
      { rotulo: "Versão", valor: String(item.versaoAtual) },
      {
        rotulo: "Prazo",
        valor: item.prazo ? dataLonga(item.prazo) : "Sem prazo definido",
      },
    ],
    texto: ehKV(item.nome)
      ? { titulo: "Defesa do KV", rotulo: "a defesa", corpo: item.descricao }
      : { titulo: "Descrição", rotulo: "a descrição", corpo: item.descricao },
    artes: artesDaVersao.length > 0 ? artesDaVersao : arquivo ? [arquivo] : [],
    versaoAtual: item.versaoAtual,
    download: arquivo
      ? { href: arquivo, nome: item.arquivoNome ?? item.nome }
      : null,
    rodadaPendenteId: item.rodadaPendenteId,
    arquivosParaDecidir: paraDecidir.map((a) => ({
      ...a,
      url: enderecoDaArte(a.caminho, arquivos),
    })),
    decididoPor: item.decididoPor,
    decididoEm: item.decididoEm,
    recebidoEm: item.enviadoEm,
    decisaoPedidaEm: item.decisaoPedidaEm,
    voltar: {
      href: `${base}/${campanha.id}`,
      rotulo: "Voltar à campanha",
    },
    vizinhos: {
      anterior: linkDo(anterior),
      proximo: linkDo(proximo),
      posicao,
      total,
    },
    rotuloDosVizinhos: grupo
      ? `Outros materiais de ${grupo.nome}`
      : "Outros materiais da campanha",
  };

  return (
    <DetalheDoConteudo
      modelo={modelo}
      versoes={versoes}
      comentarios={comentarios}
      artes={arquivos}
      agora={agora}
      nomeDaEmpresa={nomeDaEmpresa}
      comoEquipe={comoEquipe}
    />
  );
}

function vizinhosDe(item: EntregavelDoPortal, irmaos: EntregavelDoPortal[]) {
  const indice = irmaos.findIndex((i) => i.id === item.id);
  return {
    anterior: indice > 0 ? irmaos[indice - 1] : null,
    proximo:
      indice >= 0 && indice < irmaos.length - 1 ? irmaos[indice + 1] : null,
    // O CONTADOR É DO RECORTE QUE AS SETAS PERCORREM, e aqui ele é o GRUPO
    // quando a peça está dentro de um: "3 de 6 do Enxoval" é o que a pessoa
    // está conferindo, e contar a campanha inteira daria um número que as
    // setas não alcançam.
    posicao: indice >= 0 ? indice + 1 : null,
    total: irmaos.length,
  };
}
