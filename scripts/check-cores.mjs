/**
 * A prova da identidade visual.
 *
 * Duas perguntas, e as duas com resposta objetiva:
 *
 *   1. Existe cor literal fora do arquivo de tokens?
 *      O critério de aceite do sprint é textual: procurar por #7FCFF5, #545960
 *      ou qualquer hex fora de globals.css tem que voltar vazio.
 *
 *   2. Todo par texto/fundo é legível?
 *      Mínimo 4.5:1 para texto normal, 3:1 para texto grande e para elemento
 *      de interface (borda, ícone sozinho). A paleta tem um azul muito claro,
 *      e azul claro convida ao erro de pôr texto branco em cima — 1.7:1. Este
 *      script é o que impede isso de entrar sem ninguém ver.
 *
 * Roda com: npm run check:cores
 */
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const CSS = "src/app/globals.css";

/* As exceções, cada uma com motivo. Nenhuma delas é cor de interface. */
const EXCECOES = [
  /* A EXCEÇÃO DO `editor-rico.tsx` SAIU, e a remoção é o ponto da entrega que
     a tirou. O motivo dela dizia que a cor escolhida é gravada DENTRO do
     documento do TipTap e que uma `var()` ali "viajaria junto com o conteúdo";
     hoje é exatamente isso que ela faz — o documento grava o NOME
     (`var(--rico-vermelho)`), o valor mora no `globals.css` com par no `.dark`,
     e a seção "Paleta do editor do briefing", abaixo, mede os pares.

     Uma isenção que deixou de ser verdade é pior que isenção nenhuma: ela é
     lida justamente por quem está em dúvida, e afirma que aquele arquivo tem
     cor literal quando ele não tem mais nenhuma. É a regra das `ISENTAS` do
     `check:acoes` e do `-- SEM LINHA:` do `onde-esta-o-banco.sql`, aplicada à
     lista de exceções desta varredura. */
  {
    arquivo: "src/app/layout.tsx",
    motivo:
      "theme-color do navegador: vai numa meta tag, que só aceita cor literal — " +
      "var() não resolve lá.",
  },
  {
    arquivo: "src/app/icon.svg",
    motivo:
      "ícone da aba: o navegador serve o arquivo sozinho, sem a folha de estilo do " +
      "app, então não existe var(--marca-disco) para ele ler. São os mesmos três " +
      "valores do símbolo, e é por isso que o .svg entrou na varredura — fora dela, " +
      "a regra diria que só há dois lugares com cor literal e ninguém saberia do " +
      "terceiro.",
  },
];

// --- leitura dos tokens ----------------------------------------------------

function blocos(css) {
  const pegar = (seletor) => {
    const i = css.indexOf(`${seletor} {`);
    if (i < 0) throw new Error(`Bloco ${seletor} não encontrado em ${CSS}`);
    const abre = css.indexOf("{", i);
    const fecha = css.indexOf("\n}", abre);
    return css.slice(abre + 1, fecha);
  };
  return { claro: pegar(":root"), escuro: pegar(".dark") };
}

function declaracoes(texto) {
  const mapa = new Map();
  for (const linha of texto.split("\n")) {
    const limpa = linha.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    const m = limpa.match(/^(--[a-z0-9-]+)\s*:\s*([^;]+);/i);
    if (m) mapa.set(m[1], m[2].trim());
  }
  return mapa;
}

/** Resolve var(--x) até chegar num hex. Herda do claro no tema escuro. */
function resolver(nome, tema, base, vistos = new Set()) {
  if (vistos.has(nome)) throw new Error(`Ciclo em ${nome}`);
  vistos.add(nome);

  const valor = tema.get(nome) ?? base.get(nome);
  if (!valor) throw new Error(`Token ${nome} não existe`);

  const v = valor.trim();
  if (v.startsWith("#")) return v;

  const m = v.match(/^var\((--[a-z0-9-]+)\)$/i);
  if (m) return resolver(m[1], tema, base, vistos);

  throw new Error(`Token ${nome} não é hex nem var(): ${v}`);
}

// --- contraste -------------------------------------------------------------

function canais(hex) {
  const h = hex.replace("#", "");
  const largo = h.length <= 4;
  const ler = (i) =>
    largo ? parseInt(h[i] + h[i], 16) : parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return [ler(0), ler(1), ler(2)];
}

