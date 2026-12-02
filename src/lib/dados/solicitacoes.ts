import "server-only";

import { assinarArquivos, enderecoDaArte } from "@/lib/dados/conteudo";
import { ouFalha } from "@/lib/dados/consulta";
import { criarClienteServidor } from "@/lib/supabase/server";
import type {
  ClientRequest,
  RequestAttachment,
  RequestMessage,
  RequestType,
} from "@/lib/supabase/database.types";

export { BUCKET_DOS_PEDIDOS } from "@/lib/dominio/solicitacoes";
import { BUCKET_DOS_PEDIDOS } from "@/lib/dominio/solicitacoes";

export type Pessoa = { id: string; nome: string; avatar_url: string | null };

export type PedidoNaLista = ClientRequest & {
  empresa: string | null;
  campanha: string | null;
  vertente: string | null;
  autor: Pessoa | null;
  tipo: string | null;
  quantosAnexos: number;
  quantasMensagens: number;
  /** A demanda que ele virou, quando virou. */
  demanda: { id: string; titulo: string } | null;
  demandaEmAjustes: boolean;
};

export type MensagemDoPedido = RequestMessage & { autor: Pessoa | null };

export type AnexoDoPedido = RequestAttachment & {
  /** O endereço assinado, ou null quando a assinatura falhou. */
  assinado: string | null;
};

export type PedidoCompleto = PedidoNaLista & {
  mensagens: MensagemDoPedido[];
  anexos: AnexoDoPedido[];
  roteiro: RequestType | null;
};

/** Os tipos que o formulário oferece. A RLS já esconde o desligado do cliente. */
export async function tiposDePedido(): Promise<RequestType[]> {
  const supabase = await criarClienteServidor();
  const r = await supabase.from("request_types").select("*").order("ordem");
  return ouFalha("tipos de pedido", r) ?? [];
}

async function enfeitar(pedidos: ClientRequest[]): Promise<PedidoNaLista[]> {
  if (pedidos.length === 0) return [];

  const supabase = await criarClienteServidor();
  const ids = pedidos.map((p) => p.id);
  const empresas = [...new Set(pedidos.map((p) => p.client_id))];
  const autores = [...new Set(pedidos.map((p) => p.criado_por).filter(Boolean))] as string[];
  const tipos = [...new Set(pedidos.map((p) => p.request_type_id).filter(Boolean))] as string[];
  const campanhas = [
    ...new Set(pedidos.map((p) => p.campaign_id).filter(Boolean)),
  ] as string[];
  const vertentes = [
    ...new Set(pedidos.map((p) => p.vertente_id).filter(Boolean)),
  ] as string[];

  const [
    rEmpresas,
    rAutores,
    rTipos,
    rAnexos,
    rMensagens,
    rDemandas,
    rCampanhas,
    rVertentes,
  ] = await Promise.all([
    supabase.from("clients").select("id, nome_empresa").in("id", empresas),
    autores.length
      ? supabase.from("profiles").select("id, nome, avatar_url").in("id", autores)
      : null,
    tipos.length ? supabase.from("request_types").select("id, nome").in("id", tipos) : null,
    supabase.from("request_attachments").select("request_id").in("request_id", ids),
    supabase.from("request_messages").select("request_id").in("request_id", ids),
    // `status` ENTRA no mesmo `select`, e não numa consulta nova: é a fonte da
    // fase "Em ajustes", e uma segunda leitura do mesmo fato é onde as duas
    // divergem.
    supabase.from("tasks").select("id, titulo, request_id, status").in("request_id", ids),
    campanhas.length
      ? supabase.from("campaigns").select("id, nome").in("id", campanhas)
      : null,
    vertentes.length
      ? supabase.from("client_vertentes").select("id, nome").in("id", vertentes)
      : null,
  ]);

  const porEmpresa = new Map(
    (ouFalha("empresas dos pedidos", rEmpresas) ?? []).map((c) => [c.id, c.nome_empresa]),
  );
  const porAutor = new Map(
    (rAutores ? (ouFalha("autores dos pedidos", rAutores) ?? []) : []).map((p) => [p.id, p]),
  );
  const porTipo = new Map(
    (rTipos ? (ouFalha("tipos dos pedidos", rTipos) ?? []) : []).map((t) => [t.id, t.nome]),
  );

  const porCampanha = new Map(
    (rCampanhas ? (ouFalha("campanhas dos pedidos", rCampanhas) ?? []) : []).map(
      (c) => [c.id, c.nome],
    ),
  );

  const porVertente = new Map(
    (rVertentes ? (ouFalha("vertentes dos pedidos", rVertentes) ?? []) : []).map(
      (v) => [v.id, v.nome],
    ),
  );

  const anexos = ouFalha("anexos dos pedidos", rAnexos) ?? [];
  const mensagens = ouFalha("mensagens dos pedidos", rMensagens) ?? [];
  const demandas = ouFalha("demandas dos pedidos", rDemandas) ?? [];
  const porPedido = new Map(demandas.map((t) => [t.request_id as string, t]));

  return pedidos.map((p) => ({
    ...p,
    empresa: porEmpresa.get(p.client_id) ?? null,
    campanha: p.campaign_id ? (porCampanha.get(p.campaign_id) ?? null) : null,
    vertente: p.vertente_id ? (porVertente.get(p.vertente_id) ?? null) : null,
    autor: p.criado_por ? (porAutor.get(p.criado_por) ?? null) : null,
    tipo: p.request_type_id ? (porTipo.get(p.request_type_id) ?? null) : null,
    quantosAnexos: anexos.filter((a) => a.request_id === p.id).length,
    quantasMensagens: mensagens.filter((m) => m.request_id === p.id).length,
    demanda: porPedido.get(p.id)
      ? { id: porPedido.get(p.id)!.id, titulo: porPedido.get(p.id)!.titulo }
      : null,
    demandaEmAjustes: porPedido.get(p.id)?.status === "em_ajustes",
  }));
}

