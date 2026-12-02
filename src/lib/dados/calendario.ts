import "server-only";

import { cache } from "react";

import { ouFalha } from "@/lib/dados/consulta";
import type {
  EventoDetalhado,
  ItemDoCalendario,
  PessoaDoCalendario,
} from "@/lib/dominio/calendario";
import { criarClienteServidor } from "@/lib/supabase/server";

export type FiltrosDoCalendario = {
  /** A janela visível, já com a folga de uma semana em cada ponta. */
  de: string;
  ate: string;
  clientes?: string[];
};

export const itensDoCalendario = cache(
  async (filtros: FiltrosDoCalendario): Promise<ItemDoCalendario[]> => {
    const supabase = await criarClienteServidor();

    let consulta = supabase
      .from("calendar_events")
      .select("*")
      // Um item entra quando ATRAVESSA a janela, e não quando começa dentro
      // dela: uma feira de 28/09 a 03/10 precisa aparecer em outubro. Com
      // `gte(data_inicio)` ela sumiria do mês em que está acontecendo.
      .lte("data_inicio", filtros.ate)
      .gte("data_fim", filtros.de);

    if (filtros.clientes?.length) consulta = consulta.in("client_id", filtros.clientes);

    const linhas = ouFalha("itens do calendário", await consulta);

    const idsDeClientes = [
      ...new Set(linhas.map((l) => l.client_id).filter(Boolean)),
    ] as string[];

    const nomeDoCliente = idsDeClientes.length
      ? new Map(
          ouFalha(
            "clientes do calendário",
            await supabase
              .from("clients")
              .select("id, nome_empresa")
              .in("id", idsDeClientes),
          ).map((c) => [c.id, c.nome_empresa]),
        )
      : new Map<string, string>();

    const itens: ItemDoCalendario[] = linhas.map((l) => ({
      id: l.id,
      tipo: l.tipo,
      titulo: l.titulo,
      dataInicio: l.data_inicio,
      dataFim: l.data_fim,
      clientId: l.client_id,
      cliente: l.client_id ? (nomeDoCliente.get(l.client_id) ?? null) : null,
      status: l.status,
      link: l.link,
    }));

    if (!filtros.clientes?.length) {
      const { data: aniversarios, error } = await supabase.rpc(
        "aniversarios_do_periodo",
        { p_inicio: filtros.de, p_fim: filtros.ate },
      );

      if (error) {
        console.error("[calendário] aniversários da equipe:", error);
      } else {
        for (const a of aniversarios ?? []) {
          itens.push({
            // O ID CARREGA O ANO, e ele precisa: a mesma pessoa tem um
            // aniversário por ano, e a visão de semana mostra 28/12 a 03/01.
            // Com o id da pessoa sozinho, aquela semana teria duas linhas com
            // a mesma chave de React.
            id: `aniversario-${a.user_id}-${a.dia}`,
            tipo: "aniversario",
            titulo: a.nome,
            dataInicio: a.dia,
            dataFim: a.dia,
            clientId: null,
            cliente: null,
            status: null,
            // SEM LINK, e a ausência é decisão: a ficha da pessoa mora em
            // `/painel/pessoas`, que é `GESTAO` — um colaborador clicando
            // levaria 403 na tela que o produto diz que é dele.
            link: "",
          });
        }
      }
    }

    if (!filtros.clientes?.length) {
      const { data: feriados, error } = await supabase.rpc("feriados_do_periodo", {
        p_inicio: filtros.de,
        p_fim: filtros.ate,
      });

      if (error) {
        console.error("[calendário] feriados:", error);
      } else {
        for (const f of feriados ?? []) {
          itens.push({
            // O ID É A DATA, e ela basta: `holidays.data` é único desde a
            // 0011 — não há dois feriados no mesmo dia.
            id: `feriado-${f.data}`,
            tipo: "feriado",
            titulo: f.nome,
            dataInicio: f.data,
            dataFim: f.data,
            clientId: null,
            cliente: null,
            status: f.origem,
            // SEM LINK: a tela de feriados mora em `/painel/full-days`, que é
            // `EQUIPE` na rota e `is_gestor()` na aba — um colaborador
            // clicando cairia na seção que o produto não oferece a ele.
            link: "",
          });
        }
      }
    }

    return itens.sort(
      (a, b) =>
        a.dataInicio.localeCompare(b.dataInicio) ||
        a.titulo.localeCompare(b.titulo, "pt-BR"),
    );
  },
);

