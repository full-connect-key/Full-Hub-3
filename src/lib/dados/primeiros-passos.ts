import "server-only";

import { obterSessao } from "@/lib/auth/dal";
import { criarClienteServidor } from "@/lib/supabase/server";
import { hojeNaAgencia } from "@/lib/dominio/datas";
import { TOUR_DO_PAINEL } from "@/lib/tour/passos";

export type PrimeiroPasso = {
  chave: string;
  titulo: string;
  /** Para onde o item leva. `null` quando ele se resolve no próprio tour. */
  href: string | null;
  derivado: boolean;
  /** Fechado — pelo fato OU pela dispensa. É ele que o cabeçalho conta. */
  feito: boolean;
};

export type PrimeirosPassos = {
  itens: PrimeiroPasso[];
  pendentes: number;
  /** Dentro dos primeiros 14 dias de casa. */
  recemChegada: boolean;
};

const JANELA_EM_DIAS = 14;

export async function meusPrimeirosPassos(): Promise<PrimeirosPassos | null> {
  const sessao = await obterSessao();
  if (!sessao) return null;

  const supabase = await criarClienteServidor();
  const eu = sessao.usuarioId;

  const [tour, ficha, obrigatorios, etapas, periodos, dispensas] = await Promise.all([
    supabase
      .from("tour_progresso")
      .select("status")
      .eq("user_id", eu)
      .eq("tour_id", TOUR_DO_PAINEL)
      .limit(1),
    supabase.from("team_members").select("data_admissao").eq("user_id", eu).limit(1),
    supabase.rpc("academy_obrigatorios_de", { p_user: eu }),
    // `head: true` COM `count`: a pergunta é "existe alguma?", e trazer as
    // linhas para contar no TypeScript seria carregar o histórico inteiro de
    // alguém para decidir um `true`.
    supabase
      .from("subtasks")
      .select("id", { count: "exact", head: true })
      .eq("responsavel_id", eu)
      .eq("status", "concluida"),
    supabase
      .from("hr_requests")
      .select("id", { count: "exact", head: true })
      .eq("user_id", eu),
    supabase.from("primeiros_passos_dispensados").select("chave"),
  ]);

  for (const r of [tour, ficha, obrigatorios, etapas, periodos, dispensas]) {
    if (r.error) console.error("[consulta:primeiros passos]", r.error);
  }

  const tourFeito = (tour.data ?? []).some((l) => l.status === "concluido");
  const admissao = ficha.data?.[0]?.data_admissao ?? sessao.profile.created_at;

  const pendentesDoAcervo = (obrigatorios.data ?? []).filter(
    (i) => i.estado !== "concluido",
  ).length;

  // O LADO SEGURO DO ERRO AQUI É "ainda falta", como nas outras cinco: uma
  // leitura de dispensas que falhou devolve o conjunto vazio, e no pior caso a
  // pessoa vê um item que ela já dispensou — que se resolve com um clique. O
  // contrário fecharia um item que ninguém fechou.
  const dispensado = new Set((dispensas.data ?? []).map((d) => d.chave));

  // `derivado OR dispensado` NUM LUGAR SÓ: escrever o `||` em cada item
  // seriam cinco lugares para alguém esquecer o segundo lado, e o item
  // esquecido continuaria sem como ser ticado — sem erro em lugar nenhum.
  const passo = (
    p: Omit<PrimeiroPasso, "feito"> & { derivado: boolean },
  ): PrimeiroPasso => ({ ...p, feito: p.derivado || dispensado.has(p.chave) });

  const itens: PrimeiroPasso[] = [
    passo({
      chave: "tour",
      titulo: "Fazer o tour do painel",
      // SEM `href`, e é o único: o caminho de volta para o tour é o `?` da
      // topbar, e um link que levasse a uma rota qualquer não começaria tour
      // nenhum. Quem o desenha escreve o botão.
      href: null,
      derivado: tourFeito,
    }),
    passo({
      chave: "foto",
      titulo: "Colocar sua foto de perfil",
      href: "/painel/perfil",
      derivado: Boolean(sessao.profile.avatar_url),
    }),
    passo({
      chave: "playbooks",
      titulo: "Ler os playbooks obrigatórios da sua função",
      href: "/painel/academy",
      derivado: pendentesDoAcervo === 0,
    }),
    passo({
      chave: "etapa",
      titulo: "Concluir sua primeira etapa",
      href: "/painel/minhas-tasks",
      derivado: (etapas.count ?? 0) > 0,
    }),
  ];

  return {
    itens,
    pendentes: itens.filter((i) => !i.feito).length,
    recemChegada: diasDesde(admissao, hojeNaAgencia()) <= JANELA_EM_DIAS,
  };
}

function diasDesde(de: string, ate: string): number {
  const a = Date.parse(`${de.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${ate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY;
  return Math.round((b - a) / 86_400_000);
}
