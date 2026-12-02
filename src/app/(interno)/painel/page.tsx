import type { Metadata } from "next";
import Link from "next/link";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

import { PageHeader } from "@/components/shared/page-header";
import { BotaoDeNovaTask } from "@/components/shared/botao-de-nova-task";
import { exigirAcessoARota, primeiroNome } from "@/lib/auth/dal";
import { ehGestor } from "@/lib/auth/roles";
import { saudacaoDaAgencia } from "@/lib/dominio/datas";
import { comentarioSemResposta, resumoDaHome } from "@/lib/dados/home";
import {
  etapaEmAndamento,
  meuDia,
  prazosDeHoje,
  souDoAtendimento,
} from "@/lib/dados/minhas-tasks";
import {
  meusPedidosDeNota,
  minhasNotasRecusadas,
  notasEsperandoOSocio,
} from "@/lib/dados/notas-fiscais";
import {
  alertasAbertos,
  meusFeedbacks,
  relatorioComConversa,
} from "@/lib/dados/feedback";

import { MeuDia } from "./minhas-tasks/meu-dia";
import { minhasRotasMaisUsadas } from "@/lib/dados/visitas";
import { AcessoRapido } from "./_blocos/acesso-rapido";
import { ClientesEmAtencao } from "./_blocos/clientes-em-atencao";
import { EmAndamentoAgora } from "./_blocos/em-andamento-agora";
import { MeuFeedback } from "./_blocos/meu-feedback";
import { PrecisaDeMim, linhasDoPrecisaDeMim } from "./_blocos/precisa-de-mim";
import { PulsoDaAgencia } from "./_blocos/pulso-da-agencia";
import { QuemEstaForaHoje } from "./_blocos/quem-esta-fora-hoje";
import { RascunhosAExpirar } from "./_blocos/rascunhos-a-expirar";
import { PrimeirosPassos } from "@/components/tour/primeiros-passos";
import { meusPrimeirosPassos } from "@/lib/dados/primeiros-passos";
import { tourDoPainel } from "@/lib/tour/passos";

export const metadata: Metadata = { title: "Início" };