function luminancia(hex) {
  const [r, g, b] = canais(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a, b) {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// --- e as cores que precisam ser DISTINGUÍVEIS entre si ---------------------
//
// Contraste responde "dá para LER o texto em cima disto". Ele não responde
// "dá para diferenciar isto daquilo", e são perguntas diferentes: dois botões
// podem ter 10:1 cada um e serem a mesma cor um para o outro.
//
// **O produto já tinha pago por isso uma vez, à mão.** O Financeiro mediu o
// par receita/despesa e recusou o encode óbvio: *"o par dá ΔE 4,2 em
// deuteranopia — as duas linhas ficam idênticas para quem tem daltonismo
// vermelho-verde, que é o mais comum"*. Aquela medição foi feita uma vez, por
// uma pessoa, e não ficou em lugar nenhum que reprove.
//
// Ela passou a ficar porque a entrega seguinte repetiu o erro: a primeira
// versão dos três botões de decisão usou `--warning` cheio no "Solicitar
// ajustes", e `--warning` é cor de TEXTO — escurecida de propósito até ler
// bem a 11px. Âmbar escurecido é marrom, e o marrom contra o vermelho da
// recusa dá **ΔE 1,2** em deuteranopia: os dois desfechos negativos, lado a
// lado, na mesma cor. Contraste passava nos dois (6,33:1 e 6,47:1), e nenhuma
// das onze verificações do projeto tinha como perceber.

// Brettel/Viénot: a simulação clássica, no espaço LMS de Hunt-Pointer-Estévez.
function paraLms([r, g, b]) {
  return [
    17.8824 * r + 43.5161 * g + 4.11935 * b,
    3.45565 * r + 27.1554 * g + 3.86714 * b,
    0.0299566 * r + 0.184309 * g + 1.46709 * b,
  ];
}

function deLms([l, m, s]) {
  return [
    0.0809444479 * l - 0.130504409 * m + 0.116721066 * s,
    -0.0102485335 * l + 0.0540193266 * m - 0.113614708 * s,
    -0.000365296938 * l - 0.00412161469 * m + 0.693511405 * s,
  ];
}

function linear(hex) {
  return canais(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
}

function simular(hex, tipo) {
  if (tipo === "normal") return linear(hex);
  let [l, m, s] = paraLms(linear(hex));
  if (tipo === "protanopia") l = 2.02344 * m - 2.52581 * s;
  if (tipo === "deuteranopia") m = 0.494207 * l + 1.24827 * s;
  return deLms([l, m, s]);
}

// CIE76 sobre L*a*b*, que é a mesma conta do Financeiro.
function lab([r, g, b]) {
  const fix = (v) => Math.min(1, Math.max(0, v));
  const [R, G, B] = [fix(r), fix(g), fix(b)];
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const [fx, fy, fz] = [f(X), f(Y), f(Z)];
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function distancia(a, b, tipo) {
  const la = lab(simular(a, tipo));
  const lb = lab(simular(b, tipo));
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
}

// O PISO É 10, e ele vem do que já foi recusado: o Financeiro descartou um par
// a 4,2 como indistinguível, e as três decisões hoje ficam entre 24 e 69 —
// então 10 reprova o que já se sabe ruim e passa longe de tudo o que o
// produto usa. Ele não é um número da literatura; é a régua desta casa.
const DISTINGUIVEL = 10;

// Grupos em que a cor é o que separa um item do outro. Não é toda cor do
// produto: só onde duas coisas aparecem JUNTAS e a cor é parte de como se
// diz qual é qual.
//
// OS SETE TONS DE STATUS NÃO SÃO UM GRUPO, e a ausência é declarada com o
// número porque sem ele ela pareceria conveniência.
//
// Rodando os chãos como grupo, vários pares ficam abaixo do piso: `--lima` ×
// `--danger` dá ΔE 3,4 em deuteranopia — "Entregue" e "Em ajuste" com a mesma
// frente para quem não separa vermelho de verde.
//
// (O pior par era `--marrom-soft` × `--danger-soft`, a ΔE 0,8 no tema escuro,
// e ele saiu com o tom: o marrom tinha dois consumidores, e os dois passaram
// para o âmbar por decisão do usuário.)
//
// Eles ficam de fora porque a cor NUNCA é o único sinal ali: o nome do status
// é escrito dentro da caixa, em caixa alta, e o selo carrega o rótulo por
// extenso. É a mesma razão do `--rosa` da 0130, e é a propriedade que a mesma
// migration já tinha declarado — os fundos pálidos do tema claro vivem entre
// ΔE 3,5 e 8,9 entre si por construção.
//
// Quem um dia quiser que a cor sozinha baste precisa de outra paleta inteira;
// os sete pares acima são a lista do que teria de ser refeito.
const GRUPOS = [
  {
    nome: "as três decisões, lado a lado",
    tokens: ["--aprovar", "--ajustar", "--recusar"],
    // Por que estes e não os `-foreground`: o que o olho compara entre dois
    // botões é o CHÃO deles. O texto de cada um já foi medido contra o chão
    // dele na seção de contraste, acima.
  },
  {
    nome: "as séries do gráfico",
    tokens: ["--serie-1", "--serie-2", "--serie-neg"],
    // Aqui a cor é o ÚNICO sinal — uma linha de gráfico não tem palavra nem
    // ícone —, e foi este grupo que ensinou a conta ao produto.
  },
];

// --- os pares que a interface realmente usa --------------------------------

const NORMAL = 4.5;
const GRANDE = 3;

const PARES = [
  // Texto sobre as superfícies.
  ["--text-primary", "--surface-page", NORMAL, "texto principal na página"],
  ["--text-primary", "--surface-card", NORMAL, "texto principal no cartão"],
  ["--text-secondary", "--surface-page", NORMAL, "texto de apoio na página"],
  ["--text-secondary", "--surface-card", NORMAL, "texto de apoio no cartão"],
  // NORMAL E NAO GRANDE, e a troca é a correção de um furo desta lista.
  //
  // `--text-muted` tem 330 usos na interface, e quase todos são `text-xs` ou
  // `text-[11px]` — texto NORMAL para a WCAG, que só chama de grande a partir
  // de 24px (ou 18,7px em negrito). Medi-lo a 3:1 era abençoar o par no limite
  // errado, e ele passava com 3,39:1.
  ["--text-muted", "--surface-card", NORMAL, "texto discreto (rótulo, legenda)"],
  ["--text-muted", "--surface-page", NORMAL, "texto discreto na página"],

  // E SOBRE OS CINCO FUNDOS TINGIDOS, que é onde ele estava reprovando.
  //
  // A lista dizia, doze linhas abaixo, que `--text-muted` sobre um `*-soft`
  // dá 4,03 a 4,49:1 — e resolvia isso mandando usar `--text-secondary` ali.
  // A recomendação valia para UM componente e a interface tem 330 usos do
  // token: a varredura da página viva achou 53 nós em selo de post, cabeçalho
  // de tabela, lista de cartão de atenção e dia da semana da matriz.
  //
  // Então o token foi escurecido, e estas cinco linhas são o que tira a regra
  // do lugar de chamada: elas medem o token contra TODO fundo em que ele pode
  // cair, e não contra os dois em que ele já passava.
  ["--text-muted", "--muted", NORMAL, "texto discreto sobre o selo neutro"],
  ["--text-muted", "--blue-soft", NORMAL, "texto discreto no bloco azul"],
  ["--text-muted", "--warning-soft", NORMAL, "texto discreto no bloco de atenção"],
  ["--text-muted", "--danger-soft", NORMAL, "texto discreto no bloco de alerta"],
  ["--text-muted", "--success-soft", NORMAL, "texto discreto no bloco bom"],

  // O RÓTULO DO CARTÃO DE NÚMERO SOBRE OS TRÊS FUNDOS TINGIDOS.
  //
  // Um fundo `*-soft` não é o cartão nem a página, e a lista só tinha essas
  // duas — então o rótulo em `--text-muted` sobre eles (4,03 a 4,49:1 a 12px)
  // passava sem nada conferir. O componente usa `--text-secondary` nos três
  // desde o Sprint 16, e estas linhas são o que impede a volta.
  ["--text-secondary", "--warning-soft", NORMAL, "rótulo do cartão de atenção"],
  ["--text-secondary", "--danger-soft", NORMAL, "rótulo do cartão de alerta"],
  ["--text-secondary", "--success-soft", NORMAL, "rótulo do cartão bom"],

  // O CHIP DO CALENDÁRIO DE TASKS, que é o primeiro lugar do produto a pôr o
  // título de um item sobre fundo tingido.
  //
  // Ele era um cartão branco com um fio de cor na esquerda, e virou o fundo
  // inteiro quando o usuário pediu a tela "visualmente mais colorida" — então
  // `--text-primary` (o nome da etapa) e `--text-muted` (a linhagem) caem
  // sobre quatro fundos que nenhuma linha desta lista media com eles.
  //
  // `--text-muted` sobre os três `*-soft` já está medido acima; o que faltava
  // era `--accent`, e ele é o caso que não dá para deduzir: no tema claro
  // `--accent` aponta para `--blue-soft`, no escuro para
  // `--surface-sidebar-2`. São dois fundos diferentes com o mesmo nome de
  // token, e só medir os dois temas responde.
  ["--text-primary", "--danger-soft", NORMAL, "nome da etapa no chip vencido"],
  ["--text-primary", "--warning-soft", NORMAL, "nome da etapa no chip de hoje"],
  ["--text-primary", "--success-soft", NORMAL, "nome da etapa no chip concluído"],
  ["--text-primary", "--accent", NORMAL, "nome da etapa no chip em produção"],
  ["--text-muted", "--accent", NORMAL, "linhagem no chip em produção"],
  // A TERCEIRA LINHA do chip é o nome do cliente, em `--text-secondary`: o
  // chip passou a ter cliente, demanda e etapa em três pesos (proposta C).
  // `--text-secondary` sobre os três `*-soft` já está medido acima, no bloco
  // do rótulo do cartão de número; faltava `--accent`, pelo mesmo motivo das
  // duas linhas acima — ele é outro fundo em cada tema.
  ["--text-secondary", "--accent", NORMAL, "nome do cliente no chip em produção"],

  // O PAR NEUTRO, e ele é a terceira vez que esta lista fica para trás da
  // interface.
  //
  // `--muted` aponta para `--neutral-soft`, e é o fundo dos selos neutros — a
  // camada "quem está fora" do calendário, o cabeçalho de mês da linha do
  // tempo, o dia de outro mês na grade. Sobre ele, `--text-muted` dá
  // **4,43:1**: passa raspando POR BAIXO do mínimo, e nenhuma linha desta
  // lista media a combinação. Quem pegou foi o axe-core, na imagem do
  // protótipo, em três lugares de uma vez.
  //
  // `--neutral` é o primeiro-plano nomeado de `--neutral-soft` e dá 6,3:1. As
  // duas linhas ficam: a de baixo é o que impede alguém de voltar ao
  // `--text-muted` achando que só a cor mudou.
  ["--muted-foreground", "--muted", NORMAL, "o apelido do shadcn sobre o selo neutro"],
  ["--neutral", "--muted", NORMAL, "texto sobre o selo neutro"],
  ["--text-secondary", "--muted", NORMAL, "texto de apoio sobre o selo neutro"],

  // A regra da casa: azul claro pede texto escuro.
  ["--primary-foreground", "--primary", NORMAL, "BOTÃO PRIMÁRIO — a regra da casa"],
  ["--brand-foreground", "--brand", NORMAL, "texto sobre a cor da marca"],

  // O azul legível.
  ["--accent-strong", "--surface-card", NORMAL, "link no cartão"],
  ["--accent-strong", "--surface-page", NORMAL, "link na página"],
  ["--accent-foreground", "--accent", NORMAL, "ícone no quadrado azul claro"],
  ["--info-foreground", "--info", NORMAL, "texto sobre o azul de informação"],

  // A barra lateral escura.
  // A BARRA LATERAL PASSOU A SEGUIR O TEMA (interface "Leve"), então estas seis
  // linhas mediam o par errado: elas conferiam `--text-on-dark` sobre
  // `--surface-sidebar`, e no tema claro isso virou texto branco sobre branco.
  // Deixá-las como estavam faria a varredura reprovar um par que a tela não usa
  // e calar sobre os pares que ela passou a usar — que é o pior dos dois.
  ["--text-secondary", "--surface-sidebar", NORMAL, "nome do item no menu"],
  ["--text-primary", "--surface-sidebar-2", NORMAL, "item do menu em destaque"],
  ["--sidebar-ativo-texto", "--sidebar-ativo-fundo", NORMAL, "ITEM ATIVO do menu"],
  ["--sidebar-ativo-texto", "--surface-sidebar", NORMAL, "item ativo sobre a barra"],
  // O PAR `--text-muted` SOBRE A BARRA LATERAL SAIU DAQUI, e a ausência é a
  // correção: nenhuma tela usa mais essa combinação. A barra é escura nos dois
  // temas, então o token dela é `--text-on-dark-muted`, medido logo abaixo.
  //
  // Ele estava aqui como TEXTO GRANDE, por causa do cargo no rodapé do menu —
  // e o cargo é `text-xs`. A linha dizia "ok" em 4,49:1 enquanto o mínimo do
  // uso real era 4,5:1. Medir um par que ninguém usa é pior que não medir: a
  // lista fica com uma linha verde que não protege tela nenhuma.
  // O item de menu de módulo OPCIONAL. Ele é mais apagado de propósito, e
  // por isso precisa ser MEDIDO: o primeiro valor tentado foi
  // `text-on-dark/45`, que dava 4,05:1 — abaixo do mínimo para texto. Este
  // par é o motivo de o token existir em vez da opacidade.
  ["--text-muted", "--surface-sidebar", NORMAL, "item discreto do menu"],
  ["--text-muted", "--surface-sidebar-2", NORMAL, "item discreto sobre hover"],
  // ESTES DOIS ENTRARAM DEPOIS, e quem os achou foi o axe na página viva, não
  // esta lista — porque eles não estavam nela. O selo "Admin" e o perfil da
  // pessoa usavam `--brand-blue`, que é o azul claro: ele se lê sobre a barra
  // ESCURA, e a barra ficou branca. É a regra da casa virada do avesso — azul
  // claro pede texto escuro — e ela reapareceu no dia em que o fundo mudou.
  // O selo ainda usava `bg-brand-blue/15`, opacidade que o produto proíbe em
  // cor de estado desde sempre; ela passava despercebida sobre o escuro.
  // E o primeiro conserto estava errado nos DOIS temas: `--blue-strong` sobre
  // `--blue-soft` dá 5,24:1 no claro e **2,35:1 no escuro**, porque lá os dois
  // tokens são escuros. O par que serve nos dois é o que o produto já usa no
  // quadrado de ícone — `--accent` com `--accent-foreground` —, e ele existe
  // exatamente para isso: é "o azul legível no tema de agora".
  // E ELE PASSOU A COBRIR O CHIP DO CALENDARIO TAMBEM (0105). Com uma camada
  // só, a cor do chip do mês deixou de distinguir coisa alguma e passou a sair
  // do TIPO do evento — e as duas entradas azuis de `COR_DO_TIPO_DE_EVENTO`
  // usavam justamente `--blue-strong` sobre `--blue-soft`, o par que o
  // parágrafo acima reprova no escuro. Elas trocaram para este, que é "o azul
  // legível no tema de agora", então a 0105 não traz par de cor novo: ela
  // conserta um que ninguém tinha medido porque ele vivia em duas telas que a
  // imagem do protótipo não captura no escuro.
  ["--accent-foreground", "--accent", NORMAL, "selo Admin na barra e chip do calendário"],

  // A MALHA DO TOPO, medida contra o composto e não contra a página. Estes
  // quatro pares foram o que decidiu o alfa dela: com o 0,75 da proposta os
  // três tokens de texto passavam e o LINK dava 4,01:1. O alfa caiu para 0,36
  // por causa desta linha, e não por gosto.
  ["--text-primary", "--malha-no-pior-caso", NORMAL, "título sobre a malha"],
  ["--text-secondary", "--malha-no-pior-caso", NORMAL, "texto de apoio sobre a malha"],
  ["--text-muted", "--malha-no-pior-caso", NORMAL, "rótulo sobre a malha"],
  ["--accent-strong", "--malha-no-pior-caso", NORMAL, "link sobre a malha"],

  // O AMARELO SOBRE OS FUNDOS EM QUE ELE CAI, e não só sobre o par nomeado.
  // Ele estava medido contra o cartão e contra --warning-soft, e o axe o
  // achou em 16 telas sobre a PÁGINA, a 4,32:1. É a terceira causa do
  // contraste de novo: um token de 300 usos não se conserta no lugar de
  // chamada, porque o 17º fica para trás.
  ["--warning", "--surface-page", NORMAL, "selo de atenção sobre a página"],
  ["--warning", "--neutral-soft", NORMAL, "selo de atenção sobre o cinza suave"],

  // O DEGRADÊ DA PÍLULA DE AÇÃO, medido nas três paradas e não só no meio.
  // O da proposta passava no meio (4,50) e dava 2,02:1 na ponta ciano — medir
  // uma parada só é a mesma armadilha de medir o texto contra o branco em vez
  // de contra a malha.
  // E O PREENCHIMENTO CHEIO, que nunca esteve aqui. Ele passou a ser o azul
  // oficial do Full Hub, e o par branco/`--action` era o único do botão que
  // ninguém media — o royal dava 4,50:1, raspando o mínimo, e isso só
  // apareceu quando a troca de paleta obrigou a medir.
  //
  // O SEGUNDO É O MESMO PAR RESOLVIDO QUE "ITEM ATIVO do menu", e a
  // duplicação é deliberada — é a decisão de `--roxo`/`--ferias`: hoje uma
  // linha mediria as duas, e no dia em que alguém repontar
  // `--sidebar-ativo-*` esta continua medindo os CHIPS, que são 20 telas
  // escrevendo `bg-action-soft text-action-text` fora da barra lateral.
  ["--action-foreground", "--action", NORMAL, "rótulo no botão cheio"],
  ["--action-text", "--action-soft", NORMAL, "item ativo e chip de ação"],

  ["--action-foreground", "--action-grad-1", NORMAL, "rótulo no início do degradê"],
  ["--action-foreground", "--action-grad-2", NORMAL, "rótulo no meio do degradê"],
  ["--action-foreground", "--action-grad-3", NORMAL, "rótulo no fim do degradê"],
  ["--accent-strong", "--surface-sidebar", NORMAL, "perfil da pessoa na barra"],

  // `--brand-navy` como superfície. Ele era o painel da marca na tela de login,
  // que SAIU quando a porta virou preta com a molécula — e continua sendo o
  // fundo da faixa de identidade do portal do cliente quando a empresa não
  // subiu capa. Fundo próprio, escuro nos DOIS temas como a barra lateral,
  // então o texto em cima dele é medido aqui e não herda a conta de nenhuma
  // superfície que troca com o tema.
  ["--text-on-dark", "--brand-navy", NORMAL, "nome sobre o azul escuro da marca"],
  ["--text-on-dark-muted", "--brand-navy", NORMAL, "apoio sobre o azul escuro da marca"],

  // --- A PORTA: as quatro telas de (auth) -----------------------------------
  //
  // O vidro do cartão é medido contra o PIOR CASO, e é essa a única conta
  // honesta aqui: o fundo é preto com a molécula azul passando, então o fundo
  // efetivo de um texto do cartão vai de quase preto até o composto do vidro
  // sobre o ponto MAIS CLARO dela. **Ninguém mede uma cor que anda** — quem
  // garante o contraste é o cartão, e é contra o pior caso dele que os três
  // tokens de texto precisam fechar.
  //
  // Medir contra `--auth-fundo` (preto) passaria por larga margem afirmando
  // algo que a tela não garante: a proposta usava vidro a 58%, e nesse valor
  // `--auth-apoio` dava 2,50:1 contra o pior caso e 15:1 contra o preto. As
  // duas contas existiam; só uma descrevia a tela.
  ["--auth-texto", "--vidro-no-pior-caso", NORMAL, "título e valor digitado na porta"],
  ["--auth-rotulo", "--vidro-no-pior-caso", NORMAL, "rótulo de campo na porta"],
  ["--auth-apoio", "--vidro-no-pior-caso", NORMAL, "subtítulo, link e placeholder na porta"],
  // O azul da marca aparece na porta como texto em três lugares: a palavra
  // "chave" do lema, o ícone do escudo em trocar-senha e o fundo do botão.
  ["--brand-blue", "--vidro-no-pior-caso", NORMAL, "a palavra \"chave\" no lema"],
  // E o mesmo trio contra o preto, que é o outro extremo do que passa atrás.
  // Os dois lados entram porque um token pode reprovar no claro E no escuro por
  // razões opostas — foi o que aconteceu com `--text-muted` no Sprint 16.
  ["--auth-apoio", "--auth-fundo", NORMAL, "apoio da porta sobre o preto"],
  ["--brand-blue", "--auth-fundo", GRANDE, "o símbolo da marca sobre o preto"],

  // Estados: cor cheia com texto por cima, e fundo suave com a cor como texto.
  ["--success-foreground", "--success", NORMAL, "texto sobre verde"],
  ["--warning-foreground", "--warning", NORMAL, "texto sobre âmbar"],
  ["--destructive-foreground", "--destructive", NORMAL, "texto sobre vermelho"],
  // O MESMO PAR PELO NOME CANÔNICO, e as duas linhas ficam de propósito.
  // `--destructive` aponta para `--danger` e `--destructive-foreground` para
  // `--danger-foreground`, então hoje uma linha mede as duas — e é justamente
  // por isso que as duas estão aqui: no dia em que alguém desfizer a cadeia,
  // uma mede o botão de apagar e a outra mede a decisão de recusar, em vez de
  // uma afirmar sobre a outra. É a decisão de `--ferias`/`--roxo`.
  ["--danger-foreground", "--danger", NORMAL, "texto sobre o vermelho da recusa"],
  // E O HOVER DOS TRÊS, que é a metade que só apareceu porque foi medida. A
  // primeira versão do botão usava `hover:brightness-110`, e um filtro do
  // Tailwind não é cor nomeada: esta varredura não tem como resolvê-lo, então
  // ela dizia "tudo certo" sobre um hover em que branco sobre o verde claro
  // caía para 4,26:1 — abaixo do mínimo, no botão mais clicado do produto.
  // É a razão de `--action-grad-1/2/3` existirem: o que a varredura não mede
  // vira token para poder ser medido.
  // OS TRÊS CHÃOS DE DECISÃO SÃO TOKENS PRÓPRIOS e não `--success`,
  // `--warning` e `--danger` — a razão, com os números, está no `globals.css`.
  // Eles não têm par no `.dark` porque preenchimento carrega o próprio chão
  // (a decisão de `--action`), então a varredura mede os dois temas e os dois
  // dão o mesmo número: é o certo, e é o que mata a colisão do tema escuro
  // por construção.
  ["--aprovar-foreground", "--aprovar", NORMAL, "aprovar"],
  ["--ajustar-foreground", "--ajustar", NORMAL, "solicitar ajustes"],
  ["--recusar-foreground", "--recusar", NORMAL, "recusar"],
  ["--aprovar-foreground", "--aprovar-hover", NORMAL, "aprovar, com o ponteiro em cima"],
  ["--ajustar-foreground", "--ajustar-hover", NORMAL, "solicitar ajustes, com o ponteiro em cima"],
  ["--recusar-foreground", "--recusar-hover", NORMAL, "recusar, com o ponteiro em cima"],

  // A CAIXA DE STATUS CHEIA do cabeçalho de grupo. Ela é a segunda família que
  // carrega o próprio chão, então cada par é medido UMA vez: sem linha no
  // `.dark`, o tema não muda nem o chão nem o texto.
  //
  // Os sete são medidos aqui mesmo que três deles tenham hoje o mesmo valor da
  // família das decisões, e a duplicação é a decisão de `--roxo`/`--ferias`:
  // no dia em que uma das duas andar, cada linha continua medindo a sua.
  ["--status-marca-foreground", "--status-marca", NORMAL, "caixa de em andamento"],
  ["--status-laranja-foreground", "--status-laranja", NORMAL, "caixa de aguardando informações"],
  ["--status-atencao-foreground", "--status-atencao", NORMAL, "caixa de ajustes (fluxo do cliente)"],
  ["--status-positivo-foreground", "--status-positivo", NORMAL, "caixa de concluído"],
  ["--status-lima-foreground", "--status-lima", NORMAL, "caixa de entregue"],
  ["--status-negativo-foreground", "--status-negativo", NORMAL, "caixa de em ajuste"],
  ["--status-marca-foreground", "--status-marca-hover", NORMAL, "caixa de em andamento, com o ponteiro em cima"],
  ["--status-laranja-foreground", "--status-laranja-hover", NORMAL, "caixa de aguardando informações, com o ponteiro em cima"],
  ["--status-atencao-foreground", "--status-atencao-hover", NORMAL, "caixa de ajustes (fluxo do cliente), com o ponteiro em cima"],
  ["--status-positivo-foreground", "--status-positivo-hover", NORMAL, "caixa de concluído, com o ponteiro em cima"],
  ["--status-lima-foreground", "--status-lima-hover", NORMAL, "caixa de entregue, com o ponteiro em cima"],
  ["--status-negativo-foreground", "--status-negativo-hover", NORMAL, "caixa de em ajuste, com o ponteiro em cima"],
  // AS TRÊS DECISÕES COMO TEXTO SOBRE O CARTÃO. É onde elas caem quando a ação
  // é secundária e vive num item de menu: ali a cor é do TEXTO, porque um
  // fundo cheio dentro de uma lista se lê como "selecionado" e não como
  // "recusar". `--popover` aponta para `--surface-card`, então este é o par.
  ["--success", "--surface-card", NORMAL, "aprovar como texto no menu"],
  ["--warning", "--surface-card", NORMAL, "solicitar ajustes como texto no menu"],
  ["--danger", "--surface-card", NORMAL, "recusar como texto no menu"],
  ["--success", "--success-soft", NORMAL, "selo de sucesso"],
  ["--warning", "--warning-soft", NORMAL, "selo de atenção"],
  ["--danger", "--danger-soft", NORMAL, "selo de erro"],
  ["--neutral", "--neutral-soft", NORMAL, "selo neutro (prioridade Normal)"],
  ["--ferias", "--ferias-soft", NORMAL, "selo de férias"],
  // O MESMO VALOR POR OUTRO NOME, e as duas linhas ficam. `--ferias` aponta
  // para `--roxo` desde a 0109, então medir uma mediria as duas — e é
  // justamente por isso que as duas estão aqui: no dia em que alguém desfizer
  // a cadeia e der um valor próprio a `--ferias`, uma linha mede a matriz do
  // Day Off e a outra mede o chip do calendário, em vez de uma afirmar sobre
  // a outra. É a decisão do par nomeado aplicada à lista que o confere.
  ["--roxo", "--roxo-soft", NORMAL, "chip de convenção e feira no calendário"],
  // O PAR DO ANIVERSÁRIO (0130). Ele entrou porque não havia par livre — os
  // cinco do calendário já têm dono —, e é o precedente do `--roxo` na 0109:
  // categoria nova que não cabe em nenhum ganha token próprio e medido.
  ["--rosa", "--rosa-soft", NORMAL, "chip de aniversário no calendário"],

  // --- OS TRÊS PARES QUE OS SETE STATUS PEDIRAM ---------------------------
  //
  // Decisão do usuário, com a paleta por extenso. Os sete status da Task
  // mapeavam em CINCO tons, então três pares de caixas do cabeçalho de grupo
  // da Lista saíam com o mesmo chão — e este projeto registrava a dívida em
  // voz alta como "não foi feito", justamente porque ela custa uma cor NOVA
  // MEDIDA por par que falta, em dois temas.
  //
  // Estas são as três linhas que pagam aquela dívida. E elas entraram ANTES
  // da troca do mapa de tons, que é a regra da casa: sem isso a troca seria
  // uma afirmação sobre números que ninguém mediu.
  ["--laranja", "--laranja-soft", NORMAL, "selo de aguardando informações"],
  ["--lima", "--lima-soft", NORMAL, "selo de entregue"],
  // Na matriz o quadrado de férias é só cor, sem texto: vale a régua de
  // elemento de interface.
  ["--ferias", "--surface-card", GRANDE, "quadrado de férias na matriz"],

  // Elemento de interface: 3:1.
  //
  // --border NÃO entra aqui. Ela separa blocos e desenha o contorno do
  // cartão: some sem prejuízo, e o padrão cobra os 3:1 do que identifica um
  // controle, não de divisória. Exigir 3:1 dela daria um traço pesado em
  // volta de cada cartão — o oposto da tela que o sprint descreve.
  //
  // --input entra: é a borda do CONTROLE — o que diz onde se clica. Era "do
  // CAMPO" nesta frase, e a palavra estreita custou 169 botões: o `outline`
  // usava `border` (1,07:1 sobre a página) porque a lista dizia que a borda
  // de 3:1 era coisa de campo. Campo e botão são a mesma pergunta — "isto se
  // clica" —, e os dois pares abaixo já mediam a resposta.
  ["--input", "--surface-card", GRANDE, "borda do controle sobre o cartão"],
  ["--input", "--surface-page", GRANDE, "borda do controle sobre a página"],
  ["--ring", "--surface-card", GRANDE, "anel de foco"],

  // O BOTÃO DO SWITCH SOBRE OS DOIS TRILHOS.
  //
  // Ele é um objeto gráfico que carrega o estado do controle, então vale a
  // régua de elemento de interface — e ele era `--background`, a página, o
  // que dava **1,49:1 no trilho ligado** do tema claro: o switch marcado não
  // tinha botão visível. O trilho ligado era `--brand`, o ciano que a regra
  // escrita deste produto reserva ao símbolo e aos acentos de marca; hoje é
  // `--action`, que é a cor de ação e tem o par branco medido (5,66:1).
  //
  // O botão é `--action-foreground`, que NÃO troca por tema — preenchimento
  // carrega o próprio chão, a decisão da família das três decisões —, então
  // ele se lê nos dois trilhos e nos dois temas.
  ["--action-foreground", "--input", GRANDE, "botão do switch no trilho desligado"],

  // As cores de gráfico. Régua de ELEMENTO DE INTERFACE (3:1): uma linha ou
  // uma barra não é texto, e o que o padrão cobra dela é ser distinguível do
  // fundo.
  //
  // O contraste contra o fundo é só metade do problema, e a outra metade
  // nenhuma conta de luminância pega: o par precisa ser distinguível para
  // quem tem daltonismo. Isso foi medido à parte, com o validador de paleta
  // do skill de visualização — receita/despesa em verde e vermelho dava
  // ΔE 4,2 em deuteranopia, ou seja, duas linhas idênticas. O par azul/roxo
  // dá 9,4, e o eixo azul/laranja do saldo dá 20,5.
  ["--serie-1", "--surface-card", GRANDE, "linha e barra da série 1"],
  ["--serie-2", "--surface-card", GRANDE, "linha e barra da série 2"],
  ["--serie-neg", "--surface-card", GRANDE, "coluna de saldo negativo"],
];

// --- nomes que saíram do produto -------------------------------------------
//
// Um critério de aceite do Sprint 8 diz que "Mês a Mês" não existe mais em
// lugar nenhum. Um critério assim não se verifica uma vez: ele se verifica
// toda vez, senão o nome volta num texto de ajuda três sprints depois e
// ninguém percebe.
//
// Eles moram aqui, e não num script próprio, porque este já é o verificador
// que varre o projeto inteiro atrás de coisa que não devia estar lá.

const NOMES_MORTOS = [
  // ---------------------------------------------------------------------
  // A DATA NÃO DECIDE SE UMA PEÇA DE SOCIAL EXISTE PARA O CLIENTE.
  //
  // É a regra do Sprint 3K, e a varredura existe porque o bug que ela
  // conserta não quebra nada: desde a 0044 o mês de social abre sem data em
  // nenhum post, e desde a 0076 a peça pode ir ao cliente num portão do MEIO
  // — a pauta, a legenda —, onde a data ainda não existe. Um filtro
  // `data_publicacao` dentro do mês passa no build, passa no tipo, passa na
  // bateria (que é de SQL), e esconde do cliente material que ele precisa
  // decidir. A RLS libera, a consulta esconde, e o sintoma é uma área de
  // Social vazia com um item em "esperando você" na tela inicial.
  //
  // O recorte certo é a DEMANDA do mês (`posts.social_task_id`), resolvida
  // por `mes_de_social_do_portal()` — o cliente não enxerga `tasks`.
  //
  // SÃO DOIS ARQUIVOS SALVOS, e os dois por razões diferentes.
  //
  // `lib/dados/posts.ts` é salvo pela razão de `datas.ts` na varredura
  // abaixo: é lá que mora a explicação, e ela precisa citar o que proíbe. Lá
  // dentro a data entra só no ramo do post AVULSO, que nunca teve mês — e no
  // `or()` ela acompanha `social_task_id.is.null`.
  //
  // `lib/dados/social-media.ts` é salvo porque ela é a leitura do lado da
  // AGÊNCIA, e lá o recorte por data está certo: aquela consulta desenha uma
  // GRADE DE DIAS, e peça sem dia não tem célula. Quem responde pelos sem
  // data ali é `postsSemData()`, uma consulta própria que alimenta a faixa
  // "Sem data ainda" (0044) — a decisão que o lado do cliente não tinha, e
  // que é justamente o que esta varredura passou a cobrar dele.
  //
  // `onde` continua sendo `src/` inteiro, e não os dois arquivos: o que a
  // regra protege é a leitura NOVA, a que alguém escrever amanhã noutro
  // lugar.
  {
    nome: 'gte("data_publicacao"',
    onde: "src/",
    salvo: ["src/lib/dados/posts.ts", "src/lib/dados/social-media.ts"],
    porque:
      "a data não decide se a peça existe para o cliente — recorte pela demanda do mês",
  },

  // ---------------------------------------------------------------------
  // O HOJE DA AGÊNCIA É UM SÓ, e estas são as duas formas que o produto
  // tinha espalhado por quinze arquivos.
  //
  // `toISOString()` devolve UTC e `format(new Date(), …)` devolve o fuso do
  // PROCESSO — os dois estavam em uso, às vezes na mesma pergunta: o board
  // da Gestão de Tasks decidia atraso por um e o contador de Minhas Tasks
  // pelo outro. E nenhum dos dois é o fuso da agência, que é o que decide se
  // uma etapa venceu: das 21h à meia-noite, num servidor em UTC, tudo o que
  // vence hoje passa a ler atrasada e o contador cobra uma etapa que a
  // pessoa olha e não reconhece.
  //
  // Quem responde é `hojeNaAgencia()`, em `lib/dominio/datas.ts` — e é ele o
  // único arquivo salvo da varredura, porque a explicação da regra precisa
  // citar o que ela proíbe. É a exceção de `icon.svg` na lista de cores, e a
  // armadilha que a lista de nomes mortos já pagou sete vezes.
  {
    nome: "new Date().toISOString().slice(0, 10)",
    onde: "src/",
    salvo: "src/lib/dominio/datas.ts",
    porque: "é a data em UTC, não a da agência — use hojeNaAgencia()",
  },
  {
    nome: 'format(new Date(), "yyyy-MM-dd")',
    onde: "src/",
    salvo: "src/lib/dominio/datas.ts",
    porque: "é a data no fuso do processo, não a da agência — use hojeNaAgencia()",
  },

  // O nome antigo do Financeiro Pessoal, varrido do projeto INTEIRO: ele não
  // pode sobreviver nem numa migration nem num comentário.
  { nome: "Mês a Mês", onde: "src/ scripts/ supabase/ *.md", porque: "o Financeiro Pessoal se chamou assim até o Sprint 8" },
  { nome: "Mes a Mes", onde: "src/ scripts/ supabase/ *.md", porque: "a mesma coisa, sem acento" },
  { nome: "mes-a-mes", onde: "src/ scripts/ supabase/ *.md", porque: "a rota antiga" },

  // A regra-mestra do produto: o Full Hub é o sistema único da agência, e
  // nunca cita ferramenta externa NA INTERFACE.
  //
  // Só `src/` de propósito. O CLAUDE.md precisa nomear as ferramentas para
  // poder proibi-las — varrer a documentação junto faria a verificação
  // acusar a própria regra, que foi exatamente o que ela fez na primeira
  // versão.
  // "Tipo de tarefa" e "workflow" eram dois nomes para a MESMA coisa, e o
  // produto falava os dois: o menu e a rota diziam Workflows, o formulário de
  // abertura e a tela de gestão diziam tipo de tarefa. Quem usava tinha que
  // descobrir sozinho que era a mesma coisa. Ficou Workflow.
  //
  // Só `src/`, pela razão de sempre: o CLAUDE.md precisa nomear o nome antigo
  // para registrar por que ele saiu.
  // VOCABULÁRIO TRABALHISTA. A equipe é toda PJ, e palavra de direito
  // trabalhista num sistema da própria empresa não é impropriedade de
  // linguagem: é prova documental num pedido de reconhecimento de vínculo.
  //
  // SÓ AS FORMAS ACENTUADAS, e a escolha é o que faz esta varredura valer
  // alguma coisa. `ferias`, `licenca` e `folga` sem acento continuam no
  // projeto de propósito: são valor de enum (`hr_tipo`, `presenca_status`) e
  // nome de token de cor, que ninguém que usa o sistema vê e que o usuário
  // decidiu manter. Varrer os dois juntos acusaria essas linhas toda vez, e um
  // alarme que sempre toca é um alarme que ninguém escuta.
  //
  // O que a pessoa LÊ passa por `ROTULOS_DE_TIPO` e `ROTULOS_DE_PRESENCA`, e
  // lá está escrito recesso, indisponibilidade e "sem alocação".
  //
  // E SEM EXCEÇÃO DE ARQUIVO. A primeira versão isentava o módulo de
  // vocabulário, que precisava nomear as palavras para proibi-las — a mesma
  // situação do Trello logo abaixo. Só que o `--exclude` do grep não filtrou
  // nada aqui, e a varredura acusava a si mesma. A saída foi melhor que a
  // exceção: a regra saiu de `src/` e foi para o CLAUDE.md e para o cabeçalho
  // da migration 0016, que é onde ela já devia estar. `src/` ficou limpo de
  // verdade, e a varredura não precisa acreditar em ninguém.
  //
  // "feriado" NÃO entra: é data do calendário nacional, um fato sobre o dia, e
  // não direito concedido a ninguém.
  { nome: "férias", onde: "src/", porque: "vocabulário da CLT — a equipe é PJ; use descanso" },
  { nome: "licença", onde: "src/", porque: "vocabulário da CLT; use afastamento" },
  // Segunda rodada. "Recesso programado" e "indisponibilidade" foram o
  // vocabulário entre a 0016 e a 0018, e saíram por decisão do usuário. A
  // lista CRESCE em vez de ser substituída: nenhuma geração de palavra pode
  // voltar, não só a última — senão alguém copiando uma tela antiga
  // ressuscita a penúltima sem ninguém notar.
  { nome: "recesso", onde: "src/", porque: "vocabulário anterior à 0018; use descanso" },
  { nome: "indisponibilidade", onde: "src/", porque: "vocabulário anterior à 0018; use afastamento" },

  // A TRAVA DE AUTOAPROVAÇÃO, que saiu na 0029 por decisão do usuário.
  //
  // Ela estava em DOIS lugares, e eu só desfiz um: o trigger no Postgres e um
  // `if` em `acoes-de-aprovacao.ts`, que recusava antes de o banco ser
  // chamado. A bateria roda contra o Postgres e passou verde com a action
  // ainda recusando — foi o usuário quem encontrou, clicando em Aprovar.
  //
  // Por isso a varredura, e não um cenário: o que faltava não era um teste de
  // SQL a mais, era alguém perguntando se a frase ainda existe em `src/`. A
  // explicação mora no cabeçalho da 0029 e no CLAUDE.md, fora de `src/`, pela
  // mesma razão do vocabulário do Full Days acima.
  //
  // E A SEGUNDA METADE DO PAR ENTROU AGORA. Até a 0060 esta lista dizia, aqui
  // mesmo, que "envia ao cliente a própria entrega" NÃO entrava — porque
  // aprovar e enviar são duas decisões e o usuário tinha mudado só uma. Ele
  // mudou a outra: a gestão envia inclusive o que produziu.
  //
  // A trava de envio nunca teve a quem recusar, e é o que a 0060 explica: a
  // linha de cima (`is_gestor()`) já barra todo colaborador, então a de baixo
  // só alcançava desenvolvedor e sócio — as duas pessoas que agora podem.
  { nome: "aprova a própria entrega", onde: "src/", porque: "a trava saiu na 0029 — a gestão aprova o próprio trabalho" },
  { nome: "decide a própria entrega", onde: "src/", porque: "a trava saiu na 0029 — a gestão decide a própria rodada" },
  { nome: "envia ao cliente a própria entrega", onde: "src/", porque: "a trava saiu na 0060 — a gestão envia inclusive o que produziu" },

  // E A TERCEIRA FORMA ENTROU NA 3K, porque a varredura não pegou a
  // paráfrase. `state-machine.ts` carregava a trava do envio por mais cinco
  // migrations depois da 0060: o `!souOResponsavel` estava lá, com um
  // comentário dizendo a mesma coisa com outras palavras — e as três linhas
  // acima procuram a frase do usuário, não o sentido dela. O desenvolvedor
  // dono de uma etapa que pede aval do cliente não via o botão, num caminho
  // que o banco aceita desde a 0060.
  //
  // **É a 0029 virada do avesso**, e é o que torna esta linha diferente das
  // três de cima: lá a bateria ficava verde com a action recusando; aqui o
  // banco liberou e a TELA continuou escondendo. Nenhuma das duas formas
  // aparece como erro — a primeira é uma recusa que ninguém esperava, a
  // segunda é um botão que não existe.
  { nome: "manda material ao cliente", onde: "src/", porque: "a mesma trava da 0060, parafraseada — foi assim que ela sobreviveu em state-machine.ts" },

  // ---------------------------------------------------------------------------
  // A TRAVA DO MÊS DE SOCIAL COM PEÇA JÁ NO CLIENTE, que saiu na 0094.
  //
  // Ela recusava apagar — e limpar — um mês em que alguma peça já tinha ido
  // ao cliente, pelas TRÊS portas: o trigger `tasks_apaga_o_social`, a função
  // `apagar_mes_de_social()` e a `limpar_posts_do_mes()`. Saiu por decisão do
  // usuário: *"libera para ser excluido mesmo assim"*.
  //
  // **A varredura é de `src/` e das três frases que a TELA dizia**, e é a
  // lição da 0029 e da 0060 pela terceira vez: a regra morava nos dois lados,
  // e o lado de cá a repetia em prosa — o diálogo do board prometia que *"o
  // banco recusa se algum post já tiver ido ao cliente"* e a linha em âmbar
  // do Social Media mandava arquivar porque *"o banco recusa"*. Desfazer só o
  // SQL deixaria as duas frases afirmando uma trava que não existe mais, na
  // tela de quem está decidindo apagar sessenta peças.
  //
  // A frase do banco (`já foram ao cliente`) NÃO entra aqui, e é de propósito:
  // ela vive em `supabase/migrations/0086` e nos cenários da bateria, que
  // precisam nomeá-la para medir que ela saiu — e `supabase/` não está na
  // lista de `onde`. Quem confere o corpo das três funções é o `select` no
  // rodapé da 0094.
  { nome: "o banco recusa apagar", onde: "src/", porque: "a trava do mês com peça no cliente saiu na 0094 — nada recusa mais" },
  { nome: "banco recusa se algum post", onde: "src/", porque: "a mesma trava da 0094, na frase do diálogo do board" },
  { nome: "recusa apagar um mês", onde: "src/", porque: "a mesma trava da 0094, parafraseada" },

  // E O NOME DIGITADO, que saiu junto, na mesma frase do usuário: *"tire a
  // função de pedir para digitar uma frase quando vou excluir algo"*.
  //
  // `confirmationText` foi APAGADA do `ConfirmDialog` (a decisão da 0023, e
  // não deixada opcional), e o input à mão do diálogo do mês saiu com ela. A
  // varredura procura o TEXTO que a pessoa lia, porque é ele que volta: quem
  // copiar um diálogo antigo copia a frase antes de copiar a prop.
  //
  // `desligamento.tsx` é a exceção declarada, e ela está escrita no cabeçalho
  // do `ConfirmDialog`: desligar alguém não é apagar — ninguém com histórico
  // é apagado neste produto —, é o fluxo que transfere o trabalho em aberto
  // antes de desativar o acesso. A frase de lá é "Digite o nome completo",
  // que nenhuma das duas linhas abaixo casa.
  // O MARCADOR É "digite o nome", e a primeira versão desta linha usava
  // "para confirmar" — que acusou três frases legítimas de Comodatos ("a
  // pessoa foi avisada para confirmar o recebimento"). Um alarme que toca no
  // que está certo é um alarme que alguém desliga.
  { nome: "digite o nome", onde: "src/", porque: "o nome digitado antes de excluir saiu do produto (decisão do usuário)", salvo: ["src/components/shared/confirm-dialog.tsx", "src/app/(interno)/painel/pessoas/equipe/[id]/desligamento.tsx"] },

  // ---------------------------------------------------------------------------
  // UM NOME PARA CADA AÇÃO DO FLUXO DE APROVAÇÃO (Sprint 3K, migration 0092).
  //
  // O produto chamava a MESMA ação de três nomes conforme a tela: "Enviar
  // para aprovação" na etapa de demanda, "Marcar como pronto" no post e
  // "Enviar para análise" na peça de campanha. As três abrem uma rodada de
  // escopo `interna`, decidida pela mesma função, na mesma fila — e quem
  // atravessava os três módulos tinha que descobrir isso sozinho.
  //
  // **E a recusa do banco nomeava o botão.** As duas dicas de
  // `validar_transicao_de_subtarefa` diziam *Enviar para aprovação*, e
  // `atualizarTask` as concatena na mensagem: trocar o rótulo só aqui faria o
  // Postgres mandar a pessoa usar um botão que não existe mais. Por isso a
  // 0092 é migration, e não só um `sed` em `src/`.
  //
  // "Enviada para aprovação" NÃO é alcançada por estas linhas, e é de
  // propósito: ela é o rótulo do STATUS `enviada_aprovacao`, não o nome de
  // uma ação. Padronizar é fazer o nome ser um só, não trocar o nome de tudo.
  { nome: "Enviar para aprovação", onde: "src/ scripts/", porque: "a ação se chama Pedir aval interno desde a 0092" },
  { nome: "Enviar para análise", onde: "src/ scripts/", porque: "era o nome dela na campanha; virou Pedir aval interno na 0092" },
  { nome: "Mandar para análise", onde: "src/ scripts/", porque: "a mesma ação, pedida de novo — virou Pedir aval interno de novo" },
  { nome: "Marcar como pronto", onde: "src/ scripts/", porque: "era o nome dela no post; virou Pedir aval interno na 0092" },
  { nome: "Enviar para o cliente", onde: "src/ scripts/", porque: "a ação se chama Enviar ao cliente — um nome só, nos três módulos" },

  // DOIS MÓDULOS QUE SAÍRAM DO PRODUTO, por decisão do usuário.
  //
  // O Resumo Semanal e o Financeiro Pessoal foram apagados: tela, rota, dados
  // e tabelas. Um módulo apagado volta sozinho de um jeito específico — alguém
  // copia uma tela antiga, um atalho fica no menu, um texto de ajuda cita a
  // "letra de cada semana" — e aí o link existe e a rota devolve 404.
  //
  // Só `src/`, pela razão de sempre: o CLAUDE.md e o cabeçalho da 0034
  // precisam nomear os dois para registrar por que saíram, e varrer a
  // documentação junto faria a verificação acusar a própria regra.
  //
  // "Notas Fiscais" NÃO entra: é o módulo pessoal que ficou.
  { nome: "Resumo Semanal", onde: "src/", porque: "o módulo saiu do produto na 0034" },
  { nome: "resumo-semanal", onde: "src/", porque: "a rota saiu do produto na 0034" },
  { nome: "Financeiro Pessoal", onde: "src/", porque: "o módulo saiu do produto na 0034" },
  { nome: "financeiro-pessoal", onde: "src/", porque: "a rota saiu do produto na 0034" },
  { nome: "weekly_entries", onde: "src/", porque: "a tabela foi apagada na 0034" },
  { nome: "weekly_notes", onde: "src/", porque: "a tabela foi apagada na 0034" },
  { nome: "personal_finance_entries", onde: "src/", porque: "a tabela foi apagada na 0034" },

  // E O TERCEIRO, na 0043: o Meu Desenvolvimento.
  //
  // A LISTA CRESCE, como a do vocabulário do Full Days: nenhuma geração de
  // nome pode voltar, não só a última. Alguém copiando uma tela antiga
  // ressuscita a penúltima sem ninguém notar.
  //
  // `skills` e `skill_id` NÃO entram, e a distinção é o ponto: o catálogo
  // FICOU, agora como vocabulário de etiquetas do Full Academy — decisão do
  // usuário. O que saiu foi a autoavaliação e a observação da gestão.
  { nome: "Meu Desenvolvimento", onde: "src/", porque: "o módulo saiu do produto na 0043" },
  { nome: "meu-desenvolvimento", onde: "src/", porque: "a rota saiu do produto na 0043" },
  { nome: "minhas-skills", onde: "src/", porque: "a rota antiga dele, e o 308 saiu junto na 0043" },
  { nome: "user_skills", onde: "src/", porque: "a tabela foi apagada na 0043" },
  { nome: "skill_avaliacoes", onde: "src/", porque: "a tabela foi apagada na 0043" },
  { nome: "quer_desenvolver", onde: "src/", porque: "a coluna foi apagada com user_skills na 0043" },
  { nome: "Recomendadas para você", onde: "src/", porque: "a vitrine saiu com a origem do sinal, na 0043" },

  { nome: "tipo de tarefa", onde: "src/", porque: "virou Workflow — um nome só para a mesma coisa" },
  { nome: "tipos de tarefa", onde: "src/", porque: "virou Workflows" },

  // O VOCABULARIO INTERNO NAO ATRAVESSA A PAREDE DO PORTAL.
  //
  // "task", "subtarefa", "etapa", "workflow" e "sprint" sao palavras da
  // agencia. O cliente recebe MATERIAL, e ele pertence a uma DEMANDA. A
  // traducao mora em `lib/dominio/portal.ts`, e e por existir esse lugar unico
  // que esta varredura consegue exigir que o resto esteja limpo.
  //
  // O ALCANCE E SO A AREA DO CLIENTE, e as palavras sao as PORTUGUESAS: o
  // valor de enum `subtask` e a camada em ingles, como nome de tabela, e
  // continua valendo. Varrer "task" pegaria "subtask" junto e o alarme tocaria
  // sempre -- alarme que sempre toca e alarme que ninguem escuta.
  {
    nome: "subtarefa",
    onde: "'src/app/(cliente)' src/components/portal",
    porque: "jargão interno na tela do cliente; ele vê material, não subtarefa",
  },
  {
    nome: "etapa",
    onde: "'src/app/(cliente)' src/components/portal",
    porque: "jargão interno na tela do cliente; use material",
  },
  {
    nome: "workflow",
    onde: "'src/app/(cliente)' src/components/portal",
    porque: "jargão interno na tela do cliente",
  },
  {
    nome: "sprint",
    onde: "'src/app/(cliente)' src/components/portal",
    porque: "vocabulário do projeto, não do produto — nem em comentário da área do cliente",
  },

  { nome: "Trello", onde: "src/", porque: "ferramenta externa citada na interface" },
  // EXCEÇÃO (0194, decisão do usuário): o selo "Migrada do ClickUp" do painel.
  { nome: "ClickUp", onde: "src/", porque: "ferramenta externa citada na interface", salvo: "src/components/shared/selos-da-demanda.tsx" },
  { nome: "Asana", onde: "src/", porque: "ferramenta externa citada na interface" },
];

// --- execução --------------------------------------------------------------

const css = readFileSync(CSS, "utf8");
const { claro, escuro } = blocos(css);
const base = declaracoes(claro);
const dark = declaracoes(escuro);

let falhas = 0;
let avisos = 0;

console.log("\nNomes que saíram do produto\n");

/**
 * A BUSCA DE NOME MORTO NAO PASSA MAIS PELO `grep -i`, e a razao e um furo
 * que esta varredura teve desde que a lista ganhou palavra com acento.
 *
 * `grep -i` faz case-fold pelo LOCALE. Numa maquina com `LC_CTYPE=POSIX` --
 * o padrao de muito container, inclusive o desta sessao -- ele dobra so
 * ASCII: "VOCE" casa com "voce", e "VOCÊ" NAO casa com "você". Metade da
 * lista de nomes mortos e acentuada, e todos eles vinham passando em branco.
 *
 * O sintoma foi o pior possivel: a varredura respondia "ok, nao aparece em
 * lugar nenhum" na minha maquina e FALHA no CI, para o mesmo commit. Uma
 * checagem cujo trabalho inteiro e afirmar que um nome nao existe nao pode
 * depender de variavel de ambiente para saber ler.
 *
 * `toLowerCase()` do JavaScript dobra acento pelo Unicode, igual em qualquer
 * sistema. O `grep` continua fazendo o que ele faz bem -- achar os arquivos.
 */
function ondeAparece(nome, onde) {
  let arquivos = "";
  try {
    arquivos = execSync(
      `grep -rl "" ${onde} --include=*.ts --include=*.tsx --include=*.mjs --include=*.sql --include=*.md 2>/dev/null || true`,
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    ).trim();
  } catch {
    return [];
  }

  const alvo = nome.toLowerCase();
  const linhas = [];

  for (const arquivo of arquivos.split("\n").filter(Boolean)) {
    let texto;
    try {
      texto = readFileSync(arquivo, "utf8");
    } catch {
      continue;
    }
    if (!texto.toLowerCase().includes(alvo)) continue;

    texto.split("\n").forEach((linha, i) => {
      if (linha.toLowerCase().includes(alvo)) {
        linhas.push(`${arquivo}:${i + 1}: ${linha.trim()}`);
      }
    });
  }

  return linhas;
}

for (const { nome, onde, porque, salvo } of NOMES_MORTOS) {
  const achados = ondeAparece(nome, onde).join("\n");
  // O próprio check-cores.mjs cita os nomes na lista acima: ignorar este
  // arquivo é o que impede a verificação de acusar a si mesma. `salvo` é a
  // mesma ideia declarada caso a caso, para a regra que só pode ser
  // explicada citando o que ela proíbe — um arquivo ou uma lista deles,
  // porque uma regra pode ter mais de uma exceção com motivos diferentes.
  const salvos = salvo ? (Array.isArray(salvo) ? salvo : [salvo]) : [];
  const linhas = achados
    .split("\n")
    .filter(
      (l) =>
        l &&
        !l.startsWith("scripts/check-cores.mjs") &&
        !salvos.some((s) => l.startsWith(s)),
    );

  if (linhas.length === 0) {
    console.log(`  ok      “${nome}” não aparece em lugar nenhum`);
  } else {
    falhas++;
    console.log(`  FALHA   “${nome}” ainda aparece — ${porque}`);
    for (const linha of linhas.slice(0, 5)) console.log(`          ${linha}`);
  }
}

console.log("\nContraste — tema CLARO e tema ESCURO\n");

for (const [frente, fundo, minimo, descricao] of PARES) {
  const linha = [];
  let ruim = false;

  for (const [nome, tema] of [
    ["claro", new Map()],
    ["escuro", dark],
  ]) {
    const f = resolver(frente, tema, base);
    const b = resolver(fundo, tema, base);
    const razao = contraste(f, b);
    if (razao < minimo) ruim = true;
    linha.push(`${nome} ${razao.toFixed(2)}:1`);
  }

  if (ruim) {
    falhas++;
    console.log(`  FALHOU  ${descricao}`);
    console.log(`          ${frente} sobre ${fundo} — ${linha.join("   ")} (mínimo ${minimo})`);
  } else {
    console.log(`  ok      ${descricao.padEnd(38)} ${linha.join("   ")}`);
  }
}

// --- a paleta do editor do briefing ----------------------------------------
//
// ELA É UM PRODUTO CARTESIANO, e é por isso que ela não cabe em `PARES`: as
// oito cores de letra podem cair em ONZE chãos — a folha do documento, os seis
// realces e os quatro fundos de caixa —, e escrever 88 linhas ali afogaria os
// 72 pares que a interface usa. A conta é a mesma; o que muda é que esta seção
// imprime UMA linha por cor, a do pior chão.
//
// E ELA EXISTE PORQUE A PALETA PASSOU A SER MEDÍVEL. Enquanto a cor escolhida
// era um hexadecimal gravado dentro do documento, este arquivo registrava a
// decisão em suspenso com os números por extenso: *"no tema claro três das
// cinco reprovam; no tema escuro as cinco reprovam, de 2,30 a 3,68"*. Com a
// cor saindo de token, o par pode ser conferido toda vez em vez de uma vez.
//
// O MÍNIMO É 4.5 e não 3: isto é texto de leitura corrida num briefing, não
// ícone nem borda.
const CORES_DO_EDITOR = [
  "--rico-vermelho",
  "--rico-laranja",
  "--rico-ambar",
  "--rico-verde",
  "--rico-azul",
  "--rico-roxo",
  "--rico-rosa",
  "--rico-cinza",
];

// Todo chão que uma letra colorida alcança dentro de um briefing. A folha vem
// primeiro porque é o caso comum; os quatro últimos são as caixas, e o `th` da
// tabela usa o mesmo `--muted` da caixa neutra.
const CHAOS_DO_EDITOR = [
  // A PAGINA VEM PRIMEIRO, e ela entrou por medicao: a primeira versao desta
  // lista comecava no cartao, e o axe acusou o briefing da tela de detalhe
  // sobre `#edeef0` -- o editor da demanda mora direto na PAGINA, nao num
  // cartao. Um chao a menos na lista e uma linha que a varredura afirma e nao
  // confere.
  "--surface-page",
  "--surface-card",
  "--rico-realce-amarelo",
  "--rico-realce-verde",
  "--rico-realce-azul",
  "--rico-realce-rosa",
  "--rico-realce-roxo",
  "--rico-realce-laranja",
  "--muted",
  "--accent",
  "--warning-soft",
  "--danger-soft",
];

console.log("\nPaleta do editor do briefing — cada cor no PIOR chão\n");

for (const cor of CORES_DO_EDITOR) {
  const pior = [];
  let ruim = false;

  for (const [nomeDoTema, tema] of [
    ["claro", new Map()],
    ["escuro", dark],
  ]) {
    const f = resolver(cor, tema, base);
    let menor = Infinity;
    let onde = "";

    for (const chao of CHAOS_DO_EDITOR) {
      const razao = contraste(f, resolver(chao, tema, base));
      if (razao < menor) {
        menor = razao;
        onde = chao;
      }
    }

    if (menor < 4.5) ruim = true;
    pior.push(`${nomeDoTema} ${menor.toFixed(2)}:1 sobre ${onde}`);
  }

  if (ruim) {
    falhas++;
    console.log(`  FALHOU  ${cor}`);
    console.log(`          ${pior.join("   ")} (mínimo 4.5)`);
  } else {
    console.log(`  ok      ${cor.padEnd(18)} ${pior.join("   ")}`);
  }
}

// --- opacidade em cor de ESTADO ---------------------------------------------
//
// A regra do produto: selo de estado usa o PAR NOMEADO (`bg-warning-soft
// text-warning`), nunca `bg-warning/10`. Opacidade sobre um fundo qualquer dá
// uma cor que ninguém mediu -- e no tema escuro dá outra, porque o fundo é
// outro.
//
// A regra estava escrita no CLAUDE.md e em dois comentários de código, e
// nunca tinha sido VERIFICADA. No Sprint 9 eu mesmo escrevi `bg-info/10` num
// selo de categoria e passei por esta varredura sem um aviso: ela só conferia
// se a classe existia, e `bg-info/10` existe.
//
// Só os tokens de estado que TÊM par suave entram. `bg-muted/40` e
// `bg-primary/90` são do shadcn e não são selo de estado -- varrê-los daria
// um alarme que toca sempre, e alarme que toca sempre ninguém escuta.

console.log("\nOpacidade onde o par nomeado é a regra\n");

const COM_PAR_SUAVE = [
  "warning",
  "success",
  "danger",
  "neutral",
  "ferias",
  "roxo",
  "info",
  "brand",
  // As três do status. Entram na lista no mesmo commit em que os tokens
  // nascem: um par nomeado que ainda não tem como ser escrito com opacidade é
  // um par que alguém escreve com opacidade na primeira tela nova.
  "laranja",
  "lima",
];

{
  let achados = "";
  try {
    const alvo = COM_PAR_SUAVE.map((t) => `(bg|text|border)-${t}/[0-9]`).join("|");
    achados = execSync(
      `grep -rnE ${JSON.stringify(alvo)} src/ --include=*.ts --include=*.tsx | grep -v "^[^:]*:[0-9]*: *\\*" | grep -v "nunca" || true`,
      { encoding: "utf8" },
    ).trim();
  } catch {
    achados = "";
  }

  if (achados) {
    falhas++;
    console.log("  FALHA   opacidade num token de estado — use o par nomeado");
    for (const linha of achados.split("\n").slice(0, 10)) {
      console.log(`          ${linha.trim()}`);
    }
  } else {
    console.log("  ok      nenhum token de estado usado com opacidade");
  }
}

// --- opacidade em cor de SUPERFÍCIE -----------------------------------------
//
// A seção de cima mede o SELO; esta mede o CHÃO, e é a mesma regra: opacidade
// sobre um fundo qualquer dá uma cor que ninguém mediu, e no tema escuro dá
// outra.
//
// ELA NASCEU PORQUE ESTE PADRÃO QUEBROU OITO VEZES, cada uma consertada à mão
// e nenhuma reprovada por nada: o seletor de visão (`bg-muted/60`, que
// desaparecia no chão), o cabeçalho da `DataTable` (`bg-muted/40`), os três
// contêineres de Minhas Tasks, o calendário da Gestão de Tasks, o zero da
// régua do Day Off (`text-text-muted/50`, opacidade em TEXTO) e o `outline`
// de 169 botões. A frase estava escrita no CLAUDE.md e em sete comentários de
// código, e **o que falta a uma regra escrita em prosa é alguém conferindo**.
//
// O QUE ELA DEIXA PASSAR, de propósito:
//
// - **o modificador transitório.** `hover:bg-muted/50` pinta durante o
//   ponteiro, sobre um chão que a pessoa está vendo mudar — e um realce de
//   hover é justamente onde a translucidez serve. O que a regra proíbe é a
//   cor de REPOUSO.
// - **`bg-black/50`**, o véu do diálogo. Um véu é o único caso em que
//   translucidez sobre um fundo desconhecido É o ponto, e `black` não é token
//   de superfície.
// - **`.disco-da-topbar`**, que é vidro de verdade sobre a malha, declarado
//   no `globals.css` com a razão escrita e com o composto medido.
//
// E ELA LÊ O ARQUIVO SEM OS COMENTÁRIOS, que é a diferença entre esta seção e
// a de cima. A armadilha desta casa é a explicação carregar o que ela proíbe
// — paga oito vezes, a última na própria frase que explica o seletor de
// visão. Com os comentários fora, a explicação pode citar `bg-muted/40` à
// vontade e o que reprova é só o que vai para a tela.

console.log("\nOpacidade em cor de superfície (chão de repouso)\n");

const SUPERFICIES = [
  "surface-card",
  "surface-page",
  "text-primary",
  "text-secondary",
  "text-muted",
  "background",
  "secondary",
  "popover",
  "primary",
  "accent",
  "muted",
  "border",
  "input",
  "card",
];

// Um modificador que só pinta durante uma interação ou um estado passageiro.
// `dark:` NÃO está aqui: ele é repouso, no outro tema.
const TRANSITORIO =
  /(^|:)(hover|focus|focus-visible|focus-within|active|disabled|group-hover|group-focus|group-focus-visible|peer-[a-z-]+|aria-[a-z-]+|data-\[[^\]]*\]|in-\[[^\]]*\]|has-\[[^\]]*\])$/;

/**
 * O arquivo sem os comentários.
 *
 * O `//` só é cortado quando NÃO vem depois de `:` — senão `https://` apagaria
 * o resto da linha.
 */
function semComentarios(texto) {
  return texto
    // O bloco é trocado pelas MESMAS quebras de linha que ele ocupava: sem
    // isso o número que a falha imprime é o da linha depois de o comentário
    // ter encolhido, e manda quem for consertar para a linha errada.
    .replace(/\/\*[\s\S]*?\*\//g, (b) => b.replace(/[^\n]/g, " "))
    .split("\n")
    .map((linha) => linha.replace(/(^|[^:])\/\/.*$/, "$1"))
    .join("\n");
}

{
  const alvo = new RegExp(
    `([\\w\\-\\[\\]:=.%]*)\\b(bg|text|border|ring|divide|from|via|to)-(${SUPERFICIES.join("|")})\\/(\\d{1,3})\\b`,
    "g",
  );

  let arquivos = [];
  try {
    arquivos = execSync(
      "find src -name '*.ts' -o -name '*.tsx' | sort",
      { encoding: "utf8" },
    )
      .trim()
      .split("\n")
      .filter(Boolean);
  } catch {
    arquivos = [];
  }

  const encontrados = [];
  for (const arquivo of arquivos) {
    const linhas = semComentarios(readFileSync(arquivo, "utf8")).split("\n");
    linhas.forEach((linha, i) => {
      for (const achado of linha.matchAll(alvo)) {
        const [tudo, prefixo] = achado;
        const modificadores = prefixo.split(":").filter(Boolean);
        if (modificadores.some((m) => TRANSITORIO.test(m))) continue;
        encontrados.push(`${arquivo}:${i + 1}  ${tudo}`);
      }
    });
  }

  if (encontrados.length > 0) {
    falhas++;
    console.log("  FALHA   opacidade num chão de repouso — use o token cheio");
    for (const linha of encontrados) console.log(`          ${linha}`);
  } else {
    console.log(`  ok      nenhuma superfície de repouso vem de opacidade (${arquivos.length} arquivos)`);
  }
}

// --- os controles que se leem sobre o cinza ---------------------------------
//
// As duas seções de cima pegam a FAMÍLIA `/NN`. Estas classes não são dessa
// família — elas pintam com token cheio, ou com nada — e cada uma era um
// controle que não se via:
//
// - o `outline` do `Button`, em **169 telas**, era `bg-background` (a página,
//   1,00:1 de chão) com `border` (1,07:1 de limite). Devolvê-lo não acende
//   alarme nenhum: não é opacidade, não é cor literal, não é classe
//   inexistente, e os dois pares de `--input` em `PARES` medem o TOKEN e não
//   quem o usa.
// - o botão do `Switch` era `--background` sobre o trilho `--brand`: **1,49:1
//   no tema claro**, ou seja o switch marcado não tinha botão.
// - e `Input`, `Textarea` e `SelectTrigger` eram `bg-transparent`, o que é
//   PIOR que um chão errado: eles tomavam a cor de quem os abrigava, então o
//   mesmo campo era branco dentro de um cartão e cinza sobre cinza na página e
//   em todo diálogo. Esta seção nasceu com os dois de cima e ganhou os três
//   quando o usuário relatou o que faltava — *"aqui ainda está cinza sobre
//   cinza"* —, que é exatamente a decisão que aquele sprint deixou medida e em
//   aberto.
//
// É a forma das varreduras de frase que este arquivo já faz pelas travas da
// 0029, da 0060 e da 0086: estreita, com o motivo escrito, e de MÃO DUPLA —
// confere o que tem de estar lá E o que não pode voltar. Só a metade da
// ausência passaria num botão que perdeu as duas classes de uma vez.

console.log("\nOs controles que se leem sobre o cinza\n");

const CONTROLES = [
  {
    arquivo: "src/components/ui/button.tsx",
    nome: "o botão outline",
    tem: ["border-input bg-card"],
    naoTem: ["bg-background shadow-xs", '"border bg-background'],
  },
  {
    arquivo: "src/components/ui/switch.tsx",
    nome: "o switch",
    tem: ["data-[state=checked]:bg-action", "bg-action-foreground pointer-events-none"],
    naoTem: ["data-[state=checked]:bg-brand", "bg-background pointer-events-none"],
  },
  // OS TRÊS CAMPOS, e o `naoTem` deles é a frase inteira e não só
  // `bg-transparent`: o `Input` carrega um `file:bg-transparent` que é de
  // outra coisa — o botão de escolher arquivo, que não tem chão nenhum de
  // propósito — e um `naoTem` curto o acusaria.
  {
    arquivo: "src/components/ui/input.tsx",
    nome: "o campo de texto",
    tem: ["border bg-card px-3"],
    naoTem: ["border bg-transparent px-3"],
  },
  {
    arquivo: "src/components/ui/textarea.tsx",
    nome: "a caixa de texto",
    tem: ["border bg-card px-3"],
    naoTem: ["border bg-transparent px-3"],
  },
  {
    arquivo: "src/components/ui/select.tsx",
    nome: "o seletor",
    tem: ["border bg-card px-3"],
    naoTem: ["border bg-transparent px-3"],
  },
];

for (const controle of CONTROLES) {
  let codigo = "";
  try {
    codigo = semComentarios(readFileSync(controle.arquivo, "utf8"));
  } catch {
    falhas++;
    console.log(`  FALHA   ${controle.nome}: não achei ${controle.arquivo}`);
    continue;
  }

  const faltando = controle.tem.filter((t) => !codigo.includes(t));
  const voltou = controle.naoTem.filter((t) => codigo.includes(t));

  if (faltando.length > 0 || voltou.length > 0) {
    falhas++;
    console.log(`  FALHA   ${controle.nome} voltou a ser cinza sobre cinza`);
    for (const t of faltando) console.log(`          falta:  ${t}`);
    for (const t of voltou) console.log(`          voltou: ${t}`);
  } else {
    console.log(`  ok      ${controle.nome} se lê sobre a página e sobre o cartão`);
  }
}

// --- o chip de filtro nomeia o chão dele -----------------------------------
//
// A seção acima mede TRÊS componentes, por nome de arquivo. O chip de filtro
// não é componente: ele é escrito à mão em **dezenove telas**, e era `border`
// pelado sem `bg-` nenhum — ou seja a cor dele era a de quem o abrigasse. Na
// imagem que o usuário mandou isso aparece como a fileira de Status das
// Solicitações sumindo dentro do cinza da página.
//
// A FAMÍLIA É `rounded-full border `, e a regra é que a linha nomeie um chão
// de REPOUSO: um `bg-` sem prefixo de estado. Um `hover:bg-accent` sozinho
// passaria num chip que só tem cor quando o ponteiro está em cima — que é
// exatamente o defeito. É a decisão da seção da opacidade: `hover:` e os
// outros estados transitórios não respondem pelo repouso.
//
// Uma exceção declarada, com o motivo: o trilho do `Switch`, cujo chão são os
// dois `data-[state=…]:bg-…` — ele está SEMPRE num dos dois estados, então
// ali o prefixado É o repouso, e o arquivo já tem a entrada própria dele na
// seção de cima.

console.log("\nO chip de filtro nomeia o chão dele\n");

const CHIPS_SEM_CHAO_SALVOS = ["src/components/ui/switch.tsx"];

let chips = "";
try {
  chips = execSync(
    `grep -rn 'rounded-full border ' src/ --include=*.tsx || true`,
    { encoding: "utf8" },
  );
} catch {
  chips = "";
}

const linhasDeChip = chips.split("\n").filter(Boolean);
const semChao = linhasDeChip.filter((linha) => {
  const arquivo = linha.slice(0, linha.indexOf(":"));
  if (CHIPS_SEM_CHAO_SALVOS.includes(arquivo)) return false;
  // `bg-` que não vem depois de `:` (hover:, focus:, data-[…]:) nem de outra
  // letra ou hífen — ou seja, o chão de repouso.
  return !/(^|[^:a-z-])bg-/.test(linha);
});

if (semChao.length > 0) {
  falhas++;
  console.log(`  FALHA   ${semChao.length} chip(s) sem chão de repouso — a cor deles é a de quem os abriga`);
  for (const linha of semChao) console.log(`          ${linha.trim().slice(0, 160)}`);
} else {
  console.log(`  ok      os ${linhasDeChip.length} chips nomeiam o chão de repouso`);
}

// --- a caixa de conteúdo nomeia o chão dela --------------------------------
//
// **O CINZA NÃO FICA SOBRE O CINZA, e esta é a classe de bug que o produto já
// encontrou QUATRO vezes à mão** — os três contêineres de Minhas Tasks, a
// `DataTable` de seis telas, o board da Gestão de Tasks e o editor de
// briefing. O defeito é sempre o mesmo e é uma AUSÊNCIA: um contêiner com
// `rounded-*` e `border` e **nenhum `bg-`** mostra a PÁGINA por dentro, e a
// página é cinza. Com o fio a 1,07:1 o que sobra é um retângulo que não se lê.
//
// E está escrito neste arquivo, desde a varredura de Minhas Tasks, que
// *"`check:cores` não pega isso: a ausência de uma classe não é cor literal
// nem classe inexistente"*. Esta seção é essa frase deixando de valer.
//
// A REGRA É A MESMA DO CHIP, um nível acima: a linha precisa nomear um chão de
// REPOUSO — um `bg-` sem prefixo de estado. `hover:bg-muted` sozinho passaria
// numa caixa que só tem cor quando o ponteiro está em cima, que é o defeito.
//
// **DUAS COISAS FICAM FORA POR CONSTRUÇÃO, e não por isenção de arquivo.** A
// moldura TRACEJADA: o `EmptyState` desenha a borda pontilhada justamente para
// dizer que existe uma região ali, e pintá-la de branco apagaria a distinção
// entre "não há nada" e "há isto" — `border-dashed` na linha é a declaração.
// E `border-current`: ele toma a borda da cor de TEXTO da superfície, então só
// se lê onde a superfície tem cor própria — é o botão fantasma na faixa âmbar,
// e um `bg-card` ali partiria a faixa. Sobre a página cinza ele daria uma
// borda escura e visível, ou seja o defeito desta seção não o alcança.
//
// AS ISENÇÕES SÃO DECLARADAS COM O MOTIVO, que é a decisão do `-- SEM LINHA:`
// do `onde-esta-o-banco.sql` e das `ISENTAS` do `check:acoes`: uma lista de
// arquivos a ignorar sem razão ao lado é onde o furo seguinte se esconde.
// São duas famílias, e nenhuma é descuido:
//
//   • **moldura de IMAGEM** — a imagem É o chão, e um `bg-card` por baixo dela
//     não aparece em pixel nenhum. Pintar seria o chão de uma coisa que não
//     tem como aparecer;
//   • **caixa DENTRO de um cartão** — ali a superfície já é branca, e um
//     segundo branco é cartão dentro de cartão: a decisão escrita do
//     `EmptyState` dentro de "Meu dia", onde a moldura SAI por ser esse caso.

console.log("\nA caixa de conteúdo nomeia o chão dela\n");

const CAIXAS_SEM_CHAO_SALVAS = [
  // moldura de imagem: a imagem é o chão
  ["src/app/(interno)/painel/academy/[slug]/detalhe.tsx", "a capa do item, com a imagem por dentro"],
  ["src/app/(interno)/painel/aprovacoes/campanhas/[id]/arvore-de-producao.tsx", "a miniatura de cada peça"],
  ["src/app/(interno)/painel/gestao-tasks/[id]/referencias.tsx", "o botão que é a miniatura da referência"],
  ["src/app/(interno)/painel/pessoas/clientes/[id]/identidade-do-portal.tsx", "a capa e o logo da conta"],
  ["src/app/(interno)/painel/recomendacoes/feed.tsx", "a capa do que foi indicado"],
  ["src/components/portal/cartao-de-item.tsx", "a miniatura do material"],
  // caixa dentro de um cartão: o chão já é branco
  ["src/app/(interno)/painel/academy/[slug]/montar.tsx", "dentro do cartão do módulo"],
  ["src/app/(interno)/painel/comodatos/[id]/page.tsx", "dentro do cartão da folha do equipamento"],
  ["src/app/(interno)/painel/social-media/fluxos-de-social.tsx", "dentro do cartão do elo do fluxo"],
];

const RAIO_DE_CAIXA = /\brounded-(?:lg|xl|2xl|3xl|md|card)\b/;
const BORDA_DE_CAIXA = /(?:^|\s)border(?:-[a-z0-9/[\]-]+)?(?=\s|$)/;
const CHAO_DE_REPOUSO = /(?:^|[^:a-z-])bg-/;

const salvas = new Set(CAIXAS_SEM_CHAO_SALVAS.map(([a]) => a));
const caixasSemChao = [];
let caixasConferidas = 0;

let telas = [];
try {
  telas = execSync("find src -name '*.tsx' | sort", { encoding: "utf8" })
    .trim()
    .split("\n")
    .filter(Boolean);
} catch {
  telas = [];
}

for (const arquivo of telas) {
  const linhas = semComentarios(readFileSync(arquivo, "utf8")).split("\n");
  for (let i = 0; i < linhas.length; i++) {
    for (const classe of linhas[i].matchAll(/(?:className|class)="([^"]*)"/g)) {
      const c = classe[1];
      if (!RAIO_DE_CAIXA.test(c) || !BORDA_DE_CAIXA.test(c)) continue;
      if (c.includes("dashed") || c.includes("border-current")) continue;
      caixasConferidas++;
      if (CHAO_DE_REPOUSO.test(c)) continue;
      if (salvas.has(arquivo)) continue;
      caixasSemChao.push(`${arquivo}:${i + 1}  ${c.slice(0, 100)}`);
    }
  }
}

if (caixasSemChao.length > 0) {
  falhas++;
  console.log(
    `  FALHA   ${caixasSemChao.length} caixa(s) sem chão — o que aparece por dentro é a página cinza`,
  );
  for (const linha of caixasSemChao) console.log(`          ${linha}`);
  console.log(`          Dê a cada uma \`bg-card\`, ou declare a isenção com o motivo`);
  console.log(`          em CAIXAS_SEM_CHAO_SALVAS, se ela for moldura de imagem ou`);
  console.log(`          já estiver dentro de um cartão.`);
} else {
  console.log(
    `  ok      as ${caixasConferidas} caixas nomeiam o chão (${salvas.size} arquivos isentos, com o motivo)`,
  );
}

// --- hex fora do arquivo de tokens -----------------------------------------

console.log("\nCor literal fora de globals.css\n");

const permitidos = new Set(EXCECOES.map((e) => e.arquivo));
let saida = "";
try {
  saida = execSync(
    `grep -rnoiE '#[0-9a-f]{3,8}\\b' src/ --include=*.tsx --include=*.ts --include=*.css --include=*.svg || true`,
    { encoding: "utf8" },
  );
} catch {
  saida = "";
}

const achados = saida
  .split("\n")
  .filter(Boolean)
  .map((l) => {
    const [arquivo, linha, ...resto] = l.split(":");
    return { arquivo, linha, cor: resto.join(":") };
  })
  .filter((a) => a.arquivo !== CSS);

const proibidos = achados.filter((a) => !permitidos.has(a.arquivo));

for (const a of proibidos) {
  falhas++;
  console.log(`  FALHOU  ${a.arquivo}:${a.linha} — ${a.cor}`);
  console.log(`          Cor de interface mora em ${CSS}, e só lá.`);
}

if (proibidos.length === 0) {
  console.log("  ok      nenhuma — toda cor de interface vem dos tokens");
}

for (const e of EXCECOES) {
  const quantos = achados.filter((a) => a.arquivo === e.arquivo).length;
  if (quantos === 0) {
    avisos++;
    console.log(`  aviso   ${e.arquivo} não tem mais cor literal — a exceção pode sair daqui.`);
  } else {
    console.log(`  exceção ${e.arquivo} (${quantos})`);
    console.log(`          ${e.motivo}`);
  }
}

// --- classe de cor que nao existe ------------------------------------------
//
// No Tailwind v4, utilitario desconhecido nao da erro: ele simplesmente nao
// gera CSS. `text-acent-strong` com um "c" a menos some da folha de estilo e a
// tela fica com a cor herdada, sem ninguem notar. Aqui cada classe de cor
// usada no projeto e conferida contra os nomes declarados no @theme inline.

console.log("\nClasse de cor que o Tailwind não conhece\n");

const temaInline = (() => {
  const i = css.indexOf("@theme inline {");
  const fecha = css.indexOf("\n}", i);
  return new Set(
    [...css.slice(i, fecha).matchAll(/--color-([a-z0-9-]+)\s*:/g)].map((m) => m[1]),
  );
})();

/**
 * Os prefixos que quase sempre levam cor. `divide-`, `outline-` e afins ficam
 * de fora: o ganho é pequeno e a lista de exceções cresce demais.
 */
const PREFIXOS = ["bg", "text", "border", "ring", "fill", "stroke"];

/** Nomes que o Tailwind já traz de fábrica e não precisam estar no @theme. */
const DE_FABRICA =
  /^(inherit|current|transparent|black|white|auto|none|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})$/;

