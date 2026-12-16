#!/usr/bin/env node
/**
 * Gera imagens das telas para validacao visual, sem precisar de Supabase,
 * sem login e sem subir nada:
 *
 *   npm run prototipo
 *
 * As imagens saem em prototipos/.
 *
 * COMO FUNCIONA
 *   O projeto e copiado para .prototipo/. So nessa copia, alguns modulos sao
 *   trocados por versoes de exemplo (scripts/prototipo/) usando apelidos de
 *   caminho do TypeScript, e o proxy vira um que deixa tudo passar. Nenhum
 *   arquivo de src/ e alterado, e a copia e apagada no fim.
 *
 *   Por isso o codigo que pula o login NAO existe no app publicado: ele vive
 *   apenas dentro da copia temporaria.
 *
 *   O perfil vem de PROTOTIPO_ROLE, entao o mesmo build mostra o painel como
 *   colaborador, desenvolvedor ou socio -- o servidor e reiniciado a cada
 *   perfil.
 *
 * A CADA SPRINT
 *   1. acrescente os dados ficticios em scripts/prototipo/dados-exemplo.ts
 *   2. acrescente a tela nova na lista TELAS logo abaixo
 *   3. se a tela so existe para o prototipo (como a de 403), crie a rota em
 *      scripts/prototipo/extras/ -- ela e copiada para dentro de src/app/ da
 *      copia e nunca vai para o app publicado
 */

import { spawn } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync, readdirSync, openSync, statSync, readSync, closeSync, rmSync } from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// Telas capturadas.
//   role  -> perfil usado (padrao: socio). Telas do portal ignoram.
//   env   -> variaveis de ambiente do servidor desta tela. Ela sobe um
//            servidor so para si -- use apenas quando o estado nao der para
//            alcancar pela rota, como um feed vazio.
//   tema  -> "escuro" para capturar no modo escuro.
//   menu  -> "recolhido" para capturar com o menu lateral fechado.
//   semRolagem -> captura so a janela. Necessario para lista suspensa aberta:
//                 `fullPage` rola a pagina, e o Select do Radix fecha ao rolar.
// ---------------------------------------------------------------------------
// O recorte que a secao Social usa para abrir um MES em vez do indice.
/**
 * OS DIAS DA FAIXA DE DISPONIBILIDADE, calculados e nunca literais.
 *
 * As duas telas de periodo (`56c` e `56d`) clicam em dias pelo ROTULO
 * ACESSIVEL -- "2 de setembro" --, e esse rotulo anda com o calendario: a
 * tela de abrir o mes nasce no MES QUE VEM, a faixa abre no mes da data
 * sugerida para a Pauta, e `periodosSugeridosDoFluxo()` poe essa data em
 * "o dia 1 do mes aberto menos 32" (2 de folga mais 30 de janela).
 *
 * Com a data escrita a mao, os dois cliques pararam de casar sozinhos tres
 * meses depois -- e as imagens sairam com a faixa EM REPOUSO, sem a selecao
 * que elas existem para fotografar, com o nome de uma tela que elas nao sao.
 * E a licao dos meses da nota fiscal: um `2026-09` literal deixa de casar na
 * virada, e nada reclama.
 *
 * Os dias sao 2, 8, 28 e o 3 do mes seguinte: 2 e 8 ficam a uma semana um do
 * outro (um par vizinho nao mostra o meio da faixa), e 28 → 3 atravessa o mes
 * em seis dias, que e o numero que o resumo da tela `56d` existe para provar.
 * Nenhum deles e o 29, o 30 ou o 31, que nao existem em todo mes.
 */
const DIAS_DA_FAIXA = (() => {
  const mesAberto = new Date();
  mesAberto.setUTCDate(1);
  mesAberto.setUTCMonth(mesAberto.getUTCMonth() + 1);

  const naFaixa = new Date(mesAberto);
  naFaixa.setUTCDate(naFaixa.getUTCDate() - 32);

  const seguinte = new Date(Date.UTC(naFaixa.getUTCFullYear(), naFaixa.getUTCMonth() + 1, 1));
  const nome = (d) =>
    new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(d);

  return {
    doMes: (dia) => `${dia} de ${nome(naFaixa)}`,
    doSeguinte: (dia) => `${dia} de ${nome(seguinte)}`,
  };
})();

const MES_DO_SOCIAL = (() => {
  const hoje = new Date();
  const mes = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
  return `mes=${mes}&cliente=c0000000-0000-0000-0000-00000000000a`;
})();

// O MES DA PECA MAIS ANTIGA DA BIBLIOTECA -- `dia(-45)` no stub do portal.
// Calculado e nao literal pela razao dos meses da NF: `hoje` no prototipo e o
// dia de verdade, entao um `2026-09` escrito a mao para de casar na virada do
// mes e a tela conferida passa a ser a que NAO tem a peca nova -- sem nada
// reclamar, porque a imagem sai igual: o seletor em "Qualquer data".
const MES_ANTIGO_DA_BIBLIOTECA = (() => {
  const d = new Date();
  d.setDate(d.getDate() - 45);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
})();

// A VIRADA entre o mes seguinte e o subsequente, para as duas telas que
// provam que a selecao do calendario sobrevive a troca de mes. Calculada e
// nao literal: o stub de bloqueios do Full Days e todo relativo a hoje, e um
// dia fixo colide com ele sozinho conforme os dias passam. O porque esta
// escrito junto das duas telas, em `65b-full-days-selecao-atravessa-mes`.
const [FIM_DO_MES_SEGUINTE, INICIO_DO_MES_SUBSEQUENTE] = (() => {
  const hoje = new Date();
  const iso = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // Dia 0 do mes +2 e o ULTIMO dia do mes +1 -- a conta que nao precisa saber
  // se o mes tem 28, 30 ou 31 dias.
  const fim = new Date(hoje.getFullYear(), hoje.getMonth() + 2, 0);
  const inicio = new Date(hoje.getFullYear(), hoje.getMonth() + 2, 1);
  return [iso(fim), iso(inicio)];
})();