export default async function PaginaInicialDoPainel() {
  const { profile, usuarioId } = await exigirAcessoARota("/painel");
  const gestao = ehGestor(profile.role);

  const [
    resumo,
    itensDoDia,
    recusadas,
    esperandoOSocio,
    pedidosDeNotaAbertos,
    meusFeedbacks_lista,
    alertasDeCargaAbertos,
    correndoAgora,
    podeAbrirDemanda,
    primeirosPassos,
    ehAtendimento,
    rotasMaisUsadas,
  ] = await Promise.all([
    resumoDaHome(),
    meuDia(usuarioId, prazosDeHoje()),
    // AS NOTAS FISCAIS ENTRAM AQUI (0065), e as duas consultas são baratas: a
    // primeira é do próprio usuário, a segunda é uma contagem que volta zero
    // pelo RLS para quem não é sócio. Não vale um `if` de perfil antes —
    // seria repetir na tela a regra que a policy já aplica.
    minhasNotasRecusadas(),
    notasEsperandoOSocio(),
    // O PEDIDO EM ABERTO (0066): os meses em que o Financeiro cobrou a minha
    // nota e eu não mandei. Sem ele o pedido viveria só no sino, que vira lido
    // no primeiro clique — e o prazo é o mesmo dia.
    meusPedidosDeNota(),
    // O FEEDBACK QUE CHEGOU PARA MIM (Sprint 3H). A consulta não filtra por
    // status: `feedback_reports_select` devolve só os `enviado` desta pessoa, e
    // repetir o filtro aqui criaria o segundo lugar onde a regra pode divergir
    // — o que mostraria a alguém um rascunho sobre ela mesma.
    meusFeedbacks(),
    // OS SINAIS DE CARGA, para o Pulso. Volta lista vazia pelo RLS para quem
    // não é gestão, e não cai por conta própria: derrubar a tela inicial por
    // causa de um bloco entre oito seria caro por nada.
    gestao ? alertasAbertos() : Promise.resolve([]),
    etapaEmAndamento(usuarioId),
    // QUEM ABRE DEMANDA — a mesma pergunta que `tasks_insert` faz desde a
    // 0006, por RPC. A pílula de "Nova task" é a ação principal da coluna da
    // direita, e oferecê-la a quem o banco recusa seria um botão que existe
    // para dar erro.
    souDoAtendimento(),
    meusPrimeirosPassos(),
    // E o tour precisa saber quem é do Atendimento, porque o bloco carrega o
    // botão que o começa. É a MESMA pergunta que o layout faz — e a resposta
    // é a mesma RPC, que o React cacheia por requisição.
    souDoAtendimento(),
    minhasRotasMaisUsadas(),
  ]);

  const meuMaisRecente = meusFeedbacks_lista[0] ?? null;
  const conversaDoMeuFeedback = meuMaisRecente
    ? await relatorioComConversa(meuMaisRecente.id)
    : null;

  // O NÚMERO DO SUBTÍTULO SAI DA MESMA LISTA QUE O BLOCO DESENHA, e não de uma
  // soma feita aqui: "5 coisas esperando você" leva até `#precisa-de-mim`, e
  // duas contas para o mesmo fato são o cartão de "11 entregues" com sete na
  // lista logo abaixo, que o Resumo da Agência já pagou uma vez.
  const esperandoPorMim = linhasDoPrecisaDeMim({
    dados: resumo.precisa_de_mim,
    notasRecusadas: recusadas.length,
    notasEsperandoOSocio: esperandoOSocio,
    notasPedidas: pedidosDeNotaAbertos.length,
  }).reduce((total, linha) => total + linha.quantos, 0);

  // SÓ QUANDO HÁ O QUE LEVAR: a leitura custa três idas, e o zero é o caso
  // de quase toda visita.
  const destinoDoComentario =
    (resumo.precisa_de_mim?.comentarios ?? 0) > 0
      ? await comentarioSemResposta()
      : null;

  const prazos = prazosDeHoje();

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${saudacaoDaAgencia()},`}
        titleSecundario={primeiroNome(profile.nome)}
        subtitulo={
          <>
            <span className="inline-block first-letter:uppercase">
              {format(prazos.agora, "EEEE, d 'de' MMMM", { locale: ptBR })}
            </span>
            {esperandoPorMim > 0 ? (
              <>
                {" · "}
                <Link href="#precisa-de-mim" className="text-accent-strong hover:underline">
                  {esperandoPorMim === 1
                    ? "1 coisa esperando você"
                    : `${esperandoPorMim} coisas esperando você`}
                </Link>
              </>
            ) : null}
          </>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_306px]">
        <div className="min-w-0 space-y-6">
          {/* A FAIXA DE EXCEÇÃO FICA ACIMA DE TUDO, porque ela tem prazo — e
              some sozinha quando não há nada a dizer, como todo bloco de
              exceção desta tela. */}
          <RascunhosAExpirar />

          {primeirosPassos ? (
            <PrimeirosPassos
              dados={primeirosPassos}
              tour={tourDoPainel({ role: profile.role, ehAtendimento })}
            />
          ) : null}

          <PrecisaDeMim
            dados={resumo.precisa_de_mim}
            notasRecusadas={recusadas.length}
            notasEsperandoOSocio={esperandoOSocio}
            notasPedidas={pedidosDeNotaAbertos.length}
            destinoDoComentario={destinoDoComentario}
          />

          <MeuDia
            itens={itensDoDia}
            primeiroNome={primeiroNome(profile.nome)}
            usuarioId={usuarioId}
            souGestor={gestao}
            estaSemana={resumo.meu_dia?.semana ?? 0}
          />

          {/* O FEEDBACK VEM DEPOIS DO QUE PRECISA DE MIM E DO QUE EU ENTREGO
              HOJE: ele não é uma pendência — ninguém tem que fazer nada com
              ele hoje —, mas é sobre a pessoa, e o que é sobre a pessoa fica
              acima do que é sobre a agência. */}
          <MeuFeedback
            relatorio={conversaDoMeuFeedback?.relatorio ?? null}
            respostas={conversaDoMeuFeedback?.respostas ?? []}
            quantosAnteriores={Math.max(0, meusFeedbacks_lista.length - 1)}
          />

          <ClientesEmAtencao clientes={resumo.clientes_em_atencao} />

          {gestao ? (
            <>
              <PulsoDaAgencia
                dados={resumo.pulso}
                /* AS ETAPAS DE HOJE DE QUEM OLHA, e não as da agência (0141).
                   O número já vinha na mesma resposta desde a 0049 e nenhuma
                   tela o abria — a ponte construída e nunca atravessada. */
                minhasDeHoje={resumo.meu_dia?.hoje ?? 0}
                alertasDeCarga={alertasDeCargaAbertos}
              />

            </>
          ) : null}
        </div>

        <aside className="flex flex-col gap-2.5 lg:sticky lg:top-20">
          {podeAbrirDemanda ? (
            <BotaoDeNovaTask destaque className="w-full" />
          ) : null}

          <EmAndamentoAgora etapa={correndoAgora} agoraDoServidor={prazos.agora} />

          <QuemEstaForaHoje pessoas={resumo.fora_hoje} />

          <AcessoRapido
            role={profile.role}
            ehAtendimento={ehAtendimento}
            maisUsadas={rotasMaisUsadas}
          />
        </aside>
      </div>
    </div>
  );
}
