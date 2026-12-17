import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowRight, PartyPopper } from "lucide-react";

import { CartaoDeItem } from "@/components/portal/cartao-de-item";
import { cn } from "@/lib/utils";
import { CartaoDeNumero } from "@/components/shared/cartao-de-numero";
import { StatusBadge } from "@/components/shared/status-badge";
import { BarraDeProgresso } from "@/components/shared/barra-de-progresso";
import { CapaDoCartao } from "@/components/shared/capa-do-cartao";
import { identidadeDoPortal } from "@/lib/dados/clientes";
import {
  demandasDoPortal,
  pastasDoPortal,
  trabalhosDasCampanhas,
} from "@/lib/dados/demandas-do-portal";
import { PastasDasDemandas } from "@/components/portal/pastas-das-demandas";
import { IdentidadeDoCliente } from "@/components/portal/identidade-do-cliente";
import { SocialQueChegou } from "@/components/portal/social-que-chegou";
import { EscopoDoMes } from "@/components/portal/escopo-do-mes";
import {
  campanhasDoCliente,
  entregaveisDaCampanha,
} from "@/lib/dados/campanhas";
import { obterMinhasEmpresas } from "@/lib/dados/clientes";
import { escopoDasContas } from "@/lib/dados/escopo";
import { mesesDeSocialDoCliente } from "@/lib/dados/posts";
import { meusPedidos } from "@/lib/dados/solicitacoes";
import {
  atividadeRecente,
  itensDoPortal,
  prazosDoPortal,
  registrarAcesso,
} from "@/lib/dados/portal";
import {
  emArvore,
  esperandoOCliente,
  folhas,
  periodoCurto,
  progresso,
  visiveisNoPortal,
} from "@/lib/dominio/campanhas";
import { competenciaDeAgora } from "@/lib/dominio/escopo";
import { ordenarPorUrgencia, progressoDoMaterial } from "@/lib/dominio/portal";
import { ANCORAS, ancora } from "@/lib/tour/ancoras";

