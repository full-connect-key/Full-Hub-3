import "server-only";

// PELO ALIAS, nunca por caminho relativo: o gerador de protótipo troca estes
// quatro módulos por stubs pelo `paths` do TypeScript, e um `./portal`
// escaparia da troca.
//
// **E ESTE ARQUIVO NÃO FALA COM O BANCO**, de propósito: as duas leituras que
// faltavam foram para os módulos que já leem aquelas tabelas. Com um
// `criarClienteServidor()` aqui, o protótipo precisaria de um stub DESTE
// arquivo — e aí a imagem passaria a conferir o stub em vez da agregação de
// verdade, que é exatamente onde o bug da duplicata do cronograma se
// escondeu.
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

/**
 * O QUE JÁ FOI APROVADO, com o arquivo quando existe um.
 *
 * ---------------------------------------------------------------------------
 * **Ela parte de `itensDoPortal`, que já agrega as três frentes** — e não de
 * três consultas novas: uma segunda leitura nomeando as mesmas colunas seria
 * o quarto lugar decidindo o que o cliente enxerga, e o que vaza é sempre o
 * quarto. Quem recorta continua sendo a RLS.
 *
 * **Aqui a função é lida INTEIRA, ao contrário do cronograma.** Lá a fatia
 * existe porque a data de cada frente quer dizer coisas diferentes; aqui não
 * há data decidindo nada — a pergunta é "o que ficou pronto", e ela é a mesma
 * para as três.
 * ---------------------------------------------------------------------------
 */
export async function arquivosDaBiblioteca(
  base: string,
  clienteId?: string,
): Promise<ArquivoDaBiblioteca[]> {
  const aprovados = (await itensDoPortal(clienteId)).filter(
    (item) => item.status === "aprovado",
  );
  if (aprovados.length === 0) return [];

  /* ------------------------------------------ os arquivos de cada frente --
     O POST NÃO TEM DOWNLOAD, e é decisão escrita do produto: quem publica é
     a agência, e o que o cliente leva é a peça no ar, não o arquivo. O que
     ele ganha aqui é o link para a peça, onde a arte abre grande e o
     carrossel inteiro está.

     A PEÇA DE CAMPANHA tem: ela é o PDF de impressão, o AI aberto, o JPG de
     conferência — o material que alguém vai procurar semanas depois. O nome
     do arquivo vem da própria peça.

     O MATERIAL DE DEMANDA entrega por `subtask_entregas`, e ali cada linha
     já é um endereço: às vezes um arquivo do bucket, às vezes um link do
     Drive. `assinarArquivos` deixa passar o que começa com `http`, então as
     duas formas atravessam o mesmo caminho. */
  // OS IDS DE CONTEÚDO POR FRENTE.
  const porFrente0 = (tipo: string) =>
    aprovados.filter((item) => item.tipo === tipo).map((item) => item.conteudoId);

  const idsDeSubtarefas = porFrente0("subtask");

  const entregas = await entregasDasEtapas(idsDeSubtarefas);

  const idsDeEntregaveis = porFrente0("deliverable");

  const pecas = await arquivosDasPecas(idsDeEntregaveis);

  const porEntregavel = new Map(pecas.map((p) => [p.id, p]));

  /* ------------------------------------------------- a vertente de cada um --
     UMA IDA, pelas TRÊS frentes (migration 0119). Ela não sai de
     `itensDoPortal`, e a escolha é de custo: aquela função serve também a tela
     inicial, a fila e o cronograma, e nenhuma delas recorta por vertente — a
     chamada ali seria uma ida ao banco a mais em toda visita ao portal para
     responder uma pergunta que só esta tela faz.

     E ela é RPC porque **o cliente não enxerga `tasks`**: a razão inteira está
     em `vertenteDosMateriais()`, e ela é a pegadinha que a 0090 e a 0091
     pagaram. */
  const vertentes = await vertenteDosMateriais({
    subtasks: idsDeSubtarefas,
    posts: porFrente0("post"),
    entregaveis: idsDeEntregaveis,
  });

  // AS ASSINATURAS VÃO EM BLOCO, uma ida por BUCKET — e cada caminho vai no
  // bucket dele. Mandar todos para os três resolveria igual (o que não é do
  // bucket volta ausente) e pagaria três assinaturas por arquivo para
  // esconder de quem lê depois qual arquivo mora onde.
  //
  // **A MINIATURA NÃO ESTÁ MAIS AQUI**, e a ausência é o conserto: ela sai de
  // `itensDoPortal()` já assinada, para as CINCO telas e não só para esta. Era
  // esta a única que assinava, e por isso era a única em que a arte aparecia.
  // Repetir a assinatura aqui seria um no-op (o endereço já pronto não entra
  // no lote) e a segunda verdade sobre quem assina o quê.
  // O NOME DA VERTENTE entra na pasta do social (0200): a conta com duas
  // vertentes tem dois socials no mês, e cada um vira a sua pasta.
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
    // `task-arquivos`, que é o bucket da demanda: o arquivo entregue segue a
    // convenção `entregas/<subtask_id>/<nome>` desde a 0007, e é por ela que
    // a policy do Storage decide, por etapa, se o cliente pode abri-lo. Hoje
    // a tela de produção só anexa LINK — e por isso quase tudo aqui passa
    // direto, sem assinatura —, mas a porta do arquivo existe no banco desde
    // então, e assinar o que vier dela é o que faz esta tela não precisar
    // mudar no dia em que ela for usada.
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

  /* UMA ENTREGA DE DEMANDA COM QUATRO ARQUIVOS SÃO QUATRO MATERIAIS. Relato
     do usuário: "aqui só aparece 1 arquivo, sendo que eram 4". O cartão saía
     um por ETAPA e levava só o primeiro arquivo dela; os outros três não
     tinham por onde ser baixados. Agora cada arquivo é um cartão, com o nome
     dele, e a etapa vira o contexto. */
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
