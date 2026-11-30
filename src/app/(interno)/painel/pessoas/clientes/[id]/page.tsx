import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { exigirAcessoARota } from "@/lib/auth/dal";
import { ehGestor, ehSocio } from "@/lib/auth/roles";
import { ultimosAcessos, visitasAoPortal } from "@/lib/dados/acessos";
import {
  identidadeDoPortal,
  obterCliente,
  usuariosDoCliente,
  vinculosDoCliente,
} from "@/lib/dados/clientes";
import { listarEquipeAtiva } from "@/lib/dados/equipe";
import { escopoDaConta } from "@/lib/dados/escopo";
import {
  fluxosDaConta,
  padroesDaConta,
  recorrenciasDaConta,
} from "@/lib/dados/fluxo-do-cliente";
import { fluxosDeSocial } from "@/lib/dados/social-flows";

import { DetalheDoCliente } from "./detalhe";
import { IdentidadeDoPortal } from "./identidade-do-portal";
import { RedatorDaConta } from "./redator-da-conta";
import { VisitasAoPortal } from "./visitas-ao-portal";
import { competenciaDeAgora } from "@/lib/dominio/escopo";
import { vertentesDoCliente } from "@/lib/dados/vertentes";
import { Voltar } from "@/components/shared/voltar";

export const metadata: Metadata = { title: "Cliente" };

export default async function PaginaDoCliente({ params }: PageProps<"/painel/pessoas/clientes/[id]">) {
  const sessao = await exigirAcessoARota("/painel/pessoas");
  const { id } = await params;

  const cliente = await obterCliente(id);
  if (!cliente) notFound();

  // Os padrões da conta (0064) descem junto com o resto: a aba é uma das
  // quatro e trocar de aba não recarrega a página, então buscar só quando ela
  // abrisse exigiria uma rota própria para desenhar o que já está aqui.
  const [
    usuarios,
    equipe,
    vinculos,
    identidade,
    padroes,
    fluxos,
    recorrencias,
    // `correntes` E NÃO `fluxosDeSocial`: este arquivo já importa a leitura com
    // esse nome, e a variável local a sombrearia — o `tsc` acusa, e sem ele o
    // `Promise.all` estaria se referindo a si mesmo.
    correntes,
    vertentes,
    escopo,
  ] = await Promise.all([
      usuariosDoCliente(id),
      listarEquipeAtiva(),
      vinculosDoCliente(id),
      identidadeDoPortal(id),
      padroesDaConta(id),
      fluxosDaConta(id),
      recorrenciasDaConta(id),
      // SÓ OS ATIVOS: a aba combina a conta com uma corrente, e um fluxo
      // desativado é um que a agência tirou do ar sem apagar. O que já está
      // gravado continua gravado — a aba diz isso numa frase em vez de calar.
      fluxosDeSocial({ apenasAtivos: true }),
      // A ABA DAS VERTENTES desce junto, pela mesma razão das outras: trocar
      // de aba não recarrega a página, então buscar só quando ela abrisse
      // exigiria uma rota própria para desenhar o que já está aqui.
      //
      // E ela traz as DESATIVADAS também: a lista desta tela é onde se
      // reativa uma, e uma vertente que some de lá é uma que ninguém
      // consegue trazer de volta — a decisão da aba Fluxos do Social Media.
      vertentesDoCliente(id),
      // O ESCOPO DO MÊS CORRENTE (0149), e é o mês que o cliente está vendo:
      // a aba troca de mês por action, sem navegar — as abas da ficha são
      // `defaultValue`, então uma navegação devolveria a pessoa para Dados.
      escopoDaConta(id, competenciaDeAgora()),
    ]);

  const acessos = await ultimosAcessos(usuarios.map((u) => u.id));
  // A CONSULTA SÓ ACONTECE PARA A GESTÃO. Chamá-la sempre e esconder o bloco
  // depois gastaria duas idas ao banco para desenhar nada — e a lista voltaria
  // vazia pelo RLS de qualquer forma.
  const ehDaGestao = ehGestor(sessao.profile.role);
  const visitas = ehDaGestao ? await visitasAoPortal(id) : [];
  const responsavel = cliente.responsavel_atendimento_id
    ? (equipe.find((p) => p.id === cliente.responsavel_atendimento_id)?.nome ?? null)
    : null;

  return (
    <div className="space-y-6">
      <Voltar para="/painel/pessoas?aba=clientes" rotulo="Clientes" />

      <PageHeader
        title={cliente.nome_empresa}
        actions={
          <Badge variant={cliente.ativo ? "success" : "secondary"}>
            {cliente.ativo ? "Ativo" : "Inativo"}
          </Badge>
        }
      />

      {/* A IDENTIDADE DO PORTAL FICA NO TOPO, antes dos campos: ela é o que o
          cliente vê, e os campos são o que a agência anota. Entre as
          observações e a zona de perigo ela pareceria mais um campo. */}
      <IdentidadeDoPortal
        clienteId={cliente.id}
        nome={cliente.nome_empresa}
        capaAssinada={identidade?.capaAssinada ?? null}
        fotoAssinada={identidade?.fotoAssinada ?? null}
        temCapa={!!cliente.capa_url}
        temFoto={!!cliente.logo_url}
      />

      {ehDaGestao ? <VisitasAoPortal visitas={visitas} /> : null}

      <RedatorDaConta
        clienteId={cliente.id}
        redatorId={cliente.redator_id}
        equipe={equipe.map((p) => ({
        id: p.id,
        nome: p.nome,
        avatar_url: p.avatar_url,
      }))}
        podeEditar={ehDaGestao}
      />

      <DetalheDoCliente
        cliente={cliente}
        responsavel={responsavel}
        equipe={equipe}
        usuarios={usuarios.map((usuario) => ({
          ...usuario,
          ultimoAcesso: acessos[usuario.id] ?? null,
        }))}
        vinculos={vinculos}
        ehSocio={ehSocio(sessao.profile.role)}
        ehGestor={ehDaGestao}
        vertentes={vertentes}
        escopo={{ competencia: competenciaDeAgora(), linhas: escopo }}
        fluxo={{ padroes, fluxos, fluxosDeSocial: correntes, recorrencias }}
      />
    </div>
  );
}