/**
 * O que esses mesmos prefixos levam quando NÃO é cor.
 *
 * Esta lista existe para que a conferência possa ser pela negativa: tudo que
 * não é cor conhecida nem valor conhecido é suspeito. Ao contrário, tentar
 * adivinhar "parece uma cor nossa?" deixa passar justamente o erro que
 * interessa — `text-acent-strong`, com um "c" a menos, não parece nada.
 */
const NAO_E_COR = new Set([
  // tamanho e alinhamento de texto
  "xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl",
  "left", "center", "right", "justify", "start", "end",
  "balance", "pretty", "nowrap", "ellipsis", "clip", "wrap", "style",
  // borda
  "t", "r", "b", "l", "x", "y", "s", "e",
  "solid", "dashed", "dotted", "double", "hidden", "collapse", "separate",
  "spacing",   // border-spacing-*, de tabela
  "reveal",    // text-reveal-*
  // fundo
  "fixed", "local", "scroll", "clip-text", "clip-border", "clip-padding", "clip-content",
  "cover", "contain", "repeat", "no-repeat", "repeat-x", "repeat-y", "repeat-round",
  "repeat-space", "origin-border", "origin-padding", "origin-content", "bottom", "top",
  "blend-normal", "blend-multiply", "blend-screen", "blend-overlay",
  // ring e offset
  "inset", "offset",
]);

