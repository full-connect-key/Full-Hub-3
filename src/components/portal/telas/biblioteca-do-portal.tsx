import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Eye,
  FileText,
  Folder,
  FolderOpen,
} from "lucide-react";

import { ArquivosDaMarca } from "@/components/portal/arquivos-da-marca";
import { FiltrosDaBiblioteca as BarraDaBiblioteca } from "@/components/portal/filtros-da-biblioteca";
import { SecoesDaBiblioteca } from "@/components/portal/secoes-da-biblioteca";
import { EmptyState } from "@/components/shared/empty-state";
import { ImagemAssinada } from "@/components/shared/imagem-assinada";
import { arquivosDaBiblioteca } from "@/lib/dados/biblioteca";
import { acervoDeMarca } from "@/lib/dados/biblioteca-de-marca";
import { vertentesDoCliente } from "@/lib/dados/vertentes";
import {
  combinaComFiltros,
  empresaUnicaDoAcervo,
  formatoDoMaterial,
  opcoesDaBiblioteca,
  pastasDaBiblioteca,
  temFiltroNaBiblioteca,
  type ArquivoDaBiblioteca,
  type FiltrosDaBiblioteca,
  type PastaDaBiblioteca,
} from "@/lib/dominio/biblioteca";
import { emArvore, type SecaoDaBiblioteca } from "@/lib/dominio/biblioteca-de-marca";
import {
  ROTULO_DA_FRENTE,
  type FrenteDoCronograma,
} from "@/lib/dominio/cronograma";
import type { Vertente } from "@/lib/dominio/vertentes";

export async function BibliotecaDoPortal({
  base,
  clienteId,
  filtros,
  secao = "materiais",
  contaDoAcervo = null,
  podeEditarOAcervo = false,
}: {
  base: string;
  clienteId: string | null;
  filtros: FiltrosDaBiblioteca;
  secao?: SecaoDaBiblioteca;
  contaDoAcervo?: string | null;
  /** `is_gestor()`, e a tela do cliente passa `false`. */
  podeEditarOAcervo?: boolean;
}) {
  if (secao === "marca") {
    const pastas = await acervoDeMarca(contaDoAcervo);
    return (
      <div className="space-y-5">
        <SecoesDaBiblioteca atual={secao} />

        {contaDoAcervo ? (
          <ArquivosDaMarca
            clienteId={contaDoAcervo}
            pastas={emArvore(pastas)}
            podeEditar={podeEditarOAcervo}
          />
        ) : (
          <p className="text-text-muted rounded-card border border-dashed p-4 text-sm">
            Escolha a empresa no alto da página para ver os arquivos da marca
            dela.
          </p>
        )}
      </div>
    );
  }

  const todos = await arquivosDaBiblioteca(base, clienteId ?? undefined);

  const empresa = empresaUnicaDoAcervo(todos);
  const vertentes: Vertente[] = empresa
    ? await vertentesDoCliente(empresa)
    : [];

  const encontrados = todos.filter((arquivo) =>
    combinaComFiltros(arquivo, filtros),
  );

  // CADA DIMENSÃO CONTADA COM AS OUTRAS APLICADAS, nunca com ela mesma — a
  // razão inteira está em `opcoesDaBiblioteca()`, e ela veio da imagem: a
  // fileira prometia "E-commerce 2" num mês que tem um material.
  const opcoes = opcoesDaBiblioteca(todos, filtros);

  return (
    <div className="space-y-5">
      <SecoesDaBiblioteca atual={secao} />

      <BarraDaBiblioteca
        filtros={filtros}
        encontrados={encontrados.length}
        temAlgum={todos.length > 0}
        vertentes={vertentes}
        porVertente={opcoes.porVertente}
        frentes={opcoes.frentes}
        meses={opcoes.meses}
        formatos={opcoes.formatos}
      />

      {todos.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="Nada aprovado ainda"
          description="Quando você aprovar um material, ele fica guardado aqui para baixar depois."
          className="bg-card rounded-card shadow-cartao border-solid"
        />
      ) : encontrados.length === 0 ? (
        <p className="text-text-muted rounded-card border border-dashed p-4 text-sm">
          Nenhum material neste recorte.
        </p>
      ) : !temFiltroNaBiblioteca(filtros) ? (
        <ListaDePastas pastas={pastasDaBiblioteca(encontrados)} filtros={filtros} />
      ) : (
        <>
        {filtros.pasta ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={hrefDaPasta(null, filtros)}
              className="text-action inline-flex items-center gap-1 text-sm font-medium"
            >
              <ArrowLeft aria-hidden className="size-4" />
              Todas as pastas
            </Link>
            <span className="text-text-muted text-sm">/</span>
            <span className="text-sm font-semibold">{filtros.pasta}</span>
          </div>
        ) : null}
        {/* TRÊS COLUNAS, como o roteiro pede, e duas em tela média: num
           notebook de 1280 o conteúdo tem cerca de 1100px, e três cartões de
           340px cabem com folga. Em 375px vira uma. */}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {encontrados.map((arquivo) => (
            <Cartao key={arquivo.id} arquivo={arquivo} vertentes={vertentes} />
          ))}
        </ul>
        </>
      )}
    </div>
  );
}