const TELAS = [
  // --- A PORTA -----------------------------------------------------------
  // A casca e UMA para as quatro telas de (auth), e cada imagem daqui prova
  // uma coisa diferente sobre ela:
  //
  //   01   o cartao de vidro no centro, com o simbolo, o lema e os dois campos;
  //   01b  375px -- o cartao encolhe o respiro e NADA se esconde, que e a
  //        vantagem de centralizar. E a imagem que decide;
  //   02   TEMA ESCURO, e ela existe para provar que a porta nao muda: os
  //        tokens dela vivem so no `:root`, como os da barra lateral. Duas
  //        imagens iguais aqui sao o resultado certo;
  //   03   o Alert sobre o vidro. Os selos de estado tem fundo claro com texto
  //        escuro, desenhados para superficie clara -- sobre o vidro escuro
  //        eles viram um bloco luminoso, e e aqui que se ve se isso passa;
  //   04   o cartao com UM campo so. Se o vidro ficar estranho em alguma das
  //        quatro, e nesta;
  //   04b  o mesmo, em 375px.
  { nome: "01-login", rota: "/login", largura: 1280, altura: 800 },
  { nome: "01b-login-375", rota: "/login", largura: 375, altura: 900 },
  { nome: "02-login-escuro", rota: "/login", largura: 1280, altura: 800, tema: "escuro" },
  { nome: "03-login-sessao-expirada", rota: "/login?motivo=inatividade", largura: 1280, altura: 800 },
  { nome: "04-esqueci-senha", rota: "/esqueci-senha", largura: 1280, altura: 800 },
  { nome: "04b-esqueci-senha-375", rota: "/esqueci-senha", largura: 375, altura: 800 },

  { nome: "05-painel-socio", rota: "/painel", largura: 1440, altura: 860, role: "socio" },
  { nome: "06-painel-socio-escuro", rota: "/painel", largura: 1440, altura: 860, role: "socio", tema: "escuro" },
  { nome: "07-painel-menu-recolhido", rota: "/painel", largura: 1440, altura: 860, role: "socio", menu: "recolhido" },
  { nome: "08-painel-colaborador", rota: "/painel", largura: 1440, altura: 860, role: "colaborador" },
  { nome: "09-painel-desenvolvedor", rota: "/painel", largura: 1440, altura: 860, role: "desenvolvedor" },
  // O 390px do Início. A composição aprovada tem duas colunas, e a decisão de
  // quando elas viram uma só é a que nenhum build pega — foi a imagem estreita
  // que mostrou "Mund… · Revisar o manua…" na coluna de Minhas Tasks.
  { nome: "09b-painel-390", rota: "/painel", largura: 390, altura: 900, role: "colaborador" },

  // GESTÃO DE PESSOAS: as duas listas que eram dois módulos, agora em abas.
  // As duas imagens da lista existem para a barra de abas ser conferida nas
  // duas — com uma só, ninguém repara que a aba ativa não trocou.
  { nome: "10-clientes-lista", rota: "/painel/pessoas?aba=clientes", largura: 1440, altura: 900, role: "socio" },
  { nome: "10b-clientes-novo", rota: "/painel/pessoas?aba=clientes", largura: 1440, altura: 1000, role: "socio", clicar: 'button:has-text("Novo cliente")' },
  { nome: "10c-cliente-dados", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000a", largura: 1440, altura: 1000, role: "socio" },
  { nome: "10d-cliente-usuarios", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000a", largura: 1440, altura: 800, role: "socio", clicar: 'button:has-text("Usuários com acesso")' },
  // AS DUAS TELAS DA ABA DE FLUXO (0064), e as duas porque elas dizem coisas
  // opostas: a Mundo Verde esta configurada -- com o aviso do Redator sem dono
  // nomeando a funcao --, e a Optica nunca foi. A segunda e o caso comum no dia
  // em que a aba nasce, e sem ela ninguem confere a tela vazia.
  // AS VERTENTES DA CONTA (0118). Sao DUAS telas porque sao dois estados que
  // o produto tem de verdade: a Mundo Verde com as cinco do pedido mais uma
  // desativada, e a Optica Visao com nenhuma -- conta sem vertente e o estado
  // em que a demanda simplesmente nao pede area, e com as duas cadastradas
  // nenhuma imagem mostraria o vazio.
  { nome: "10l1-cliente-vertentes", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000a", largura: 1440, altura: 1100, role: "socio", clicar: 'button:has-text("Vertentes")' },
  { nome: "10l2-cliente-vertentes-vazia", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000b", largura: 1440, altura: 800, role: "socio", clicar: 'button:has-text("Vertentes")' },
  // O ESCOPO DO CONTRATO (0149). São DUAS telas porque o estado de todas as
  // 21 contas ativas de hoje é o VAZIO: com a conta que tem contrato sozinha,
  // a imagem provaria que a lista aparece e não que a tela sabe dizer que não
  // há item nenhum — a lição da Óptica Visão sem atendente (0062).
  { nome: "10l3-cliente-escopo", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000a", largura: 1440, altura: 1500, role: "socio", clicar: 'button:has-text("Escopo do contrato")' },
  { nome: "10l4-cliente-escopo-vazio", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000b", largura: 1440, altura: 900, role: "socio", clicar: 'button:has-text("Escopo do contrato")' },
  { nome: "10l-cliente-fluxo", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000a", largura: 1440, altura: 1800, role: "socio", clicar: 'button:has-text("Configurações do fluxo")' },
  { nome: "10m-cliente-fluxo-vazio", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000b", largura: 1440, altura: 1600, role: "desenvolvedor", clicar: 'button:has-text("Configurações do fluxo")' },
  { nome: "10n-cliente-fluxo-375", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000a", largura: 375, altura: 1800, role: "socio", clicar: 'button:has-text("Configurações do fluxo")' },
  // OS PORTAIS DE CLIENTES, que sairam da tela Inicio e viraram item da barra.
  //
  // Ela entra aqui, na familia do cliente, e nao ao lado das telas do Inicio:
  // a grade deixou de ser um bloco daquela tela.
  //
  // *O que esta imagem NAO mostra, e fica dito:* a busca da grade so aparece
  // acima de 8 clientes, e o exemplo tem menos que isso. Inflar
  // `CLIENTES_EXEMPLO` para fotografar um campo de busca trocaria o ambiente de
  // exemplo de toda tela que le aquela lista -- a lista de Pessoas, os seletores
  // de cliente, os filtros -- por causa de uma peca. O limiar e antigo e a
  // ausencia da foto dele tambem.
  { nome: "10o-portais-de-clientes", rota: "/painel/portais", largura: 1440, altura: 800, role: "socio" },
  // AS NOTAS FISCAIS (0065). Dois lados do mesmo modulo: o colaborador ve a
  // nota dele que voltou, o socio ve a fila da agencia. E a do colaborador e a
  // que carrega o bloco da recusada, que e o unico que pede acao.
  //
  // O QUE CADA UMA CONFERE DEPOIS DO KANBAN:
  //  - a do colaborador tem DUAS recusadas, e so UMA no bloco vermelho: a do
  //    mes passado ja foi reenviada. A imagem prova o desconto que a tela nao
  //    fazia, e o botao "Enviar outra" aparecendo so na que ainda pede acao;
  //  - a fila tem as quatro colunas com peca, tres pessoas e tres meses -- com
  //    uma pessoa so, os dois seletores nascem com uma opcao cada e a imagem
  //    nao prova que eles filtram;
  //  - a filtrada por pessoa mostra o outro vazio: as colunas que a Carla nao
  //    tem, cada uma com a frase dela.
  { nome: "10o-notas-fiscais-minhas", rota: "/painel/notas-fiscais", largura: 1440, altura: 1100, role: "colaborador" },
  // A FILA MUDOU DE MODULO (0095): ela e a primeira aba do Financeiro agora.
  // A rota antiga continua respondendo -- com um redirect, porque ela esta
  // GRAVADA nas notificacoes que o banco ja escreveu --, e e isso que a tela
  // `10p-notas-fiscais-redirect` confere: o endereco velho abre a fila nova.
  { nome: "10p-notas-fiscais-redirect", rota: "/painel/notas-fiscais?aba=conferir", largura: 1440, altura: 900, role: "socio" },
  { nome: "10q-notas-fiscais-375", rota: "/painel/notas-fiscais", largura: 375, altura: 1200, role: "colaborador" },
  // O POP-UP DO PEDIDO DE NOTA (0143), e ele abre numa rota que NAO e a de
  // Notas Fiscais de proposito: o aviso some la, porque a faixa logo abaixo
  // diz a mesma coisa com o campo de anexar ao lado. Fotografa-lo dentro do
  // modulo provaria que ele sabe sumir, e nao que ele atravessa o painel.
  //
  // `PROTOTIPO_PEDIDO_DE_NOTA` e o que liga o estado: o stub nasce DISPENSADO
  // porque o aviso mora no layout, e sem isso ele sairia nas cento e cinquenta
  // telas de uma vez.
  { nome: "10s-pedido-de-nota-popup", rota: "/painel/minhas-tasks", largura: 1440, altura: 900,
    role: "colaborador", env: { PROTOTIPO_PEDIDO_DE_NOTA: "1" } },
  { nome: "10t-pedido-de-nota-popup-375", rota: "/painel/minhas-tasks", largura: 375, altura: 900,
    role: "colaborador", env: { PROTOTIPO_PEDIDO_DE_NOTA: "1" } },
  {
    nome: "10r-notas-fiscais-fila-filtrada",
    rota: "/painel/financeiro?aba=notas&pessoa=a0000000-0000-0000-0000-000000000003",
    largura: 1440,
    altura: 800,
    role: "socio",
  },
  { nome: "10s-financeiro-notas-375", rota: "/painel/financeiro?aba=notas", largura: 375, altura: 1200, role: "socio" },
  { nome: "10e-equipe-lista", rota: "/painel/pessoas?aba=equipe", largura: 1440, altura: 900, role: "socio" },
  { nome: "10f-colaborador-dados", rota: "/painel/pessoas/equipe/a0000000-0000-0000-0000-000000000003", largura: 1440, altura: 1400, role: "socio" },
  { nome: "10g-desligamento", rota: "/painel/pessoas/equipe/a0000000-0000-0000-0000-000000000003", largura: 1440, altura: 1000, role: "socio", clicar: 'button:has-text("Desligar da equipe")' },
  { nome: "10j-colaborador-desativar", rota: "/painel/pessoas/equipe/a0000000-0000-0000-0000-000000000003", largura: 1440, altura: 900, role: "desenvolvedor", clicar: 'button:has-text("Desativar acesso")' },
  { nome: "10k-cliente-exclusao-barrada", rota: "/painel/pessoas/clientes/c0000000-0000-0000-0000-00000000000a", largura: 1440, altura: 900, role: "socio", clicar: 'button:has-text("Excluir definitivamente")' },
  { nome: "10h-meu-perfil", rota: "/painel/perfil", largura: 1440, altura: 1000, role: "socio" },
  { nome: "10i-equipe-desenvolvedor", rota: "/painel/pessoas?aba=equipe", largura: 1440, altura: 900, role: "desenvolvedor", clicar: 'button:has-text("Adicionar colaborador")' },

  // ---------------------------------------------------------------------
  // A PALETA DE BUSCA (0073), e sao QUATRO telas porque ela e a primeira do
  // produto cujos estados dizem coisas diferentes com a mesma cara:
  //
  //   * VAZIA -- o que a pessoa ve no instante do atalho, com a frase que
  //     diz quantas letras faltam. Sem ela, ninguem confere o estado em que
  //     a paleta passa mais tempo;
  //   * CHEIA -- os grupos na ordem, o realce do trecho que casou, o selo do
  //     rascunho, a linhagem `Cliente · Demanda` da etapa. E a unica tela
  //     que prova que `agruparBusca()` desenha o que a 0073 devolve;
  //   * SEM NADA -- "Nada com esse nome", que e diferente de "digite mais";
  //   * em 375px -- a paleta ocupa a tela inteira no celular, e o gatilho
  //     ali e um icone e nao o campo, porque o campo nao cabe.
  //
  // O TERMO E "a" COM ACENTO DE PROPOSITO na tela cheia: ele e o unico jeito
  // de a imagem mostrar que o realce cai EM CIMA do acento e nao ao lado
  // dele -- o indice e medido na forma dobrada e aplicado na original, e isso
  // so funciona porque a dobra troca letra por letra.
  { nome: "12a-busca-vazia", rota: "/painel", largura: 1440, altura: 900, role: "socio",
    clicar: 'button:has-text("Buscar na plataforma")' },
  { nome: "12b-busca-com-resultado", rota: "/painel", largura: 1440, altura: 1000, role: "socio",
    clicar: 'button:has-text("Buscar na plataforma")',
    digitar: { onde: 'input[aria-label="Buscar na plataforma"]', texto: "outubro" } },
  { nome: "12c-busca-sem-nada", rota: "/painel", largura: 1440, altura: 700, role: "socio",
    clicar: 'button:has-text("Buscar na plataforma")',
    digitar: { onde: 'input[aria-label="Buscar na plataforma"]', texto: "xilofone" } },
  { nome: "12d-busca-375", rota: "/painel", largura: 375, altura: 812, role: "colaborador",
    clicar: 'button[aria-label="Buscar na plataforma"]',
    digitar: { onde: 'input[aria-label="Buscar na plataforma"]', texto: "midia" } },

  { nome: "20-tasks-board", rota: "/painel/gestao-tasks", largura: 1600, altura: 1000, role: "socio" },
  { nome: "21-tasks-board-escuro", rota: "/painel/gestao-tasks", largura: 1600, altura: 1000, role: "socio", tema: "escuro" },
  // O BOARD VAZIO, e é o estado em que o usuário o fotografou: um recorte sem
  // nenhuma demanda. Era a tela em que não havia um pixel branco — sete caixas
  // tracejadas sobre a página cinza —, e é ela que a folha branca existe para
  // desfazer. Com todas as colunas cheias a imagem provaria que a folha
  // aparece, não que ela segura o board quando não há o que segurar.
  { nome: "20b-tasks-board-vazio", rota: "/painel/gestao-tasks?prioridade=urgente&status=aguardando_informacoes", largura: 1600, altura: 700, role: "socio" },
  { nome: "22-tasks-lista", rota: "/painel/gestao-tasks?visao=lista", largura: 1600, altura: 900, role: "socio" },
  // O ESCURO DA LISTA, e ele entrou com a CAIXA de cada status: o cabecalho
  // de grupo passou a ser pintado com o par nomeado do selo, e par nomeado e
  // exatamente o que precisa ser visto nos dois temas -- no escuro o chao e
  // escuro e a cor de frente e clara, entao uma caixa que se le no claro
  // pode sumir la. O board ja tinha a dele; a lista nao tinha nenhuma.
  { nome: "22b-tasks-lista-escuro", rota: "/painel/gestao-tasks?visao=lista", largura: 1600, altura: 900, role: "socio", tema: "escuro" },
  // A FOTO NO FILTRO DE RESPONSAVEL, e ela e fotografada pelo GATILHO e nao
  // pela lista aberta.
  //
  // O `SelectValue` do Radix renderiza o conteudo do item ESCOLHIDO, entao
  // com `?responsavel=` na URL o gatilho mostra o avatar junto do nome -- que
  // e a mesma peca que os itens da lista carregam, pelo mesmo caminho.
  //
  // **A LISTA ABERTA NAO E FOTOGRAFADA, e a decisao ja estava escrita neste
  // arquivo:** o `Select` do Radix e modal e marca o resto da pagina com
  // `aria-hidden`, o que faz o axe acusar `aria-hidden-focus` nos focaveis de
  // tras -- comportamento dos 52 Selects do produto, nao desta tela. Uma
  // rodada com esse vermelho fixo gastaria o sinal do unico que existe hoje,
  // que e a paleta do editor rico esperando resposta. Foi medido: a primeira
  // versao desta tela clicava no seletor e a rodada passou de 1 para 2.
  //
  // A pessoa escolhida e a UNICA do exemplo com retrato, de proposito: as
  // outras sete sao nulas, e e o circulo com iniciais que elas provam em
  // dezesseis outras telas.
  { nome: "22c-tasks-filtro-responsavel", largura: 1600, altura: 900, role: "socio",
    rota: "/painel/gestao-tasks?visao=lista&responsavel=a0000000-0000-0000-0000-000000000001" },
  // A FOTO NO FILTRO DE CLIENTE, e esta tela e a METADE DAS INICIAIS.
  //
  // Decisao do usuario: *"no filtro de clientes apareca a foto deles"*. O
  // gatilho e fotografado pelo mesmo caminho do `22c` -- `?cliente=` na URL
  // faz o `SelectValue` renderizar o item escolhido, com o circulo dentro --,
  // e a conta aqui e a OPTICA VISAO, que nao tem logo: o circulo sai com "OV".
  //
  // **A metade do LOGO ja sai no `23c`**, que escolhe a Mundo Verde para
  // desenhar o filtro de vertente: ela e a unica das tres contas do exemplo
  // com `logo_url`, de proposito. As duas telas juntas sao o que prova que o
  // circulo ESCOLHE entre a imagem e as iniciais -- uma sozinha provaria que
  // ele aparece.
  //
  // A Optica tambem nao tem vertente nenhuma, entao o segundo seletor nao e
  // desenhado aqui: e o estado que o `23c` nao mostra.
  { nome: "22d-tasks-filtro-cliente", largura: 1600, altura: 900, role: "socio",
    rota: "/painel/gestao-tasks?visao=lista&cliente=c0000000-0000-0000-0000-00000000000b" },
  { nome: "23-tasks-calendario", rota: "/painel/gestao-tasks?visao=calendario", largura: 1600, altura: 1100, role: "socio" },
  // O DIA CHEIO ABERTO EMBAIXO DA GRADE. O "+N" so existe num dia que passa de
  // tres itens, e o exemplo ganhou duas etapas no mesmo dia por causa desta
  // imagem: sem elas a entrega nova nao sairia em imagem nenhuma. O seletor
  // casa pelo PREFIXO do rotulo acessivel, que e literal em `src/` -- o
  // numero e o dia sao interpolados.
  { nome: "23b-tasks-calendario-dia-cheio", rota: "/painel/gestao-tasks?visao=calendario", largura: 1600, altura: 1300, role: "socio", clicar: 'button[aria-label^="Ver os"]' },
  // O BOARD FILTRADO PELO CONTADOR: o destino de clicar em "2 atrasadas", que
  // ate aqui era o board inteiro. E a tela que prova que o numero e a lista
  // falam da mesma coisa -- sem dump, "ver quais" e uma promessa que ninguem
  // conferiu.
  { nome: "23b-tasks-atrasadas", rota: "/painel/gestao-tasks?atrasadas=1", largura: 1600, altura: 1000, role: "socio" },
  // O FILTRO DE VERTENTE SÓ EXISTE COM O CLIENTE ESCOLHIDO (0118), e é por
  // isso que esta tela traz `?cliente=`: sem ele o seletor não é desenhado, e
  // a imagem provaria que ele sabe sumir em vez de provar que ele existe.
  { nome: "23c-tasks-vertente-filtro", rota: "/painel/gestao-tasks?visao=lista&cliente=c0000000-0000-0000-0000-00000000000a", largura: 1600, altura: 900, role: "socio" },
  // E ESTA É A VERTENTE ESCOLHIDA, no board: o recorte de uma frente só, com
  // o selo do card dizendo qual. É ela que mostra que o filtro faz alguma
  // coisa — a de cima mostra só que ele está lá.
  { nome: "23d-tasks-vertente-board", rota: "/painel/gestao-tasks?cliente=c0000000-0000-0000-0000-00000000000a&vertente=ee000000-0000-0000-0000-000000000002", largura: 1600, altura: 1000, role: "socio" },
  // SEM TELA DE "NOVA TASK", e a ausencia e mecanica.
  //
  // "+ Nova task" nao abre dialogo: ele chama `criarRascunho()` -- uma Server
  // Action -- e navega para a demanda criada. O prototipo troca `lib/dados/`
  // por exemplos e NAO troca as actions, entao aquela chamada ia ao Supabase
  // sem credencial e a imagem saia com o board e um toast vermelho, batizada
  // de `24-tasks-nova`. O seletor casava, o clique acontecia, e nenhum aviso
  // era impresso -- foi esta tela que motivou a lista `comErro`.
  //
  // A segunda, `24b-tasks-nova-com-etapa`, clicava num `button:has-text(
  // "Subtarefa")` que nao existe: acrescentar etapa e um campo mais um botao
  // "Adicionar" que nasce desabilitado, e gravar passaria pela mesma action
  // que nao existe aqui.
  //
  // O stub de tasks ja dizia isto, na linha que fixa `publicada_em`: "no
  // prototipo tudo ja nasce publicado; rascunho e a tela de quem esta
  // montando, e nenhuma das imagens mostra esse momento". Quem quiser a tela
  // do rascunho semeia uma task com `publicada_em: null` e aponta a rota para
  // ela -- e ai e uma rota, nao um clique.
  //
  // **E ELA E A IMAGEM DA ALCA E DO SELETOR DE RESPONSAVEL NA LINHA**, as
  // duas entregas da lista de etapas. Nenhuma das duas ganhou tela propria, e
  // a razao e que nenhuma precisa de um clique para aparecer: a alca esta em
  // toda linha, e o chevron do seletor passou a aparecer em repouso -- a
  // primeira versao dele so se anunciava no ponteiro em cima, e uma tela
  // propria teria de ABRIR a lista, o que custa tres nos de
  // `aria-hidden-focus` no axe (comportamento dos 52 Selects do produto, e a
  // decisao de nao fotografar um Select aberto ja estava escrita na `22c`).
  //
  // Uma tela a mais mostrando a mesma pagina em repouso seria uma duplicata,
  // que e o contrario do que uma imagem de prototipo existe para fazer.
  { nome: "25-task-detalhe", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1400, role: "socio" },
  // O seletor ABERTO. Os sete status com os calculados desligados so se veem
  // com a lista aberta -- fechada, a tela mostra um campo e nada prova que
  // os outros cinco estao la.
  { nome: "25b-task-status-aberto", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1100, role: "socio", clicar: '[aria-label="Status da demanda"]', semRolagem: true },
  // A AREA DE ARQUIVOS FINAIS DA DEMANDA (item 31). Ela e a segunda metade da
  // tela de detalhe e cai FORA da altura da 25 -- sem uma rota propria, a peca
  // nova nao sai em imagem nenhuma, que e a licao da duplicata do Cronograma.
  //
  // E o que ela precisa provar sao TRES coisas que so aparecem juntas: o
  // arquivo com o formato e o Baixar, o selo "enviado ao cliente" na entrega
  // que ja viajou numa rodada, e o link do Drive ao lado dos dois -- porque
  // ate aqui o link era a UNICA forma que existia.
  { nome: "25c-task-arquivos-da-entrega", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111#arquivos-da-entrega", largura: 1600, altura: 1500, role: "socio" },
  // O BRIEFING NO ESCURO, e ele entrou com a CAIXA e a TABELA.
  //
  // Os dois sao chao: a caixa pinta `--muted`, `--accent`, `--warning-soft` ou
  // `--danger-soft`, e o cabecalho da tabela pinta `--muted`. Chao e
  // exatamente o que precisa ser visto nos dois temas -- no escuro o par
  // inverte, e um fundo que se le no claro pode virar texto escuro sobre
  // escuro la. A `25` fotografa o claro; nenhuma imagem do produto mostrava
  // esta tela no escuro.
  //
  // **E ELA PROVA A PALETA POR NOME**, que e a metade da entrega que nao tem
  // outra conferencia: o briefing do exemplo tem um "conversao direta" em
  // `#dc2626` literal (um documento anterior a esta entrega, deixado de
  // proposito) e uma "Enquete" em `var(--rico-azul)`. No claro as duas sao
  // vermelho e azul legiveis; no ESCURO a literal continua vermelho-escuro
  // sobre fundo escuro e a nomeada clareia. As duas lado a lado sao o
  // argumento inteiro.
  { nome: "25d-task-briefing-escuro", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1400, role: "socio", tema: "escuro" },
  // A TABELA DO BRIEFING, com a dimensao escolhida.
  //
  // Decisao do usuario: *"no texto do briefing ele permite apenas tabelas 3x3,
  // pode mudar isso? quero que seja ajustavel"*. O controle em repouso e um
  // icone de 32px, igual ao que estava la antes -- a entrega inteira esta
  // DENTRO dele, entao sem o clique ela nao sai em imagem nenhuma: a `25` e a
  // `25d` continuariam identicas.
  //
  // E ele e `semRolagem` pela razao da `25b`: o popover do Radix se reposiciona
  // quando a pagina rola, e `fullPage` rola para costurar.
  { nome: "25e-task-tabela-ajustavel", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1100, role: "socio", clicar: 'button[aria-label="Tabela"]', semRolagem: true },
  // E O MESMO MENU DENTRO DE UMA TABELA, que e a outra metade.
  //
  // A frase do pe -- *"a tabela cresce depois: com o cursor dentro dela, este
  // menu ganha acrescentar linha e coluna"* -- e a parte da entrega que torna
  // o crescimento DESCOBRIVEL, e ela e uma promessa ate uma imagem mostrar o
  // menu com os cinco comandos. Com a `25e` sozinha, a foto provaria que o
  // controle insere e nao que ele CRESCE.
  //
  // O primeiro clique poe o cursor numa celula da tabela que o briefing de
  // exemplo ja tinha; o segundo abre o menu.
  { nome: "25f-task-tabela-por-dentro", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1100, role: "socio", clicar: ['td:has-text("1080×1350")', 'button[aria-label="Tabela"]'], semRolagem: true },
  // O PAINEL DA ETAPA com o enviador ligado: e ali que o arquivo entra, e a
  // 46 ja abre o painel -- o que faltava era ele ter por onde subir.
  { nome: "26-tasks-so-atrasadas", rota: "/painel/gestao-tasks?visao=lista&atrasadas=1", largura: 1600, altura: 800, role: "socio" },
  // A COLUNA DE STATUS, que é a primeira dos quatro e só aparece quando o
  // agrupamento NÃO é por status — agrupada, o cabeçalho já o diz, e a coluna
  // repetida tirava largura justamente do nome. O padrão da tela é agrupar,
  // então sem esta imagem a ordem "status antes do nome" não sai em foto
  // nenhuma: é a lição da duplicata do Cronograma.
  { nome: "26b-tasks-sem-grupo", rota: "/painel/gestao-tasks?visao=lista", largura: 1600, altura: 1000, role: "socio",
    clicar: ['[aria-label="Agrupar por"]', '[role="option"]:has-text("Sem agrupamento")'] },
  { nome: "30-minhas-tasks-lista", rota: "/painel/minhas-tasks?visao=lista", largura: 1600, altura: 1200, role: "socio" },
  // A TELA VAZIA, e ela e a que decide a hierarquia. Sem etapa nenhuma o que
  // sobra sao os conteineres -- "Meu dia", o seletor de visao, os chips e a
  // lista --, e era exatamente ai que eles apareciam como um bloco cinza so,
  // porque tres deles nao pintavam fundo. Uma imagem do estado CHEIO nao prova
  // nada sobre o estado que foi reclamado.
  { nome: "30b-minhas-tasks-vazia", rota: "/painel/minhas-tasks", largura: 1600, altura: 900, role: "colaborador-sem-trabalho" },
  // E O 375 PROVA A ORDEM DO EMPILHAMENTO, que e o que a largura inteira
  // custou de risco: com as tres visoes ocupando as duas colunas da grade,
  // a colocacao no desktop passou a ser explicita -- e e a ordem do DOM que
  // manda no celular. A regra escrita e "no celular o que a pessoa veio
  // fazer e a lista; o resumo e contexto", entao aqui tem de sair "Meu dia",
  // a lista, e so entao Nova task e os ladrilhos. Uma colocacao trocada
  // poria o resumo no meio, e nenhuma das imagens de 1600px mostraria.
  { nome: "30c-minhas-tasks-375", rota: "/painel/minhas-tasks", largura: 375, altura: 2200, role: "socio" },
  { nome: "31-minhas-tasks-board", rota: "/painel/minhas-tasks?visao=board", largura: 1600, altura: 1100, role: "socio" },
  { nome: "32-minhas-tasks-calendario", rota: "/painel/minhas-tasks?visao=calendario", largura: 1600, altura: 1300, role: "socio" },
  { nome: "33-minhas-tasks-atrasadas", rota: "/painel/minhas-tasks?foco=atrasadas", largura: 1600, altura: 1000, role: "socio" },
  { nome: "34-minhas-tasks-escuro", rota: "/painel/minhas-tasks", largura: 1600, altura: 1200, role: "socio", tema: "escuro" },
  // O SELETOR ERA O TITULO DA DEMANDA, e o que abre o painel e o da ETAPA.
  //
  // "Revisar o manual" so casaria com "Revisar o manual de atendimento", que e
  // o nome da demanda -- e ele mora num `<p>` IRMAO do botao, nao dentro dele.
  // O que se clica aqui e "Revisar o texto do manual", a etapa. Enquanto o
  // seletor estava morto a imagem saia sem painel nenhum, com o nome de uma
  // tela que ela nao era.
  //
  // E este e o caso que o `check:prototipo` NAO pega: "Revisar o manual" e
  // substring de um titulo que existe no stub, entao a busca por texto acha e
  // da ok. Substring presente em algum lugar nao e botao presente na rota --
  // quem prova isso e a rodada.
  { nome: "35-minhas-tasks-detalhe", rota: "/painel/minhas-tasks", largura: 1600, altura: 1200, role: "socio", clicar: 'button:has-text("Revisar o texto do manual")' },
  // O PAINEL ABERTO NUMA ETAPA DE SOCIAL, e ele é a porta das outras DUAS
  // visões: no board o cartão tem uns 171px e no calendário a célula tem menos
  // ainda — não há onde caber a pílula que a Lista carrega, então ali a porta
  // da área é este botão. Sem esta imagem a entrega sai conferida pela metade:
  // a `35` abre uma DEMANDA comum, que é justamente a que não tem porta.
  { nome: "35b-minhas-tasks-painel-social", rota: "/painel/minhas-tasks", largura: 1600, altura: 1200, role: "socio", clicar: 'button:has-text("Pauta")' },
  { nome: "36-minhas-tasks-atendimento", rota: "/painel/minhas-tasks", largura: 1600, altura: 900, role: "colaborador" },
  // O MESMO PAINEL PARA QUEM NÃO É GESTÃO, e é a metade da AUSÊNCIA: o botão
  // "Abrir em página inteira" leva a `/painel/gestao-tasks/{id}`, que é
  // `GESTAO` — a Carla clicava e lia *"Seu perfil não permite esta ação"*.
  // Com a `35b` ao lado, as duas provam que ele some por PERFIL e não por
  // engano: medindo só a presença, uma guarda que nunca barrasse passaria;
  // medindo só a ausência, passaria um painel que parou de desenhá-lo para
  // todo mundo.
  { nome: "36b-minhas-tasks-painel-colaborador", rota: "/painel/minhas-tasks", largura: 1600, altura: 1100, role: "colaborador", clicar: 'button:has-text("Impressão")' },
  { nome: "37-minhas-tasks-sem-criar", rota: "/painel/minhas-tasks", largura: 1600, altura: 900, role: "colaborador-social" },
  { nome: "38-concluir-pede-tempo", rota: "/painel/minhas-tasks", largura: 1400, altura: 900, role: "socio", clicar: 'button:has-text("Concluir")' },
  // A SEÇÃO "Da equipe" (0144, itens 22 e 23), e a grade é a peça que só a
  // imagem confere: cor de célula não é tipo, não é árvore de acessibilidade e
  // o `check:cores` mede o PAR e não se ele aparece.
  //
  // O STUB MOSTRA OS CINCO DEGRAUS DE UMA VEZ, mais o dia de ausência — uma
  // grade só com folga provaria que a célula sabe existir e não que ela
  // DISTINGUE, que é a razão do evento de cada par da legenda do calendário.
  { nome: "39-pauta-da-equipe", rota: "/painel/minhas-tasks?aba=equipe", largura: 1600, altura: 1000, role: "colaborador" },
  // E A PAUTA DE OUTRA PESSOA, que é a outra metade e a que prova o item 23: a
  // `39` mostra a grade com a frase "Escolha uma pessoa", e sem este clique a
  // lista de etapas alheias — com o botão de ação que `souDaEquipe` destravou
  // e a frase que diz o que mexer nela faz — não sai em imagem nenhuma.
  //
  // E A PESSOA É A MARINA, que é SOCIAL MEDIA, nunca a Carla: a GUARDA 3 do
  // gatilho não faz a passagem para a gestão nem para o ATENDIMENTO, e a
  // Carla é do Atendimento — fotografada com ela, esta tela sairia com a
  // frase da passagem para quem o banco não a faz. Foi assim que a primeira
  // rodada saiu, e é um bug de produto que só a imagem pega: ordem de palavra
  // não é tipo, não é cor e não é árvore de acessibilidade.
  { nome: "39b-pauta-da-equipe-pessoa", rota: "/painel/minhas-tasks?aba=equipe", largura: 1600, altura: 1100, role: "colaborador-social", clicar: 'button:has-text("Bruno Lima")' },
  // E A MESMA PAUTA PARA QUEM ALTERA SEM ASSUMIR, que é a mão dupla: medindo
  // só a frase da passagem, uma tela que a escrevesse para todo mundo passaria
  // — foi exatamente o que aconteceu. As duas juntas provam que ela ESCOLHE.
  { nome: "39d-pauta-da-equipe-atendimento", rota: "/painel/minhas-tasks?aba=equipe", largura: 1600, altura: 1100, role: "colaborador", clicar: 'button:has-text("Bruno Lima")' },
  // O 375 É DA GRADE, e ela é o único conteúdo desta tela que rola para o
  // lado: cinco colunas de dia mais a de nomes passam de 34rem, então aqui se
  // confere que a página NÃO rola junto e que a região focável aparece — é o
  // achado do axe que a tabela de composição da campanha já pagou uma vez.
  // E O DIA DE UMA PESSOA, que é o pedido do usuário em quantas palavras: *"eu
  // não quero ver só, se a pessoa tem uma task, quero poder ver, qual task
  // aquela pessoa tem"*. A célula era um `<span>` morto — o número dizia que
  // há trabalho e não dizia qual —, e sem este clique o painel do dia não sai
  // em imagem nenhuma.
  //
  // É A QUARTA DO BRUNO, e a célula é escolhida: ela é a que PASSA da
  // capacidade (11h de 9h), que é a pergunta da tela, e a única com quatro
  // etapas — então ela é também a que mostra a linha *"e mais 1 etapa"* do
  // corte em três. Numa célula de folga a imagem provaria que o painel abre, e
  // não que ele responde.
  //
  // E O QUE ELA PROVA DE VERDADE É A CONCORDÂNCIA: os minutos do painel somam
  // exatamente o número da célula acima. Lido com o padrão (`projetando`), ele
  // listaria etapas que `carga_da_equipe()` não contou — duas respostas para a
  // mesma pergunta, a dois centímetros, que é o modo de falha desta casa.
  //
  // O SELETOR SAI DO RÓTULO ACESSÍVEL da célula, e não do texto visível: "11h"
  // é calculado e repete em outras células; o nome mais o dia da semana
  // identificam uma só. O dia da semana é do date-fns — ver `INTERPOLADOS` no
  // `check:prototipo`.
  { nome: "39e-pauta-da-equipe-dia", rota: "/painel/minhas-tasks?aba=equipe", largura: 1600, altura: 1250, role: "colaborador-social", clicar: 'button:has-text("Bruno Lima, quarta")' },
  { nome: "39c-pauta-da-equipe-375", rota: "/painel/minhas-tasks?aba=equipe", largura: 375, altura: 1400, role: "colaborador" },
  // A BUSCA POR TITULO (0147, item 1). Ela precisa de `digitar` porque a secao
  // abre com o campo VAZIO e uma linha de ajuda: uma imagem em repouso
  // fotografa o estado que menos interessa.
  //
  // O TERMO E "video" SEM ACENTO de proposito, e e ele que prova a metade
  // mecanica da entrega: os tres titulos do exemplo escrevem "Video" com
  // acento, e o que os acha e `sem_acento()` -- a razao de a busca ser uma
  // funcao do banco, porque o PostgREST nao sabe por uma funcao do lado
  // esquerdo de um filtro.
  //
  // E AS TRES LINHAS SAO TRES CASOS: uma etapa de UMA pessoa, uma de DUAS --
  // que prova que a linha agrupa em vez de repetir a etapa por vinculo -- e
  // uma SEM responsavel, que e a resposta mais cara de *quem fez*.
  { nome: "39f-pauta-da-equipe-busca", rota: "/painel/minhas-tasks?aba=equipe", largura: 1600, altura: 1100, role: "colaborador",
    digitar: { onde: 'input[aria-label="Achar uma etapa pelo título"]', texto: "video" } },

  { nome: "40-aprovacoes-internas", rota: "/painel/gestao-tasks?aba=aprovacoes-internas", largura: 1440, altura: 1000, role: "desenvolvedor" },
  { nome: "41-aprovacoes-internas-socio", rota: "/painel/gestao-tasks?aba=aprovacoes-internas", largura: 1440, altura: 1000, role: "socio" },
  { nome: "42-aprovacoes-ajustes", rota: "/painel/gestao-tasks?aba=aprovacoes-internas", largura: 1200, altura: 800, role: "socio", clicar: 'button:has-text("Solicitar ajustes")' },
  // O MODAL DE ENVIO AO CLIENTE (0128). Ele abre da fila porque e de la que o
  // caminho e mais curto: `prontasParaOCliente` e exatamente o estado em que o
  // aval interno ja passou e o que falta e o envio.
  //
  // O QUE A IMAGEM PRECISA PROVAR sao tres coisas, e nenhuma aparece sem o
  // clique: o Cliente como TEXTO e nao campo -- ele e a conta do material e
  // nao uma escolha --, o Responsavel PREENCHIDO com o nome de quem vai
  // receber, e o botao de enviar LIBERADO. Com o campo vazio a imagem provaria
  // o contrario do que a entrega fez.
  { nome: "42b-envio-ao-cliente", rota: "/painel/gestao-tasks?aba=aprovacoes-internas", largura: 1200, altura: 900, role: "socio", clicar: 'button:has-text("Enviar ao cliente")' },
  // E EM 375px, porque e um modal com tres campos e um textarea: e a largura
  // em que o rotulo do Responsavel e o nome dele disputam a mesma linha.
  { nome: "42c-envio-ao-cliente-375", rota: "/painel/gestao-tasks?aba=aprovacoes-internas", largura: 375, altura: 1100, role: "socio", clicar: 'button:has-text("Enviar ao cliente")' },
  { nome: "43-workflows", rota: "/painel/gestao-tasks?aba=workflows", largura: 1440, altura: 1000, role: "socio" },
  { nome: "45-workflow-editor", rota: "/painel/gestao-tasks?aba=workflows", largura: 1440, altura: 1300, role: "socio", clicar: 'button:has-text("Novo workflow")' },
  // O EDITOR COM A ARVORE (migration 0108): abre o workflow de dois niveis e
  // fotografa o recuo, a numeracao "2.1" e a frase que explica por que a mae
  // nao pede aval nem espera outra etapa. O editor VAZIO nao prova nada disso
  // -- ele abre com uma etapa de topo e nenhum filho.
  { nome: "45b-workflow-arvore", rota: "/painel/gestao-tasks?aba=workflows", largura: 1440, altura: 1500, role: "socio",
    clicar: 'button:has-text("Campanha com enxoval")' },
  // O EDITOR COM O CAMPO DE PECAS (migration 0140): abre o workflow que
  // multiplica e fotografa o "Entrega 50" nas duas etapas, a frase que diz o
  // que o numero faz, e as etapas de uma peca SEM o campo -- que e a metade
  // que prova que ele nao aparece onde nao decide nada. O `45b` nao serve: a
  // "Campanha com enxoval" nao tem etapa que multiplica, e a `45` abre o
  // editor vazio, onde o campo sai com o default 1.
  { nome: "45c-workflow-pecas", rota: "/painel/gestao-tasks?aba=workflows", largura: 1440, altura: 1400, role: "socio",
    clicar: 'button:has-text("Catálogo de produtos")' },
  // E O DIALOGO QUE PERGUNTA O NUMERO AO APLICAR, que e a metade do pedido que
  // o editor nao mostra: *"em um mes podem ter 50 produtos e no outro 80"*.
  //
  // A DEMANDA E A SEM ETAPA, de proposito: com etapas o seletor chama
  // `window.confirm` antes, e o Playwright dispensa dialogo nativo por padrao
  // -- a imagem sairia com o seletor fechado e nada mais, com a cara de que o
  // clique nao fez nada. "Catalogo de verao" e da Mundo Verde, que e a conta
  // que alcanca este workflow.
  { nome: "45d-workflow-pecas-ao-aplicar", rota: "/painel/gestao-tasks/7a000000-0000-0000-0000-000000000001", largura: 1600, altura: 1000, role: "socio",
    clicar: ['[aria-label="Workflow"]', '[role="option"]:has-text("Catálogo de produtos")'] },
  // O EDITOR COM OS DIAS DE DISPARO (migration 0152): abre o workflow de
  // e-mail marketing e fotografa os sete chips com quatro marcados, a frase
  // derivada que diz quantas SEMANAS as pecas cobrem, e as duas outras etapas
  // SEM o controle -- que e a metade que prova que ele nao aparece onde nao
  // decide nada (etapa de uma peca so, e etapa com sub-etapa).
  //
  // A `45c` nao serve: o "Catalogo de produtos" multiplica e NAO tem dia
  // marcado, entao a imagem dele sai com os chips todos apagados -- provaria
  // que o controle existe e nao que ele guarda a escolha.
  { nome: "45e-workflow-dias", rota: "/painel/gestao-tasks?aba=workflows", largura: 1440, altura: 1400, role: "socio",
    clicar: 'button:has-text("E-mail marketing")' },
  // E O DIALOGO COM OS DIAS, que e a outra metade: a linha de baixo de cada
  // etapa que dispara por dia da semana diz quais sao e quantas semanas o
  // numero digitado cobre. A `45d` nao serve, pela razao inversa da `45c`: o
  // catalogo nao tem dia nenhum, entao aquela linha nao e desenhada lá.
  { nome: "45f-workflow-dias-ao-aplicar", rota: "/painel/gestao-tasks/7a000000-0000-0000-0000-000000000001", largura: 1600, altura: 1000, role: "socio",
    clicar: ['[aria-label="Workflow"]', '[role="option"]:has-text("E-mail marketing")'] },
  // O MES ABERTO PRECISA DO RECORTE NA URL, desde que a aba Posts saiu: sem
  // `mes` e `cliente` a secao Social desenha o INDICE, que e outra tela. O mes
  // e o corrente porque os posts de exemplo sao datados a partir do dia 1 de
  // hoje -- um mes fixo poria o calendario num mes sem peca nenhuma.
  { nome: "50-social-lista", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p1`, largura: 1440, altura: 1100, role: "socio" },
  // O `?post=` SOZINHO, sem `?mes=`: e o endereco que o sino, a busca global e
  // a fila de aprovacoes internas montam, e o que o usuario clicou. Se o
  // redirecionamento de `page.tsx` quebrar, esta imagem sai sendo o INDICE --
  // os cartoes das contas -- em vez do mes com o editor aberto, que e
  // exatamente o relato. Ela nao tem `clicar`, entao nao tem seletor para
  // envelhecer.
  { nome: "50b-social-post-direto", rota: `/painel/social-media?post=p1`, largura: 1440, altura: 1100, role: "socio" },
  // O EDITOR DE UM POST DE VIDEO (0120): o quadro que toca o arquivo, o
  // enviador com a dica dos 500 MB, e o campo de link embaixo como a OUTRA
  // forma. O `p3` e o que carrega o arquivo; o `p7` continua com o link do
  // YouTube, e com os dois iguais a imagem provaria que o quadro aparece e nao
  // que a tela distingue as duas formas.
  { nome: "50c-social-post-video", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p3`, largura: 1440, altura: 1600, role: "socio" },
  { nome: "50d-social-post-video-link", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p7`, largura: 1440, altura: 1500, role: "socio" },
  { nome: "50e-social-post-video-375", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p3`, largura: 375, altura: 2400, role: "socio" },
  // O HISTORICO DE APROVACOES COM A RODADA PENDENTE (item 17 mais a 0129), e
  // ele e `p6` porque e a unica peca do exemplo que esta COM O CLIENTE:
  // `em_aprovacao`, com `enviadoEm` preenchido. E a rodada pendente que
  // desenha as duas pecas novas -- a linha de quem esta esperando, e os dois
  // botoes ao lado dela (trocar quem aprova, reenviar o aviso).
  //
  // E ela e uma tela PROPRIA e nao uma altura a mais numa que existe: as
  // outras oito imagens do editor abrem `p1`, que esta em producao, e um post
  // em producao nao tem rodada pendente. Fotografar os botoes exigia a peca
  // cujo estado os permite -- a licao do evento de cada par da legenda.
  { nome: "50f-social-post-aprovacoes", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p6`, largura: 1440, altura: 1600, role: "socio" },
  { nome: "51-social-calendario", rota: `/painel/social-media?${MES_DO_SOCIAL}&visao=calendario&post=p1`, largura: 1600, altura: 1100, role: "socio" },
  // O COLABORADOR: o botao de enviar sai desligado com a razao escrita, e a
  // lista abre no grupo dele. E o que prova que a mesma tela serve aos tres.
  { nome: "52-social-colaborador", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p1`, largura: 1440, altura: 1100, role: "colaborador-social" },
  { nome: "53-social-375", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p1`, largura: 375, altura: 1900, role: "socio" },
  // A CORRENTE (0045) E A FAIXA SEM DATA (0044).
  // O calendario e onde as duas convivem: a grade do mes em cima e os posts que
  // ninguem datou embaixo. Em 375px e onde se ve se a lista da faixa rola em
  // vez de estourar a largura -- foi assim que o calendario do Full Days saiu
  // errado na primeira imagem.
  { nome: "54-social-sem-data", rota: `/painel/social-media?${MES_DO_SOCIAL}&visao=calendario&post=p1`, largura: 1440, altura: 1500, role: "socio" },
  { nome: "55-social-sem-data-375", rota: `/painel/social-media?${MES_DO_SOCIAL}&visao=calendario`, largura: 375, altura: 1600, role: "socio" },
  // ABRIR O MES: UMA TELA, e nao mais um dialogo aberto por clique.
  //
  // Decisao do usuario: a visualizacao de abertura ficou como a do rascunho de
  // demanda -- pagina inteira, titulo grande, secoes numeradas. As duas imagens
  // apontam a ROTA direto e nao tem `clicar`: o botao do indice virou link, e
  // clicar nele navegaria -- fotografar o destino e o que importa, e a
  // navegacao do indice e provada pela imagem 57b, onde o botao aparece.
  { nome: "56-abrir-o-mes", rota: "/painel/social-media/abrir", largura: 1440, altura: 1900, role: "socio" },
  { nome: "57-abrir-o-mes-375", rota: "/painel/social-media/abrir", largura: 375, altura: 3000, role: "socio" },
  // E A CARGA DA PESSOA, que e a peca nova da tela e nao sai em repouso: o
  // seletor de quem faz nasce em "Decidir depois", e sem pessoa escolhida nao
  // ha calendario de ninguem para abrir. Os tres cliques sao a sequencia da
  // decisao -- escolher a pessoa da Pauta e pedir os dias dela.
  //
  // O SELETOR FECHA ANTES DA FOTO, de proposito: o `Select` do Radix marca o
  // resto da pagina como `aria-hidden` enquanto esta aberto, e o axe reprova
  // isso em `aria-hidden-focus`. Escolhendo o item, ele fecha -- e o que a
  // imagem precisa provar e a faixa, nao a lista de nomes.
  { nome: "56b-abrir-o-mes-carga", rota: "/painel/social-media/abrir", largura: 1440, altura: 2300, role: "socio",
    clicar: ["#resp-Pauta", '[role="option"]:has-text("Marina Costa")', 'button:has-text("Ver os dias de Marina")'] },
  // A SELECAO DE PERIODO (item 18), e ela precisa de DOIS cliques num dia:
  // em repouso a faixa mostra uma ponta so, e a imagem provaria que o
  // intervalo some, nao que ele aparece. Os dois dias estao a uma semana um
  // do outro de proposito -- um par vizinho nao mostra o meio da faixa, que
  // e justamente o que "destacar todo o intervalo" quer dizer.
  //
  // O seletor casa pelo PREFIXO do rotulo acessivel porque o resto dele muda
  // com a selecao: depois do primeiro clique todo dia passa a dizer "fecha o
  // periodo aqui" em vez de "abre".
  { nome: "56c-abrir-o-mes-periodo", rota: "/painel/social-media/abrir", largura: 1440, altura: 2300, role: "socio",
    clicar: ["#resp-Pauta", '[role="option"]:has-text("Marina Costa")', 'button:has-text("Ver os dias de Marina")',
             `button[aria-label^="${DIAS_DA_FAIXA.doMes(2)}"]`, `button[aria-label^="${DIAS_DA_FAIXA.doMes(8)}"]`] },
  // O PERIODO ATRAVESSANDO O MES, que o pedido nomeia em voz alta. Ele abre
  // em 28 de setembro, vira o mes, e fecha em 3 de outubro -- e o que a
  // imagem prova nao e a faixa, que sai pela metade porque a outra ponta
  // ficou no mes anterior: e o RESUMO, que so conta seis dias se a busca
  // tiver ido buscar os de outubro. Sem a janela unindo mes e selecao ele
  // sairia contando tres, um numero baixo e plausivel.
  { nome: "56d-abrir-o-mes-periodo-dois-meses", rota: "/painel/social-media/abrir", largura: 1440, altura: 2300, role: "socio",
    clicar: ["#resp-Pauta", '[role="option"]:has-text("Marina Costa")', 'button:has-text("Ver os dias de Marina")',
             `button[aria-label^="${DIAS_DA_FAIXA.doMes(28)}"]`, 'button[aria-label="Mês seguinte"]',
             `button[aria-label^="${DIAS_DA_FAIXA.doSeguinte(3)}"]`] },
  // A ABA FLUXOS (0087). A lista mostra os tres estados que importam: a
  // corrente da casa, uma com tres portoes do cliente -- o caso que o usuario
  // descreveu -- e uma desativada, que e o unico em que o selo e o botao
  // "Reativar" aparecem.
  // O INDICE DO SOCIAL -- a porta do modulo desde que a aba Posts saiu --, nas
  // duas pontas do filtro: "Em producao", que e onde ele abre, e "Arquivados",
  // que e o unico recorte em que a regra dos 90 dias aparece na tela. Sem a
  // segunda, o filtro teria quatro botoes e tres deles sem imagem nenhuma.
  { nome: "57b-social-indice", rota: "/painel/social-media", largura: 1440, altura: 1100, role: "socio" },
  { nome: "57c-social-indice-arquivados", rota: "/painel/social-media?aba=social&situacao=arquivados", largura: 1440, altura: 800, role: "socio" },
  { nome: "57d-social-indice-375", rota: "/painel/social-media", largura: 375, altura: 1400, role: "socio" },
  // O SELO "Relatorio pendente", e a tela existe para o par.
  //
  // O recorte "Em producao" nao serve: o relatorio e preenchido no FIM do mes,
  // entao ali o selo nunca aparece de proposito. Em "Concluidos" ficam os dois
  // lado a lado -- o Outubro da Mundo Verde, que tem relatorio publicado e por
  // isso nao desenha nada, e o Setembro da Optica Visao, que fechou sem ele.
  // Com um so, a imagem provaria que o selo aparece e nao que ele ESCOLHE.
  { nome: "57l-social-indice-concluidos", rota: "/painel/social-media?aba=social&situacao=concluidos", largura: 1440, altura: 900, role: "socio" },
  // E PARA O COLABORADOR, que e quem ganhou a barra: ate aqui ele alcancava uma
  // secao so e via o `PageHeader` no lugar dela. A imagem prova que ele tem
  // Posts e Meses, e NAO tem Fluxos.
  { nome: "57e-social-indice-colaborador", rota: "/painel/social-media", largura: 1440, altura: 900, role: "colaborador-social" },
  // ENCERRAR O MES, no fim da tela do mes aberto.
  //
  // SEM `post=`, de proposito: com uma peca aberta o editor ocupa a coluna da
  // direita com a corrente e o envio do mes, e a secao nao e desenhada --
  // "Apagar o mes inteiro" embaixo daquela coluna leria como se fosse sobre a
  // peca que esta aberta.
  //
  // E A COLABORADORA PROVA A OUTRA METADE: as tres acoes do mes sao
  // `is_gestor()` desde a 0086, e a secao nao aparece para ela. So a imagem do
  // socio passaria numa tela que mostra os botoes para todo mundo.
  //
  // *O QUE ESTAS IMAGENS NAO PEGAM, e fica dito:* o DIALOGO, com a contagem.
  // Ele chama `oQueVaiComOMes` na abertura, que e Server Action -- e o
  // protótipo troca `lib/dados/`, nunca `_actions`. Sem Supabase ela recusa, e
  // o diálogo sairia com a linha de erro: uma imagem provando o caminho de
  // falha no lugar do que se queria conferir. Trocar acao exigiria um
  // mecanismo que este gerador nao tem, e e decisao explicita quando valer.
  { nome: "57f-social-encerrar-o-mes", rota: `/painel/social-media?${MES_DO_SOCIAL}`, largura: 1440, altura: 1500, role: "socio" },
  { nome: "57g-social-encerrar-375", rota: `/painel/social-media?${MES_DO_SOCIAL}`, largura: 375, altura: 2000, role: "socio" },
  { nome: "57h-social-encerrar-colaborador", rota: `/painel/social-media?${MES_DO_SOCIAL}`, largura: 1440, altura: 1300, role: "colaborador-social" },
  // O RELATORIO DO MES (0150), que e a terceira secao -- item 18 do pedido:
  // *"podemos passar essa parte de social, para uma aba a parte de
  // relatorios, para permitir que os dados sejam editados pela social"*.
  //
  // A ROTA LEVA `mes` E `cliente`, que e o que a barra de contexto NAO limpa
  // ao sair para ca: sem os dois a tela abre nos seletores e o formulario nao
  // sai em imagem nenhuma -- seria a foto de uma tela pedindo duas escolhas.
  //
  // E SAO AS DUAS REDES QUE O STUB DEVOLVE, nao as cinco que os posts do
  // exemplo usam: cinco blocos de dez campos seriam cinquenta campos na foto,
  // e a imagem provaria que a tela rola e nao que ela comeca pelas redes que o
  // mes tem. O chip de acrescentar a terceira fica visivel ao lado.
  { nome: "57i-social-relatorio", rota: `/painel/social-media?aba=relatorios&${MES_DO_SOCIAL}`, largura: 1440, altura: 2200, role: "socio" },
  { nome: "57j-social-relatorio-375", rota: `/painel/social-media?aba=relatorios&${MES_DO_SOCIAL}`, largura: 375, altura: 3400, role: "socio" },
  // E A COLABORADORA DO SOCIAL TEM A SECAO, que e a outra metade do item 18:
  // *"editados pela social"* nomeia quem preenche, e a social media e
  // `colaborador`. A `57e` prova que ela NAO tem Fluxos; esta prova que ela
  // TEM Relatorios -- so a primeira passaria num filtro que escondesse as
  // duas, e so esta passaria num que mostrasse as duas.
  { nome: "57k-social-relatorio-colaborador", rota: `/painel/social-media?aba=relatorios&${MES_DO_SOCIAL}`, largura: 1440, altura: 2200, role: "colaborador-social" },
  { nome: "58-fluxos-de-social", rota: "/painel/social-media?aba=fluxos", largura: 1440, altura: 1000, role: "socio" },
  // O EDITOR, aberto. Ele abre com o molde da casa, e e a unica imagem em que
  // se ve o seletor de papel, o interruptor do portao e as duas pontas
  // sugeridas de cada elo.
  { nome: "59-fluxo-editor", rota: "/painel/social-media?aba=fluxos", largura: 1440, altura: 2200, role: "socio", clicar: 'button:has-text("Novo fluxo")' },
  { nome: "60-fluxo-editor-375", rota: "/painel/social-media?aba=fluxos", largura: 375, altura: 2600, role: "socio", clicar: 'button:has-text("Novo fluxo")' },
  // O COLABORADOR NAO VE A ABA, e esta imagem e a outra metade da decisao: com
  // uma secao so, nao ha barra -- o modulo continua sendo uma tela com o nome
  // no cabecalho, como os Comodatos fazem.
  { nome: "61-fluxos-colaborador", rota: "/painel/social-media?aba=fluxos", largura: 1440, altura: 900, role: "colaborador-social" },
  // O CARROSSEL NAVEGÁVEL (0048): a imagem precisa mostrar o slide 2, e não o
  // primeiro — é o clique na seta que prova que ele anda, e uma imagem do
  // estado inicial pareceria igual à tira antiga.
  // SEM CLIQUE, e e o desenho: a faixa mostra a composicao inteira de uma vez
  // (decisao do usuario), entao nao ha "proximo slide" para clicar -- e nao
  // ha porque a peça toda ja esta na tela. O seletor era o do desenho
  // anterior, uma imagem por vez com setas.
  // AS TRES CRESCERAM 500px, e nao e enquadramento: a conversa do cliente
  // passou a ser desenhada NO EDITOR (0126), logo depois da arte -- e ela era
  // a decima nona ponte construida e nunca atravessada, porque `comments`
  // existe desde a 0032 e nenhuma tela do painel lia a tabela. Com a altura
  // antiga a peca nova cairia fora do corte, e a imagem conferida seria a de
  // antes.
  { nome: "59-carrossel", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p1`, largura: 1440, altura: 1800, role: "socio" },
  { nome: "60-carrossel-375", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p1`, largura: 375, altura: 2500, role: "socio" },
  { nome: "58-corrente-escuro", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p1`, largura: 1440, altura: 1800, role: "socio", tema: "escuro" },
  // A CONVERSA DO CARD 3, DO LADO DE QUEM PRODUZ (0126).
  //
  // SAO DOIS CLIQUES, e os dois sao a peca: o primeiro escolhe o terceiro
  // quadro na faixa -- e e ele que prova que o anel passou a escolher a
  // CONVERSA e nao so o alvo do botao de remover --, e o segundo troca o
  // escopo da thread. Sem o segundo, a imagem sairia com a conversa da PECA
  // aberta e o seletor dizendo "Card 3 (2)" sem mostrar os dois.
  //
  // E o marcador no terceiro slide sai nas tres de cima, em repouso: ele e o
  // que faz a conversa ser descobrivel, e um estado que so aparece depois de
  // dois cliques nao prova isso.
  { nome: "62-carrossel-card", rota: `/painel/social-media?${MES_DO_SOCIAL}&post=p1`, largura: 1440, altura: 1800, role: "socio",
    clicar: ['button[aria-label="Escolher a arte 3"]', 'button:has-text("Card 3")'] },

  { nome: "44-recorrencias", rota: "/painel/gestao-tasks?aba=recorrencias", largura: 1440, altura: 1000, role: "socio" },
  { nome: "44b-recorrencia-editor", rota: "/painel/gestao-tasks?aba=recorrencias&regra=nova", largura: 1440, altura: 1400, role: "socio" },
  // A REGRA JA EXISTENTE, que e onde as contas aparecem MARCADAS (0113). Em
  // `regra=nova` nada esta escolhido, e a imagem prova so que a fileira de
  // chips existe -- nao que ela marca, nem que ela nomeia a conta sem pasta.
  { nome: "44d-recorrencia-duas-contas", rota: "/painel/gestao-tasks?aba=recorrencias&regra=f0000000-0000-0000-0000-000000000001", largura: 1440, altura: 1400, role: "socio" },
  // A REGRA QUE NAO CONTA NO RESUMO (0123). As outras tres do exemplo contam,
  // que e o default -- sem esta imagem o estado DESMARCADO nao sai em lugar
  // nenhum, e a tela conferida seria a que nao tem a peca nova. Ela e tambem
  // a unica que mostra a segunda linha de ajuda, que so aparece na EDICAO.
  { nome: "44e-recorrencia-fora-do-resumo", rota: "/painel/gestao-tasks?aba=recorrencias&regra=f0000000-0000-0000-0000-000000000004", largura: 1440, altura: 1400, role: "socio" },
  // 375px: a previa vai para BAIXO do formulario no celular, e a grade de
  // chips das variaveis e o que primeiro estoura a largura.
  { nome: "44c-recorrencia-375", rota: "/painel/gestao-tasks?aba=recorrencias&regra=nova", largura: 375, altura: 1600, role: "socio" },
  { nome: "48-enviar-aprovacao", rota: "/painel/minhas-tasks", largura: 1400, altura: 900, role: "colaborador-social", clicar: 'button:has-text("Pedir aval interno")' },
  { nome: "49-aprovacao-propria", rota: "/painel/gestao-tasks?aba=aprovacoes-internas", largura: 1440, altura: 900, role: "desenvolvedor" },
  { nome: "46-subtarefa-painel", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1300, role: "socio", clicar: 'button:has-text("Criar KV")' },
  // O MODAL COM ALTERACAO POR SALVAR, e ele PRECISA de um clique a mais.
  //
  // A barra de Salvar existe nos dois estados -- desligada quando nao ha o
  // que gravar, grudada no pe quando ha --, e a `46` abre o modal LIMPO: ela
  // fotografa o botao desligado, que e a metade que ensina que o momento de
  // confirmar existe. O que ela nao mostra e a outra metade: o chao grudado,
  // o "1 alteracao por salvar" em ambar e o Descartar ao lado.
  //
  // E so a segunda metade e a entrega. Sem esta tela, o pedido do usuario --
  // *"quando a pessoa edite algo, ela tenha o botao de salvar para
  // oficializar as alteracoes"* -- nao sai em imagem nenhuma.
  //
  // O CAMPO MEXIDO E A PRIORIDADE porque ela e o unico dos cinco que muda com
  // dois cliques e sem digitar: data pede um calendario, estimativa pede
  // teclado, e responsavel abriria uma segunda lista por cima.
  { nome: "46b-subtarefa-salvar", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1300, role: "socio",
    clicar: ['button:has-text("Criar KV")', '[role="dialog"] [aria-label="Prioridade"]', '[role="option"]:has-text("Urgente")'] },
  // A SUB-ETAPA COM BRIEFING, e ela precisa ser uma SUB-etapa.
  //
  // Decisao do usuario: *"quando abro uma subetapa, na subtarefa, preciso
  // poder escrever um briefing, escrever texto, como na etapa normal"*. A `46`
  // abre "Criar KV", que e uma etapa de topo -- o editor aparece nela tambem,
  // e a foto nao responderia o que ele pediu. Esta abre "Feed 1:1", que e
  // filha de "Adaptar formatos", e e a unica das tres irmas com briefing
  // escrito: a imagem prova que ele guarda o texto, e as outras duas provam
  // que o campo vazio continua sendo o estado normal.
  { nome: "46c-subetapa-briefing", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1300, role: "socio", clicar: 'button:has-text("Feed 1:1")' },

  // A OBSERVACAO DA ENTREGA ABERTA PARA EDICAO (0134). A `46` ja mostra as
  // tres entregas em repouso -- duas com nota, uma com o "Dizer o que e este
  // arquivo" --, e o que ela nao prova e que o editor abre COM o texto
  // gravado dentro: um bug ali abriria o campo vazio, e quem clicasse em
  // "editar" para corrigir uma palavra apagaria a frase inteira sem ver.
  //
  // O seletor e escopado pelo nome do arquivo porque "editar" aparece em
  // toda entrega que tem nota -- duas, neste exemplo --, e um seletor
  // ambiguo sai sem o clique: a imagem viria em repouso, com o nome de uma
  // tela que ela nao e.
  { nome: "46d-entrega-observacao", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1300, role: "socio",
    clicar: ['button:has-text("Criar KV")', 'li:has-text("Criar KV final.pdf") button:has-text("editar")'] },
  // A FAIXA APARECENDO ANTES DO SALVAR, e ela PRECISA de uma etapa sem dono.
  //
  // Relato do usuario: *"preciso que o calendario que mostra o quao cheia a
  // pessoa esta de job apareca antes de fechar o job, esta aparecendo depois
  // so"*. A condicao da faixa era `subtarefa.responsavel`, ou seja a linha do
  // BANCO -- com o rascunho do Salvar, escolher alguem deixou de gravar, e a
  // faixa so chegava DEPOIS de oficializar.
  //
  // A `46` abre "Criar KV", que JA TEM o Bruno gravado: ali a faixa aparece
  // com o conserto e sem ele, e a imagem nao separa as duas versoes. Esta abre
  // "Capa do destaque", que e a unica etapa do exemplo sem responsavel, e
  // escolhe a pessoa no seletor: a faixa nasce do rascunho, e a barra do pe
  // conta "1 alteracao por salvar" ao lado dela.
  //
  // E O CLIQUE NA LISTA FECHA A LISTA, que e o que deixa esta tela barata: a
  // ultima acao e escolher a opcao, entao o `Select` do Radix fecha e a imagem
  // nao paga os tres nos de `aria-hidden-focus` que um seletor ABERTO custa --
  // a razao escrita na `22c`.
  { nome: "46e-faixa-antes-do-salvar", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 1300, role: "socio",
    clicar: ['button:has-text("Capa do destaque")', '[role="dialog"] [aria-label="Responsável: Sem responsável"]', '[role="option"]:has-text("Bruno Lima")'] },
  { nome: "47-task-historico", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 1600, altura: 900, role: "socio", clicar: '[role="tab"]:has-text("Histórico")' },
  // O MESMO HISTORICO EM 375px, e ele entrou com a forma nova: a linha e
  // avatar + nome + frase + duas pilulas + hora, e a hora e `ms-auto`. Num
  // celular isso quebra em duas linhas, e a imagem e a unica coisa que diz se
  // a hora continua encostada na direita ou se ela desce sozinha.
  { nome: "47b-task-historico-375", rota: "/painel/gestao-tasks/11111111-1111-1111-1111-111111111111", largura: 375, altura: 1400, role: "socio", clicar: '[role="tab"]:has-text("Histórico")' },

  // --- Sprint 3C: identidade, tela inicial e portais de clientes ---------
  { nome: "50-inicio-socio", rota: "/painel", largura: 1600, altura: 1100, role: "socio" },
  { nome: "51-inicio-colaborador", rota: "/painel", largura: 1600, altura: 900, role: "colaborador" },
  { nome: "52-inicio-escuro", rota: "/painel", largura: 1600, altura: 1100, role: "socio", tema: "escuro" },
  { nome: "53-inicio-celular", rota: "/painel", largura: 390, altura: 1100, role: "socio" },
  { nome: "54-sino", rota: "/painel", largura: 1600, altura: 900, role: "socio", clicar: 'button[aria-label^="Notificações"]' },
  { nome: "57-notas-fiscais", rota: "/painel/notas-fiscais", largura: 1440, altura: 700, role: "colaborador" },
  { nome: "59-portal-do-cliente-pela-equipe", rota: "/portal/mundo-verde", largura: 1400, altura: 1200, role: "socio-no-portal" },
  { nome: "59b-portal-escolha-pela-equipe", rota: "/portal", largura: 1400, altura: 700, role: "socio-no-portal" },
  { nome: "59c-portal-itens-pela-equipe", rota: "/portal/mundo-verde/itens", largura: 1400, altura: 1100, role: "socio-no-portal" },
  { nome: "59d-portal-configuracoes-pela-equipe", rota: "/portal/mundo-verde/configuracoes", largura: 1400, altura: 900, role: "socio-no-portal" },
  // O COLABORADOR no portal de um cliente: a prova de que a guarda caiu com a
  // entrada do menu. A faixa de aviso e os botoes de decisao desligados tem de
  // sair iguais aos do socio -- `comoEquipe` nao pergunta o perfil, e a tela
  // continua sendo leitura para toda a equipe.
  { nome: "59e-portal-pelo-colaborador", rota: "/portal/mundo-verde", largura: 1400, altura: 1200, role: "colaborador-no-portal" },
  // O ACERVO DE MARCA PELA GESTAO (0139): o "Criar pasta", o "Subir", o
  // "Link", o renomear, a subpasta e o apagar em cada pasta. E a MESMA arvore
  // da imagem do cliente, com `podeEditar` -- duas telas da mesma arvore
  // divergiriam, e a que divergiria e a do portal.
  { nome: "59f-portal-marca-pela-gestao", rota: "/portal/mundo-verde/biblioteca?secao=marca", largura: 1400, altura: 1500, role: "socio-no-portal" },
  // E PELO COLABORADOR, que e a outra metade da mesma medicao: a arvore sai
  // igual e NENHUM dos seis controles aparece. So a presenca passaria num
  // `podeEditar` que respondesse sim para todo mundo; so a ausencia passaria
  // numa tela que parou de desenhar a gestao.
  { nome: "59g-portal-marca-pelo-colaborador", rota: "/portal/mundo-verde/biblioteca?secao=marca", largura: 1400, altura: 1200, role: "colaborador-no-portal" },

  // --- Sprint 6: Full Days -----------------------------------------------
  { nome: "60-full-days-solicitar", rota: "/painel/full-days", largura: 1600, altura: 1200, role: "socio" },
  { nome: "61-full-days-matriz", rota: "/painel/full-days?aba=matriz", largura: 1700, altura: 900, role: "socio" },
  { nome: "62-full-days-relatorio", rota: "/painel/full-days?aba=relatorio", largura: 1600, altura: 1300, role: "socio" },
  { nome: "63-full-days-aprovacoes", rota: "/painel/full-days?aba=aprovacoes", largura: 1500, altura: 900, role: "socio" },
  { nome: "64-full-days-remarcar", rota: "/painel/full-days?aba=aprovacoes", largura: 1200, altura: 800, role: "socio", clicar: 'button:has-text("Preciso remarcar")' },
  // CANCELAR O QUE JA FOI COMBINADO (0106). Sao tres imagens porque sao tres
  // coisas diferentes, e nenhuma aparece na fila padrao:
  //
  //   a. a fila "De acordo" com o botao em UM dos dois combinados -- o que
  //      comeca daqui a dezoito dias tem botao, o que comecou dia 8 nao tem.
  //      E a trava da data medida na imagem, com os dois lado a lado;
  //   b. o dialogo, com o motivo OBRIGATORIO e o botao desligado dizendo o
  //      que falta -- "Escreva o motivo" em vez de aceitar e levar a recusa
  //      do banco;
  //   c. a fila "Canceladas", que e a quarta e nao existia: `cancelada` esta
  //      no enum desde a 0011 e tela nenhuma a listava. E ali que o motivo
  //      escrito pela socia pode ser lido depois.
  { nome: "64b-full-days-combinados", rota: "/painel/full-days?aba=aprovacoes&fila=aprovada", largura: 1500, altura: 900, role: "socio" },
  { nome: "64c-full-days-cancelar", rota: "/painel/full-days?aba=aprovacoes&fila=aprovada", largura: 1200, altura: 800, role: "socio", clicar: 'button:has-text("Cancelar o período")' },
  { nome: "64d-full-days-canceladas", rota: "/painel/full-days?aba=aprovacoes&fila=cancelada", largura: 1500, altura: 800, role: "socio" },
  { nome: "65-full-days-colaborador", rota: "/painel/full-days", largura: 1600, altura: 1200, role: "colaborador" },
  // A FICHA SEM DATA DE ENTRADA, e ela SUBSTITUI a do primeiro ciclo (0145).
  //
  // A que estava aqui fotografava quem ainda nao tinha conquistado dia nenhum
  // -- o estado de todo mundo por doze meses ate a 0145, quando os 15 dias
  // passaram a valer desde a entrada. Sem aquele estado, a imagem sairia
  // IDENTICA a 65: um valor de `ciclos` que nenhuma tela le mais.
  //
  // O que esta foto confere e o estado que a 0145 criou: sem `data_admissao` a
  // faixa nao tem a data para dizer, perde a linha de "os 15 voltam em", e
  // ganha o aviso para a gestao -- com a barra de uso, o saldo cheio e o envio
  // de pe, que e a diferenca inteira em relacao ao primeiro ciclo de antes.
  { nome: "65d-full-days-sem-data-de-entrada", rota: "/painel/full-days", largura: 1600, altura: 1200,
    role: "colaborador", env: { PROTOTIPO_SEM_DATA_DE_ENTRADA: "1" } },
  // O SALDO QUE NAO VEIO, e ela existe porque o estado nasceu de um relato: a
  // faixa dizia "voce tem 15 de 15 dias disponiveis" para quem tinha day off
  // aprovado, porque a leitura falhava calada e o fallback preenchia um ciclo
  // cheio. O que a imagem confere e que a tela DIZ que nao sabe -- a barra de
  // uso some, o "Saldo depois" sai do resumo, e o envio continua de pe.
  { nome: "65e-full-days-saldo-sem-resposta", rota: "/painel/full-days", largura: 1600, altura: 1200,
    role: "colaborador", env: { PROTOTIPO_SALDO_SEM_RESPOSTA: "1" } },
  // A PROVA DO AJUSTE 03, e não uma tela bonita: escolher um dia, alcançar o
  // mês seguinte e escolher outro, com a seleção de pé nos dois.
  //
  // AS DATAS SÃO CALCULADAS, e o motivo é uma colisão que já aconteceu DUAS
  // vezes: o stub de bloqueios é todo RELATIVO (`emDias`) e o clique era
  // LITERAL — a cada dia que passa os blocos andam e o dia clicado não. Na
  // primeira vez o bloco de dias úteis do Bruno cobriu o 28, e as datas
  // foram de 28/10 para 30/10; duas semanas depois o mesmo bloco alcançou o
  // 03/11, as duas imagens voltaram a sair com a frase de recusa na cara, e
  // quem as conferisse veria uma tela que o nome não promete.
  //
  // **Mover o dia de novo seria comprar a mesma colisão pela terceira vez.**
  // O conserto é um CORREDOR combinado com o stub: nenhum bloco dele passa
  // de `emDias(24)`, e a virada entre o mês seguinte e o subsequente está
  // sempre a 31 dias ou mais de hoje. Os dois lados andam juntos agora.
  //
  // **E a virada é a do mês SEGUINTE e não a do corrente**, porque o
  // calendário monta três meses na abertura (`0..2` em
  // `calendario-rolavel.tsx`) e cresce só quando a pessoa chega na ponta: um
  // dia fora dessa janela não existe no DOM, e o clique falha sem recusa
  // nenhuma. Uma primeira tentativa usou 2027 e as duas telas saíram sem o
  // clique — a imagem existia e não era a tela.
  //
  // O que a imagem prova não muda: clicar num dia, alcançar o mês seguinte e
  // clicar nele é o gesto exato que perdia a seleção quando o mês vivia na
  // URL e entrava no `key` do Suspense. Se a seleção não sobreviver, a imagem
  // sai com um dia só pintado — dá para ver.
  { nome: "65b-full-days-selecao-atravessa-mes", rota: "/painel/full-days", largura: 1600, altura: 1100, role: "colaborador",
    clicar: [`[data-dia="${FIM_DO_MES_SEGUINTE}"]`, `[data-dia="${INICIO_DO_MES_SUBSEQUENTE}"]`] },
  { nome: "65c-full-days-375", rota: "/painel/full-days", largura: 375, altura: 1500, role: "colaborador",
    clicar: [`[data-dia="${FIM_DO_MES_SEGUINTE}"]`, `[data-dia="${INICIO_DO_MES_SUBSEQUENTE}"]`] },
  { nome: "66-full-days-matriz-escuro", rota: "/painel/full-days?aba=matriz", largura: 1700, altura: 900, role: "socio", tema: "escuro" },
  // A aba de registrar periodo, e a PROVA de que ela e da gestao: a mesma
  // rota como colaborador tem que devolver 403. Uma imagem so mostraria a
  // tela existindo; sao as duas juntas que mostram quem a alcanca.
  { nome: "67a-full-days-registrar-periodo", rota: "/painel/full-days?aba=lancamentos", largura: 1600, altura: 1300, role: "socio" },
  { nome: "67b-full-days-registrar-403", rota: "/painel/full-days?aba=lancamentos", largura: 1200, altura: 700, role: "colaborador" },
  // A ABA FERIADOS (0151), e ela e a unica tela do produto onde as tres metades
  // do pedido aparecem juntas: a lista do que o produto CALCULOU sozinho, a
  // marca de origem do que alguem escreveu a mao, e as emendas sugeridas.
  //
  // O FERIADO DE ORIGEM `agencia` DO EXEMPLO CAI NUMA TERCA, calculado por
  // `naProximaTerca()` no stub: `emendasSugeridas()` propoe a ponte so para a
  // terca e para a quinta, e com uma data de delta fixo a secao "Emendas
  // possiveis" sairia em imagem um dia em sete -- a armadilha dos meses da nota
  // fiscal com outra cara. A mesma linha prova as duas coisas: a marca de
  // origem e a emenda que ela gera.
  //
  // E SAO AS DUAS JUNTAS, como a 67a e a 67b: a aba e `is_gestor()`, e uma
  // imagem so mostraria a tela existindo. O nome da segunda carrega o `403`,
  // que e como o gerador sabe que a recusa e o resultado esperado.
  { nome: "67c-full-days-feriados", rota: "/painel/full-days?aba=feriados", largura: 1600, altura: 1400, role: "socio" },
  { nome: "67d-full-days-feriados-403", rota: "/painel/full-days?aba=feriados", largura: 1200, altura: 700, role: "colaborador" },


  // --- Sprint 8 + 0095: Financeiro, DUAS ABAS ----------------------------
  // Eram cinco telas (visao geral, lancamentos, contratos, relatorios); a
  // receita saiu do produto e sobraram duas abas: as notas recebidas da equipe
  // e os gastos.
  { nome: "72-financeiro-notas", rota: "/painel/financeiro", largura: 1700, altura: 1100, role: "socio" },
  { nome: "73-financeiro-softwares", rota: "/painel/financeiro?aba=softwares", largura: 1700, altura: 1100, role: "socio" },
  { nome: "74-financeiro-novo-gasto", rota: "/painel/financeiro?aba=softwares", largura: 1300, altura: 1100, role: "socio", clicar: 'button:has-text("Novo gasto")' },
  // O RECORTE POR CATEGORIA, que e o que faz a aba servir de "controle": sem
  // ele a imagem so prova que a lista desenha, nao que ela filtra -- e os tres
  // numeros da linha de cima tem que acompanhar.
  { nome: "75-financeiro-softwares-filtrada", rota: "/painel/financeiro?aba=softwares&categoria=cat-5", largura: 1700, altura: 800, role: "socio" },
  { nome: "76-financeiro-softwares-375", rota: "/painel/financeiro?aba=softwares", largura: 375, altura: 1400, role: "socio" },
  { nome: "77-financeiro-softwares-escuro", rota: "/painel/financeiro?aba=softwares", largura: 1700, altura: 1100, role: "socio", tema: "escuro" },
  // O DIALOGO DO PEDIDO DE NOTAS (0066). Sem o clique, a unica coisa que a
  // imagem prova e que o botao existe -- e o que precisa ser conferido e a
  // lista de nomes e a frase do prazo, que so aparecem dentro dele.
  { nome: "77b-financeiro-pedir-notas", rota: "/painel/financeiro", largura: 1300, altura: 1000, role: "socio", clicar: 'button:has-text("Pedir as notas do mês")' },

  // --- Sprint 9: Academy e Recomendacoes ---------------------------------
  // A troca obrigatoria do primeiro acesso. Mora em (auth), entao nao passa
  // pelo login do prototipo -- e por isso e uma tela avulsa na lista.
  { nome: "05b-primeiro-acesso", rota: "/trocar-senha", largura: 900, altura: 700, role: "colaborador-primeiro-acesso" },
  { nome: "05c-primeiro-acesso-375", rota: "/trocar-senha", largura: 375, altura: 1000, role: "colaborador-primeiro-acesso" },

  { nome: "80-academy", rota: "/painel/academy", largura: 1600, altura: 1300, role: "socio" },
  { nome: "81-academy-colaborador", rota: "/painel/academy", largura: 1600, altura: 1200, role: "colaborador" },
  // E UMA TELA COM REFINAMENTO ATIVO, porque em repouso metade da linha nova
  // nao existe: a contagem e o "Limpar" so aparecem quando alguem filtra, e um
  // chip de formato marcado e o que separa "escolha um" de "marque quantas
  // quiser". O recorte escolhido e exatamente o estado que a fileira antiga NAO
  // sabia expressar -- "cursos em andamento", onde o formato apagava o estado.
  { nome: "80b-academy-filtros", rota: "/painel/academy?filtro=em_andamento&formato=curso", largura: 1600, altura: 1000, role: "colaborador" },
  // OS TRÊS FORMATOS, UM POR IMAGEM. O playbook em releitura é o que mais
  // importa: é o único estado que desenha a faixa âmbar, e é ele que
  // justifica o módulo ser versionado.
  { nome: "82-academy-playbook", rota: "/painel/academy/briefing-que-nao-volta-com-duvida", largura: 1500, altura: 1300, role: "colaborador" },
  { nome: "82b-academy-playbook-releitura", rota: "/painel/academy/como-a-gente-apresenta-para-o-cliente", largura: 1500, altura: 1300, role: "colaborador" },
  { nome: "82c-academy-ebook", rota: "/painel/academy/a-marca-da-full-por-dentro", largura: 1500, altura: 1000, role: "colaborador" },
  { nome: "82d-academy-curso", rota: "/painel/academy/trafego-pago-do-zero", largura: 1500, altura: 1400, role: "colaborador" },
  // A TELA DE QUEM MONTA, que é outra pessoa e outra pergunta: o painel de
  // montagem só é desenhado para a gestão, e ele fica no FIM da página.
  { nome: "82e-academy-montar", rota: "/painel/academy/briefing-que-nao-volta-com-duvida", largura: 1500, altura: 2000, role: "socio" },
  // E A MONTAGEM DO E-BOOK, que e uma tela PROPRIA e nao uma variacao: o que
  // cada formato tem para montar e diferente -- o playbook tem o editor e a
  // caixa de releitura, o curso tem modulo e aula, o e-book tem o arquivo.
  //
  // ELA FALTAVA, e a ausencia dela e a razao pela qual o e-book ficou sem
  // onde anexar o PDF por um sprint inteiro: `82e` fotografa a montagem de um
  // PLAYBOOK, e a imagem saia certa. O bloco do e-book nao existia em `src/`,
  // nenhuma verificacao o cobrava -- `check:acoes` liga action a chamador, e
  // nao havia action --, e so quem fosse montar um e-book descobriria. Foi o
  // usuario. Uma tela por formato e o que impede isso de voltar no terceiro.
  { nome: "82g-academy-montar-ebook", rota: "/painel/academy/a-marca-da-full-por-dentro", largura: 1500, altura: 1500, role: "socio" },
  // E A DO E-BOOK VAZIO, que e o estado da queixa: um e-book recem-criado,
  // sem arquivo nenhum. Sao duas imagens e nao uma porque a secao troca de
  // frase e de titulo entre os dois -- "Anexar" contra "Trocar" --, e e a
  // primeira que diz o que falta para o item ter o que entregar.
  { nome: "82h-academy-montar-ebook-vazio", rota: "/painel/academy/guia-de-tom-de-voz", largura: 1500, altura: 1300, role: "socio" },
  // O E-BOOK INTERATIVO, que e a tela nova da 0102: o cabecalho fino do Full
  // Hub -- quantos capitulos, "Abrir em nova aba", "Li e estou ciente" -- e o
  // e-book inteiro dentro de um iframe sandboxado.
  //
  // A ALTURA E GRANDE DE PROPOSITO: o quadro e `calc(100vh - 13rem)`, entao
  // numa janela curta a imagem sairia com um e-book de duzentos pixels. O que
  // se confere aqui e que o indice lateral, a busca e o texto do e-book
  // aparecem DENTRO do painel -- que e a prova de que o sandbox nao quebrou
  // nada.
  { nome: "82i-academy-ebook-interativo", rota: "/painel/academy/operacoes-criacao", largura: 1500, altura: 1400, role: "colaborador" },
  // E A MONTAGEM DE UM CURSO, que e a tela que faltava pela MESMA razao do
  // `82g`: o anexo passou a valer nos tres formatos -- decisao do usuario,
  // *"nao esta dando para incluir anexos na biblioteca nos itens de Playbook
  // e Cursos, faca igual esta no item de Ebook"* --, e sem uma imagem do
  // montar de um CURSO a peca nova sairia so na do playbook. `82e` mostra o
  // bloco VAZIO (o "Briefing" nao tem anexo no stub) e esta mostra o bloco
  // com um ARQUIVO ja anexado, que e a outra metade: sao dois titulos e duas
  // frases diferentes, e so as duas juntas provam que ele sabe dizer as duas.
  //
  // E o seletor de duas portas (0115) sai aqui em repouso, no modo "Subir um
  // arquivo"; quem fotografa o outro modo e `82l`.
  { nome: "82j-academy-montar-curso", rota: "/painel/academy/trafego-pago-do-zero", largura: 1500, altura: 2000, role: "socio" },
  // O E-BOOK QUE E UM LINK (0115), e e esta a imagem do pedido: "Abrir" e
  // "Marcar como lido" lado a lado no mesmo cartao, com a linha dizendo
  // "Google Sheets · abre em nova aba". Sem ela a peca nova nao sai em imagem
  // nenhuma -- as outras tres de e-book sao arquivo do bucket e interativo.
  {
    nome: "82k-academy-ebook-link",
    rota: "/painel/academy/modelo-de-relatorio-mensal",
    largura: 1500,
    altura: 1000,
    role: "colaborador",
  },
  // E A MONTAGEM DELE, que e onde o seletor de duas portas aparece com o modo
  // LINK escolhido: o campo de endereco, o nome, a conferencia do servico e a
  // frase que diz que o Full Hub nao libera acesso nenhum.
  {
    nome: "82l-academy-montar-link",
    rota: "/painel/academy/modelo-de-relatorio-mensal",
    largura: 1500,
    altura: 1600,
    role: "socio",
    clicar: 'button:has-text("Usar um link")',
  },
  { nome: "82f-academy-novo", rota: "/painel/academy/novo", largura: 1300, altura: 1100, role: "socio" },
  // DUAS capturas para o material aberto, e nao uma com dois cliques: a lista
  // e sanfona de um so aberto por vez, entao o segundo clique fecha o
  // primeiro -- foi o que a imagem mostrou. Cada caminho tem a sua:
  //   83  -- video, que incorpora o player, e ja vem com anotacao escrita
  //          (campo vazio nao mostra que a anotacao e por material);
  //   83b -- artigo, o unico que cai no "Abrir em nova aba".
  { nome: "84-academy-gestao", rota: "/painel/academy?aba=gestao", largura: 1700, altura: 1400, role: "socio" },
  { nome: "85-academy-escuro", rota: "/painel/academy", largura: 1600, altura: 1300, role: "socio", tema: "escuro" },

  // O CALENDARIO FULL, em DUAS visoes -- a Linha do Tempo e a Lista sairam por
  // decisao do usuario, e com elas as imagens 91 e 93.
  //
  // A 90 e a que decide o chip: ela precisa mostrar a faixa da feira
  // atravessando a semana, a campanha num dia so (o `diaNaGrade()`), e a
  // celula com quatro itens, que e onde o "+ N mais" aparece. Com o chip em
  // duas linhas a grade ficou mais alta, e por isso a altura subiu.
  { nome: "90-calendario-mes", rota: "/painel/calendario", largura: 1600, altura: 1700, role: "socio" },
  { nome: "90b-calendario-mes-375", rota: "/painel/calendario", largura: 375, altura: 1800, role: "socio" },
  { nome: "92-calendario-semana", rota: "/painel/calendario?visao=semana", largura: 1600, altura: 900, role: "socio" },
  { nome: "94-calendario-evento", rota: "/painel/calendario?evento=ev-convencao", largura: 1600, altura: 1000, role: "socio" },
  { nome: "95-calendario-novo-evento", rota: "/painel/calendario", largura: 1500, altura: 1400, role: "socio",
    clicar: 'button:has-text("Novo evento")' },
  // O COLABORADOR FORA DO ATENDIMENTO nao tem "Novo evento": a imagem e o que
  // prova que a tela some com o botao em vez de oferecer um que o banco
  // recusa. Bruno e Design no prototipo.
  { nome: "96-calendario-colaborador", rota: "/painel/calendario", largura: 1500, altura: 900, role: "colaborador-social" },

  { nome: "97-metricas-producao", rota: "/painel/metricas", largura: 1500, altura: 1000, role: "socio" },
  { nome: "97b-metricas-producao-cliente", rota: "/painel/metricas?cliente=c0000000-0000-0000-0000-00000000000a&periodo=trimestre", largura: 1500, altura: 1000, role: "socio" },
  { nome: "98-metricas-tempo", rota: "/painel/metricas?aba=tempo", largura: 1500, altura: 1300, role: "socio" },
  { nome: "99-metricas-equipe", rota: "/painel/metricas?aba=equipe", largura: 1400, altura: 800, role: "socio" },
  { nome: "99b-metricas-qualidade", rota: "/painel/metricas?aba=qualidade", largura: 1400, altura: 700, role: "socio" },
  // A RENTABILIDADE E DO SOCIO. As duas imagens sao o par que prova a regra:
  // ele ve a aba, e o desenvolvedor abre a mesma rota e nao tem a aba na
  // barra. Uma so provaria que a tela desenha, nao que ela separa.
  { nome: "99c-metricas-rentabilidade", rota: "/painel/metricas?aba=rentabilidade&periodo=ano", largura: 1400, altura: 700, role: "socio" },
  { nome: "99d-metricas-desenvolvedor", rota: "/painel/metricas", largura: 1400, altura: 900, role: "desenvolvedor" },

  // A AUDITORIA, E ELA VEM EM PAR -- como as telas de perfil do Sprint 9.
  //
  // A primeira prova que a trilha aparece para o socio; a segunda prova que ela
  // NAO aparece no menu do desenvolvedor. So a primeira passaria numa tela que
  // parou de mostrar o item para todo mundo, e so a segunda passaria numa tela
  // que nunca existiu. O criterio e de mao dupla.
  { nome: "99e-auditoria-socio", rota: "/painel/auditoria", largura: 1500, altura: 1000, role: "socio" },
  // A BUSCA DA AUDITORIA, e ela precisa de um TERMO na URL para sair em
  // imagem (0135): a coluna "O que mudou" saiu da tabela, e o campo
  // encontrado -- a unica coisa que diz por que aquela linha esta no
  // resultado -- so e desenhado quando ha busca. Sem esta tela, a peca nova
  // nao apareceria em lugar nenhum.
  //
  // E o termo vai SEM ACENTO de proposito: a linha que ele acha renomeia a
  // empresa para "Optica Visao" com acento, entao a imagem prova a dobra de
  // `sem_acento()` (0073) ao mesmo tempo que o campo encontrado.
  { nome: "99g-auditoria-busca", rota: "/painel/auditoria?busca=optica", largura: 1500, altura: 700, role: "socio" },
  { nome: "99f-painel-desenvolvedor-sem-auditoria", rota: "/painel", largura: 1440, altura: 900, role: "desenvolvedor" },
  { nome: "99e-metricas-375", rota: "/painel/metricas?aba=tempo", largura: 375, altura: 1600, role: "socio" },

  { nome: "99f-resumo-agencia", rota: "/painel/resumo-agencia", largura: 1500, altura: 2050, role: "socio" },
  { nome: "99g-resumo-agencia-375", rota: "/painel/resumo-agencia", largura: 375, altura: 2500, role: "socio" },

  { nome: "86-recomendacoes", rota: "/painel/recomendacoes", largura: 1600, altura: 1500, role: "socio" },
  // 375px: a grade de tres colunas vira UMA, e e a unica imagem que prova
  // isso -- no 1600 as tres colunas escondem o que acontece no celular, que
  // e onde a maior parte do feed e lida.
  { nome: "86b-recomendacoes-375", rota: "/painel/recomendacoes", largura: 375, altura: 1900, role: "socio" },
  // O PAINEL LATERAL, que e o que substituiu a pagina de detalhe. So clicando
  // se ve que o cartao inteiro abre o post com arte grande, comentarios e
  // thread -- a grade sozinha nao mostra onde a conversa foi parar.
  { nome: "86c-recomendacoes-painel", rota: "/painel/recomendacoes", largura: 1600, altura: 1300, role: "socio", clicar: 'button:has-text("Figma Slides")' },
  // OS DOIS VAZIOS, que sao telas diferentes e nao uma so: com filtro a saida
  // e "Limpar os filtros", sem filtro e o convite para postar. Um vazio que
  // manda limpar um filtro que ninguem pos e uma tela dando uma instrucao
  // impossivel.
  { nome: "86d-recomendacoes-sem-resultado", rota: "/painel/recomendacoes?busca=motion", largura: 1500, altura: 900, role: "socio" },
  { nome: "86e-recomendacoes-vazio", rota: "/painel/recomendacoes", largura: 1500, altura: 900, role: "socio", env: { PROTOTIPO_FEED_VAZIO: "1" } },
  { nome: "87-recomendacoes-postar", rota: "/painel/recomendacoes", largura: 1500, altura: 1200, role: "colaborador", clicar: 'button:has-text("O que você recomenda hoje?")' },
  { nome: "88-recomendacoes-curtidas", rota: "/painel/recomendacoes?ordem=curtidas", largura: 1600, altura: 1200, role: "colaborador" },
  // DOIS CLIQUES, e o primeiro nao e enfeite: "Remover" so existe DENTRO do
  // painel do post -- o cartao fechado mostra curtir e mais nada. Com um
  // clique so, esta tela saia ha sprints como o feed fechado, avisando "sem o
  // clique" no fim de uma rodada de noventa telas que ninguem le inteira.
  { nome: "88b-recomendacoes-remover", rota: "/painel/recomendacoes", largura: 1500, altura: 1100, role: "socio",
    clicar: ['button:has-text("Figma Slides")', 'button:has-text("Remover")'] },
  { nome: "89-recomendacoes-escuro", rota: "/painel/recomendacoes", largura: 1600, altura: 1500, role: "colaborador", tema: "escuro" },

  // ---------------------------------------------------------------------
  // Solicitacoes do cliente (0068). Sao SEIS telas e nao tres: as duas
  // pontas do mesmo pedido -- a fila do Atendimento e o portal de quem o
  // abriu -- nao se conferem uma pela outra, e o formulario com o roteiro de
  // briefing e a unica tela do produto em que o cliente ESCREVE.
  // ---------------------------------------------------------------------
  // ------------------------------------------------------------------------
  // A FILA E UM QUADRO, e a `90` fotografa as CINCO colunas de uma vez: os
  // seis pedidos do exemplo caem um em cada aberta, dois em "Concluido" e um
  // em "Recusado", entao a mesma imagem prova a contagem de cada cabecalho, a
  // coluna encerrada com dois cards e o destaque em ambar de quem espera ha
  // mais de dois dias -- o `nova` de 5 dias e o `em_analise` de 2.
  //
  // E A `90d` SAIU COM A FILEIRA DE CHIPS. Ela abria `?status=concluida`, e o
  // parametro deixou de recortar: a coluna e o status. Uma tela apontando para
  // um recorte que nao existe sai igual a `90` com o nome de uma coisa que a
  // tela nao faz -- e deixa-la seria a isenção que deixou de ser verdade, que
  // a propria varredura reprova.
  // ------------------------------------------------------------------------
  { nome: "90-solicitacoes-fila", rota: "/painel/solicitacoes", largura: 1500, altura: 1000, role: "colaborador" },
  // 375px: as cinco colunas empilham em duas, e e aqui que o `min-w-0` de cada
  // celula da grade decide se o titulo de duas linhas corta ou estoura a
  // pagina para os lados -- isso nenhum build pega.
  { nome: "90b-solicitacoes-fila-375", rota: "/painel/solicitacoes", largura: 375, altura: 1200, role: "colaborador" },
  // ------------------------------------------------------------------------
  // A CLASSIFICACAO DO PEDIDO (0124), em duas telas que provam coisas
  // diferentes:
  //
  //  * `90c` e o FILTRO funcionando -- o stub aplica o recorte, senao a
  //    imagem sairia com a conta escolhida e a fila inteira embaixo,
  //    afirmando que o seletor nao faz nada (a licao do stub do filtro de
  //    vertente do board);
  //  * `91b` e a SAIDA de quem nao classificou: o bloco de classificar, que
  //    so existe quando falta.
  // ------------------------------------------------------------------------
  // O recorte por CLIENTE: a Optica Visao tem UM dos seis pedidos da fila, e o
  // seletor continua oferecendo as duas contas -- a regra de que as opcoes de
  // um filtro saem da lista inteira. De quebra a imagem prova as quatro
  // colunas VAZIAS, cada uma com a frase dela.
  { nome: "90c-solicitacoes-por-cliente", rota: "/painel/solicitacoes?cliente=b0000000-0000-0000-0000-000000000002", largura: 1500, altura: 900, role: "colaborador" },
  { nome: "91-solicitacao-detalhe", rota: "/painel/solicitacoes/e0000000-0000-0000-0000-000000000001", largura: 1500, altura: 1500, role: "colaborador" },
  { nome: "91b-solicitacao-classificar", rota: "/painel/solicitacoes/e0000000-0000-0000-0000-000000000004", largura: 1500, altura: 1300, role: "colaborador" },
  // O PEDIDO DE CAMPANHA, com o periodo e a lista de materiais que o cliente
  // mandou (0138) e com o botao "Abrir a campanha" ao lado de "Converter em
  // demanda". A `91` acima abre um pedido SEM os tres, entao ela prova que o
  // bloco sabe faltar; esta prova que ele aparece -- e e a razao do evento de
  // cada par da legenda do calendario.
  { nome: "91c-solicitacao-campanha", rota: "/painel/solicitacoes/e0000000-0000-0000-0000-000000000002", largura: 1500, altura: 1700, role: "colaborador" },
  // O BRIEFING RICO, do lado de quem o LE (0148, item 11: "igual o atendimento
  // da agencia"). O pedido `…0005` e o unico do exemplo com documento do TipTap
  // gravado -- negrito, um realce nomeado e uma tabela de tres linhas --, e os
  // outros cinco ficam em texto puro de proposito: com os seis ricos a imagem
  // provaria que o componente desenha, e nao que ele ESCOLHE entre os dois
  // ramos. O lado do cliente sai na `94b`, que abre o mesmo pedido.
  { nome: "91d-solicitacao-briefing-rico", rota: "/painel/solicitacoes/e0000000-0000-0000-0000-000000000005", largura: 1500, altura: 1500, role: "colaborador" },
  // O QUADRO DO CLIENTE, e os seis pedidos do exemplo caem nas cinco fases de
  // um jeito que prova as tres coisas de uma vez: "Em ajustes" tem a peca cuja
  // DEMANDA voltou (`demandaEmAjustes`, a unica fase que nao sai do enum do
  // pedido), "Em producao" fica VAZIA com a frase dela, e "Recusado" aparece
  // porque existe um -- numa conta sem nenhum a coluna nao e desenhada.
  //
  // E A `92b` SAIU COM AS ABAS: ela abria `?fase=ajustes` para provar que uma
  // aba RECORTA, e com o quadro a coluna e a fase -- a tela sairia igual a
  // esta, com o nome de um recorte que nao existe mais.
  { nome: "92-portal-pedidos", rota: "/portal/solicitacoes", largura: 1400, altura: 900, role: "cliente" },
  // E 375px: as cinco colunas empilham, e e aqui que se ve se o card de duas
  // linhas de titulo corta dentro da coluna em vez de empurrar a pagina para
  // os lados -- isso nenhum build pega.
  { nome: "92c-portal-pedidos-375", rota: "/portal/solicitacoes", largura: 375, altura: 1100, role: "cliente" },

  // ---------------------------------------------------------------------
  // COMODATOS (0069)
  //
  // Sao quatro porque sao quatro estados que nenhuma outra tela mostra: o
  // aceite pendente com o termo a mao, o painel com o alerta de pessoa
  // desligada, o agrupamento por pessoa, e o editor do termo -- que so o socio
  // ve. A do colaborador sai como COLABORADOR de proposito: capturada como
  // socio, ela mostraria a barra de abas, e a decisao "uma aba so nao vira
  // barra" nunca apareceria numa imagem.
  // ---------------------------------------------------------------------
  { nome: "95-comodatos-meus", rota: "/painel/comodatos", largura: 1400, altura: 1100, role: "colaborador" },
  { nome: "95b-comodatos-meus-375", rota: "/painel/comodatos", largura: 375, altura: 1500, role: "colaborador" },
  { nome: "96-comodatos-inventario", rota: "/painel/comodatos?aba=geral", largura: 1600, altura: 1200, role: "socio" },
  { nome: "96b-comodatos-por-pessoa", rota: "/painel/comodatos?aba=geral&visao=pessoa", largura: 1500, altura: 1000, role: "socio" },
  // O 375 ENTROU com a anatomia nova: a linha do item passou a ter cinco
  // pecas (identidade, situacao, entrega, estado, acoes), e e no celular que o
  // `flex-wrap` decide o que desce de linha -- o titulo tem piso justamente
  // para nao ser ele a encolher.
  { nome: "96c-comodatos-por-pessoa-375", rota: "/painel/comodatos?aba=geral&visao=pessoa", largura: 375, altura: 1500, role: "socio" },
  { nome: "97-comodatos-modelo-termo", rota: "/painel/comodatos/modelo-termo", largura: 1500, altura: 1400, role: "socio" },
  { nome: "97b-comodatos-folha", rota: "/painel/comodatos/as-1", largura: 1400, altura: 1100, role: "socio" },
  // A FICHA TÉCNICA (0070) só existe DEPOIS do clique: ela é uma seção do
  // diálogo de cadastro, e uma tela sem o clique fotografa a lista.
  { nome: "97c-comodatos-cadastro", rota: "/painel/comodatos?aba=geral", largura: 1400, altura: 1500, role: "socio", clicar: 'button:has-text("Cadastrar")' },
  // ---------------------------------------------------------------------
  // SPRINT 3H -- O FEEDBACK DE DESENVOLVIMENTO (0075)
  //
  // SAO SEIS TELAS E CADA UMA RESPONDE UMA COISA, porque este modulo tem dois
  // lados que nao se parecem: quem escreve e quem le sobre si mesma.
  //
  // A DE 375px DO INICIO E A QUE MAIS IMPORTA, e e por isso que ela existe: a
  // revisao mostra texto e numeros lado a lado a partir de `xl`, e o custo dessa
  // decisao aparece no celular -- se as duas colunas nao empilharem com o texto
  // primeiro, quem le o proprio feedback no telefone comeca pela tabela de
  // numeros. Nenhum build pega isso.
  // ---------------------------------------------------------------------
  { nome: "98-feedback-fila", rota: "/painel/feedback", largura: 1500, altura: 1200, role: "socio" },
  // A REVISAO COM ALERTA: a faixa de achados da verificacao so existe quando ha
  // um, e uma rodada em que todo relatorio sai limpo fotografaria a tela sem
  // ela -- que e a metade da tela que o modulo inteiro existe para ter.
  { nome: "98b-feedback-revisao", rota: "/painel/feedback?relatorio=f0000000-0000-0000-0000-000000000002", largura: 1600, altura: 2000, role: "socio" },
  { nome: "98c-feedback-revisao-375", rota: "/painel/feedback?relatorio=f0000000-0000-0000-0000-000000000002", largura: 375, altura: 2600, role: "socio" },
  { nome: "98d-feedback-configuracoes", rota: "/painel/feedback/configuracoes", largura: 1400, altura: 1200, role: "socio" },
  { nome: "98e-feedback-sobre", rota: "/painel/feedback/sobre", largura: 1400, altura: 2200, role: "colaborador" },
  // O LADO DA PESSOA, na tela Inicio -- que e onde ele mora por decisao do
  // usuario. A de 375 esta acima, e as duas sao da MESMA tela: o bloco do
  // feedback e o ultimo item de "quem sou eu" antes do resto do dia.
  { nome: "98f-feedback-na-home", rota: "/painel", largura: 1400, altura: 2600, role: "colaborador" },
  { nome: "98g-feedback-na-home-375", rota: "/painel", largura: 375, altura: 3200, role: "colaborador" },
  { nome: "93-portal-pedido-novo", rota: "/portal/solicitacoes?novo=1", largura: 1400, altura: 1900, role: "cliente" },
  { nome: "93b-portal-pedido-novo-375", rota: "/portal/solicitacoes?novo=1", largura: 375, altura: 2400, role: "cliente" },
  // O PAINEL ABERTO JA DENTRO DE UMA CAMPANHA (0112). Ele e o unico lugar em
  // que o campo "De que campanha e" aparece PREENCHIDO -- em `?novo=1` solto
  // nem o campo existe: depois da 0148 ele mora DENTRO da secao do tipo e so e
  // desenhado quando o tipo escolhido implica a frente campanha, e `?campanha=`
  // e o que faz o cartao "Campanha" nascer escolhido. De quebra ela e a unica
  // imagem do formulario com as secoes 4 e 5 na forma de campanha -- o periodo
  // em vez da data unica.
  { nome: "93c-portal-pedido-na-campanha", rota: "/portal/solicitacoes?novo=1&campanha=camp-wave", largura: 1400, altura: 1900, role: "cliente" },
  // O ROTEIRO DE BRIEFING, que depois da 0137 so existe com um tipo ESCOLHIDO.
  // Ele vinha pre-selecionado ate aqui, entao a `93` acima o mostrava de graca;
  // com o tipo nascendo vazio, ela passou a fotografar o formulario SEM as
  // perguntas -- e sem esta tela a secao "Sobre este material", que e o que a
  // 0068 construiu, nao sairia em imagem nenhuma. O clique e o que prova as
  // duas metades: que ele nao esta la por padrao, e que ele aparece.
  //
  // E DEPOIS DA 0148 ELE PROVA UMA TERCEIRA: o roteiro de "Peca para redes"
  // ficou com DUAS perguntas factuais -- a rede e o formato --, porque o
  // `texto_longo` que ele pedia era o briefing com outro nome e saiu no PASSO
  // 6. A imagem e o que separa "a tela nao desenha mais" de "o banco deixou de
  // aceitar", que a bateria mede do outro lado. E a opcao "Reels ou video" do
  // formato e o item 13 em imagem.
  { nome: "93d-portal-pedido-com-roteiro", rota: "/portal/solicitacoes?novo=1", largura: 1400, altura: 2100, role: "cliente", clicar: '[role="radio"]:has-text("Peça para redes")' },
  // O PERIODO E OS MATERIAIS, no portal (0138). As duas secoes so existem na
  // frente Campanha, e `?campanha=` e o que faz a frente nascer escolhida --
  // em `?novo=1` solto a frente nasce em branco de proposito (0137), e as
  // duas secoes nao sao desenhadas. O clique acrescenta uma linha: sem ele a
  // imagem provaria que o editor aparece e nao que ele guarda o que foi
  // escrito.
  { nome: "93e-portal-pedido-materiais", rota: "/portal/solicitacoes?novo=1&campanha=camp-wave", largura: 1400, altura: 2400, role: "cliente",
    clicar: 'button:has-text("Tipo")' },
  { nome: "94-portal-pedido-detalhe", rota: "/portal/solicitacoes/e0000000-0000-0000-0000-000000000002", largura: 1400, altura: 1300, role: "cliente" },
  // OS DOIS ESTADOS DA SEÇÃO "Material deste pedido", e a razão de serem duas
  // telas: a de cima prova que o material aparece, a de baixo prova que o
  // concluído SEM material diz o que fazer em vez de não dizer nada — que era
  // o estado em que o pedido concluído virava um beco.
  { nome: "94b-portal-pedido-entregue", rota: "/portal/solicitacoes/e0000000-0000-0000-0000-000000000005", largura: 1400, altura: 1600, role: "cliente" },
  { nome: "94c-portal-pedido-entregue-sem-material", rota: "/portal/solicitacoes/e0000000-0000-0000-0000-000000000006", largura: 375, altura: 1400, role: "cliente" },

  { nome: "11-componentes", rota: "/painel/dev/componentes", largura: 1440, altura: 1200, role: "socio" },
  { nome: "12-componentes-escuro", rota: "/painel/dev/componentes", largura: 1440, altura: 1200, role: "socio", tema: "escuro" },

  { nome: "13-acesso-negado-403", rota: "/403-exemplo", largura: 900, altura: 700 },
  { nome: "14-status-da-conexao", rota: "/status", largura: 1000, altura: 1000 },

  { nome: "15-portal", rota: "/portal", largura: 1280, altura: 1100 },
  { nome: "15a-portal-375", rota: "/portal", largura: 375, altura: 1700 },
  // A GAVETA SO EXISTE ABAIXO DE 1024px, e e ela que responde a objecao que
  // tinha mantido o portal sem barra lateral: no celular trocar de secao
  // passa a custar dois toques. Sem esta imagem, a peca que paga esse preco
  // nao aparece em lugar nenhum -- e o que se confere nela e que a lista e a
  // MESMA da barra fixa, com o cartao de quem entrou no pe.
  { nome: "15a2-portal-gaveta-375", rota: "/portal", largura: 375, altura: 900, clicar: 'button[aria-label="Abrir as seções do portal"]' },
  // O PORTAL NO ESCURO, e ele nunca tinha sido olhado. As doze telas escuras
  // do gerador eram todas do Painel — e o Portal é a área em que a equipe não
  // entra, então um defeito de tema escuro ali espera o cliente encontrar. Foi
  // o que aconteceu: a foto de perfil atrás da capa chegou como relato dele.
  { nome: "15b-portal-escuro", rota: "/portal", largura: 1280, altura: 1100, tema: "escuro" },
  { nome: "16i-portal-feed", rota: "/portal/social-media?visao=feed", largura: 1280, altura: 1100 },
  { nome: "16j-portal-feed-375", rota: "/portal/social-media?visao=feed", largura: 375, altura: 900 },
  { nome: "15b-portal-itens", rota: "/portal/itens", largura: 1280, altura: 1300 },
  { nome: "15c-portal-itens-urgente", rota: "/portal/itens?prazo=urgente", largura: 1280, altura: 900 },
  { nome: "15d-portal-configuracoes", rota: "/portal/configuracoes", largura: 1280, altura: 1500 },
  // O MES DO SOCIAL NO PORTAL, e e nele que o bloco de desempenho (0150)
  // aparece: ele mora DENTRO do mes, depois do cabecalho do lote e antes dos
  // filtros, porque *"o tempo todo"* (item 17) quer dizer ao lado do material
  // -- uma aba propria poria outubro a dois cliques de outubro, com um seletor
  // de mes ao lado de um seletor de mes.
  //
  // A ALTURA SUBIU POR CAUSA DELE: com a de antes a grade de pecas sairia
  // cortada, e a entrega nova degradaria uma conferencia velha.
  { nome: "16-portal-social-media", rota: "/portal/social-media", largura: 1360, altura: 1750 },
  // E EM 375, porque a grade de metricas vai a uma coluna e o selo de ganho
  // desce para a segunda linha do numero: a imagem e a unica coisa que diz se
  // ele continua encostado no valor quando o resto quebra.
  { nome: "16ab-portal-relatorio-375", rota: "/portal/social-media", largura: 375, altura: 2600 },
  { nome: "16d-portal-social-lista", rota: "/portal/social-media?visao=lista", largura: 1280, altura: 1200 },
  { nome: "16e-portal-post", rota: "/portal/social-media/p1", largura: 1280, altura: 2100 },
  { nome: "16f-portal-post-aprovado", rota: "/portal/social-media/p5", largura: 1280, altura: 1500 },
  // O PORTÃO DO MEIO DA CORRENTE (0076): pauta sem arte, com o aviso dizendo
  // o que está sendo decidido. É a tela que o sprint inteiro existe para
  // desenhar, e ela não aparece em nenhuma das outras — nelas há arte.
  // O VIDEO NA TELA DO CLIENTE, e e a primeira imagem do produto a ter uma.
  // Nenhum dos oito posts do stub era `midia: "video"` (0120), e por isso o
  // furo durou: a 0042 escreveu que "a tela avisa que o link abre fora" e
  // aquele aviso nunca existiu -- nada em `src/components/portal/` lia
  // `video_url` --, mas um post de video chega com `arte_url` nulo, entao o
  // cliente recebia o visualizador de arte VAZIO com os dois botoes de decisao
  // embaixo. A altura e a do `16e`: o quadro do video e vertical.
  { nome: "16u-portal-post-video", rota: "/portal/social-media/p9b", largura: 1280, altura: 2100 },
  { nome: "16v-portal-post-video-375", rota: "/portal/social-media/p9b", largura: 375, altura: 2000 },
  { nome: "16k-portal-post-pauta", rota: "/portal/social-media/p10", largura: 1280, altura: 1500 },
  { nome: "16l-portal-post-pauta-390", rota: "/portal/social-media/p10", largura: 390, altura: 1500 },
  { nome: "16g-portal-social-375", rota: "/portal/social-media", largura: 375, altura: 1400 },
  { nome: "16h-portal-post-375", rota: "/portal/social-media/p1", largura: 375, altura: 2000 },
  // A CONVERSA POR CARD, DO LADO DO CLIENTE (0126).
  //
  // `16e` e `16h` ja sairiam com o marcador no terceiro quadro e com o
  // seletor de escopo em repouso — o que elas NAO provam e que trocar de
  // escopo troca a conversa, nem que a conversa de um card e outra. Dai os
  // dois cliques: o terceiro quadro, e o escopo.
  //
  // **E UM CARD SO TEM MARCADOR, de proposito.** Com os tres marcados a
  // imagem provaria que o selo aparece e nao que ele DISTINGUE — a razao pela
  // qual o exemplo do calendario tem um evento de cada par da legenda.
  { nome: "16y-portal-post-card", rota: "/portal/social-media/p1", largura: 1280, altura: 2100,
    clicar: ['button[aria-label="Escolher a arte 3"]', 'button:has-text("Card 3")'] },
  { nome: "16z-portal-post-card-375", rota: "/portal/social-media/p1", largura: 375, altura: 2000,
    clicar: ['button[aria-label="Escolher a arte 3"]', 'button:has-text("Card 3")'] },
  // AS TRES DECISOES NO ESCURO, e esta tela existe por uma medicao.
  //
  // A primeira versao dos tres botoes usava `--success`, `--warning` e
  // `--danger` como chao, e no tema ESCURO o verde e o vermelho ficavam a
  // deltaE 9,4 em deuteranopia -- dois pasteis claros de luminosidade
  // parecida, separados so pela matiz, que e justamente o que o daltonismo
  // tira. Hoje os tres chaos nao trocam por tema (a decisao de `--action`),
  // entao esta imagem e para ser IGUAL a de cima nos tres botoes: duas
  // imagens iguais ali sao o resultado certo, como em `02-login-escuro`.
  { nome: "16y2-portal-post-escuro", rota: "/portal/social-media/p1", largura: 1280, altura: 1500,
    tema: "escuro" },
  // A PROPORÇÃO ORIGINAL DA ARTE, nas duas que não são quadradas. Todo exemplo
  // do protótipo era 1080×1080, então o quadro do visualizador podia ser
  // `aspect-square` sem nenhuma imagem mostrar — era a lição da duplicata do
  // Cronograma: um ambiente de exemplo que mostra o produto num estado que ele
  // não tem esconde uma classe inteira de bug. São DUAS e não uma: com só a
  // vertical, a imagem provaria que o quadro sabe ser alto, e não que ele
  // acompanha o arquivo. O 375 é da vertical, que é a que tem como estourar a
  // altura da tela.
  { nome: "16w-portal-post-vertical", rota: "/portal/social-media/p2", largura: 1280, altura: 2200 },
  { nome: "16x-portal-post-vertical-375", rota: "/portal/social-media/p2", largura: 375, altura: 2100 },
  { nome: "16y-portal-post-larga", rota: "/portal/social-media/p6", largura: 1280, altura: 1700 },
  { nome: "20-portal-campanhas", rota: "/portal/campanhas", largura: 1280, altura: 900 },
  { nome: "20b-portal-campanha", rota: "/portal/campanhas/camp-wave", largura: 1280, altura: 1700 },
  { nome: "20c-portal-entregavel", rota: "/portal/campanhas/camp-wave/d-kv", largura: 1280, altura: 2000 },
  { nome: "20d-portal-campanhas-375", rota: "/portal/campanhas", largura: 375, altura: 1200 },
  { nome: "20e-portal-campanha-375", rota: "/portal/campanhas/camp-wave", largura: 375, altura: 2000 },
  // A CAPA COM O LUGAR DE PÔ-LA, na tela onde a equipe trabalha a campanha.
  // Ela existe desde a 0050 e o uploader morava só no cartão da listagem —
  // a moldura pontilhada aqui é a única coisa que diz onde clicar.
  { nome: "20f-campanha-producao-capa", rota: "/painel/aprovacoes/campanhas/camp-wave", largura: 1440, altura: 900, role: "socio" },
  // O PAINEL DA COMPOSICAO (0122), que e a tabela de quantos de cada tipo
  // foram combinados contra quantos existem. A altura precisa chegar ate ele:
  // ele fica ENTRE a identidade e a arvore, e a 900 do quadro acima a tela
  // corta na barra de progresso.
  { nome: "20s-campanha-composicao", rota: "/painel/aprovacoes/campanhas/camp-wave", largura: 1280, altura: 1250, role: "socio" },
  { nome: "20t-campanha-composicao-375", rota: "/painel/aprovacoes/campanhas/camp-wave", largura: 375, altura: 1500, role: "socio" },
  { nome: "20f-nova-campanha", rota: "/painel/aprovacoes/campanhas/nova", largura: 1280, altura: 1500, role: "socio" },
  // COM A ARVORE POVOADA: a secao 4 vazia nao mostra o que este sprint muda
  // -- o responsavel e o prazo de cada peca, que e o que faz a campanha virar
  // uma demanda com etapas. Tres cliques em "Entregavel" e um em "Sub-item".
  { nome: "20k-nova-campanha-arvore", rota: "/painel/aprovacoes/campanhas/nova", largura: 1280, altura: 1900, role: "socio",
    clicar: ['button:has-text("Entregável")', 'button:has-text("Entregável")', 'button:has-text("Entregável")', 'button:has-text("Sub-item") >> nth=0'] },
  { nome: "20j-nova-campanha-375", rota: "/painel/aprovacoes/campanhas/nova", largura: 375, altura: 1900, role: "socio",
    clicar: ['button:has-text("Entregável")', 'button:has-text("Sub-item") >> nth=0'] },
  // A COMPOSICAO: "10 estaticos, 5 carrosseis, 3 videos" (item 5 do pedido).
  //
  // TRES CLIQUES EM "Tipo" e nenhum em "Montar a lista": a secao 4 preenchida
  // e o que a imagem precisa provar, e a arvore gerada ja sai na tela do
  // detalhe. Com um clique em "Montar" a secao 4 continuaria igual e a 5
  // ficaria com trinta linhas -- a imagem perderia justamente a peca nova.
  //
  // E o seletor de tipo escolhe sozinho o PROXIMO livre, entao tres cliques
  // dao estatico, carrossel e video sem precisar abrir tres popovers.
  { nome: "20q-nova-campanha-composicao", rota: "/painel/aprovacoes/campanhas/nova", largura: 1280, altura: 1700, role: "socio",
    clicar: ['button:has-text("Tipo")', 'button:has-text("Tipo")', 'button:has-text("Tipo")'] },
  { nome: "20r-nova-campanha-composicao-375", rota: "/painel/aprovacoes/campanhas/nova", largura: 375, altura: 1700, role: "socio",
    clicar: ['button:has-text("Tipo")', 'button:has-text("Tipo")'] },
  // A FRENTE DA CONTA (0118) no formulario da campanha, e ela so existe
  // depois de escolher um cliente que TENHA vertente: a Mundo Verde tem
  // cinco, a Optica Visao nao tem nenhuma. Sem os dois cliques o seletor nao
  // sai em imagem nenhuma -- a tela conferida seria a que nao tem a peca
  // nova. Dois passos: abrir o seletor de cliente, e escolher.
  { nome: "20u-nova-campanha-vertente", rota: "/painel/aprovacoes/campanhas/nova", largura: 1280, altura: 1000, role: "socio",
    clicar: ['[aria-label="Cliente"]', '[role="option"]:has-text("Mundo Verde")'] },
  // A ABERTURA VINDA DE UM PEDIDO DO CLIENTE (0138), que e a imagem que esta
  // entrega existe para produzir: a faixa dizendo de onde a tela veio, os
  // cinco campos preenchidos e a composicao com as tres linhas que o cliente
  // mandou. Sem ela, nada prova que o `?pedido=` preenche alguma coisa -- a
  // `20f` acima abre a mesma rota em branco.
  { nome: "20v-nova-campanha-do-pedido", rota: "/painel/aprovacoes/campanhas/nova?pedido=e0000000-0000-0000-0000-000000000002", largura: 1280, altura: 2000, role: "socio" },
  // A CAMPANHA COM O WORKFLOW APLICADO NAO TEM IMAGEM, e fica dito em vez de
  // escondido (migration 0108). A arvore vem de `arvoreDoWorkflowParaCampanha`,
  // e `exigirAtendimentoNaAcao` chama `is_atendimento()` NO BANCO -- o
  // prototipo nao tem Supabase, entao a action recusa e a tela sai com o aviso
  // de erro na cara, que o proprio gerador acusa.
  //
  // DUAS SAIDAS FORAM RECUSADAS. Fingir a guarda no prototipo esconderia toda
  // recusa de verdade que ela protege, que e o contrario do que o gerador
  // existe para mostrar. E fotografar o SELETOR ABERTO custaria um vermelho
  // permanente no axe: o `Select` do Radix e modal e marca o resto da pagina
  // com `aria-hidden`, o que faz `aria-hidden-focus` acusar os focaveis de
  // tras -- comportamento de todos os 52 Selects do produto, e um segundo
  // vermelho fixo gastaria o sinal do primeiro, que e a decisao da paleta do
  // editor esperando resposta.
  //
  // O que a imagem provaria -- as duas origens no seletor, e a arvore com
  // responsavel e prazo -- se confere na tela, logado. A metade do EDITOR,
  // essa tem imagem: `45b-workflow-arvore`.
  // A LISTA DA AGÊNCIA não tinha imagem, e foi onde o bug morava: "Nenhuma
  // campanha aberta" com campanha criada. A tela que o usuário olhou é
  // justamente esta, e sem ela no protótipo a correção ficava sem prova.
  { nome: "20g-aprovacoes-campanhas", rota: "/painel/aprovacoes", largura: 1280, altura: 900, role: "socio" },
  // A TELA DE PRODUCAO, com uma peca aberta: e onde a equipe sobe arquivo,
  // escreve a justificativa e manda ao cliente. Sem o clique, a imagem mostra
  // so a arvore fechada -- que e justamente o que ja existia.
  { nome: "20l-campanha-producao", rota: "/painel/aprovacoes/campanhas/camp-wave", largura: 1280, altura: 1300, role: "socio",
    clicar: 'button:has-text("Lâmina customizável A5")' },
  // E A MESMA PECA PARA QUEM PRODUZ: ele ve "Pedir aval interno" e NAO ve o
  // envio ao cliente, que e de `is_gestor()`. Sem as duas imagens lado a lado,
  // "o botao aparece para quem deve" e uma afirmacao que ninguem conferiu --
  // e nenhum build sabe quem esta logado.
  // ABRE A PECA QUE VOLTOU DA ANALISE, e nao a que esta na fila: a que esta na
  // fila mostra uma pilula azul que a tela ja tinha, e a que voltou mostra o
  // que a 0079 consertou -- o recado da gestao, que ate ela nao aparecia em
  // lugar nenhum. A outra continua na imagem, fechada, com o "na analise" na
  // linha dela.
  { nome: "20p-campanha-producao-colaborador", rota: "/painel/aprovacoes/campanhas/camp-wave", largura: 1280, altura: 1300, role: "colaborador-social",
    clicar: 'button:has-text("Precificador editável")' },
  // A identidade da campanha e uma LINHA no desktop -- capa de 150px a
  // esquerda, progresso a direita -- e empilha no celular. E a imagem de 390px
  // que decide: e ela que mostra se a capa quadrada come a primeira dobra
  // inteira antes de a barra de progresso aparecer.
  { nome: "20o-campanha-producao-390", rota: "/painel/aprovacoes/campanhas/camp-wave", largura: 390, altura: 1400, role: "socio" },
  // COMO O COLABORADOR VE (0054): o modulo aparece para ele, o botao de abrir
  // campanha nao. E a imagem e a unica prova disso -- o build nao sabe quem
  // esta logado.
  { nome: "20n-campanhas-colaborador", rota: "/painel/aprovacoes", largura: 1280, altura: 900, role: "colaborador-social" },
  { nome: "20m-campanha-peca-aberta", rota: "/painel/aprovacoes/campanhas/camp-wave", largura: 1280, altura: 1700, role: "socio", clicar: 'button:has-text("KV")' },
  // A PECA RECUSADA, e ela entrou por UMA linha do historico: `rejeitada` e o
  // quarto valor de `status_rodada` desde a 0032, e ate aqui nenhuma imagem o
  // mostrava -- era justamente ele que o ternario de tres ramos desenhava
  // como "Pendente", na tela em que alguem vai procurar por que a peca
  // voltou. Abrir a `KV` nao serve: ela esta aprovada, e o historico que o
  // estado dela permite e o desfecho verde.
  { nome: "20o-campanha-peca-recusada", rota: "/painel/aprovacoes/campanhas/camp-wave", largura: 1280, altura: 1700, role: "socio", clicar: 'button:has-text("Banner A5 editável")' },
  { nome: "20h-aprovacoes-campanhas-375", rota: "/painel/aprovacoes", largura: 375, altura: 1400, role: "socio" },
  // O DIALOGO DE APAGAR, aberto: a contagem do que vai junto e o campo que
  // exige o nome digitado so aparecem na imagem -- e e o que faz alguem parar.
  { nome: "20i-apagar-campanha", rota: "/painel/aprovacoes", largura: 1280, altura: 900, role: "socio", clicar: 'button:has-text("Apagar")' },
  { nome: "16b-portal-aprovacoes", rota: "/portal/aprovacoes", largura: 1280, altura: 1000 },

  // O CRONOGRAMA. Tres telas, e cada uma prova uma coisa que as outras nao
  // provam: a grade cheia com as tres frentes e o "+N", o recorte de UMA
  // frente (sem ele a imagem nao distingue a aba ativa de uma aba que nao
  // filtra), e o 375px, onde a grade vira lista por dia.
  { nome: "16m-portal-cronograma", rota: "/portal/cronograma", largura: 1280, altura: 1200 },
  { nome: "16n-portal-cronograma-social", rota: "/portal/cronograma?frente=social", largura: 1280, altura: 1100 },
  { nome: "16o-portal-cronograma-375", rota: "/portal/cronograma", largura: 375, altura: 1600 },

  // A BIBLIOTECA. QUATRO telas, e cada uma prova uma coisa que as outras nao
  // provam:
  //
  //   * a grade cheia, com a fileira de vertentes em repouso -- e nela a
  //     maioria dos seis chips sai com ZERO, que e a resposta certa para uma
  //     frente recem-cadastrada e o que a fileira tem de dizer em vez de
  //     esconder o chip;
  //   * a busca com um termo digitado, senao a imagem prova que o campo existe
  //     e nao que ele filtra;
  //   * UMA VERTENTE ESCOLHIDA (E-commerce, que tem dois materiais): e a tela
  //     da entrega, e e ela que pega o bug do stub que nao filtra -- o board de
  //     tasks pagou exatamente por isso no sprint anterior, com a imagem
  //     mostrando o chip escolhido e o board inteiro embaixo;
  //   * e o 375px, onde a fileira QUEBRA DE LINHA: seis chips com contagem nao
  //     cabem em 375, e o que a imagem confere e que eles descem em vez de
  //     rolar para o lado -- a decisao da legenda do Calendario Full, que o axe
  //     reprovou em `scrollable-region-focusable`.
  { nome: "16p-portal-biblioteca", rota: "/portal/biblioteca", largura: 1280, altura: 1200 },
  { nome: "16q-portal-biblioteca-busca", rota: "/portal/biblioteca", largura: 1280, altura: 900, digitar: { onde: 'input[aria-label="Buscar material"]', texto: "banner" } },
  { nome: "16r-portal-biblioteca-vertente", rota: "/portal/biblioteca?vertente=ee000000-0000-0000-0000-000000000005", largura: 1280, altura: 1000 },
  { nome: "16s-portal-biblioteca-375", rota: "/portal/biblioteca", largura: 375, altura: 1900 },
  { nome: "16t-portal-biblioteca-mes", rota: `/portal/biblioteca?mes=${MES_ANTIGO_DA_BIBLIOTECA}`, largura: 1280, altura: 900 },
  // O FILTRO DE FORMATO, que a 0119 deixou de fora com a razao escrita -- "o
  // formato de um material e a extensao do arquivo, e metade da grade nao tem
  // arquivo nenhum". O item 30 desfez a premissa, e esta imagem e o que prova
  // que o seletor aparece: ele e desenhado SO quando o recorte tem mais de um
  // formato, entao num acervo sem arquivo ele nao sai -- e e essa ausencia que
  // faz ele poder existir.
  { nome: "16w2-portal-biblioteca-formato", rota: "/portal/biblioteca", largura: 1280, altura: 1000 },

  // --- 0139: os arquivos da marca ----------------------------------------
  //
  // A SEGUNDA SECAO DA BIBLIOTECA, e a imagem prova as quatro coisas que a
  // arvore sabe fazer -- os dois niveis com o fio, a pasta VAZIA dizendo que
  // esta vazia, o "Abrir" do link ao lado do "Baixar" do arquivo, e a frase do
  // arquivo cuja assinatura falhou. A razao de cada uma mora no stub.
  { nome: "16x2-portal-arquivos-da-marca", rota: "/portal/biblioteca?secao=marca", largura: 1280, altura: 1400 },
  // EM 375px a linha do arquivo quebra -- nome, peso e botao nao cabem lado a
  // lado --, e e a unica coisa que diz se o botao continua alcancavel depois
  // da quebra.
  { nome: "16x3-portal-arquivos-da-marca-375", rota: "/portal/biblioteca?secao=marca", largura: 375, altura: 1700 },
  // O ACERVO VAZIO, que e o estado do primeiro dia de uso e a razao de a
  // Optica Visao nao ter pasta nenhuma no exemplo. Para o CLIENTE a frase diz
  // que a Full ainda nao guardou nada; para a gestao ela manda criar a
  // primeira pasta -- sao duas frases, e esta e a do cliente.
  { nome: "16x4-portal-arquivos-da-marca-vazio", rota: "/portal/biblioteca?secao=marca&empresa=c0000000-0000-0000-0000-00000000000b", largura: 1280, altura: 800 },
  { nome: "16c-portal-pedir-ajustes", rota: "/portal/aprovacoes", largura: 1100, altura: 800, clicar: 'button:has-text("Solicitar ajustes")' },
  { nome: "17-portal-escuro", rota: "/portal", largura: 1280, altura: 800, tema: "escuro" },

  { nome: "18-painel-celular", rota: "/painel", largura: 390, altura: 844, role: "socio" },
  { nome: "19-portal-celular", rota: "/portal", largura: 390, altura: 900 },
  { nome: "19b-portal-itens-375", rota: "/portal/itens", largura: 375, altura: 1100 },

  // --- O TOUR DE PRIMEIRO ACESSO (0101) ------------------------------------
  //
  // SAO QUATRO TELAS, e nenhuma delas sai nas outras cento e cinquenta: o
  // estado que o tour serve e o primeiro minuto, e o stub de
  // `lib/dados/tour.ts` devolve "ja fez" para todo mundo justamente para o
  // dialogo nao cobrir o produto inteiro.
  //
  // E SAO DUAS PESSOAS porque sao dois estados que nao cabem na mesma tela: o
  // dialogo de boas-vindas cobre o bloco "Primeiros passos" que ele mesmo
  // cita. O Pedro nunca comecou; a Luiza ja fez o tour e ainda esta se
  // ambientando.
  { nome: "80-tour-boas-vindas", rota: "/painel", largura: 1280, altura: 900, role: "colaborador-recem-chegada" },
  // O PRIMEIRO PASSO, com o recorte e o balao. O clique e no botao do dialogo,
  // e o passo 1 aponta para o menu -- que no desktop e a barra lateral.
  { nome: "81-tour-primeiro-passo", rota: "/painel", largura: 1280, altura: 900, role: "colaborador-recem-chegada", clicar: 'button:has-text("Começar o tour")' },
  // PRIMEIROS PASSOS, sem dialogo na frente: dois de cinco feitos, porque o
  // zero nao prova que o risco do item concluido funciona. Desde a 0131 um
  // terceiro esta DISPENSADO, e com ele os tres desenhos da linha saem na
  // mesma imagem: o visto do derivado-feito, a caixa marcada com `· ja sei`, e
  // a caixa vazia do pendente.
  { nome: "82-tour-primeiros-passos", rota: "/painel", largura: 1280, altura: 1100, role: "colaborador-ambientando" },
  // O 375 ENTROU COM A CAIXA (0131), porque e a largura em que ela tinha como
  // quebrar: a linha e `flex`, e a caixa, o titulo riscado e o `· ja sei`
  // disputam a mesma. *O que a imagem mostra e que nao quebra* -- o titulo
  // mais longo da lista ainda cabe numa linha so, e a coluna dos marcadores
  // continua alinhada. Ela fica porque e a conferencia que faltava, e porque
  // um titulo mais longo que os cinco de hoje muda essa resposta.
  { nome: "82b-tour-primeiros-passos-375", rota: "/painel", largura: 375, altura: 1400, role: "colaborador-ambientando" },
  // O CONVITE DO MICRO-TOUR, no canto. Ele aparece porque a Luiza nao tem
  // linha nenhuma de `modulo:*` -- e so neste modulo porque e a rota desta
  // tela.
  //
  // E A ROTA E O CALENDARIO, nao a Gestao de Tasks: aquela e `GESTAO`, e a
  // Luiza e colaboradora -- `exigirAcessoARota` devolve 403, e a imagem saiu
  // sendo a tela de acesso negado com o nome do modulo no `<title>`. Foi a
  // conferencia do dump que mostrou, e nao o gerador: um 403 renderiza com
  // sucesso, entao a rodada termina dizendo "Pronto" e a peca nova nao aparece
  // em imagem nenhuma. Toda tela de prototipo tem que caber no perfil que ela
  // pede.
  { nome: "83-tour-micro-convite", rota: "/painel/calendario", largura: 1280, altura: 900, role: "colaborador-ambientando" },
  // O ACOMPANHAMENTO DA GESTAO, com a faixa do alarme de tour quebrado -- a
  // peca que nenhuma outra tela do produto desenha.
  { nome: "84-tour-acompanhamento", rota: "/painel/academy?aba=gestao", largura: 1440, altura: 1400, role: "socio" },
  // E EM 375px, porque o balao do tour tem botoes: um balao cortado pela
  // direita esconde justamente o "Proximo".
  { nome: "80b-tour-boas-vindas-375", rota: "/painel", largura: 375, altura: 800, role: "colaborador-recem-chegada" },
];

const PORTA = 3100;
const RAIZ = path.resolve(import.meta.dirname, "..");
const SAIDA = path.join(RAIZ, "prototipos");

// O HTML renderizado de cada tela, ao lado das imagens. E o que
// `scripts/verificar-9.mjs` le: a imagem prova o layout, o HTML prova o TEXTO
// -- e criterio que diz "esta palavra nao aparece na tela" precisa de texto.
const SAIDA_HTML = path.join(SAIDA, "html");

/**
 * O MOTOR DA VARREDURA DE ACESSIBILIDADE (Sprint 16, Parte F).
 *
 * `axe-core` e dependencia DIRETA de desenvolvimento, e isso foi de proposito:
 * ele ja estava em `node_modules` como dependencia transitiva do
 * `eslint-plugin-jsx-a11y`, e uma checagem cujo motor chega por tabela de
 * outro pacote some no dia em que o `eslint-config-next` subir de versao --
 * sem erro, porque a checagem simplesmente nao encontra o arquivo.
 *
 * Por isso ela FALHA quando nao acha, em vez de pular. Uma varredura que nao
 * encontra o que rodar e termina verde afirma sobre telas que ninguem olhou --
 * a mesma regra do `verificar-9.mjs` sem os dumps.
 */
const AXE = path.join(RAIZ, "node_modules", "axe-core", "axe.min.js");

// A copia fica DENTRO do projeto, e nao em /tmp, por um motivo pratico: assim
// o Node acha node_modules subindo um nivel, do jeito que ele sempre resolve
// dependencias. Um link simbolico apontando para fora da raiz e recusado pelo
// compilador. A pasta e apagada no fim, e esta no .gitignore.
const COPIA = path.join(RAIZ, ".prototipo");

// O erro do servidor, acumulado. Fica FORA da copia, que e apagada no fim --
// o log de uma tela que quebrou e justamente o que se quer ler depois.
const LOG_DO_SERVIDOR = path.join(RAIZ, "prototipos", "servidor.log");

// Modulos reais -> versoes de exemplo, aplicados so na copia temporaria.
const SUBSTITUICOES = {
  // A UNICA _ACTION_ TROCADA, e a razao mora no stub. A regra do gerador e
  // trocar `lib/dados/` e nunca `_actions`; esta e a excecao porque uma imagem
  // que JA EXISTE passou a depender dela -- `envio-do-mes.tsx` le quem aprova
  // na montagem desde a 0128, e ele e desenhado dentro de
  // `57f-social-encerrar-o-mes`. Sem o stub, a entrega nova degradaria uma
  // conferencia velha.
  "@/app/(interno)/painel/_actions/aprovadores": ["./scripts/prototipo/aprovadores.ts"],
  "@/lib/auth/dal": ["./scripts/prototipo/dal.ts"],
  "@/lib/auth/portal-administrativo": ["./scripts/prototipo/portal-administrativo.ts"],
  "@/lib/supabase/diagnostico": ["./scripts/prototipo/diagnostico.ts"],
  "@/lib/dados/clientes": ["./scripts/prototipo/clientes.ts"],
  "@/lib/dados/equipe": ["./scripts/prototipo/equipe.ts"],
  "@/lib/dados/acessos": ["./scripts/prototipo/acessos.ts"],
  "@/lib/dados/fluxo-do-cliente": ["./scripts/prototipo/fluxo-do-cliente.ts"],
  "@/lib/dados/vertentes": ["./scripts/prototipo/vertentes.ts"],
  "@/lib/dados/escopo": ["./scripts/prototipo/escopo.ts"],
  "@/lib/dados/notas-fiscais": ["./scripts/prototipo/notas-fiscais.ts"],
  "@/lib/dados/novidades": ["./scripts/prototipo/novidades.ts"],
  "@/lib/dados/tasks": ["./scripts/prototipo/tasks.ts"],
  "@/lib/dados/minhas-tasks": ["./scripts/prototipo/minhas-tasks.ts"],
  "@/lib/dados/pauta-da-equipe": ["./scripts/prototipo/pauta-da-equipe.ts"],
  "@/lib/dados/rotinas": ["./scripts/prototipo/rotinas.ts"],
  "@/lib/dados/workflows": ["./scripts/prototipo/workflows.ts"],
  "@/lib/dados/recorrencias": ["./scripts/prototipo/recorrencias.ts"],
  "@/lib/dados/aprovacoes": ["./scripts/prototipo/aprovacoes.ts"],
  "@/lib/dados/portal-aprovacoes": ["./scripts/prototipo/portal-aprovacoes.ts"],
  "@/lib/dados/portal": ["./scripts/prototipo/portal.ts"],
  "@/lib/dados/posts": ["./scripts/prototipo/posts.ts"],
  "@/lib/dados/social-flows": ["./scripts/prototipo/social-flows.ts"],
  "@/lib/dados/social-media": ["./scripts/prototipo/social-media.ts"],
  "@/lib/dados/relatorio-do-social": ["./scripts/prototipo/relatorio-do-social.ts"],
  "@/lib/dados/conteudo": ["./scripts/prototipo/conteudo.ts"],
  "@/lib/dados/campanhas": ["./scripts/prototipo/campanhas.ts"],
  "@/lib/dados/calendario": ["./scripts/prototipo/calendario.ts"],
  "@/lib/dados/disponibilidade": ["./scripts/prototipo/disponibilidade.ts"],
  "@/lib/dados/notificacoes": ["./scripts/prototipo/notificacoes.ts"],
  "@/lib/dados/sugestoes": ["./scripts/prototipo/sugestoes.ts"],
  "@/lib/dados/tarefas-registradas": [
    "./scripts/prototipo/tarefas-registradas.ts",
  ],
  "@/lib/dados/relatorios": ["./scripts/prototipo/relatorios.ts"],
  "@/lib/dados/demandas-do-portal": ["./scripts/prototipo/demandas-do-portal.ts"],
  "@/lib/dados/portais-de-clientes": ["./scripts/prototipo/portais-de-clientes.ts"],
  "@/lib/dados/home": ["./scripts/prototipo/home.ts"],
  "@/lib/dados/metricas": ["./scripts/prototipo/metricas.ts"],
  "@/lib/dados/auditoria": ["./scripts/prototipo/auditoria.ts"],
  "@/components/shared/atualizacao-ao-vivo": ["./scripts/prototipo/atualizacao-ao-vivo.tsx"],
  "@/lib/reports/weekly": ["./scripts/prototipo/weekly.ts"],
  "@/lib/dados/full-days": ["./scripts/prototipo/full-days.ts"],
  "@/lib/dados/financeiro": ["./scripts/prototipo/financeiro.ts"],
  "@/lib/dados/academy": ["./scripts/prototipo/academy.ts"],
  "@/lib/dados/recomendacoes": ["./scripts/prototipo/recomendacoes.ts"],
  "@/lib/dados/solicitacoes": ["./scripts/prototipo/solicitacoes.ts"],
  "@/lib/dados/comodatos": ["./scripts/prototipo/comodatos.ts"],
  "@/lib/dados/biblioteca-de-marca": ["./scripts/prototipo/biblioteca-de-marca.ts"],
  "@/lib/dados/feedback": ["./scripts/prototipo/feedback.ts"],
  // A BUSCA ENTRA AQUI PORQUE A PALETA ABRE DE QUALQUER TELA: o campo mora
  // na topbar do layout, e sem o stub a acao chamaria o Supabase de dentro
  // de uma rodada em que o dominio das consultas e `.invalid`.
  "@/lib/dados/busca": ["./scripts/prototipo/busca.ts"],
  // O TOUR ENTRA AQUI PELA MESMA RAZAO DA BUSCA: ele mora no LAYOUT, e sem o
  // stub toda tela do prototipo chamaria o Supabase num dominio `.invalid`.
  // E o padrao do stub e "ja fez": com lista vazia, as cento e cinquenta telas
  // sairiam com um dialogo de boas-vindas por cima.
  "@/lib/dados/tour": ["./scripts/prototipo/tour.ts"],
  "@/lib/dados/primeiros-passos": ["./scripts/prototipo/primeiros-passos.ts"],
  // O ACESSO RAPIDO (0142), e sao DOIS caminhos num arquivo so: a LEITURA, que
  // a tela Inicio faz, e a ACTION, que o gravador do layout chama em toda
  // tela. A action e o segundo stub de _action_ do gerador, e a razao e a dos
  // stubs da busca e do tour -- ela mora no LAYOUT, entao sem ele as cento e
  // cinquenta telas fariam um POST ao Supabase num dominio `.invalid`.
  "@/lib/dados/visitas": ["./scripts/prototipo/visitas.ts"],
  "@/app/(interno)/painel/_actions/visitas": ["./scripts/prototipo/visitas.ts"],
};

const log = (msg) => console.log(`  ${msg}`);

function executar(comando, args, opcoes = {}) {
  return new Promise((ok, falhou) => {
    const p = spawn(comando, args, { stdio: "pipe", ...opcoes });
    let saida = "";
    p.stdout?.on("data", (d) => (saida += d));
    p.stderr?.on("data", (d) => (saida += d));
    p.on("close", (codigo) =>
      codigo === 0 ? ok(saida) : falhou(new Error(`${comando} falhou:\n${saida.slice(-2500)}`)),
    );
  });
}

async function esperarNoAr(url, tentativas = 60, servidor) {
  for (let i = 0; i < tentativas; i++) {
    // Se o processo nem chegou a subir, esperar sessenta segundos so atrasa a
    // noticia. O motivo real esta aqui, e e ele que precisa aparecer.
    if (servidor?.falhouAoSubir) {
      throw new Error(`O servidor nao subiu: ${servidor.falhouAoSubir.message}`);
    }
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (r.status < 500) return;
    } catch {
      /* ainda subindo */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`O servidor nao respondeu em ${url}`);
}

/**
 * Acha o Chromium. O launch() padrao do Playwright resolve na maioria das
 * maquinas; em ambientes com PLAYWRIGHT_BROWSERS_PATH proprio, procuramos o
 * executavel na mao.
 */
async function abrirNavegador(chromium) {
  // O `locale: "pt-BR"` do newPage NAO alcanca o <input type="date">: o campo
  // e pintado pelo proprio Chromium, que le o formato do ambiente do processo,
  // nao da pagina. Sem isto a data sai 09/22/2026 nas imagens -- formato
  // americano numa tela que o usuario revisa para aprovar, o que faz parecer
  // bug do produto quando e so da captura. No navegador de quem usa, no
  // Brasil, o campo ja sai 22/09/2026.
  const ambiente = { ...process.env, LANG: "pt_BR.UTF-8", LC_ALL: "pt_BR.UTF-8" };

  try {
    return await chromium.launch({ env: ambiente });
  } catch (erro) {
    const base = process.env.PLAYWRIGHT_BROWSERS_PATH;
    if (base && existsSync(base)) {
      for (const pasta of readdirSync(base)) {
        const candidato = path.join(base, pasta, "chrome-linux", "chrome");
        if (existsSync(candidato)) {
          return chromium.launch({ executablePath: candidato, env: ambiente });
        }
      }
    }
    throw new Error(
      `Nao foi possivel abrir o Chromium. Instale com: npx playwright install chromium\n\n${erro.message}`,
    );
  }
}

/**
 * Perfis usados nas capturas.
 *
 * `funcao` existe porque perfil de acesso e funcao na agencia sao coisas
 * separadas, e o produto depende disso: um colaborador do Atendimento cria
 * task, um de Social Media nao. Sem os dois, nao daria para mostrar a
 * diferenca em imagem.
 */
const PERFIS = {
  socio: { role: "socio" },
  desenvolvedor: { role: "desenvolvedor" },
  colaborador: { role: "colaborador", funcao: "Atendimento" },
  "colaborador-social": { role: "colaborador", funcao: "Social Media" },
  // QUEM NAO TEM ETAPA NENHUMA. Entra como PERFIL pela mesma razao do primeiro
  // acesso: o gerador ja sobe um servidor por perfil, e a tela vazia precisava
  // de uma imagem -- ela e o estado em que a queixa de hierarquia aparecia.
  "colaborador-sem-trabalho": { role: "colaborador", funcao: "Redator" },
  // AS DUAS PESSOAS DO TOUR, e sao duas porque sao dois estados que nao cabem
  // na mesma tela: o dialogo de boas-vindas cobre o bloco "Primeiros passos"
  // que ele mesmo cita. A funcao e o discriminador (o stub de `dal.ts` a le),
  // e `Design` e `Audiovisual` entram por eliminacao -- as outras tres ja
  // estao tomadas, e `colaborador-primeiro-acesso` ja quer dizer outra coisa
  // aqui: quem nao trocou a senha provisoria.
  "colaborador-recem-chegada": { role: "colaborador", funcao: "Design" },
  "colaborador-ambientando": { role: "colaborador", funcao: "Audiovisual" },
  // Quem acabou de ser cadastrado e ainda nao trocou a senha provisoria. E um
  // PERFIL e nao um parametro de tela porque o gerador ja sobe um servidor por
  // perfil -- assim nao inventa um mecanismo novo para uma tela so.
  "colaborador-primeiro-acesso": {
    role: "colaborador",
    funcao: "Atendimento",
    senhaProvisoria: true,
  },
  // A gestao abrindo /portal: ve a escolha de qual portal abrir, e nao o
  // portal do proprio cliente. Entra como PERFIL pela mesma razao do primeiro
  // acesso -- o gerador ja sobe um servidor por perfil.
  "socio-no-portal": { role: "socio", portalComoEquipe: true },
  // O COLABORADOR abrindo o portal de um cliente, que passou a ser permitido
  // junto com a entrada na Principal. Ele existe por UMA imagem, e ela e a
  // unica prova de que a guarda caiu: a barra lateral diz que o item esta la,
  // e isto diz que o destino ABRE. Sem ela, um `forbidden()` que voltasse
  // deixaria o item apontando para um 403 -- o chip de "Demandas" de Minhas
  // Tasks pela segunda vez. (A checagem de 403 do gerador e de mao dupla pelo
  // NOME da tela, entao uma tela sem "403" no nome que leve 403 reprova.)
  "colaborador-no-portal": { role: "colaborador", portalComoEquipe: true },
};

function subirServidor(perfil, extra = {}) {
  const { role, funcao, senhaProvisoria, portalComoEquipe } =
    PERFIS[perfil] ?? PERFIS.socio;

  // O binario pelo caminho, e nao `npx`: numa rodada de noventa telas, com o
  // Chromium e o servidor disputando memoria, o `spawn("npx", ...)` falhou com
  // ENOENT no quinto reinicio -- o npx precisa se resolver no PATH toda vez, e
  // sob pressao isso nao e garantido.
  //
  // O binario mora no node_modules do PROJETO, nao no da copia: a copia nao
  // instala nada, e resolve subindo um nivel (ela vive dentro da raiz, e e por
  // isso que funciona). Procurar dentro dela deixava esta busca sempre vazia e
  // o `npx` de volta -- um conserto que nao consertava nada.
  const daRaiz = path.join(RAIZ, "node_modules", ".bin", "next");
  const daCopia = path.join(COPIA, "node_modules", ".bin", "next");
  const binario = existsSync(daCopia) ? daCopia : existsSync(daRaiz) ? daRaiz : "npx";
  const argumentos =
    binario === "npx"
      ? ["next", "start", "--port", String(PORTA)]
      : ["start", "--port", String(PORTA)];

  const filho = spawn(binario, argumentos, {
    cwd: COPIA,
    // O ERRO DO SERVIDOR VAI PARA UM ARQUIVO, e nao para /dev/null.
    //
    // Com "ignore", uma pagina que estoura no servidor vira uma imagem da
    // tela "This page couldn't load" e mais nada -- a rodada termina verde,
    // a imagem sai, e o rastro que diria QUAL linha quebrou foi jogado fora.
    // Foi exatamente o que aconteceu com Gestao de Pessoas: o usuario levou
    // o 500 na producao e a imagem daqui mostrava o mesmo erro, sem causa.
    //
    // O `capturar` le a ponta deste arquivo quando a pagina volta 500, e o
    // resumo do fim imprime junto com o nome da tela.
    stdio: ["ignore", "ignore", openSync(LOG_DO_SERVIDOR, "a")],
    detached: true,
    env: {
      ...process.env,
      // O `extra` da tela vem DEPOIS do ambiente herdado, e e o que permite
      // uma tela pedir um estado que os dados de prototipo nao mostram por
      // conta propria -- o feed vazio das Recomendacoes e o primeiro caso.
      ...extra,
      PROTOTIPO_ROLE: role,
      PROTOTIPO_FUNCAO: funcao ?? "",
      PROTOTIPO_SENHA_PROVISORIA: senhaProvisoria ? "1" : "",
      PROTOTIPO_PORTAL_EQUIPE: portalComoEquipe ? "1" : "",
    },
  });

  // SEM ISTO, um `spawn` que falha derruba a rodada inteira por um caminho que
  // nenhum try alcanca: o 'error' de um ChildProcess sem tratador vira excecao
  // nao capturada e mata o processo -- o `finally` nao roda, a copia temporaria
  // fica para tras e as telas que faltavam se perdem sem o resumo dizer quais.
  // Foi exatamente o que aconteceu. Com o tratador, a falha vira um erro comum
  // que `esperarNoAr` reporta com o motivo.
  filho.on("error", (erro) => {
    filho.falhouAoSubir = erro;
  });

  return filho;
}

/** O tamanho atual do log, para ler so o que vier depois. */
function tamanhoDoLog() {
  try {
    return statSync(LOG_DO_SERVIDOR).size;
  } catch {
    return 0;
  }
}

/** As primeiras linhas uteis escritas no log a partir de `desde`. */
function rastroDesde(desde) {
  let texto = "";
  try {
    const fd = openSync(LOG_DO_SERVIDOR, "r");
    const tamanho = Math.max(0, tamanhoDoLog() - desde);
    const buffer = Buffer.alloc(tamanho);
    readSync(fd, buffer, 0, tamanho, desde);
    closeSync(fd);
    texto = buffer.toString("utf8");
  } catch {
    return "(sem log)";
  }

  // As linhas que interessam sao as do erro, nao o cabecalho do Next nem as
  // de requisicao. A primeira linha com "Error" ancora o resto.
  const linhas = texto.split("\n").filter((l) => l.trim());
  const inicio = linhas.findIndex((l) => /Error|error:|\bat\s/.test(l));
  return (inicio >= 0 ? linhas.slice(inicio) : linhas).slice(0, 12).join("\n      ");
}

function encerrar(servidor) {
  if (!servidor?.pid) return;
  try {
    process.kill(-servidor.pid);
  } catch {
    /* ja encerrou */
  }
}

// ---------------------------------------------------------------------------

let servidor;

try {
  const { chromium } = await import("playwright");

  log("preparando a copia temporaria do projeto...");
  // O log comeca vazio: um rastro da rodada passada leria como desta.
  rmSync(LOG_DO_SERVIDOR, { force: true });
  await rm(COPIA, { recursive: true, force: true });
  await mkdir(COPIA, { recursive: true });
  await mkdir(SAIDA_HTML, { recursive: true });

  for (const item of ["src", "public", "scripts", "next.config.ts", "postcss.config.mjs", "package.json"]) {
    await cp(path.join(RAIZ, item), path.join(COPIA, item), { recursive: true });
  }

  // Rotas que existem so no prototipo, como a que dispara a tela de 403.
  await cp(path.join(RAIZ, "scripts", "prototipo", "extras"), path.join(COPIA, "src", "app"), {
    recursive: true,
  });

  // O E-BOOK INTERATIVO ENTRA SO NA COPIA, e e a mesma razao do codigo que
  // pula o login: em producao ele mora no bucket PRIVADO e sai por URL
  // assinada -- posto em `public/` do app publicado, ele ficaria num endereco
  // que qualquer pessoa abre, que e exatamente o que a 0102 existe para
  // evitar. Aqui ele serve o iframe da tela de leitura.
  //
  // E E O ARQUIVO DE VERDADE, nao um arquivo de exemplo: a tela nova e um
  // quadro com a pagina inteira dentro, e um stand-in de dez linhas fotografa
  // a moldura em vez do conteudo.
  await cp(
    path.join(RAIZ, "arquivos", "operacoes-criacao.html"),
    path.join(COPIA, "public", "exemplos", "operacoes-criacao.html"),
  );

  // E O `frame-ancestors` AFROUXA SO NA COPIA, pela mesma razao do codigo que
  // pula o login. Em producao o e-book vem do dominio do Storage, que nao manda
  // esse header; aqui ele vem da PROPRIA origem, e `frame-ancestors 'none'`
  // -- que existe para ninguem embutir o Full Hub num iframe -- recusa o
  // quadro. Trocar por `'self'` na copia e o que permite fotografar a tela sem
  // mexer no header que protege o app publicado.
  const configDaCopia = path.join(COPIA, "next.config.ts");
  await writeFile(
    configDaCopia,
    (await readFile(configDaCopia, "utf8")).replace(
      `"frame-ancestors 'none'"`,
      `"frame-ancestors 'self'"`,
    ),
  );

  // O proxy e carregado pelo Next por caminho fixo, e nao por apelido, entao a
  // substituicao dele e uma copia por cima. Sem isso /login redirecionaria
  // para /painel e as telas publicas nao dariam para fotografar.
  await cp(
    path.join(RAIZ, "scripts", "prototipo", "proxy-raiz.ts"),
    path.join(COPIA, "src", "proxy.ts"),
  );

  const tsconfig = JSON.parse(await readFile(path.join(RAIZ, "tsconfig.json"), "utf8"));
  tsconfig.compilerOptions.paths = { ...SUBSTITUICOES, ...tsconfig.compilerOptions.paths };
  await writeFile(path.join(COPIA, "tsconfig.json"), JSON.stringify(tsconfig, null, 2));

  // O dominio .invalid nunca resolve, e de proposito: as poucas consultas que
  // escapam das substituicoes falham na hora, em vez de segurar a captura
  // esperando um servidor que nao existe.
  //
  // AS TRES DO DRIVE SAO DE MENTIRA E PRECISAM ESTAR AQUI. O botao "Criar no
  // Drive" so aparece quando `driveConfigurado()` responde sim, e ele nao
  // olha o conteudo -- so se as tres existem. Sem elas, a imagem do detalhe
  // da demanda sairia sem o botao e a conferencia visual seria de uma tela
  // que ninguem vai ver.
  //
  // Nada aqui chega ao Google: o clique nao e exercitado, e a chave nao e uma
  // chave. A de e-mail fica DE FORA de proposito -- `RESEND_API_KEY`
  // preenchida faria o envio ser tentado de verdade, e a trava que impede
  // isso e a do proximo bloco, nao esta.
  await writeFile(
    path.join(COPIA, ".env.local"),
    'NEXT_PUBLIC_SUPABASE_URL="https://exemplo.invalid"\n' +
      'NEXT_PUBLIC_SUPABASE_ANON_KEY="chave-de-exemplo"\n' +
      'GOOGLE_SERVICE_ACCOUNT_EMAIL="exemplo@exemplo.invalid"\n' +
      'GOOGLE_PRIVATE_KEY="nao-e-uma-chave"\n' +
      'GOOGLE_DRIVE_ID="pasta-de-exemplo"\n',
  );

  log("compilando...");
  await executar("npx", ["next", "build"], { cwd: COPIA });

  // Com filtro, a pasta e preservada: apagar levaria junto as telas que nao
  // foram pedidas, e o filtro existe justamente para nao regerar aquelas.
  if (!process.env.PROTOTIPO_SO) {
    await rm(SAIDA, { recursive: true, force: true });
    // E A PASTA VOLTA NA MESMA LINHA DE PENSAMENTO, senao a rodada COMPLETA
    // morre aqui -- e morre de um jeito que a filtrada nunca reproduz.
    //
    // O `rm` acima leva `prototipos/` inteira, inclusive o `html/` que a
    // preparacao criou vinte linhas atras e o `servidor.log` que o proximo
    // passo abre com `openSync(..., "a")`. `openSync` nao cria diretorio: o
    // servidor subia e estourava com um ENOENT falando de um arquivo de log,
    // tres passos depois da causa.
    //
    // E SO A RODADA COMPLETA PASSA POR AQUI -- com `PROTOTIPO_SO` a pasta e
    // preservada de proposito. Entao o defeito sobreviveu a todas as rodadas
    // filtradas, que sao as que se faz no dia a dia, e so aparecia em quem
    // pedisse as noventa e poucas telas de uma vez. Uma verificacao que so
    // funciona no modo que ninguem usa e uma verificacao que ninguem faz.
    await mkdir(SAIDA_HTML, { recursive: true });
  }
  let navegador = await abrirNavegador(chromium);

  // PROTOTIPO_SO=45,64 regera so as telas cujo nome contem um desses pedacos.
  //
  // Existe porque um seletor que morreu custa uma rodada inteira para ser
  // reconferido: dez minutos para ver duas imagens. Sem o filtro, a saida
  // barata e nao reconferir -- e foi assim que um seletor obsoleto sobreviveu
  // um sprint.
  //
  // A SAIDA NAO E APAGADA quando o filtro esta ligado: o `rm` de
  // `prototipos/` levaria junto as oitenta e poucas que nao foram pedidas.
  const filtro = (process.env.PROTOTIPO_SO ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  const TELAS_A_TIRAR = filtro.length
    ? TELAS.filter((t) => filtro.some((p) => t.nome.includes(p)))
    : TELAS;

  if (filtro.length) {
    if (TELAS_A_TIRAR.length === 0) {
      throw new Error(`PROTOTIPO_SO=${filtro.join(",")} nao casou com nenhuma tela.`);
    }
    log(`so ${TELAS_A_TIRAR.length} tela(s): ${TELAS_A_TIRAR.map((t) => t.nome).join(", ")}`);
  }

  // Agrupa por perfil E PELO AMBIENTE PEDIDO, para reiniciar o servidor o
  // mínimo possível. O ambiente entra na chave porque ele muda o que o
  // servidor serve: duas telas do mesmo perfil com `env` diferente precisam
  // de dois servidores, e uma chave só de perfil daria a segunda imagem com
  // os dados da primeira -- sem erro nenhum.
  const chaveDo = (tela) =>
    `${tela.role ?? "socio"}|${JSON.stringify(tela.env ?? {})}`;
  const grupos = [...new Set(TELAS_A_TIRAR.map(chaveDo))];

  // Telas que nao sairam. A rodada segue mesmo assim -- e o resumo no fim diz
  // quais faltaram, para ninguem achar que `prototipos/` esta completo.
  const perdidas = [];

  // Telas que sairam, mas sem o clique que deveriam mostrar. Nao e falha da
  // rodada -- a imagem existe --, e por isso mesmo some no meio de noventa
  // linhas de log. Repetido no fim, vira uma lista curta que da para conferir.
  const semClique = [];

  // Telas que responderam 500. A imagem sai, e e a da pagina de erro -- por
  // isso elas viram lista propria, com o rastro do servidor junto.
  const quebradas = [];

  // ------------------------------------------------------------------------
  // TELAS QUE RESPONDERAM 403, e esta e a familia do 500 com a cara boa.
  //
  // `forbidden()` renderiza com SUCESSO: a imagem sai, com o nome do modulo
  // no `<title>` e a tela de acesso negado no corpo. A rodada termina dizendo
  // "Pronto", e quem abre a imagem precisa conhecer a peca nova para notar
  // que ela nao esta ali. Foi o que custou uma rodada no Sprint 3M: o convite
  // de micro-tour foi fotografado em `/painel/gestao-tasks`, que e `GESTAO`,
  // com uma persona colaboradora.
  //
  // E A CHECAGEM E DE MAO DUPLA, como a do `check:sprint9`: o nome da tela e
  // a declaracao. Quem QUER o 403 escreve `403` no nome -- as duas que
  // existem ja escreviam --, e uma tela assim que PARA de levar 403 tambem
  // reprova: sem o outro ramo, uma guarda que caisse deixaria para tras uma
  // imagem chamada "acesso negado" mostrando a tela liberada.
  //
  // MEDIDA COM DUAS MUTACOES, uma por ramo: devolvendo `83-tour-micro-convite`
  // a `/painel/gestao-tasks`, a lista nomeia a tela e diz para trocar a rota
  // ou o perfil; apontando `13-acesso-negado-403` para `/status`, a outra
  // lista nomeia ela e diz que a recusa nao acontece mais.
  const negadas = [];
  const liberadas = [];

  // ------------------------------------------------------------------------
  // TELAS QUE SAIRAM COM UM AVISO DE ERRO NA CARA, e esta e a falha que o
  // "sem o clique" NAO pega -- porque o clique DEU CERTO.
  //
  // `24-tasks-nova` clicava em "+ Nova task", que nao abre dialogo nenhum:
  // ele chama `criarRascunho()`, uma Server Action, e navega para a demanda
  // criada. O prototipo troca `lib/dados/` e NAO troca as actions, entao ela
  // ia ao Supabase sem credencial, falhava, e a imagem saia com o board e um
  // toast vermelho -- com o nome de uma tela que ela nao era, e sem uma linha
  // de aviso em lugar nenhum: o seletor casou, o clique aconteceu, o gerador
  // ficou satisfeito.
  //
  // E a mesma familia do 500 logo acima: la o servidor reclama, aqui quem
  // reclama e o navegador, e nos dois casos a imagem existe e mente. A regra
  // do produto diz que nenhuma escrita pode falhar em silencio; esta e a
  // versao dela para o gerador.
  const comErro = [];

  // ------------------------------------------------------------------------
  // VIOLACAO DE CSP, e ela e a razao de esta captura existir.
  //
  // Um Content-Security-Policy errado NAO derruba o build, nao aparece no
  // lint e nao quebra a pagina de um jeito obvio: ele bloqueia um recurso, o
  // navegador escreve uma linha no console, e a tela sai sem a fonte, sem o
  // estilo ou sem o websocket do Realtime. A imagem parece certa para quem
  // nao sabe o que deveria estar ali.
  //
  // E o mesmo modo de falha da classe de cor que o Tailwind nao conhece. A
  // diferenca e que aquela o `check:cores` pega lendo o codigo, e esta so
  // existe com um navegador de verdade carregando a pagina de verdade -- que
  // e exatamente o que este gerador ja faz noventa vezes por rodada.
  // ------------------------------------------------------------------------
  const violacoes = [];

  // ------------------------------------------------------------------------
  // ACESSIBILIDADE (Sprint 16, Parte F).
  //
  // O `eslint-plugin-jsx-a11y` ja roda no lint, e ele le JSX: pega o `img`
  // sem `alt` e o `onClick` numa `div`. O que ele NAO ve e a arvore montada --
  // dois elementos com o mesmo `id` vindos de componentes diferentes, um campo
  // cujo `label` aponta para um `id` que a renderizacao mudou, um botao que so
  // tem icone porque o texto ficou em `hidden`.
  //
  // Isso so existe com a pagina de pe, e a pagina de pe e exatamente o que
  // este gerador ja tem -- noventa vezes por rodada, nos cinco perfis.
  // ------------------------------------------------------------------------
  const acessibilidade = [];

  for (const grupo of grupos) {
    const doGrupo = TELAS_A_TIRAR.filter((t) => chaveDo(t) === grupo);
    const perfil = doGrupo[0].role ?? "socio";
    const extra = doGrupo[0].env ?? {};
    const comEnv = Object.keys(extra).length
      ? ` (${Object.keys(extra).join(", ")})`
      : "";

    log(`subindo o servidor como ${perfil}${comEnv}...`);
    servidor = subirServidor(perfil, extra);
    await esperarNoAr(`http://localhost:${PORTA}/login`, 60, servidor);

    for (const tela of doGrupo) {
      // Uma tela que estoura NAO derruba a rodada inteira, pela mesma razao
      // que um seletor que nao casa nao derruba: a rodada leva dez minutos, e
      // perde-la na tela 78 de 90 joga fora as 77 que ja tinham saido. O que
      // falhou vai para `perdidas` e aparece no resumo do fim, com codigo de
      // saida diferente de zero -- falta em silencio seria pior que a queda.
      try {
        await capturar(tela);
      } catch (erro) {
        perdidas.push(`${tela.nome}: ${erro.message.split("\n")[0]}`);
        log(`  ${tela.nome}.png  NAO SAIU (${erro.message.split("\n")[0]})`);
        // "Target page, context or browser has been closed" e o Chromium
        // morrendo (memoria, quase sempre). Sem reabrir, todas as telas
        // seguintes falhariam pelo mesmo motivo e o resumo culparia as
        // erradas.
        if (!navegador.isConnected()) {
          log("  o Chromium caiu; reabrindo...");
          navegador = await abrirNavegador(chromium);
        }
      }
    }

    encerrar(servidor);
    servidor = undefined;

    async function capturar(tela) {
      const pagina = await navegador.newPage({
        viewport: { width: tela.largura, height: tela.altura },
        deviceScaleFactor: 2,
        colorScheme: tela.tema === "escuro" ? "dark" : "light",
        locale: "pt-BR",
      });

      if (tela.menu) {
        await pagina.addInitScript(
          (estado) => localStorage.setItem("full-hub:menu", estado),
          tela.menu,
        );
      }

      // O console do navegador, so o que interessa. `pageerror` pega excecao
      // que escapou; `console` com type "error" pega a linha que o Chromium
      // escreve quando o CSP bloqueia alguma coisa.
      const doConsole = (texto) => {
        if (/Content Security Policy|Refused to (load|connect|execute|apply)/i.test(texto)) {
          violacoes.push({ tela: tela.nome, linha: texto.split("\n")[0].slice(0, 200) });
        }
      };
      pagina.on("console", (m) => {
        if (m.type() === "error") doConsole(m.text());
      });
      pagina.on("pageerror", (e) => doConsole(String(e.message ?? e)));

      const antesDoLog = tamanhoDoLog();
      const resposta = await pagina.goto(`http://localhost:${PORTA}${tela.rota}`, {
        waitUntil: "networkidle",
      });

      // UMA TELA QUE ESTOURA NO SERVIDOR NAO PODE SAIR VERDE. Ela vira uma
      // imagem da pagina "This page couldn't load", e sem esta checagem a
      // rodada termina dizendo "Pronto" -- com noventa imagens, ninguem abre
      // a que quebrou. O rastro sai do log do servidor, so a parte escrita
      // DEPOIS deste goto: o arquivo acumula a rodada inteira.
      const codigoDaTela = resposta?.status() ?? 200;
      if (codigoDaTela >= 500) {
        quebradas.push({ nome: tela.nome, rastro: rastroDesde(antesDoLog) });
      }
      const queria403 = tela.nome.includes("403");
      if (codigoDaTela === 403 && !queria403) negadas.push(tela.nome);
      if (codigoDaTela !== 403 && queria403) liberadas.push(tela.nome);

      // Algumas telas só aparecem depois de um clique -- uma aba, um diálogo.
      // O app roda de verdade aqui, então o Radix responde normalmente.
      let faltou = null;
      if (tela.clicar) {
        // Uma lista de seletores quando a tela precisa de mais de um clique --
        // abrir a aba antes do dialogo, por exemplo.
        //
        // Um seletor que nao casa NAO derruba a geracao inteira: ele avisa e a
        // tela sai sem o clique. Uma rodada completa leva dez minutos, e
        // perde-la por causa de um nome de botao que mudou custa caro demais.
        //
        // DUAS TENTATIVAS, E ORCAMENTO LARGO. Com 8 segundos e uma tentativa
        // so, duas rodadas seguidas falhavam em telas DIFERENTES -- sinal de
        // que o limite era a maquina, nao o seletor. O servidor serve a rota
        // pela primeira vez enquanto o Chromium tira um screenshot em escala
        // 2, e a hidratacao chega depois do prazo. Um aviso que as vezes
        // aparece e pior que nenhum: ensina a ignorar todos, e foi assim que
        // um seletor morto de verdade (a aba "Financeiro Pessoal" de Meu
        // Perfil) sobreviveu um sprint inteiro.
        for (const passo of Array.isArray(tela.clicar) ? tela.clicar : [tela.clicar]) {
          let deu = false;
          for (const tentativa of [1, 2]) {
            try {
              await pagina.click(passo, { timeout: 15000 });
              await pagina.waitForTimeout(250);
              deu = true;
              break;
            } catch {
              // Entre as duas, deixa a pagina assentar: o que costuma faltar e
              // hidratacao, e ela chega sozinha.
              if (tentativa === 1) await pagina.waitForTimeout(1500);
            }
          }
          if (!deu) {
            faltou = passo;
            break;
          }
        }
        await pagina.waitForTimeout(400);
      }

      // ---------------------------------------------------------------------
      // `digitar` EXISTE POR CAUSA DA PALETA DE BUSCA (0073), que e a primeira
      // tela do produto em que o clique nao basta: ela abre vazia, dizendo
      // "digite ao menos 2 letras", e uma imagem dela sem texto fotografa o
      // estado que menos interessa. O que precisa ser conferido e a lista
      // agrupada, o realce do trecho que casou e o "e mais N" do corte.
      //
      // O DEBOUNCE E A RAZAO DA ESPERA. A busca tem 300ms de pausa por
      // desenho: sem esperar mais que isso, a imagem sai com o rodinha de
      // carregando -- que passaria como se fosse a tela pronta.
      // ---------------------------------------------------------------------
      if (tela.digitar) {
        const { onde, texto } = tela.digitar;
        try {
          await pagina.fill(onde, texto, { timeout: 15000 });
          await pagina.waitForTimeout(1200);
        } catch {
          faltou = faltou ?? `${onde} (digitar)`;
        }
      }

      if (tela.clicar || tela.digitar) {
        // O sonner marca o toast com `data-type`. So o de ERRO conta: um
        // "salvo" verde e o desfecho certo de varias destas telas.
        const erro = await pagina
          .locator('[data-sonner-toast][data-type="error"]')
          .first()
          .textContent({ timeout: 1000 })
          .catch(() => null);
        if (erro) comErro.push(`${tela.nome}: ${erro.trim().slice(0, 120)}`);
      }

      try {
        // `semRolagem` captura SO a janela, sem costurar a pagina inteira.
        //
        // POR QUE ISSO PRECISA EXISTIR: `fullPage` ROLA a pagina para montar a
        // imagem, e o Select do Radix FECHA AO ROLAR. O clique acontecia, a
        // lista abria, a rolagem fechava, e a imagem saia com o campo fechado
        // -- sem aviso nenhum, porque o clique tinha dado certo. Toda tela de
        // lista suspensa aberta era impossivel de conferir, e dava para olhar
        // a imagem e concluir que o componente estava quebrado.
        //
        // Dialogo nao sofre disso (nao fecha ao rolar), e por isso so as telas
        // de lista suspensa precisam da marca.
        // E A ROLAGEM VOLTA AO TOPO ANTES DE CAPTURAR, nas telas de pagina
        // inteira. O `fullPage` do Playwright nao rola mais para costurar --
        // ele captura alem da janela de uma vez --, e por isso o que e
        // `fixed` (a barra lateral, a topbar) e desenhado na ROLAGEM
        // CORRENTE. Numa tela cujo `clicar` esta no pe da pagina, o Playwright
        // rola ate o alvo para clicar, e a imagem sai com a busca e o menu
        // atravessados no meio do conteudo -- que le como defeito, e nao como
        // o que e. Foi a imagem de `20o-campanha-peca-recusada` que mostrou.
        //
        // As de `semRolagem` ficam de fora de proposito: elas capturam so a
        // janela, e rolar fecharia a lista suspensa que elas existem para
        // fotografar.
        if (!tela.semRolagem) {
          await pagina.evaluate(() => window.scrollTo(0, 0));
          await pagina.waitForTimeout(250);
        }

        await pagina.screenshot({
          path: path.join(SAIDA, `${tela.nome}.png`),
          fullPage: !tela.semRolagem,
        });

        // O HTML SAI JUNTO, e nao e sobra de depuracao.
        //
        // A imagem prova o layout e nada mais: ninguem le noventa PNGs atras
        // de uma palavra. Metade dos criterios do Sprint 9 diz o que a tela
        // NAO pode mostrar -- quiz, certificado, pontuacao --, e criterio que
        // diz "nao existe" so vale se alguem conferir toda vez.
        //
        // Com o HTML no disco, `scripts/verificar-9.mjs` varre o TEXTO
        // RENDERIZADO, nos dois perfis, sem subir servidor nenhum. E ele le o
        // que a pessoa ve: um `DateBadge` no codigo nao vira "badge" na tela,
        // e uma varredura de fonte acusaria o nome do componente.
        await writeFile(
          path.join(SAIDA_HTML, `${tela.nome}.html`),
          await pagina.content(),
          "utf8",
        );

        // ------------------------------------------------------------------
        // A VARREDURA, na pagina viva e DEPOIS do clique.
        //
        // Depois e o ponto: metade das telas so mostra o que interessa com um
        // dialogo aberto ou uma aba trocada, e e justamente em dialogo que os
        // problemas de foco e de rotulo aparecem. Varrer antes do clique seria
        // conferir a tela fechada e dizer que o dialogo esta bem.
        //
        // SO `serious` E `critical`. O corte existe para a lista ser lida: com
        // `moderate` junto, uma rodada traz dezenas de avisos de ordem de
        // titulo e a pessoa aprende a passar o olho -- e aprender a ignorar
        // esta lista e perder o `critical` que vier junto no mes que vem.
        // ------------------------------------------------------------------
        await pagina.addScriptTag({ content: await readFile(AXE, "utf8") });
        const achados = await pagina.evaluate(async () => {
          const r = await window.axe.run(document, {
            resultTypes: ["violations"],
            // O `region` reclama de todo conteudo fora de uma landmark, e o
            // que ele pega aqui e o portal do Radix -- o dialogo vive num
            // `div` no fim do `body`, por desenho da biblioteca. Um aviso que
            // a gente nao pode consertar e um aviso que ensina a ignorar.
            rules: { region: { enabled: false } },
          });
          return r.violations.flatMap((v) =>
            // UM ACHADO POR NÓ, até três por regra e por tela. Com um nó só,
            // duas causas na mesma tela viravam uma — e a segunda só aparecia
            // depois de a primeira ser consertada, numa rodada seguinte.
            v.nodes.slice(0, 3).map((n) => ({
              id: v.id,
              impacto: v.impact,
              descricao: v.help,
              quantos: v.nodes.length,
              exemplo: n.html?.slice(0, 120) ?? "",
              // SÓ PARA O ARQUIVO, nunca para o terminal. O `failureSummary`
              // do axe é o que responde "por que" — no `color-contrast` ele
              // traz as duas cores e a razão medida, que é a diferença entre
              // saber que a tela reprova e saber onde mexer. No terminal ele
              // seriam seis linhas por nó.
              resumo: n.failureSummary ?? "",
              alvo: Array.isArray(n.target) ? n.target.join(" ") : "",
            })),
          );
        });

        for (const a of achados) {
          if (a.impacto === "serious" || a.impacto === "critical") {
            acessibilidade.push({ tela: tela.nome, ...a });
          }
        }
      } finally {
        // Fecha mesmo quando o screenshot estoura. Sem isso, cada falha deixa
        // uma aba viva -- e memoria e justamente o que costuma derrubar o
        // Chromium no meio de uma rodada de noventa telas.
        await pagina.close().catch(() => {});
      }
      if (faltou) semClique.push(`${tela.nome}: ${faltou}`);
      log(faltou ? `  ${tela.nome}.png  (sem o clique: ${faltou})` : `  ${tela.nome}.png`);
    }
  }

  await navegador.close();

  if (comErro.length > 0) {
    console.error(`\n  ${comErro.length} tela(s) sairam com AVISO DE ERRO na tela:`);
    for (const linha of comErro) console.error(`    ${linha}`);
    console.error(
      "\n  O clique aconteceu e a acao falhou: a imagem existe e nao e a tela\n" +
        "  que o nome promete. Quase sempre e uma Server Action, que o\n" +
        "  prototipo NAO troca por exemplo -- entao ou a tela sai sem o clique,\n" +
        "  ou ela nao tem como existir aqui.",
    );
  }

  if (semClique.length > 0) {
    console.error(`\n  ${semClique.length} tela(s) sairam SEM o clique:`);
    for (const linha of semClique) console.error(`    ${linha}`);
    console.error(
      "\n  Se o mesmo seletor falha em duas rodadas seguidas, ele morreu --\n  a tela mudou e a lista TELAS nao acompanhou.",
    );
  }

  // ------------------------------------------------------------------------
  // O RESULTADO DA ACESSIBILIDADE, agrupado por REGRA e não por tela.
  //
  // É a mesma razão do agrupamento das violações de CSP: um rótulo que falta
  // num componente compartilhado falta nas noventa telas, e noventa linhas
  // iguais escondem a nonagésima primeira — que é outra coisa.
  // ------------------------------------------------------------------------
  if (acessibilidade.length > 0) {
    const porRegra = new Map();
    for (const a of acessibilidade) {
      if (!porRegra.has(a.id)) porRegra.set(a.id, { ...a, telas: [], exemplos: new Set() });
      const r = porRegra.get(a.id);
      r.telas.push(a.tela);
      // ATÉ TRÊS EXEMPLOS DISTINTOS, e não um. Uma regra só pode ter várias
      // causas diferentes -- `color-contrast` acusou primeiro a assinatura da
      // barra lateral e, depois de consertada, uma frase da tela de login com
      // outro par de cores. Com um exemplo só, a segunda causa fica escondida
      // atrás da primeira e a pessoa conserta uma achando que acabou.
      if (a.exemplo) r.exemplos.add(a.exemplo);
    }

    console.error(`\n  ${porRegra.size} problema(s) de acessibilidade:`);
    for (const [id, a] of porRegra) {
      console.error(`    [${a.impacto}] ${id} — ${a.descricao}`);
      console.error(`      ${a.telas.length} tela(s): ${a.telas.slice(0, 6).join(", ")}${a.telas.length > 6 ? ", …" : ""}`);
      for (const ex of [...a.exemplos].slice(0, 3)) console.error(`      ex.: ${ex}`);
      if (a.exemplos.size > 3) console.error(`      (e mais ${a.exemplos.size - 3} trecho(s) diferentes)`);
    }
    console.error(
      "\n  Só `serious` e `critical` entram nesta lista. O corte existe para\n" +
        "  ela ser lida: com os avisos leves junto, ninguém lê nenhum.",
    );

    // ----------------------------------------------------------------------
    // E A LISTA INTEIRA VAI PARA UM ARQUIVO.
    //
    // O terminal corta em três exemplos por regra e diz "e mais 32 trechos
    // diferentes" — o que é a decisão certa para ser lido e a errada para ser
    // consertado: quem vai atrás da causa precisa dos 32. Foi exatamente o
    // que aconteceu com o `color-contrast`: 131 nós, três exemplos na tela, e
    // a única forma de ver o resto era editar este arquivo.
    //
    // É a mesma razão pela qual o `check:sprint9` lê os dumps de HTML: a
    // imagem responde "está errado", o arquivo responde "onde".
    // ----------------------------------------------------------------------
    const relatorio = path.join(SAIDA, "acessibilidade.json");
    await writeFile(
      relatorio,
      JSON.stringify(
        [...porRegra].map(([id, a]) => ({
          regra: id,
          impacto: a.impacto,
          descricao: a.descricao,
          telas: a.telas,
          nos: acessibilidade
            .filter((x) => x.id === id)
            .map((x) => ({ tela: x.tela, alvo: x.alvo, html: x.exemplo, porque: x.resumo })),
        })),
        null,
        2,
      ),
      "utf8",
    );
    console.error(`  A lista inteira, com o motivo de cada nó: ${path.relative(RAIZ, relatorio)}`);

    process.exitCode = 1;
  } else if (!process.env.PROTOTIPO_SO) {
    // ----------------------------------------------------------------------
    // ZERO ACHADO APAGA O RELATÓRIO, e só na rodada COMPLETA.
    //
    // Sem esta linha o arquivo era escrito quando havia achado e deixado
    // intacto quando não havia — então o dia em que a lista zerasse,
    // `acessibilidade.json` continuaria no disco com os achados da semana
    // passada, com cara de atual. Quem o abrisse iria consertar o que já foi
    // consertado, e concluiria que a varredura não mede nada.
    //
    // É a armadilha da tabela de migrations pendentes do CLAUDE.md e a do
    // `onde-esta-o-banco.sql` parado na 0054: um arquivo cujo trabalho
    // inteiro é dizer "onde" não pode ficar para trás em silêncio.
    //
    // **E NÃO NA RODADA FILTRADA**, que é a outra metade da decisão: ali zero
    // quer dizer "zero nestas três telas", não "zero no produto". Apagar o
    // relatório da rodada completa por causa de um recorte de três telas
    // trocaria um arquivo velho por nenhum arquivo, que é pior.
    // ----------------------------------------------------------------------
    await rm(path.join(SAIDA, "acessibilidade.json"), { force: true });
  }

  if (violacoes.length > 0) {
    // AGRUPA POR LINHA, e nao por tela: um CSP que bloqueia a fonte bloqueia
    // em todas as noventa, e noventa linhas iguais escondem a nonagesima
    // primeira, que e outra coisa.
    const porLinha = new Map();
    for (const v of violacoes) {
      if (!porLinha.has(v.linha)) porLinha.set(v.linha, []);
      porLinha.get(v.linha).push(v.tela);
    }
    console.error(`\n  ${porLinha.size} violacao(oes) de CSP no navegador:`);
    for (const [linha, telas] of porLinha) {
      console.error(`    ${linha}`);
      console.error(`      em ${telas.length} tela(s): ${telas.slice(0, 3).join(", ")}${telas.length > 3 ? "..." : ""}`);
    }
    console.error(
      "\n  O CSP vive em next.config.ts. Uma diretiva faltando nao quebra o\n  build -- ela apaga um recurso da tela e escreve isto no console.",
    );
    process.exitCode = 1;
  }

  if (quebradas.length > 0) {
    console.error(`\n  ${quebradas.length} tela(s) responderam 500 -- a imagem e da pagina de erro:`);
    for (const q of quebradas) console.error(`    ${q.nome}\n      ${q.rastro}`);
    console.error(`\n  Log completo: ${path.relative(RAIZ, LOG_DO_SERVIDOR)}`);
    process.exitCode = 1;
  }

  if (negadas.length > 0) {
    console.error(
      `\n  ${negadas.length} tela(s) responderam 403 -- a imagem e a de acesso negado:`,
    );
    for (const n of negadas) console.error(`    ${n}`);
    console.error(
      "\n  A rota nao cabe no perfil que a tela pede. Troque um dos dois, ou\n  escreva 403 no nome se o acesso negado E o que a imagem mostra.",
    );
    process.exitCode = 1;
  }

  if (liberadas.length > 0) {
    console.error(
      `\n  ${liberadas.length} tela(s) tem 403 no nome e NAO levaram 403:`,
    );
    for (const l of liberadas) console.error(`    ${l}`);
    console.error(
      "\n  Ou a guarda da rota caiu, ou a tela mudou de proposito e o nome\n  ficou para tras afirmando uma recusa que nao acontece mais.",
    );
    process.exitCode = 1;
  }

  if (perdidas.length > 0) {
    console.error(`\n  ${perdidas.length} tela(s) nao sairam:`);
    for (const linha of perdidas) console.error(`    ${linha}`);
    console.error("\n  As demais estao em prototipos/.\n");
    process.exitCode = 1;
  } else {
    console.log(`\n  Pronto. As imagens estao em prototipos/\n`);
  }

  // ------------------------------------------------------------------------
  // A VERIFICACAO DO SPRINT 9 RODA AQUI, e so na rodada COMPLETA.
  //
  // Ela le o HTML que acabou de sair, entao este e o unico instante em que os
  // dumps existem e estao frescos. Deixa-la como comando separado seria
  // deixa-la para quem lembrar -- e criterio que diz "esta palavra nao
  // aparece" so vale se alguem conferir toda vez.
  //
  // Numa rodada parcial (PROTOTIPO_SO) os dumps das outras telas sao de
  // antes, e a checagem estouraria por uma tela que ninguem pediu. Ela sabe
  // recusar isso; o que nao pode e virar aviso que a pessoa aprende a ignorar.
  // ------------------------------------------------------------------------
  if (!process.env.PROTOTIPO_SO) {
    const verificacao = spawn(process.execPath, [path.join(RAIZ, "scripts", "verificar-9.mjs")], {
      stdio: "inherit",
    });
    const codigo = await new Promise((resolve) => verificacao.on("close", resolve));
    if (codigo !== 0) process.exitCode = 1;
  }
} catch (erro) {
  console.error(`\n  Falhou: ${erro.message}\n`);
  process.exitCode = 1;
} finally {
  encerrar(servidor);
  // PROTOTIPO_MANTER_COPIA=1 preserva .prototipo/ para capturar o HTML das
  // telas (e montar a versao clicavel). Fora disso a copia sempre some.
  if (!process.env.PROTOTIPO_MANTER_COPIA) {
    await rm(COPIA, { recursive: true, force: true });
  } else {
    console.log(`  Copia preservada em ${COPIA} (PROTOTIPO_MANTER_COPIA).`);
  }
}