/** `border-b-2`, `bg-gradient-to-br`, `ring-offset-2` — sufixo com número ou direção. */
function valorConhecido(nome) {
  if (NAO_E_COR.has(nome)) return true;
  const primeiro = nome.split("-")[0];
  if (NAO_E_COR.has(primeiro)) return true;
  if (/^\d/.test(nome)) return true;           // border-2, ring-4
  if (nome.startsWith("gradient-")) return true;
  if (nome.startsWith("linear-") || nome.startsWith("radial-") || nome.startsWith("conic-")) return true;
  return false;
}

// O ponto antes do \\b captura UM caractere de contexto. Sem ele,
// `[text-orientation:mixed]` -- propriedade CSS arbitrária do Tailwind --
// entrega `text-orientation` ao detector, que reclama de um utilitário que
// nunca existiu. Com o contexto dá para descartar o que vem logo depois de
// `[`, `-` ou `:`.
let classes = "";
try {
  classes = execSync(
    `grep -rhoE '.?\\b(${PREFIXOS.join("|")})-[a-z][a-z0-9-]*' src/ --include=*.tsx --include=*.ts || true`,
    { encoding: "utf8" },
  );
} catch {
  classes = "";
}

const desconhecidas = new Map();
for (const comContexto of new Set(classes.split("\n").filter(Boolean))) {
  // Descarta o que estava dentro de um valor arbitrário ou colado noutra
  // palavra: `[text-orientation:…]`, `--text-sm`, `algo:text-xs` já tratado
  // pelo prefixo de variante.
  const anterior = comContexto.length > 0 && !/^[a-z]/.test(comContexto[0])
    ? comContexto[0]
    : "";
  if (anterior === "[" || anterior === "-") continue;

  const bruta = anterior ? comContexto.slice(1) : comContexto;
  const corte = bruta.indexOf("-");
  const prefixo = bruta.slice(0, corte);
  const nome = bruta.slice(corte + 1);

  if (DE_FABRICA.test(nome)) continue;
  if (temaInline.has(nome)) continue;
  if (valorConhecido(nome)) continue;

  desconhecidas.set(bruta, `${prefixo}-${nome}`);
}