export async function InicioDoPortal({
  base,
  clienteId,
  comoEquipe,
  nome,
}: {
  base: string;
  clienteId: string | null;
  comoEquipe: boolean;
  /** Primeiro nome de quem está lendo. Vazio na visualização da equipe. */
  nome: string;
}) {
  const { hoje } = prazosDoPortal();

  // AS DEMANDAS ABERTAS DA CONTA (0160). Para a equipe sem conta escolhida a
  // função devolve vazio, e o bloco some.
  const demandas = await demandasDoPortal(clienteId);
  // A DEMANDA LIGADA A UMA CAMPANHA (0166) MORA DENTRO DELA — pedido do
  // usuário: ela para de aparecer solta aqui e aparece só na tela da campanha
  // ("Outros trabalhos desta campanha"). O material dela continua na fila de
  // aprovações e no "esperando você".
  const demandasSoltas = demandas.filter((d) => !d.campanhaId);
  // AS PASTAS DA CONTA (0193): o cliente organiza as demandas em pastas.
  // Para o cliente sem `?empresa=`, a conta é a que ele enxerga — uma só desde
  // a 0192 (a escolhida); com mais de uma, as pastas esperam a escolha.
  const contaDasPastas =
    clienteId ??
    (comoEquipe
      ? null
      : await obterMinhasEmpresas().then((e) =>
          e.length === 1 ? e[0].id : null,
        ));
  const { pastas, pastaDaDemanda } = await pastasDoPortal(contaDasPastas);
  // O ANDAMENTO DAS CAMPANHAS FEITAS DE TRABALHOS LIGADOS (0195).
  const trabalhosPorCampanha = await trabalhosDasCampanhas(contaDasPastas);

  const [itens, atividade, campanhas, identidade, mesesDeSocial, pedidos] =
    await Promise.all([
      itensDoPortal(clienteId ?? undefined),
      atividadeRecente(clienteId ?? undefined, comoEquipe),
      campanhasDoCliente(clienteId ?? undefined),
      identidadeDoPortal(clienteId ?? undefined),
      // UMA IDA A MAIS, no mesmo `Promise.all`: a contagem do que espera sai
      // do SQL (0100), então o bloco não custa uma consulta por mês nem uma
      // soma em TypeScript que divergiria da que a aba de Social mostra.
      mesesDeSocialDoCliente(clienteId ?? undefined),
      // OS PEDIDOS ENTRAM NO MESMO `Promise.all` porque um dos quatro números
      // do topo é sobre eles — e é o único que a lista desta tela não
      // responde de jeito nenhum: ela é sobre o que a Full ENVIOU, e o pedido
      // é o que o cliente PEDIU.
      meusPedidos(clienteId ?? undefined),
    ]);

  const ativas = campanhas
    .filter((c) => c.status === "ativa" || c.status === "planejamento")
    .sort((a, b) => a.dataFim.localeCompare(b.dataFim));

  const comProgresso = await Promise.all(
    ativas.map(async (campanha) => {
      const itensDela = folhas(
        emArvore(visiveisNoPortal(await entregaveisDaCampanha(campanha.id))),
      );
      return {
        campanha,
        conta: progresso(itensDela),
        esperando: esperandoOCliente(itensDela),
      };
    }),
  );

  // O acesso fica registrado por empresa: quem responde por duas contas entrou
  // nas duas. A equipe NÃO registra aqui — a visita dela vira linha em
  // `client_portal_views`, no layout de /portal/{slug}, e a policy de
  // `client_access_log` recusaria a escrita de quem não é do cliente.
  if (!comoEquipe) {
    const empresas = await obterMinhasEmpresas();
    await Promise.all(
      empresas.map((empresa) => registrarAcesso(empresa.id, "login")),
    );
  }

  const empresasDoEscopo = clienteId
    ? [{ id: clienteId, nome_empresa: identidade?.nome ?? "" }]
    : await obterMinhasEmpresas();
  const mesDoEscopo = competenciaDeAgora();
  const escopoPorConta = await escopoDasContas(
    empresasDoEscopo.map((e) => e.id),
    mesDoEscopo,
  );

  const pendentes = itens
    .filter((i) => i.status === "em_aprovacao")
    .sort(ordenarPorUrgencia);

  // O material de demanda já aparece no box do projeto dele.
  const pendentesForaDosProjetos =
    demandas.length > 0
      ? pendentes.filter((i) => i.tipo !== "subtask")
      : pendentes;

  const inicioDoMes = `${hoje.slice(0, 7)}-01`;
  const aprovadosNoMes = itens.filter(
    (i) => i.status === "aprovado" && (i.enviadoEm ?? "") >= inicioDoMes,
  ).length;

  const mesPassado = (() => {
    const [ano, mes] = inicioDoMes.split("-").map(Number);
    const anterior =
      mes === 1
        ? `${ano - 1}-12`
        : `${ano}-${String(mes - 1).padStart(2, "0")}`;
    return { inicio: `${anterior}-01`, fim: inicioDoMes };
  })();
  const aprovadosNoMesPassado = itens.filter(
    (i) =>
      i.status === "aprovado" &&
      (i.enviadoEm ?? "") >= mesPassado.inicio &&
      (i.enviadoEm ?? "") < mesPassado.fim,
  ).length;

  // EM ANDAMENTO é tudo o que está com a Full — inclusive o que voltou para
  // ajuste e o que parou esperando informação. Do lado de cá da porta, os três
  // dizem a mesma coisa: a agência está trabalhando nisso.
  const emAndamento = itens.filter((i) =>
    ["em_producao", "aguardando_informacoes", "stand_by", "ajustes"].includes(
      i.status,
    ),
  );
  const atrasadas = emAndamento.filter(
    (i) => i.prazo !== null && i.prazo < hoje,
  ).length;

  // UM PEDIDO ABERTO É O QUE AINDA NÃO ACABOU, e "recusado" conta como
  // encerrado: ele não espera mais nada de ninguém.
  const pedidosAbertos = pedidos.filter(
    (p) => p.status !== "concluida" && p.status !== "recusada",
  ).length;
  const seteDiasAtras = format(
    new Date(parseISO(hoje).getTime() - 7 * 86400000),
    "yyyy-MM-dd",
  );
  const pedidosNovos = pedidos.filter(
    (p) => (p.created_at ?? "").slice(0, 10) >= seteDiasAtras,
  ).length;

  const emAndamentoNaTela = emAndamento.slice(0, 5);
  const chaveDo = (i: (typeof itens)[number]) => `${i.tipo}-${i.conteudoId}`;
  const jaNaTela = new Set(emAndamentoNaTela.map(chaveDo));

  const proximas = itens
    .filter(
      (i) =>
        i.prazo !== null && i.status !== "aprovado" && i.status !== "rejeitado",
    )
    .sort((a, b) => (a.prazo ?? "").localeCompare(b.prazo ?? ""))
    .slice(0, 4);
  const proximasAcrescentam = proximas.some((i) => !jaNaTela.has(chaveDo(i)));

  return (
    <div className="space-y-10">
      {/* A IDENTIDADE ABRE A TELA, e só esta (0063): a capa tem altura para
          ser uma imagem de verdade aqui, e nas outras telas a empresa aparece
          na foto pequena do cabeçalho. Sem empresa — que é o caso da equipe
          antes de escolher um portal — não se desenha nada. */}
      {identidade ? (
        <IdentidadeDoCliente
          nome={identidade.nome}
          capaAssinada={identidade.capaAssinada}
          fotoAssinada={identidade.fotoAssinada}
          saudacao={
            comoEquipe
              ? undefined
              : `Olá, ${nome} — aqui está o que a agência preparou para você.`
          }
        />
      ) : null}

      <SocialQueChegou
        base={base}
        comoEquipe={comoEquipe}
        meses={mesesDeSocial}
      />

      <EscopoDoMes
        competencia={mesDoEscopo}
        contas={empresasDoEscopo.map((empresa) => ({
          nome: empresa.nome_empresa,
          linhas: escopoPorConta.get(empresa.id) ?? [],
        }))}
      />

      <section
        aria-label="Os números da sua conta"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <CartaoDeNumero
          rotulo="Solicitações abertas"
          valor={pedidosAbertos}
          apoio={
            pedidosNovos > 0
              ? `${pedidosNovos} ${pedidosNovos === 1 ? "nova" : "novas"} esta semana`
              : "nenhuma nova esta semana"
          }
          href={`${base}/solicitacoes`}
        />
        <CartaoDeNumero
          rotulo="Em andamento"
          valor={emAndamento.length}
          apoio={
            atrasadas > 0
              ? `${atrasadas} ${atrasadas === 1 ? "atrasada" : "atrasadas"}`
              : "no prazo"
          }
        />
        <CartaoDeNumero
          rotulo={comoEquipe ? "Esperando o cliente" : "Esperando você"}
          valor={pendentes.length}
          tom={pendentes.length > 0 ? "atencao" : "neutro"}
          apoio={pendentes.length > 0 ? "aguardando decisão" : "nada pendente"}
          href="#precisa-decidir"
        />
        <CartaoDeNumero
          rotulo="Aprovados no mês"
          valor={aprovadosNoMes}
          apoio={
            // A VARIAÇÃO SÓ APARECE COM COM QUE COMPARAR. No primeiro mês de
            // portal de uma conta, "+3 em relação ao mês anterior" seria uma
            // comparação com um mês que não existe.
            aprovadosNoMesPassado === 0
              ? undefined
              : `${aprovadosNoMes - aprovadosNoMesPassado >= 0 ? "+" : ""}${
                  aprovadosNoMes - aprovadosNoMesPassado
                } em relação ao mês passado`
          }
        />
      </section>

      {emAndamento.length > 0 ? (
        // `items-start` PARA CADA CARTÃO TER A ALTURA DO QUE ELE TEM DENTRO.
        // Sem ele a grade estica os dois até o mais alto, e numa conta com um
        // material em produção e três com prazo o da esquerda fica com metade
        // da altura vazia.
        <section className="grid items-start gap-4 lg:grid-cols-3">
          <div
            className={cn(
              "bg-surface-card rounded-card shadow-cartao border-border border p-5",
              proximas.length > 0 && proximasAcrescentam
                ? "lg:col-span-2"
                : "lg:col-span-3",
            )}
          >
            <h2 className="text-base font-semibold">Em andamento</h2>
            <p className="text-text-muted mt-0.5 text-sm">
              O que a agência está produzindo para você agora.
            </p>

            <ul className="mt-4 space-y-4">
              {emAndamentoNaTela.map((item) => (
                <li key={`${item.tipo}-${item.conteudoId}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <p className="min-w-0 flex-1 truncate text-sm font-medium">
                      {item.titulo}
                    </p>
                    <StatusBadge status={item.status} noPortal />
                  </div>
                  <p className="text-text-muted mt-0.5 truncate text-xs">
                    {item.demanda}
                  </p>
                  <BarraDeProgresso
                    className="mt-2"
                    valor={progressoDoMaterial(item.status)}
                    total={100}
                    rotulo={`${progressoDoMaterial(item.status)}%`}
                  />
                </li>
              ))}
            </ul>
          </div>

          {/* PRÓXIMAS ENTREGAS com o bloco de data — dia grande e mês —, que é
              o que faz a coluna responder "quando" antes de "o quê". Ela some
              inteira quando nenhuma das que estão com a Full tem prazo: uma
              coluna vazia ao lado de um cartão cheio parece defeito. */}
          {proximas.length > 0 && proximasAcrescentam ? (
            <div className="bg-surface-card rounded-card shadow-cartao border-border border p-5">
              <h2 className="text-base font-semibold">Próximas entregas</h2>
              <p className="text-text-muted mt-0.5 text-sm">
                Pelo prazo mais próximo.
              </p>

              <ul className="mt-4 space-y-3">
                {proximas.map((item) => (
                  <li
                    key={`p-${item.tipo}-${item.conteudoId}`}
                    className="flex items-center gap-3"
                  >
                    <div className="bg-neutral-soft text-text-primary flex size-11 shrink-0 flex-col items-center justify-center rounded-lg leading-none">
                      <span className="text-base font-bold tabular-nums">
                        {format(parseISO(item.prazo as string), "dd")}
                      </span>
                      <span className="text-text-muted mt-0.5 text-[10px] font-semibold uppercase">
                        {format(parseISO(item.prazo as string), "MMM", {
                          locale: ptBR,
                        })}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {item.titulo}
                      </p>
                      <p className="text-text-muted truncate text-xs">
                        {item.demanda}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      <section
        id="precisa-decidir"
        className="scroll-mt-20 space-y-6"
        {...ancora(ANCORAS.portalPendencias)}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <h2 className="text-xl font-bold tracking-[-0.02em]">
            {comoEquipe
              ? "Para a aprovação do cliente"
              : "Para a sua aprovação"}
          </h2>
          {itens.length > 0 ? (
            <Link
              href={`${base}/itens`}
              className="text-accent-strong inline-flex items-center gap-1 text-sm font-medium hover:underline"
            >
              Ver tudo
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          ) : null}
        </div>

        {/* A LINHA DE CONTAGEM SAIU DAQUI, e subiu para os quatro
            ladrilhos do topo. Os três números que ela dizia são os mesmos:
            deixá-la seria exatamente o que a regra desta tela proíbe — o
            mesmo número duas vezes, a dois centímetros de distância. */}

        <PastasDasDemandas
          demandas={demandasSoltas}
          pastas={pastas}
          pastaDaDemanda={pastaDaDemanda}
          clienteId={contaDasPastas}
          base={base}
          comoEquipe={comoEquipe}
        />

        {pendentesForaDosProjetos.length === 0 &&
        demandas.length > 0 ? null : pendentesForaDosProjetos.length === 0 ? (
          // ZERO PENDÊNCIA É BOA NOTÍCIA, e a tela diz isso. Um vazio genérico
          // ("nenhum resultado") deixa a pessoa em dúvida se ela procurou
          // errado ou se está tudo bem.
          <div className="bg-success-soft rounded-card shadow-cartao flex items-start gap-3 border border-transparent p-6">
            <PartyPopper
              aria-hidden
              className="text-success mt-0.5 size-5 shrink-0"
            />
            <div>
              <p className="font-medium">
                {comoEquipe ? "Tudo em dia por aqui." : `Tudo em dia, ${nome}.`}
              </p>
              <p className="text-text-muted mt-1 text-sm">
                {comoEquipe
                  ? "Nenhum material aguardando a decisão deste cliente."
                  : "Nada aguardando a sua aprovação. Quando a agência enviar algo novo, ele aparece aqui."}
              </p>
            </div>
          </div>
        ) : (
          /* CARTÃO SOLTO, com 9px entre eles — a decisão da lista de Minhas
             Tasks: num contêiner com fios o que se lê primeiro é a CAIXA, e
             aqui cada linha é uma decisão separada, sobre uma peça diferente. */
          <div className="space-y-[9px]">
            {pendentesForaDosProjetos.slice(0, 5).map((item, indice) => (
              <CartaoDeItem
                key={item.conteudoId}
                item={item}
                hoje={hoje}
                href={item.caminho ? `${base}${item.caminho}` : undefined}
                /* O PASSO INTERATIVO DO TOUR aponta para UM cartão, e é o
                   primeiro: marcar os cinco poria cinco elementos com o mesmo
                   `data-tour` na página, e o provedor escolhe o primeiro
                   visível de qualquer forma. */
                ancora={indice === 0 ? ANCORAS.portalMaterial : undefined}
              />
            ))}
            {pendentesForaDosProjetos.length > 5 ? (
              <Link
                href={`${base}/itens?status=em_aprovacao`}
                className="text-accent-strong block py-2 text-center text-sm hover:underline"
              >
                Ver os outros {pendentesForaDosProjetos.length - 5}
              </Link>
            ) : null}
          </div>
        )}
      </section>

      {comProgresso.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              {/* O NOME CONTINUA "ativas", e não "em produção": é o mesmo
                  nome da aba da listagem. Duas palavras para o mesmo conjunto
                  é como se aprende a ler errado as duas — o produto já pagou
                  esse preço uma vez, com dois nomes para o mesmo módulo. */}
              <h2 className="text-xl font-bold tracking-[-0.02em]">
                Campanhas ativas
              </h2>
            </div>
            <Link
              href={`${base}/campanhas`}
              className="text-accent-strong inline-flex shrink-0 items-center gap-1 text-sm hover:underline"
            >
              Ver finalizadas
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>

          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {comProgresso.map(({ campanha, conta, esperando }) => (
              <li key={campanha.id}>
                <Link
                  href={`${base}/campanhas/${campanha.id}`}
                  className="bg-surface-card rounded-card shadow-cartao hover:border-accent-strong block space-y-2 border p-4 transition-colors"
                >
                  {/* A CAPA AQUI TAMBÉM (0050), e no mesmo componente do
                      cartão da listagem: é a mesma campanha em duas telas, e
                      duas proporções fariam a pessoa achar que são outras. */}
                  <CapaDoCartao
                    url={campanha.capaAssinada}
                    alt={campanha.nome}
                    semCapa="fundo"
                  />

                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 font-medium">{campanha.nome}</p>
                    {esperando > 0 ? (
                      <span className="bg-warning-soft text-warning rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap">
                        {esperando} para decidir
                      </span>
                    ) : null}
                  </div>

                  <p className="text-text-muted text-sm tabular-nums">
                    {periodoCurto(campanha.dataInicio, campanha.dataFim)}
                  </p>

                  {conta.total > 0 ? (
                    <BarraDeProgresso
                      nome="Materiais aprovados"
                      valor={conta.aprovados}
                      total={conta.total}
                      tom={
                        conta.aprovados === conta.total ? "sucesso" : "marca"
                      }
                      rotulo={`${conta.aprovados} de ${conta.total} aprovados`}
                    />
                  ) : trabalhosPorCampanha[campanha.id]?.total ? (
                    // CAMPANHA FEITA DE TRABALHOS LIGADOS (0195).
                    <BarraDeProgresso
                      nome="Trabalhos concluídos"
                      valor={trabalhosPorCampanha[campanha.id].concluidos}
                      total={trabalhosPorCampanha[campanha.id].total}
                      tom={
                        trabalhosPorCampanha[campanha.id].concluidos ===
                        trabalhosPorCampanha[campanha.id].total
                          ? "sucesso"
                          : "marca"
                      }
                      rotulo={`${trabalhosPorCampanha[campanha.id].concluidos} de ${trabalhosPorCampanha[campanha.id].total} trabalhos concluídos`}
                    />
                  ) : (
                    // SEM "0 de 0", que parece conta errada. A campanha existe
                    // e ainda não teve material enviado — é a mesma frase do
                    // cartão da listagem, e sem ela o cartão terminava no
                    // período, parecendo cortado.
                    <p className="text-text-muted text-sm">
                      Os materiais desta campanha ainda estão em produção.
                    </p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {atividade.length > 0 ? (
        <section className="space-y-4">
          {/* AQUI O CONTÊINER FICA, e é a outra metade da regra dos cartões
              soltos. A lista de aprovação é uma decisão por linha; esta é um
              LOG — ninguém age sobre uma linha dela, só lê a sequência. Solta,
              cada registro pediria a atenção que a peça para aprovar merece. */}
          <h2 className="text-xl font-bold tracking-[-0.02em]">
            Atividade recente
          </h2>
          <ul className="bg-surface-card rounded-card shadow-cartao divide-y border">
            {atividade.map((linha) => (
              <li
                key={linha.id}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-4"
              >
                <span className="text-sm font-medium">{linha.acao}</span>
                <span className="text-text-muted min-w-0 flex-1 truncate text-sm">
                  {linha.sobre}
                </span>
                <span className="text-text-muted text-xs tabular-nums">
                  {format(parseISO(linha.quando), "dd/MM", { locale: ptBR })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="sr-only" aria-live="polite">
        {pendentes.length} materiais aguardando aprovação.
      </p>
    </div>
  );
}