export const obterEvento = cache(
  async (id: string): Promise<EventoDetalhado | null> => {
    const supabase = await criarClienteServidor();

    const achados = ouFalha(
      "evento",
      await supabase.from("events").select("*").eq("id", id).limit(1),
    );
    const evento = achados[0];
    if (!evento) return null;

    const vinculos = ouFalha(
      "participantes do evento",
      await supabase.from("event_participants").select("user_id").eq("event_id", id),
    );

    const ids = vinculos.map((v) => v.user_id);
    const pessoas = ids.length
      ? ouFalha(
          "pessoas do evento",
          await supabase.from("profiles").select("id, nome, avatar_url").in("id", ids),
        )
      : [];

    const empresas = evento.client_id
      ? ouFalha(
          "cliente do evento",
          await supabase
            .from("clients")
            .select("nome_empresa")
            .eq("id", evento.client_id)
            .limit(1),
        )
      : [];

    return {
      id: evento.id,
      nome: evento.nome,
      descricao: evento.descricao,
      tipo: evento.tipo,
      clientId: evento.client_id,
      cliente: empresas[0]?.nome_empresa ?? null,
      dataInicio: evento.data_inicio,
      dataFim: evento.data_fim,
      diaInteiro: evento.dia_inteiro,
      horaInicio: evento.hora_inicio,
      horaFim: evento.hora_fim,
      local: evento.local,
      link: evento.link,
      bloqueiaFerias: evento.bloqueia_ferias,
      participantes: pessoas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    };
  },
);

export const pessoasDaEquipeNoCalendario = cache(
  async (): Promise<PessoaDoCalendario[]> => {
  const supabase = await criarClienteServidor();

  const membros = ouFalha(
    "equipe do calendário",
    await supabase.from("team_members").select("user_id, ativo").eq("ativo", true),
  );

  if (membros.length === 0) return [];

  const perfis = ouFalha(
    "perfis da equipe do calendário",
    await supabase
      .from("profiles")
      .select("id, nome, avatar_url, ativo")
      .in(
        "id",
        membros.map((m) => m.user_id),
      ),
  );

  const porId = new Map(perfis.filter((p) => p.ativo).map((p) => [p.id, p]));

  return membros
    .map((m) => {
      const perfil = porId.get(m.user_id);
      if (!perfil) return null;
      return {
        id: perfil.id,
        nome: perfil.nome,
        avatar_url: perfil.avatar_url,
      };
    })
    .filter((p): p is PessoaDoCalendario => p !== null)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  },
);

export const feriadosDeClientes = cache(
  async (
    inicio: string,
    fim: string,
  ): Promise<Record<string, { data: string; nome: string }[]>> => {
    const supabase = await criarClienteServidor();

    const linhas = ouFalha(
      "os feriados de cliente",
      await supabase
        .from("events")
        .select("nome, client_id, data_inicio, data_fim")
        .eq("tipo", "feriado_cliente")
        .not("client_id", "is", null)
        .lte("data_inicio", fim)
        .gte("data_fim", inicio),
    );

    const porConta: Record<string, { data: string; nome: string }[]> = {};

    for (const linha of linhas) {
      if (!linha.client_id) continue;
      const lista = (porConta[linha.client_id] ??= []);

      // O TETO DE 60 DIAS É UMA GUARDA e não uma regra de produto: um
      // `data_fim` de dedo torto — 2032 no lugar de 2026 — viraria dois mil
      // dias no mapa que o navegador recebe. Sessenta cobre qualquer parada
      // de conta que alguém lance de verdade.
      let dia = linha.data_inicio;
      for (let passo = 0; passo < 60 && dia <= linha.data_fim; passo += 1) {
        if (dia >= inicio && dia <= fim) lista.push({ data: dia, nome: linha.nome });
        const proximo = new Date(`${dia}T12:00:00`);
        proximo.setDate(proximo.getDate() + 1);
        dia = proximo.toISOString().slice(0, 10);
      }
    }

    return porConta;
  },
);