if (desconhecidas.size === 0) {
  console.log("  ok      toda classe de cor usada existe no @theme inline");
} else {
  for (const classe of desconhecidas.keys()) {
    falhas++;
    console.log(`  FALHOU  ${classe} — não há --color-* com esse nome em ${CSS}`);
    console.log(`          O Tailwind não emite nada para ela, e a tela fica sem a cor.`);
  }
}

// ---------------------------------------------------------------------------
console.log("\nCores que precisam ser distinguíveis entre si\n");

for (const grupo of GRUPOS) {
  // A MESMA FORMA DO LAÇO DE CONTRASTE: o tema claro é o `base` sozinho (mapa
  // vazio por cima), e o escuro é o `dark` com o `base` por baixo — é o que
  // `resolver` já espera, e é o que faz um token sem par no `.dark` medir o
  // mesmo nos dois, que é o certo para `--ajuste`.
  for (const [tema, tabela] of [
    ["claro", new Map()],
    ["escuro", dark],
  ]) {
    for (let i = 0; i < grupo.tokens.length; i++) {
      for (let j = i + 1; j < grupo.tokens.length; j++) {
        const [a, b] = [grupo.tokens[i], grupo.tokens[j]];
        const va = resolver(a, tabela, base);
        const vb = resolver(b, tabela, base);
        if (!va || !vb) {
          falhas++;
          console.log(`  FALHOU  ${!va ? a : b} não existe em ${CSS}`);
          continue;
        }
        const medidas = ["normal", "protanopia", "deuteranopia"].map((t) => ({
          t,
          d: distancia(va, vb, t),
        }));
        const pior = medidas.reduce((x, y) => (y.d < x.d ? y : x));
        const rotulo = `${a.replace("--", "")} × ${b.replace("--", "")} (${tema})`;
        if (pior.d < DISTINGUIVEL) {
          falhas++;
          console.log(`  FALHOU  ${rotulo.padEnd(44)} ΔE ${pior.d.toFixed(1)} em ${pior.t}`);
          console.log(`          ${grupo.nome} — as duas ficam a mesma cor para quem tem`);
          console.log(`          esse daltonismo. O piso é ${DISTINGUIVEL}.`);
        } else {
          console.log(
            `  ok      ${rotulo.padEnd(44)} ΔE ${pior.d.toFixed(1)} no pior caso (${pior.t})`,
          );
        }
      }
    }
  }
}

console.log("");
if (falhas > 0) {
  console.log(`${falhas} problema(s). A interface não está pronta.\n`);
  process.exit(1);
}
console.log(`Tudo certo${avisos ? ` (${avisos} aviso)` : ""}.\n`);