/** O endereço da pasta, mantendo a vertente escolhida. `null` volta à lista. */
function hrefDaPasta(pasta: string | null, filtros: FiltrosDaBiblioteca): string {
  const q = new URLSearchParams();
  if (filtros.vertente) q.set("vertente", filtros.vertente);
  if (pasta) q.set("pasta", pasta);
  const texto = q.toString();
  return texto ? `?${texto}` : "?";
}

function ListaDePastas({
  pastas,
  filtros,
}: {
  pastas: PastaDaBiblioteca[];
  filtros: FiltrosDaBiblioteca;
}) {
  const frentes: FrenteDoCronograma[] = ["social", "campanha", "demanda"];
  return (
    <div className="space-y-6">
      {frentes.map((frente) => {
        const daFrente = pastas.filter((p) => p.frente === frente);
        if (daFrente.length === 0) return null;
        return (
          <section key={frente} className="space-y-2.5">
            <h2 className="text-text-secondary text-xs font-bold tracking-wide uppercase">
              {ROTULO_DA_FRENTE[frente]}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {daFrente.map((pasta) => (
                <li key={pasta.nome}>
                  <Link
                    href={hrefDaPasta(pasta.nome, filtros)}
                    className="bg-surface-card rounded-card shadow-cartao hover:bg-muted flex items-center gap-3 border p-2.5 transition-colors"
                  >
                    <span className="bg-neutral-soft relative size-14 shrink-0 overflow-hidden rounded-md">
                      {pasta.capa ? (
                        <ImagemAssinada src={pasta.capa} alt="" className="object-cover" />
                      ) : (
                        <span className="text-action flex h-full items-center justify-center">
                          <Folder aria-hidden className="size-6" />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {pasta.nome.replace(/^Social · /, "")}
                      </span>
                      <span className="text-text-muted text-xs">
                        {pasta.quantidade}{" "}
                        {pasta.quantidade === 1 ? "material" : "materiais"}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Cartao({
  arquivo,
  vertentes,
}: {
  arquivo: ArquivoDaBiblioteca;
  vertentes: Vertente[];
}) {
  // O NOME DA VERTENTE SAI DA LISTA DA CONTA, não de uma coluna no material: o
  // material guarda o id, e é isso que faz renomear uma vertente aparecer em
  // toda tela de uma vez — o item 33 do pedido, de graça.
  const vertente = arquivo.vertenteId
    ? vertentes.find((v) => v.id === arquivo.vertenteId)
    : null;

  // O MESMO `formatoDoMaterial` QUE O FILTRO USA. Duas respostas para "que
  // formato é este arquivo" divergiriam no dia em que alguém normalizasse
  // `jpeg` num lado só — e o sintoma seria um cartão escrito JPEG que o chip
  // JPG não traz.
  const formato = formatoDoMaterial(arquivo);

  return (
    <li className="bg-surface-card rounded-card shadow-cartao flex flex-col overflow-hidden border">
      {/* A MINIATURA TEM ALTURA RESERVADA mesmo sem imagem, e o vão é uma
          moldura escolhida e não um buraco: numa grade, altura desigual
          deixa a última linha torta — é a decisão da capa da campanha, que
          tem três respostas para "sem imagem" e usa a do FUNDO na grade. */}
      <div className="bg-neutral-soft relative aspect-[16/10] w-full">
        {arquivo.miniatura ? (
          <ImagemAssinada src={arquivo.miniatura} alt="" className="object-cover" />
        ) : (
          /* SEM IMAGEM NÃO É IMAGEM QUEBRADA. Um PDF ou um arquivo de criação
             não tem miniatura, e o ícone de "imagem indisponível" fazia o
             cartão parecer com defeito. Agora é uma folha com o formato. */
          <div className="flex h-full flex-col items-center justify-center gap-2">
            <span className="bg-card text-action shadow-cartao flex size-14 items-center justify-center rounded-2xl">
              <FileText aria-hidden className="size-7" />
            </span>
            {formato ? (
              <span className="bg-card text-text-secondary rounded-full px-2.5 py-0.5 text-[11px] font-bold">
                {formato}
              </span>
            ) : null}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1 p-3.5">
        <p className="text-text-muted text-[11px] font-semibold tracking-wide uppercase">
          {ROTULO_DA_FRENTE[arquivo.frente]}
          {vertente ? (
            <>
              {" · "}
              <span className="normal-case">{vertente.nome}</span>
            </>
          ) : null}
        </p>
        <p className="text-sm leading-snug font-semibold">{arquivo.titulo}</p>
        {/* O CONTEXTO SOME QUANDO ELE REPETE O TÍTULO. A demanda de um
            material às vezes se chama igual a ele — "Landing page da
            promoção" dentro da demanda "Landing page da promoção" —, e a
            linha repetida ocupa espaço para não dizer nada. */}
        {arquivo.contexto && arquivo.contexto !== arquivo.titulo ? (
          <p className="text-text-muted truncate text-xs">{arquivo.contexto}</p>
        ) : null}
        {arquivo.enviadoEm ? (
          <p className="text-text-muted text-xs tabular-nums">
            enviado em{" "}
            {format(parseISO(arquivo.enviadoEm), "dd/MM/yy", { locale: ptBR })}
          </p>
        ) : null}

        <div className="mt-auto pt-3">
          {arquivo.arquivo ? (
            <span className="flex flex-wrap gap-2">
            <a
              href={arquivo.arquivo.href}
              target="_blank"
              rel="noreferrer"
              className="bg-action text-action-foreground inline-flex min-h-9 items-center gap-2 rounded-md px-3 text-sm font-medium"
            >
              <Eye aria-hidden className="size-4" />
              Visualizar
            </a>
            <a
              href={arquivo.arquivo.href}
              download={arquivo.arquivo.nome}
              className="hover:bg-accent border-input bg-card inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors"
            >
              <Download aria-hidden className="size-4" />
              Baixar
              {formato ? (
                <span className="text-text-muted text-[11px] font-semibold">
                  {formato}
                </span>
              ) : null}
            </a>
            </span>
          ) : arquivo.caminho ? (
            <Link
              href={arquivo.caminho}
              className="hover:bg-accent border-input bg-card inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors"
            >
              Abrir
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          ) : (
            /* SEM ARQUIVO E SEM TELA: o material de demanda que foi aprovado
               sem nada anexado. A frase diz isso em vez de um botão que não
               leva a lugar nenhum. */
            <p className="text-text-muted text-xs italic">
              Sem arquivo guardado.
            </p>
          )}
        </div>
      </div>
    </li>
  );
}
