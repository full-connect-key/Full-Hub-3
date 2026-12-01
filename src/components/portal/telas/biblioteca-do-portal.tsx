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

/**
 * A BIBLIOTECA — onde o cliente pega de volta o material pronto.
 *
 * **SÃO DUAS SEÇÕES desde a migration 0139**, e até ela era uma só — a razão
 * estava escrita em `lib/dominio/biblioteca.ts`: *"das cinco abas do roteiro,
 * quatro não têm tabela, bucket nem tela de upload por trás"*, e a frase
 * seguinte dizia de quem era a decisão — *"o que falta é decisão de quem usa,
 * não de quem escreve"*. Ela foi tomada:
 *
 *   - **Materiais aprovados** — o que o cliente aprovou, navegado por vertente
 *     (item 29, migration 0119), com "Todos os materiais" na primeira posição;
 *   - **Arquivos da marca** — as pastas que a gestão monta (migration 0139),
 *     que é o *"logo, banners, e tudo mais que ele precisar"* do pedido.
 *
 * **A barra nasce cumprindo a regra "menos de duas seções não vira barra"**, e
 * não a contrariando.
 *
 * **Tudo mora na URL**, como todo filtro de listagem do produto: "manda o
 * link do KV" precisa ser um link.
 *
 * ---------------------------------------------------------------------------
 * **AS DUAS LEITURAS SÃO SEPARADAS, e só a da seção aberta acontece.** Um
 * `Promise.all` com as duas custaria a ida ao banco do acervo em toda visita à
 * grade de materiais, que é a seção que quase toda visita abre — e a do acervo
 * são duas consultas mais uma ida ao Storage.
 * ---------------------------------------------------------------------------
 */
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
  /**
   * A CONTA DO ACERVO DE MARCA, decidida por quem chama.
   *
   * **E é obrigatório que seja de quem chama**, ao contrário da empresa da
   * fileira de vertentes: aquela sai do próprio acervo de materiais
   * (`empresaUnicaDoAcervo`), e aqui isso não serve — uma conta nova pode ter
   * o logo guardado e nenhum material aprovado, que é justamente o primeiro
   * dia de uso. Derivá-la dos materiais deixaria o acervo invisível ali.
   *
   * **E não `obterMinhasEmpresas()` aqui dentro**, porque quem olha pode ser a
   * equipe: aquela leitura é recortada pela RLS, então para `is_staff()` ela
   * devolve TODAS as contas ativas — e numa agência com um cliente só ela
   * escolheria aquele. Cada página sabe de quem é a tela dela.
   */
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
          /* SEM CONTA NÃO HÁ ACERVO A MOSTRAR, e a frase diz qual é o passo em
             vez de uma lista vazia: quem responde por duas empresas e não
             escolheu nenhuma no cabeçalho não tem de que conta ver o logo. É a
             decisão da grade do Feed, que é de uma rede só e nunca escolhida
             em silêncio. */
          <p className="text-text-muted rounded-card border border-dashed p-4 text-sm">
            Escolha a empresa no alto da página para ver os arquivos da marca
            dela.
          </p>
        )}
      </div>
    );
  }

  const todos = await arquivosDaBiblioteca(base, clienteId ?? undefined);

  /* ------------------------------------------------- de quem é este acervo --
     A FILEIRA DE VERTENTES SÓ EXISTE PARA UMA EMPRESA, e quem responde é o
     próprio acervo: `empresaUnicaDoAcervo()`. Nenhuma consulta a mais para
     descobrir isso — quem responde por duas contas e não escolheu nenhuma no
     cabeçalho vê o material das duas, e "Institucional" existe nas duas com
     ids diferentes.

     **Ela sai de `clienteId` só quando ele vem**, que é a visualização
     administrativa; no portal do cliente ele é nulo na maioria das visitas, e
     aí é o acervo que diz. Perguntar `obterMinhasEmpresas()` daria a mesma
     resposta e uma ida ao banco a mais. */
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
        /* O VAZIO DO RECORTE TEM FRASE PRÓPRIA. Repetir "nada aprovado ainda"
           para quem acabou de escolher uma vertente seria a tela afirmando que
           o acervo está vazio quando ela só não achou nada NAQUELE recorte.

           **E ela não nomeia o que foi escolhido**, de propósito: com quatro
           controles a frase teria de dizer qual dos quatro esvaziou a grade —
           e os quatro estão à vista, logo acima, com o "Limpar" ao lado. */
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

/**
 * AS PASTAS, por frente: Social Media (um mês por pasta), Campanhas e
 * Demandas. É a tela de quem chega sem procurar nada; a busca e os filtros
 * continuam mostrando os materiais soltos.
 */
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
        {/* A FRENTE E A VERTENTE NA MESMA LINHA DE CIMA, separadas por ponto:
            as duas situam o material e nenhuma delas é o material. O ponto é o
            separador que a lista do Social Media já usa, e sem ele "Campanhas
            Institucional" se lê como uma coisa só.

            **A vertente SOME quando não há**, e não vira "Sem vertente" aqui:
            o cartão não é o lugar de afirmar uma ausência — quem a afirma é o
            chip, que existe só quando há material nele. */}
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
          {/* BAIXAR QUANDO HÁ ARQUIVO, e abrir quando não há.
              **O post nunca tem**, e é decisão escrita do produto: quem
              publica é a agência, e o que o cliente leva é a peça no ar.
              Um botão "Baixar" desligado em toda peça de social seria ruído
              em metade da grade. */}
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
              {/* O FORMATO NO PRÓPRIO BOTÃO, e é o que torna o filtro
                  conferível: um seletor "PDF" cujo resultado não diz em
                  nenhum cartão que aquele material É PDF é um recorte que a
                  pessoa não tem como verificar. E ele vai aqui e não numa
                  linha própria porque é a resposta de "o que eu vou receber
                  se clicar" — a pergunta que se faz no instante do clique. */}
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