export async function caixaDeEntrada(): Promise<PedidoNaLista[]> {
  const supabase = await criarClienteServidor();

  const r = await supabase
    .from("client_requests")
    .select("*")
    .order("created_at", { ascending: true });
  const pedidos = ouFalha("caixa de entrada de pedidos", r) ?? [];

  const enfeitados = await enfeitar(pedidos);
  const abertos = enfeitados.filter((p) => p.status === "nova" || p.status === "em_analise");
  const resto = enfeitados
    .filter((p) => p.status !== "nova" && p.status !== "em_analise")
    .reverse();

  return [...abertos, ...resto];
}

/** Os pedidos da empresa de quem está olhando — do mais novo para o mais antigo. */
export async function meusPedidos(clienteId?: string): Promise<PedidoNaLista[]> {
  const supabase = await criarClienteServidor();

  let consulta = supabase.from("client_requests").select("*");
  if (clienteId) consulta = consulta.eq("client_id", clienteId);

  const r = await consulta.order("created_at", { ascending: false });
  return enfeitar(ouFalha("meus pedidos", r) ?? []);
}

export async function pedido(id: string): Promise<PedidoCompleto | null> {
  const supabase = await criarClienteServidor();

  const r = await supabase.from("client_requests").select("*").eq("id", id).maybeSingle();
  // `ouFalha` ANTES do `if (!data)`: sem linha é a RLS dizendo "isto não é
  // seu", e a tela responde 404; erro é o `select` recusado inteiro, e juntar
  // os dois faria "pedido não encontrado" aparecer para um pedido que existe.
  const linha = ouFalha("pedido", r);
  if (!linha) return null;

  const [base] = await enfeitar([linha]);

  const [rMensagens, rAnexos, rTipo] = await Promise.all([
    supabase
      .from("request_messages")
      .select("*")
      .eq("request_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("request_attachments")
      .select("*")
      .eq("request_id", id)
      .order("created_at", { ascending: true }),
    linha.request_type_id
      ? supabase.from("request_types").select("*").eq("id", linha.request_type_id).maybeSingle()
      : null,
  ]);

  const mensagensCruas = ouFalha("conversa do pedido", rMensagens) ?? [];
  const anexosCrus = ouFalha("anexos do pedido", rAnexos) ?? [];

  const idsDeAutor = [...new Set(mensagensCruas.map((m) => m.autor_id))];
  const rPessoas = idsDeAutor.length
    ? await supabase.from("profiles").select("id, nome, avatar_url").in("id", idsDeAutor)
    : null;
  const porPessoa = new Map(
    (rPessoas ? (ouFalha("autores da conversa", rPessoas) ?? []) : []).map((p) => [p.id, p]),
  );

  const assinados = await assinarArquivos(
    BUCKET_DOS_PEDIDOS,
    anexosCrus.map((a) => a.caminho),
  );

  return {
    ...base,
    mensagens: mensagensCruas.map((m) => ({ ...m, autor: porPessoa.get(m.autor_id) ?? null })),
    anexos: anexosCrus.map((a) => ({ ...a, assinado: enderecoDaArte(a.caminho, assinados) })),
    roteiro: rTipo ? (ouFalha("roteiro do pedido", rTipo) ?? null) : null,
  };
}

/** A conta aceita pedido? Lido pela tela do portal para desenhar o botão. */
export async function contaAceitaPedidos(clienteId: string): Promise<boolean> {
  const supabase = await criarClienteServidor();
  const r = await supabase
    .from("clients")
    .select("aceita_solicitacoes")
    .eq("id", clienteId)
    .maybeSingle();

  const linha = ouFalha("a conta aceita pedidos", r);
  return linha?.aceita_solicitacoes ?? false;
}
