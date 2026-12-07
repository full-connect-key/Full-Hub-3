import { BarraDeVertente } from "@/components/portal/barra-de-vertente";
import { vertenteEscolhidaNoPortal } from "@/lib/dados/vertentes";
import { AvisoDeVisualizacao } from "@/components/portal/aviso-de-visualizacao";
import { CascaDoPortal } from "@/components/portal/casca-do-portal";
import { EmNomeDoCliente } from "@/components/portal/em-nome-do-cliente";
import { souDoAtendimento } from "@/lib/dados/minhas-tasks";
import { identidadeDoPortal } from "@/lib/dados/clientes";
import { exigirVisualizacaoDoPortal } from "@/lib/auth/portal-administrativo";

export default async function LayoutDaVisualizacao({
  children,
  params,
}: LayoutProps<"/portal/[slug]">) {
  const { slug } = await params;
  const { cliente, profile, email } = await exigirVisualizacaoDoPortal(slug);
  const identidade = await identidadeDoPortal(cliente.id);
  const vertente = await vertenteEscolhidaNoPortal(cliente.id);
  // Quem decide em nome do cliente (0226): Atendimento e gestão.
  const decideEmNome = await souDoAtendimento();

  return (
    <CascaDoPortal
      nome={profile.nome}
      email={email}
      avatarUrl={profile.avatar_url}
      nomeDaEmpresa={cliente.nome_empresa}
      fotoDaEmpresa={identidade?.fotoAssinada ?? null}
      base={`/portal/${slug}`}
      // Quem está logado é da equipe: "Meus dados" é o perfil dela no painel,
      // não as configurações do cliente.
      hrefDosDados="/painel/perfil"
      aviso={<AvisoDeVisualizacao nomeDaEmpresa={cliente.nome_empresa} />}
      barraDeVertente={
        <BarraDeVertente
          vertentes={vertente.vertentes.map((v) => ({ id: v.id, nome: v.nome }))}
          escolhida={vertente.escolhida}
        />
      }
    >
      <EmNomeDoCliente pode={decideEmNome}>{children}</EmNomeDoCliente>
    </CascaDoPortal>
  );
}
