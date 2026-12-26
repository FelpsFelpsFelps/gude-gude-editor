// cima/blocos.js — a BIBLIOTECA DE BLOCOS da corrida vista de cima e as
// pistas OFICIAIS de cima.
//
// MONTAGEM LIVRE (pedido do usuário, 28/11, depois de testar a sequência):
// como no editor antigo, cada bloco fica solto no campo, com posição (x, y)
// e GIRO próprios, e os blocos se ENCAIXAM por ímã (a saída de um na entrada
// do outro). Conexão solta não é erro: para correr basta um COMEÇO e um FINAL.
// O caminho (Top 10 e parede da morte) segue os blocos encaixados a partir do
// COMEÇO e depois vai reto até o FINAL (igual ao editor antigo).
//
// Cada bloco gera a SUA geometria sozinho (tartaruga.js, começando na origem,
// virado para a direita): a entrada é sempre (0, 0) apontando para a direita
// e a saída é onde a tartaruga terminou. Dentro de cada bloco, as regras de
// sempre: paredes contínuas e arredondadas, força seguindo a geometria.
// Depois, cada um é girado e posto no lugar. Encaixados, a ponta da parede de
// um cai exatamente na do outro (cápsulas: sem quina na emenda).
//
// Formato (o MESMO das pistas do editor salvas pelo programa, modo "cima"):
//   { nome, tema, modo: "cima", blocos: [{ id, tipo, x, y, params: {..., giro} }] }
// Pistas antigas em SEQUÊNCIA (sem "giro" em nenhum bloco, como as oficiais
// abaixo e as salvas no editor em sequência): os blocos são encadeados um
// depois do outro, como antes.
//
// Bloco novo = uma entrada em BLOCOS: nome, grupo, icone, descricao, params,
// aplicar(tartaruga, params, contexto) e alcas(params) (as alças da tela).
// Ids de parâmetro: só minúsculas e _ (o programa recusa outros). Nunca
// apague um tipo que possa estar salvo (esconda com oculto: true).

import { PORTAL, Tartaruga, centroDoFunil3d, maximoDaMira, profundidadeDaLargada } from "./tartaruga.js";
import { ESPESSURA, GARGALO, RAIO as RAIO_DA_BOLINHA } from "./fisica.js";
import { ULTIMA_VERSAO_SEM_S_NO_PORTAL, versaoDepoisDe } from "./versao.js";

// O tema padrão (pedido do usuário, 28/11: o CLÁSSICO como fundo de tudo;
// antes era o Espacial). Pista sem tema usa este.
export const TEMA_DE_CIMA = "classico";
// (as abas da biblioteca do editor; nomes curtos e os SOLTOS à parte — pedido do usuário, 30/11)
export const GRUPOS = ["Base", "Pista", "Salas", "Peças", "Soltos"];

const opcao = (id, rotulo, opcoes, padrao) => ({ id, rotulo, opcoes, padrao });
// BOTÕES EMBAIXO DO BLOCO (regra do usuário, 28/11, para todos os blocos, os de
// agora e os futuros): as OPÇÕES de ligar/desligar, lado e sentido não ficam no
// painel — viram botões só com desenho embaixo do bloco escolhido, no editor.
// botao(...) = a opção que vai num botão (some do painel); o bloco lista os
// botões em "botoes": {desenho, ligado(p), clicar(p) → {param: valor}}.
const botao = (c) => ({ ...c, botao: true });
// as duas paredes de um trecho ("laterais": 0 as duas, 1 sem a 1ª, 2 sem a 2ª, 3 sem as duas)
const parede = (desenho, bit) => ({ desenho, ligado: (p) => !(p.laterais & bit), clicar: (p) => ({ laterais: p.laterais ^ bit }) });
const numero = (id, rotulo, min, max, passo, padrao, unidade = "px") => ({ id, rotulo, min, max, passo, padrao, unidade });
// BLOCOS SIMPLES (regra do usuário, 28/11, para TODOS os blocos, os de agora
// e os futuros): poucos controles, direto ao ponto (o que muda a cara do
// bloco: 1 a 3 no painel). O resto é FIXO: fixo(...) não aparece no painel
// nem vira alça, mas o valor salvo continua valendo.
const fixo = (c) => ({ ...c, fixo: true });
// A largura do corredor é AUTOMÁTICA (fixo): ao encaixar, o bloco pega a
// largura de quem vem antes. Quem muda a largura: a RETA, a CURVA (02/12, pedido
// do usuário: até 800, com barra e alças; a diferença para quem vem antes vira a
// transição em "S") e o Afunilado. Até 800 (era 600; 02/12: o Começo: Reto sai com 800).
export const CORREDOR_MAXIMO = 800;
// O CAMPO do editor (02/12, pedido do usuário): a pista inteira cabe em 32.000 × 32.000 px
export const TAMANHO_DO_CAMPO = 32000;
// TAMANHO DE 1 BOLINHA (03/12, pedido do usuário: "Reta / curva / ligação do
// tamanho 1 ser do tamanho de 1 bolinha só. Tamanho do funil poder ser menor"):
// a Reta, a Curva, a Ligação e o Afunilado vão até CORREDOR_MINIMO (40 = parede
// 10 + ~30 px livres: passa 1 bolinha, de 21). Os outros blocos continuam com
// mínimo 80: encaixados depois de um corredor de 40, começam nele e alargam no
// "S" da transição. O padrão (160) não muda. Pista com algo abaixo de 80 (ou
// Afunilado abaixo de 60) sai no FORMATO 7 do código (ver codigo.js).
export const CORREDOR_MINIMO = 40;
const corredor = (minimo = 80) => fixo(numero("corredor", "Largura do corredor", minimo, CORREDOR_MAXIMO, 10, 160));
const corredorComBarra = () => numero("corredor", "Largura do corredor", CORREDOR_MINIMO, CORREDOR_MAXIMO, 10, 160);
// TAMANHO FIXO (pedido do usuário, 28/11: "o próximo bloco inteiro escalonar
// pelo corredor anterior ficou ruim, as coisas saem do controle"): os blocos
// com forma própria (salões, Divisão/Junção, ROLETA, CANHÃO) têm SEMPRE o
// corredor de LARGURA_FIXA, não importa quem vem antes; encaixados num
// corredor de outra largura, a boca deles começa na largura de quem chega e
// afunila (ou alarga) até a deles (a transição em "S" da tartaruga). Os
// trechos de corredor (Reta, Curva, Zigue-zague, Funil, FINAL, ARCO)
// continuam seguindo a largura de quem vem antes.
export const LARGURA_FIXA = 160;
const LATERAIS = [[0, "Com paredes"], [1, "Sem a esquerda"], [2, "Sem a direita"], [3, "Sem paredes (ponte)"]];
const ABERTO_DA_RETA = [null, "esq", "dir", "ambos"];
// Alças: {param, ponto: [x, y] (no bloco), eixo: [ux, uy], fator} — arrastar
// a alça ao longo do eixo muda o parâmetro (fator 2: a largura, que cresce
// dos dois lados); {param, tipo: "angulo", ponto, centro, inicio, sentido}
const linear = (param, ponto, eixo, fator = 1) => ({ param, ponto, eixo, fator });
// a largura do corredor: uma alça de cada lado, no ponto x do bloco
const lados = (param, x, W, y = 0) => [linear(param, [x, y + W / 2], [0, 1], 2), linear(param, [x, y - W / 2], [0, -1], 2)];
const rd = (g) => (g * Math.PI) / 180;
// O GIRO PADRÃO (pedido do usuário, 28/11): as pistas já vêm inclinadas 30°
// para baixo, da esquerda para a direita (dá mais a impressão de ver de cima).
// Vale para as oficiais (encadear) e para os blocos novos do editor.
export const GIRO_PADRAO = 30;
// PONTA reta por dentro dos blocos que começam ou terminam inclinados (salão,
// funil, bifurcação, a boca do COMEÇO): o canto da parede fica DENTRO do
// bloco e é arredondado (na emenda entre dois blocos não há como arredondar:
// sobrava uma quina — visto em 28/11)
const PONTA = 80;
// Os pinos do Salão novo (04/12): raio 4 (sem o aro no desenho: ver PINO_SEM_ARO
// em desenho.js), um a cada 50 (× o GARGALO, como os de sempre)
const PINOS_PEQUENOS = { espaco: 50, raio: 4, espalhar: true };   // (espalhar: de parede a parede, 04/12 — ver espalharPinos)
// DESCIDA DA LARGADA (28/11, pedido do usuário: "um boostzinho no começo, como
// uma descida inicial"): m/s² a mais nas zonas do COMEÇO (a caixa e o trecho
// que afina até o corredor), somados à inclinação de sempre
export const LARGURA_DO_COMECO_RETO = 800;   // (= CORREDOR_MAXIMO: os blocos seguintes pegam essa largura)
export const ALARGAR_A_LARGADA = 13;   // px a mais de cada lado na caixa do Começo (= a folga nova 45 menos a antiga 32)
export const DESCIDA_DA_LARGADA = 7;   // (01/12, pedido do usuário: 4 → 7 — "na largada pode ser rápido mesmo"; o chão ficou 2,5)

// Os dois começos (Funil e Reto) são o "Começo" da pista (unico: "comeco")
export const ehComeco = (tipo) => !!BLOCOS[tipo] && BLOCOS[tipo].unico === "comeco";
export const BLOCOS = {
  comeco: {
    nome: "Começo: Funil", grupo: "Base", icone: "flag", unico: "comeco", semEntrada: true,
    descricao: "A largada: a caixa onde as bolinhas esperam atrás da porteira.",
    params: [
      // (02/12, pedido do usuário: o Funil sem barra de largura nem da saída —
      // ficam fixas; as pistas antigas guardam as delas — e com o COMPRIMENTO
      // do afunilado, no fim da lista: formato 4 do código quando muda)
      fixo(numero("largura", "Largura da largada", 400, 1400, 20, 800)),
      fixo(numero("corredor", "Largura do corredor", 80, 600, 10, 160)),
      fixo(opcao("saida", "Saída da largada", [[0, "Larga (afina devagar: quase sem fila)"], [1, "Funil (afunila na boca)"]], 0)),
      numero("comprimento", "Comprimento", 300, 3000, 10, 1500),
    ],
    aplicar(t, p, ctx) {
      const z0 = t.zonas.length;
      // (02/12, pedido do usuário: a caixa um pouco maior DOS LADOS também, para a
      // folga maior das paredes não tirar lugar; ver FOLGA_DA_LARGADA em fisica.js)
      const caixa = p.largura + 2 * ALARGAR_A_LARGADA;
      t.largada(caixa, profundidadeDaLargada(ctx.quantas, caixa), p.saida === 1 ? "funil" : "larga", p.comprimento); t.reta(PONTA);
      // a DESCIDA da largada: tudo o que o COMEÇO gerou puxa a mais (ver fisica.js)
      for (const z of t.zonas.slice(z0)) z.descida = DESCIDA_DA_LARGADA;
    },
    alcas: (p, g) => [linear("comprimento", [g.saida.p[0] - PONTA, 0], [1, 0])],
  },
  // COMEÇO RETO (02/12, pedidos do usuário: "igual o outro só que RETO, sem
  // afunilar"; largura FIXA de 800, igual ao Funil; só o comprimento da parte
  // reta muda): a caixa e a saída seguem retas com 800 (o bloco seguinte pega
  // essa largura).
  comeco_reto: {
    nome: "Começo: Reto", grupo: "Base", icone: "flag-2", unico: "comeco", semEntrada: true,
    descricao: "A largada: a caixa onde as bolinhas esperam, saindo reto, sem afunilar.",
    params: [numero("comprimento", "Comprimento", 100, 3000, 10, 400)],
    aplicar(t, p, ctx) {
      const z0 = t.zonas.length;
      t.largada(LARGURA_DO_COMECO_RETO, profundidadeDaLargada(ctx.quantas, LARGURA_DO_COMECO_RETO), "reto"); t.reta(p.comprimento);
      for (const z of t.zonas.slice(z0)) z.descida = DESCIDA_DA_LARGADA;
    },
    alcas: (p) => [linear("comprimento", [p.comprimento, 0], [1, 0])],
  },
  final: {
    nome: "Final: Reta", grupo: "Base", icone: "flag-check", unico: "final", final: true,
    descricao: "A chegada: quem cruza a linha quadriculada termina.",
    params: [corredor()],
    aplicar(t) { t.chegada(); },
    alcas: (p) => lados("corredor", 100, p.corredor),
  },
  reta: {
    nome: "Reta", grupo: "Pista", icone: "minus",
    descricao: "Um corredor reto. Sem paredes de um lado (ou dos dois: uma ponte), quem passa da beirada cai.",
    params: [numero("comprimento", "Comprimento", 60, 3000, 10, 400), corredorComBarra(), botao(opcao("laterais", "Laterais", LATERAIS, 0))],
    botoes: [parede("reta-esq", 1), parede("reta-dir", 2)],
    aplicar(t, p) { t.reta(p.comprimento, { aberto: ABERTO_DA_RETA[p.laterais] || null }); },
    alcas: (p) => [linear("comprimento", [p.comprimento, 0], [1, 0]),
                   linear("corredor", [p.comprimento / 2, p.corredor / 2], [0, 1], 2), linear("corredor", [p.comprimento / 2, -p.corredor / 2], [0, -1], 2)],
  },
  curva: {
    nome: "Curva", grupo: "Pista", icone: "corner-up-right",
    descricao: "Vira para a direita ou para a esquerda, com raio de verdade (a força acompanha a curva).",
    params: [
      numero("raio", "Raio", 150, 1500, 10, 420),
      numero("angulo", "Ângulo", 45, 270, 45, 90, "°"),
      botao(opcao("lado", "Para", [[0, "Direita"], [1, "Esquerda"]], 0)),
      corredorComBarra(),
      // (28/11, pedido do usuário: as paredes de dentro e de fora ligam e desligam
      // nos 2 botões embaixo da curva escolhida, no editor — não no painel)
      botao(opcao("laterais", "Laterais", [[0, "Com paredes"], [1, "Sem a de dentro"], [2, "Sem a de fora"], [3, "Sem as duas"]], 0)),
    ],
    botoes: [parede("curva-dentro", 1), parede("curva-fora", 2), { desenho: "espelhar", ligado: () => true, clicar: (p) => ({ lado: p.lado === 1 ? 0 : 1 }) }],
    aplicar(t, p) {
      // O RAIO SÓ DEPENDE DA CURVA (04/12, feedback de jogadores: curva larga com
      // raio pequeno depois de um corredor estreito fazia um "gancho" — a parede
      // de dentro passava do centro — e o encaixe saía do lugar): o mínimo vem da
      // largura DELA (p.corredor, como nas alças), não da que chega (t.W). Assim a
      // saída é sempre a mesma que o editor usa para encaixar o próximo bloco.
      // (Chegando um corredor MAIS LARGO que ela, a parede de dentro para no
      // DENTRO_MINIMO da tartaruga, sem passar do centro.)
      const raio = Math.max(p.raio, p.corredor / 2 + 60);
      t.curva(raio, p.angulo, p.lado === 1 ? -1 : 1, { aberto: [null, "dentro", "fora", "ambos"][p.laterais] || null });
    },
    alcas: (p) => {
      const s = p.lado === 1 ? -1 : 1, R = Math.max(p.raio, p.corredor / 2 + 60), a = (p.angulo * Math.PI) / 180;
      const centro = [0, R * s], fim = [centro[0] + Math.sin(a) * R, centro[1] - Math.cos(a) * R * s];
      const meio = [centro[0] + Math.sin(a / 2) * R, centro[1] - Math.cos(a / 2) * R * s];
      const rx = (meio[0] - centro[0]) / R, ry = (meio[1] - centro[1]) / R, a4 = a / 4;
      const q = [centro[0] + Math.sin(a4) * R, centro[1] - Math.cos(a4) * R * s], qx = (q[0] - centro[0]) / R, qy = (q[1] - centro[1]) / R;
      return [{ param: "angulo", tipo: "angulo", ponto: fim, centro, sentido: s },
              linear("raio", meio, [rx, ry]),
              linear("corredor", [q[0] + qx * p.corredor / 2, q[1] + qy * p.corredor / 2], [qx, qy], 2),
              linear("corredor", [q[0] - qx * p.corredor / 2, q[1] - qy * p.corredor / 2], [-qx, -qy], 2)];
    },
  },
  zigue: {
    // (fora da biblioteca desde 28/11, pedido do usuário: dá para fazer com
    // curvas; continua aqui para as pistas que já usam, como as oficiais)
    nome: "Zigue-zague", grupo: "Pista", icone: "wave-sine", oculto: true,
    descricao: "Curvas para um lado e para o outro (chicane). Sai na mesma direção em que entrou, um pouco para o lado.",
    params: [fixo(numero("raio", "Raio", 200, 1200, 10, 380)), numero("angulo", "Ângulo de cada curva", 15, 70, 5, 35, "°"),
             numero("vezes", "Trocas de lado", 1, 6, 1, 3, ""), corredor()],
    aplicar(t, p) {
      const raio = Math.max(p.raio, p.corredor / 2 + 60), a = p.angulo, n = Math.round(p.vezes);   // (só da largura dele: ver a Curva, 04/12)
      t.curva(raio, a, 1);
      for (let i = 1; i < n; i++) t.curva(raio, 2 * a, i % 2 ? -1 : 1);
      t.curva(raio, a, n % 2 ? -1 : 1);
    },
    alcas: (p, g) => {
      const R = Math.max(p.raio, p.corredor / 2 + 60), a = rd(p.angulo), q = g.saida.p, u = [Math.cos(g.saida.t), Math.sin(g.saida.t)];
      const fim1 = [R * Math.sin(a), R - R * Math.cos(a)];
      return [linear("vezes", q, u, 1 / Math.max(60, 2 * R * Math.sin(a))),
              linear("angulo", [fim1[0], fim1[1] + p.corredor / 2 + 40], [0, 1], 0.12),
              linear("raio", [fim1[0], fim1[1] - p.corredor / 2 - 40], [1, 0], 1.4),
              ...lados("corredor", 0, p.corredor)];
    },
  },
  funil: {
    nome: "Afunilado", grupo: "Pista", icone: "filter",   // (era "Funil": o nome ficou para o Funil 3D — pedido do usuário, 30/11)
    descricao: "Muda a largura do corredor aos poucos (afina ou alarga).",
    params: [numero("comprimento", "Comprimento", 60, 2000, 10, 300), corredor(CORREDOR_MINIMO), numero("largura", "Largura no fim", CORREDOR_MINIMO, 600, 10, 100)],
    aplicar(t, p) { t.reta(PONTA); t.funil(p.comprimento, p.largura); t.reta(PONTA); },
    alcas: (p) => [linear("comprimento", [PONTA + p.comprimento, 0], [1, 0]),
                   linear("largura", [PONTA + p.comprimento, p.largura / 2], [0, 1], 2), linear("largura", [PONTA + p.comprimento, -p.largura / 2], [0, -1], 2),
                   linear("corredor", [PONTA, p.corredor / 2], [0, 1], 2), linear("corredor", [PONTA, -p.corredor / 2], [0, -1], 2)],
  },
  // (04/12, pedido do usuário: o Salão de antes saiu da biblioteca — oculto —,
  // mas continua valendo nas pistas e códigos que já usam ele; o novo é o salao_pinos)
  salao: {
    nome: "Salão de pinos (antigo)", grupo: "Salas", icone: "grain", larguraFixa: true, oculto: true,
    descricao: "Um salão alongado: alarga, segue largo com pinos que desviam as bolinhas e afina de novo, na mesma direção.",
    params: [
      numero("largura", "Largura", 300, 1400, 10, 560),
      numero("comprimento", "Comprimento (parte larga)", 200, 3000, 10, 1100),
      fixo(numero("entrada", "Alargamento", 100, 600, 10, 240)),
      fixo(numero("saida", "Afinamento", 100, 800, 10, 260)),
      fixo(numero("desvio", "Saída para o lado", -300, 300, 10, 0)),
      corredor(),
      botao(opcao("pinos", "Pinos", [[1, "Com pinos"], [0, "Sem pinos (área aberta)"]], 1)),
      fixo(numero("espaco", "Distância entre pinos", 70, 220, 5, 100)),
      fixo(numero("raio_pino", "Tamanho do pino", 8, 24, 1, 14)),
      numero("pedras", "Pedras", 0, 8, 1, 2, ""),
    ],
    botoes: [{ desenho: "pinos", ligado: (p) => p.pinos === 1, clicar: (p) => ({ pinos: p.pinos === 1 ? 0 : 1 }) }],
    aplicar(t, p) {
      const n = Math.round(p.pedras), obstaculos = [];
      for (let k = 0; k < n; k++) {
        const s = p.entrada + (p.comprimento * (k + 1)) / (n + 1), l = (k % 2 ? 1 : -1) * p.largura * 0.2;
        obstaculos.push([[s - 70, l], [s, l - 60], [s + 70, l], [s, l + 60]]);
      }
      t.reta(PONTA);
      t.salao({ largura: p.largura, comprimento: p.comprimento, entrada: p.entrada, saida: p.saida, desvio: p.desvio,
                postes: p.pinos ? { espaco: p.espaco, raio: p.raio_pino } : null, obstaculos, amortecedores: !!p.pinos });
      t.reta(PONTA);
    },
    alcas: (p) => {
      const a = PONTA + p.entrada, b = a + p.comprimento, fim = b + p.saida;
      return [...lados("largura", a + p.comprimento / 2, p.largura),
              linear("comprimento", [b, 0], [1, 0]),
              linear("entrada", [a, -p.largura / 2], [1, 0]),
              linear("saida", [fim, 0], [1, 0]),
              linear("desvio", [fim + PONTA, p.desvio + p.corredor / 2], [0, 1]),
              linear("espaco", [a + p.comprimento * 0.25, 0], [1, 0], 0.2),
              linear("raio_pino", [a + p.comprimento * 0.25, -p.largura * 0.25], [0, -1], 0.06),
              linear("pedras", [a + p.comprimento * 0.75, 0], [1, 0], 1 / 120),
              ...lados("corredor", PONTA / 2, p.corredor)];
    },
  },
  // SALÃO DE PINOS NOVO (04/12, pedido do usuário, prévia aprovada): só pinos
  // pequenos (raio 4 — um pouco mais que 1/4 da bolinha —, a cada 50), sem o aro
  // no topo, sem os meio-pinos nas paredes e sem pedras. No máximo o degrau 5
  // da largura (820) e o 10 do comprimento (1820).
  salao_pinos: {
    nome: "Pinos", grupo: "Salas", icone: "grain", larguraFixa: true,   // (nome "Pinos": 04/12, pedido do usuário)
    descricao: "Um salão alongado cheio de pinos pequenos: alarga, segue largo e afina de novo, na mesma direção.",
    params: [
      numero("largura", "Largura", 300, 820, 10, 560),
      numero("comprimento", "Comprimento (parte larga)", 200, 1820, 10, 1100),
      fixo(numero("entrada", "Alargamento", 100, 600, 10, 240)),
      fixo(numero("saida", "Afinamento", 100, 800, 10, 260)),
      corredor(),
      botao(opcao("pinos", "Pinos", [[1, "Com pinos"], [0, "Sem pinos (área aberta)"]], 1)),
    ],
    // (VAZIA, 07/12, pedido do usuário: "uma nova Sala escrita Vazia, sem os pinos" —
    // na biblioteca é outra peça, mas é o mesmo bloco com pinos = 0: nada novo no código)
    variantes: [{ nome: "Vazia", params: { pinos: 0 } }],
    botoes: [{ desenho: "pinos", ligado: (p) => p.pinos === 1, clicar: (p) => ({ pinos: p.pinos === 1 ? 0 : 1 }) }],
    aplicar(t, p) {
      t.reta(PONTA);
      t.salao({ largura: p.largura, comprimento: p.comprimento, entrada: p.entrada, saida: p.saida,
                postes: p.pinos ? { ...PINOS_PEQUENOS } : null, amortecedores: false });
      t.reta(PONTA);
    },
    alcas: (p) => {
      const a = PONTA + p.entrada, b = a + p.comprimento, fim = b + p.saida;
      return [...lados("largura", a + p.comprimento / 2, p.largura),
              linear("comprimento", [b, 0], [1, 0]),
              linear("entrada", [a, -p.largura / 2], [1, 0]),
              linear("saida", [fim, 0], [1, 0]),
              ...lados("corredor", PONTA / 2, p.corredor)];
    },
  },
  bifurcacao: {
    // (04/12, pedido do usuário: o nome "Ilha" e os mesmos máximos do Pinos — ver DEGRAUS)
    nome: "Ilha", grupo: "Salas", icone: "git-fork", larguraFixa: true,
    descricao: "O corredor alarga, uma ilha arredondada divide em dois caminhos (cada um com a sua força) e eles se juntam de novo.",
    params: [numero("comprimento", "Comprimento da ilha", 300, 2500, 10, 700), numero("ilha", "Largura da ilha", 40, 600, 10, 120),
             fixo(numero("ramo", "Largura de cada caminho", 60, 400, 10, 110)), corredor()],
    aplicar(t, p) {
      const W0 = p.corredor, total = p.ilha + 2 * p.ramo * GARGALO;   // (cada caminho cresce com a bolinha)
      const F = Math.max(240, Math.abs(total - W0) * 1.2);   // (funil longo com corredor largo: sem quina)
      // (a ponta reta e o funil = um funil em S: sem quina, vindo de qualquer largura)
      t.funilS(PONTA + F, total);
      t.ilha(p.comprimento, p.ilha);
      t.funilS(F + PONTA, W0);
    },
    alcas: (p) => { const F = Math.max(240, Math.abs(p.ilha + 2 * p.ramo * GARGALO - p.corredor) * 1.2); return [linear("comprimento", [PONTA + 2 * F + p.comprimento, 0], [1, 0]),
                   linear("ramo", [PONTA + F + p.comprimento / 2, p.ilha / 2 + p.ramo], [0, 1], 2),
                   linear("ilha", [PONTA + F + p.comprimento / 2, p.ilha / 2], [0, 1], 2),
                   ...lados("corredor", PONTA / 2, p.corredor)]; },
  },
  arco: {
    // (02/12 ficou fora da biblioteca; 03/12, pedido do usuário: "devolver o Final Arco como
    // Final separado" — de volta à biblioteca, igual ao de antes: chão curto, a linha e as 2 colunas)
    nome: "Final: Arco", grupo: "Base", icone: "circle-dashed-check", unico: "final", final: true,
    descricao: "A chegada num arco: duas colunas e a linha entre elas; chega quem passa por baixo.",
    params: [corredor()],
    aplicar(t) { t.arcoDeChegada(); },
    alcas: (p) => lados("corredor", 60, p.corredor),
  },
  divisao: {
    nome: "Divisão", grupo: "Pista", icone: "arrows-split-2", larguraFixa: true,
    descricao: "Um corredor que vira dois: alarga, um nariz divide e saem duas saídas paralelas, coladas uma na outra.",
    // (28/11, pedido do usuário: SEMPRE paralela e colada, sem os ramos — ramos
    // se fazem com Reta e Curva; abertura e pontas ficam só para o que já está salvo)
    params: [fixo(numero("angulo", "Abertura dos ramos", 15, 75, 5, 35, "°")), fixo(opcao("forma", "Pontas", [[0, "Em V"], [1, "Paralelas"]], 0)),
             fixo(numero("raio", "Raio das curvas", 200, 1200, 10, 450)), fixo(numero("abertura", "Comprimento do alargamento", 120, 800, 10, 220)),
             fixo(numero("afastamento", "Reta dos ramos", 0, 1500, 10, 0)), corredor()],
    aplicar(t, p) { t.divisao({ abertura: p.abertura, ponta: PONTA, colada: true }); },
    alcas: (p, g) => alcasDaDivisao(p, g),
  },
  juncao: {
    nome: "Junção", grupo: "Pista", icone: "arrows-join-2", inverso: "divisao", larguraFixa: true,
    descricao: "Dois corredores que viram um: duas entradas paralelas, coladas, e uma saída (a Divisão ao contrário).",
    params: [fixo(numero("angulo", "Abertura dos ramos", 15, 75, 5, 35, "°")), fixo(opcao("forma", "Pontas", [[0, "Em V"], [1, "Paralelas"]], 0)),
             fixo(numero("raio", "Raio das curvas", 200, 1200, 10, 450)), fixo(numero("abertura", "Comprimento do estreitamento", 120, 800, 10, 220)),
             fixo(numero("afastamento", "Reta dos ramos", 0, 1500, 10, 0)), corredor()],
    aplicar() {},
    // (as alças da Divisão, levadas para o desenho espelhado)
    alcas: (p, g) => alcasDaDivisao(p, g.original).map((a) => ({ ...a, ponto: g.mapa(a.ponto), eixo: [-a.eixo[0], -a.eixo[1]] })),
  },
  roleta: {
    nome: "Roleta", grupo: "Peças", icone: "wheel", larguraFixa: true,
    descricao: "Um tambor com pás que giram de verdade; as bolinhas giram junto e saem quando o giro as leva pela boca de saída.",
    params: [numero("raio", "Tamanho do tambor", 180, 700, 10, 320), numero("saida", "Direção da saída", -135, 135, 45, 0, "°"),
             fixo(numero("pas", "Pás", 2, 8, 1, 4, "")), numero("voltas", "Velocidade das pás", 20, 400, 10, 120, "°/s"),
             // (29/11, pedido do usuário: ajustável no editor; padrão 0,9 bolinha)
             numero("folga", "Distância das pás à parede", 0.5, 3, 0.1, 0.9, "bolinhas"),
             botao(opcao("sentido", "Sentido do giro", [[1, "Horário"], [-1, "Anti-horário"]], 1)), corredor()],
    botoes: [{ desenho: "sentido", ligado: () => true, clicar: (p) => ({ sentido: p.sentido >= 0 ? -1 : 1 }) }],
    aplicar(t, p) { t.roleta({ raio: p.raio, saida: p.saida, pas: p.pas, voltas: p.voltas, sentido: p.sentido, folga: p.folga }); },
    alcas: (p, g) => {
      const R = Math.max(p.raio, p.corredor + 60), C = [220 + R, 0];   // (220: o canal de entrada)
      return [linear("raio", [220 + R, -R], [0, -1], 1),   // (na borda de cima do tambor: anda junto com o mouse)
              { param: "saida", tipo: "angulo", ponto: g.saida.p, centro: C, sentido: 1, ref: [C[0] + R, 0], assinado: true },
              linear("pas", [C[0] + 60, 0], [1, 0], 1 / 40),
              linear("voltas", [C[0], C[1] + R * 0.5], [1, 0], 1),
              // na ponta da pá da direita (giro 0 no editor): puxar para fora aproxima da parede
              linear("folga", [C[0] + R - 11 - p.folga * 2 * RAIO_DA_BOLINHA, 0], [-1, 0], 1 / (2 * RAIO_DA_BOLINHA)),
              ...lados("corredor", 50, p.corredor)];
    },
  },
  canhao: {
    nome: "Canhão", grupo: "Peças", icone: "rocket", larguraFixa: true,
    descricao: "As bolinhas fazem fila no cano e são disparadas por cima de um vão sem chão, até a plataforma do outro lado.",
    params: [numero("distancia", "Tamanho do vão", 100, 1600, 10, 500), fixo(numero("velocidade", "Força do disparo", 8, 40, 1, 16, "m/s")), corredor()],
    aplicar(t, p) { t.canhao({ distancia: p.distancia, velocidade: p.velocidade }); },
    alcas: (p) => [linear("distancia", [240 + Math.max(220, (p.corredor - 46) * 1.2) + p.distancia, 0], [1, 0]), linear("velocidade", [380, 0], [1, 0], 0.05),
                   ...lados("corredor", 40, p.corredor)],
  },
  funil3d: {
    // (ideia do usuário, 28/11: esboço aprovado — gira bastante se entrar de
    // lado, desce reto se entrar no meio; cano reto por baixo; tamanho fixo)
    nome: "Funil", grupo: "Peças", icone: "tornado", larguraFixa: true,
    descricao: "Uma bacia que afunda até um buraco no meio. Entrando pelo meio, a bolinha desce direto; entrando de lado, ela fica girando até cair. Sai por um cano por baixo, logo depois da bacia.",
    // PINOS NO MEIO (01/12, pedido do usuário): 0 a 3 pinos num círculo em volta
    // do buraco (não no buraco); 0 = o Funil de sempre
    params: [numero("mira", "Por onde entra", -100, 100, 25, 100, "%"), numero("raio", "Tamanho da bacia", 300, 600, 50, 600), corredor(),
             numero("pinos", "Pinos no meio", 0, 3, 1, 0),
             // DIREÇÃO DA SAÍDA (01/12, pedido do usuário: "alterar a saída do Funil, parecido
             // com a Roleta"): a caixa da saída em volta da bacia, de 45 em 45°; 0 = reto
             numero("saida", "Direção da saída", -135, 135, 45, 0, "°")],
    aplicar(t, p) { t.funil3d({ mira: p.mira / 100, raio: p.raio, pinos: p.pinos, saida: p.saida }); },
    // a alça fica no centro da bacia: puxar para o lado muda por onde o canal entra
    alcas: (p) => { const { S, c } = centroDoFunil3d(p.mira / 100, p.corredor, p.raio); return [linear("mira", [S, c], [0, -1], 100 / maximoDaMira(p.corredor, p.raio)), ...lados("corredor", 40, p.corredor)]; },
  },
  // LIGAÇÃO (01/12, pedido do usuário): trecho livre em curva entre duas pontas;
  // o FIM é arrastado no editor (alça da ponta) e encaixa numa ponta livre
  ligacao: {
    nome: "Ligação", grupo: "Pista", icone: "vector-spline",
    descricao: "Um trecho em curva que liga a ponta de agora a qualquer outra: arraste a ponta dele até onde quiser.",
    params: [fixo(numero("fim_x", "Fim (para a frente)", -3000, 3000, 1, 500)), fixo(numero("fim_y", "Fim (para o lado)", -3000, 3000, 1, 0)),
             fixo(numero("fim_giro", "Giro do fim", -180, 180, 1, 0, "°")), corredor(CORREDOR_MINIMO)],
    aplicar(t, p) { t.ligacao(p.fim_x, p.fim_y, p.fim_giro); },
    alcas: () => [],
  },
  turbo_solto: {
    nome: "Turbo", grupo: "Soltos", icone: "bolt", solto: true,
    descricao: "Uma placa que empurra quem passa por cima, na direção da seta. Vai em qualquer lugar, em qualquer giro.",
    params: [numero("comprimento", "Comprimento", 60, 1500, 10, 220), numero("largura", "Largura", 30, 800, 5, 128), numero("forca", "Força", 4, 40, 1, 12, "m/s²")],
    aplicar(t, p) {
      const w = p.largura / 2, L = p.comprimento;
      t.turbos.push({ poligono: [[0, -w], [L, -w], [L, w], [0, w]], dir: [1, 0], forca: p.forca, origem: [0, 0], comprimento: L, largura: p.largura, angulo: 0 });
    },
    alcas: (p) => [linear("comprimento", [p.comprimento, 0], [1, 0]), ...lados("largura", p.comprimento / 2, p.largura),
                   linear("forca", [p.comprimento / 2, 0], [1, 0], 0.1)],
  },
  // FREIO (26/12, pedido do usuário: "desacelera a bolinha até a velocidade desejada...
  // não altera a direção"; nome dele; poça de piche aprovada na prévia): quem está acima
  // da velocidade da poça perde o que passa dela; nunca para, vira nem empurra. A poça que
  // se vê é a que freia (contornoDaPoca). Física em fisica.js (FREIO)
  freio: {
    nome: "Freio", grupo: "Soltos", icone: "droplet", solto: true,
    descricao: "Uma poça de piche: quem passa por cima perde velocidade até a que você escolher, sem mudar de direção. Vai em qualquer lugar.",
    params: [numero("comprimento", "Comprimento", 60, 1500, 10, 220), numero("largura", "Largura", 40, 840, 10, 120), numero("velocidade", "Velocidade na poça", 10, 100, 10, 40, "%")],
    aplicar(t, p) { t.freios.push({ poligono: contornoDaPoca(p.comprimento, p.largura), velocidade: p.velocidade, origem: [0, 0], comprimento: p.comprimento, largura: p.largura, angulo: 0 }); },
    alcas: (p) => [linear("comprimento", [p.comprimento, 0], [1, 0]), ...lados("largura", p.comprimento / 2, p.largura)],
  },
  // BUMPER (29/11, pedido do usuário: "como o Turbo, em qualquer lugar"): um
  // pino redondo que, ao ser tocado, joga a bolinha para fora, na direção de
  // onde ela bateu (do centro do bumper para a bolinha). Física em fisica.js
  bumper: {
    nome: "Bumper", grupo: "Soltos", icone: "circle-dot", solto: true, semGiro: true,
    descricao: "Um pino que rebate: quem encosta é jogado rápido para o lado, conforme o lugar onde bateu. Vai em qualquer lugar.",
    params: [numero("raio", "Tamanho", 20, 120, 5, 40), numero("forca", "Força da batida", 6, 30, 1, 14, "m/s")],
    aplicar(t, p) { t.bumpers.push({ centro: [0, 0], raio: p.raio, forca: p.forca }); },
    alcas: (p) => [linear("raio", [p.raio, 0], [1, 0]), linear("forca", [0, -p.raio - 30], [1, 0], 0.1)],
  },
  // CAIXA (29/11, pedido do usuário): quando uma bolinha encosta, ela
  // despedaça em pedaços PESADOS que voam e caem em volta (até `area` px do
  // centro) e trancam a passagem onde caíram; depois de `tempo` s somem
  // (fade). Os lugares dos pedaços são sorteados com a semente (igual em
  // todas as páginas). Física em fisica.js
  caixa: {
    nome: "Caixa", grupo: "Soltos", icone: "box", solto: true,
    descricao: "Uma caixa que despedaça quando uma bolinha encosta: os pedaços prendem quem bateu, caem em volta e trancam a passagem por 7 segundos.",
    // Área dos pedaços = vezes o tamanho da caixa (29/11, pedido do usuário:
    // por padrão do tamanho da caixa): o raio da área é area_x × meio lado
    params: [numero("lado", "Tamanho", 40, 200, 10, 80), numero("area_x", "Área dos pedaços", 1, 6, 0.5, 1, "× a caixa"),
             fixo(numero("pedacos", "Pedaços", 4, 20, 1, 10, "")), fixo(numero("tempo", "Tempo dos pedaços", 2, 20, 1, 7, "s"))],
    aplicar(t, p) { t.caixas.push({ centro: [0, 0], lado: p.lado, area: (p.area_x * p.lado) / 2, pedacos: Math.round(p.pedacos), tempo: p.tempo, angulo: 0 }); },
    alcas: (p) => [linear("lado", [p.lado / 2, p.lado / 2], [Math.SQRT1_2, Math.SQRT1_2], Math.SQRT2), linear("area_x", [(p.area_x * p.lado) / 2 + 24, 0], [1, 0], 2 / p.lado)],
  },
  // PORTAL (02/12, pedido do usuário, desenho combinado em várias prévias):
  // o AZUL encaixa na saída de um bloco e não tem saída; quem cruza o portão
  // dele (no chão) aparece no ROSA do mesmo CANAL, com a mesma velocidade e o
  // mesmo lado, e cai dele (o Rosa fica no ar, PORTAL.altura px acima) com
  // `velocidade`% da velocidade, na pista que estiver embaixo. O Rosa é solto,
  // não tem chão nem parede (quem encosta nele passa reto) e é criado pelo
  // editor junto com o Azul (oculto na biblioteca). Vários Azuis podem ir para
  // o mesmo Rosa (o mesmo canal). numero: o número do Azul no editor.
  portal: {
    nome: "Portal", grupo: "Peças", icone: "door-enter", semSaida: true, portal: "entrada",
    descricao: "Quem entra no portal azul sai no rosa do mesmo número, com a mesma velocidade, e cai na pista embaixo dele.",
    params: [fixo(numero("numero", "Número", 1, 999, 1, 1, "")), fixo(numero("canal", "Saída", 1, 999, 1, 1, "")), corredor()],
    aplicar(t) { t.portalAzul(); },
    alcas: (p) => lados("corredor", 30, p.corredor),
  },
  portal_saida: {
    nome: "Portal: saída", grupo: "Soltos", icone: "door-exit", solto: true, oculto: true, portal: "saida",
    descricao: "A saída do portal: fica no ar; quem entrou no azul do mesmo número sai daqui e cai na pista embaixo.",
    params: [fixo(numero("canal", "Canal", 1, 999, 1, 1, "")), numero("velocidade", "Velocidade na saída", 20, 100, 10, 50, "%")],
    aplicar(t) { t.saidasDePortal.push({ centro: [0, 0], dir: [1, 0] }); },
    alcas: () => [],
  },
  // BARREIRA (26/12, pedido do usuário: "uma reta com um CAMPO DE FORÇA. A bolinha
  // só entra, não sai"; nome dele, desenho C escolhido por ele): passa para a frente
  // sem perder velocidade; quem tenta voltar bate, com um quique fraco. Paredes dos
  // dois lados sempre. Quem voa passa por cima. Física em fisica.js (BARREIRA)
  barreira: {
    nome: "Barreira", grupo: "Peças", icone: "shield-half",
    descricao: "Uma reta curta com um campo de força: a bolinha passa para a frente e não consegue mais voltar.",
    params: [numero("comprimento", "Comprimento", 100, 600, 10, 200), corredorComBarra()],
    aplicar(t, p) { t.barreira(p.comprimento); },
    alcas: (p) => [linear("comprimento", [p.comprimento, 0], [1, 0]), ...lados("corredor", p.comprimento / 2, p.corredor)],
  },
  // BOTÃO + PORTA (07/12, pedido do usuário; esboço aprovado): o BOTÃO é um
  // círculo posto no chão ou em cima de uma parede, que NÃO é obstáculo; a 1ª
  // bolinha que encosta nele aperta (uma vez só). A PORTA do mesmo número é uma
  // parede solta (qualquer lugar e giro) que, apertado o botão, ESCORREGA o
  // próprio comprimento para o lado escolhido e EMPURRA quem está na frente —
  // abre um caminho e pode fechar outro. Sempre 1 botão para 1 porta (não junta
  // como o Portal): o editor cria a porta junto com o botão (ela fica oculta na
  // biblioteca) e apaga os dois juntos. Física em fisica.js (BOTAO, PORTA).
  botao: {
    nome: "Botão e Porta", grupo: "Soltos", icone: "hand-finger", solto: true, semGiro: true, par: "botao",
    descricao: "Um botão no chão ou na parede: a 1ª bolinha que encosta aperta (uma vez só) e a porta do mesmo número escorrega para o lado.",
    params: [fixo(numero("numero", "Número", 1, 999, 1, 1, ""))],
    aplicar(t) { t.botoes.push({ centro: [0, 0], raio: BOTAO.raio }); },
    alcas: () => [],
  },
  porta: {
    nome: "Porta", grupo: "Soltos", icone: "door", solto: true, oculto: true, par: "porta",
    descricao: "Uma parede que escorrega o próprio comprimento para o lado quando o botão do mesmo número é apertado, empurrando quem estiver na frente.",
    // (de pé no eixo y do bloco: com o giro da pista, ela atravessa o corredor;
    // lado 1 = escorrega para a direita de quem anda para a frente do bloco)
    params: [fixo(numero("numero", "Número", 1, 999, 1, 1, "")), numero("comprimento", "Comprimento", 60, 820, 10, 180),
             numero("espessura", "Grossura", 10, 24, 2, 16),   // (07/12, pedido do usuário: 3 degraus — ver DEGRAUS)
             botao(opcao("lado", "Para onde escorrega", [[1, "Para um lado"], [-1, "Para o outro lado"]], 1))],
    botoes: [{ desenho: "porta-lado", ligado: () => true, clicar: (p) => ({ lado: p.lado >= 0 ? -1 : 1 }) }],
    aplicar(t, p) { t.portas.push({ centro: [0, 0], comprimento: p.comprimento, lado: p.lado, espessura: p.espessura }); },
    alcas: (p) => [linear("comprimento", [0, p.comprimento / 2], [0, 1], 2)],
  },
  // (o TURBO com chão, encaixado no percurso: das pistas em sequência; a
  // biblioteca agora tem o TURBO solto)
  turbo: {
    nome: "Turbo com chão", grupo: "Peças", icone: "bolt", oculto: true,
    descricao: "Uma reta com a placa de turbo: empurra quem passa, na direção do trecho.",
    params: [numero("comprimento", "Comprimento", 100, 1500, 10, 250), numero("forca", "Força", 4, 40, 1, 12, "m/s²"), corredor()],
    aplicar(t, p) { t.turbo(p.comprimento, p.forca); },
    alcas: (p) => [linear("comprimento", [p.comprimento, 0], [1, 0]), linear("forca", [p.comprimento / 2, 0], [1, 0], 0.1), ...lados("corredor", 30, p.corredor)],
  },
};
// As alças da DIVISÃO (s0: a saída do ramo de cima; s1: a do ramo de baixo)
function alcasDaDivisao(p, g) {
  const s0 = g.saidas[0], s1 = g.saidas[1] || s0, u0 = [Math.cos(s0.t), Math.sin(s0.t)], u1 = [Math.cos(s1.t), Math.sin(s1.t)];
  return [linear("abertura", [PONTA + p.abertura, 0], [1, 0]),
          linear("afastamento", s1.p, [Math.cos(rd(p.angulo)), Math.sin(rd(p.angulo))]),
          linear("angulo", [s1.p[0] - u1[0] * 80, s1.p[1] - u1[1] * 80], [0, 1], 0.06),
          linear("raio", [s0.p[0] - u0[0] * 80, s0.p[1] - u0[1] * 80], [1, 0], 1),
          ...lados("corredor", PONTA / 2, p.corredor)];
}

// DEGRAUS (30/11, pedido e aprovação do usuário): no editor, os tamanhos e as
// forças NÃO aparecem em px ou m/s — aparecem como degraus 1, 2, 3... (o 1 é o
// começo da barra) e com MENOS opções (pulos maiores). Só a barra e o número na
// tela mudam: o valor guardado no bloco continua o de verdade, as pistas salvas
// fora de um degrau mantêm o delas e os códigos de pista não mudam (cada pulo é
// múltiplo do passo de antes e começa num valor que já existia). Graus e
// contagens continuam como antes. [passo, começo] — começo = onde fica o degrau 1
// (sem ele, o mínimo). Parâmetro novo de tamanho/força = uma linha aqui.
// LARGURA DA RETA E DA CURVA (02/12, pedido do usuário: "de 1 até 12, 12 sendo
// o máximo, com os tamanhos intermediários batendo nas saídas que já existem"):
// 12 degraus com os valores escritos — 100 (o fim padrão do Afunilado), 160 (o
// corredor de sempre e dos blocos de tamanho fixo), 260 (a saída padrão do
// salão) e 800 (o Começo: Reto). Todos são múltiplos de 10 (o passo da barra).
// (03/12: o degrau 1 é o de 1 bolinha, 40 — os outros 12 continuam os mesmos)
export const LARGURAS_DO_CORREDOR = [40, 80, 100, 160, 200, 260, 320, 400, 480, 560, 640, 720, 800];
// O fim do Afunilado: os degraus de sempre (60, 100, ... 580, de 40 em 40) com o
// de 1 bolinha (40) na frente (03/12)
const LARGURAS_DO_FUNIL = [40, ...Array.from({ length: 14 }, (_, i) => 60 + 40 * i)];
const DEGRAUS = {
  comeco: { largura: [80], corredor: [40], comprimento: [100] },
  comeco_reto: { comprimento: [100] },
  reta: { comprimento: [340], corredor: { valores: LARGURAS_DO_CORREDOR } },
  curva: { raio: [90], corredor: { valores: LARGURAS_DO_CORREDOR } },
  barreira: { comprimento: [100], corredor: { valores: LARGURAS_DO_CORREDOR } },
  funil: { comprimento: [120], largura: { valores: LARGURAS_DO_FUNIL } },
  salao: { largura: [130], comprimento: [180] },
  salao_pinos: { largura: [130], comprimento: [180] },   // (degrau 5 = 820 e 10 = 1820: os máximos)
  // (ILHA, 04/12, pedido do usuário: "o mesmo comprimento e largura máximos do que o
  // Pinos" — a ilha até 1820 de comprido e a parte larga — a ilha + os 2 caminhos de
  // 110 × GARGALO — até ~820: a ilha até 540. Só a barra do editor para aí; a
  // pista salva ou o código com mais continua com o dela — o limite do bloco e a
  // tabela do código não mudaram)
  bifurcacao: { comprimento: { valores: [...Array.from({ length: 8 }, (_, i) => 300 + 200 * i), 1820] },
                ilha: { valores: [...Array.from({ length: 13 }, (_, i) => 40 + 40 * i), 540] } },
  roleta: { raio: [70], voltas: [50], folga: [0.2] },
  canhao: { distancia: [100] },
  funil3d: { mira: [25], raio: [100] },   // (TAMANHO DA BACIA, 03/12, pedido do usuário: "o Funil 3D menor" — 300, 400, 500, 600; o 600 de sempre é o padrão)
  turbo_solto: { comprimento: [160], largura: [60, 68], forca: [4] },
  freio: { comprimento: [80], largura: [40] },   // (a velocidade: 10 degraus de 10%, mostrando a porcentagem — pedido do usuário)
  bumper: { raio: [10], forca: [2] },
  caixa: { lado: [10] },
  // (a PORTA, 07/12: um degrau para cada largura de corredor — a largura + 20, de parede a parede)
  porta: { comprimento: { valores: LARGURAS_DO_CORREDOR.map((w) => w + 20) }, espessura: { valores: [10, 16, 24] } },   // (GROSSURA: fina, média, grossa)
};
for (const [tipo, lista] of Object.entries(DEGRAUS)) {
  const def = BLOCOS[tipo];
  if (!def) continue;
  def.params = def.params.map((c) => {
    if (!lista[c.id] || c.fixo || c.opcoes) return c;
    if (lista[c.id].valores) return { ...c, degraus: true, valores: lista[c.id].valores };   // (degraus escritos um a um)
    const [passo, inicio = c.min] = lista[c.id], ultimo = Number((inicio + Math.floor((c.max - inicio) / passo + 1e-9) * passo).toFixed(6));
    return { ...c, degraus: true, passo, inicio, ultimo };
  });
}
// o degrau de um valor (1 = o começo; valor entre dois degraus = o mais perto)
export function degrauDe(c, v) {
  if (c.valores) { let k = 0; c.valores.forEach((x, i) => { if (Math.abs(x - v) < Math.abs(c.valores[k] - v)) k = i; }); return k + 1; }
  const n = Math.round((c.ultimo - c.inicio) / c.passo) + 1;
  return Math.max(1, Math.min(n, Math.round((v - c.inicio) / c.passo) + 1));
}
export const valorDoDegrau = (c, k) => (c.valores ? c.valores[Math.max(1, Math.min(c.valores.length, k)) - 1] : Number((c.inicio + (k - 1) * c.passo).toFixed(6)));
export const quantosDegraus = (c) => (c.valores ? c.valores.length : Math.round((c.ultimo - c.inicio) / c.passo) + 1);

export const nomeDoBloco = (tipo) => (BLOCOS[tipo] ? BLOCOS[tipo].nome : tipo);
// Os parâmetros de um bloco (o que veio + o padrão do que falta), dentro dos
// limites. O giro (graus) vai junto, quando existe
export function parametrosDoBloco(tipo, params = {}) {
  const def = BLOCOS[tipo], p = {};
  if (!def) return p;
  for (const c of def.params) {
    let v = Number(params[c.id]);
    if (!Number.isFinite(v)) v = c.padrao;
    if (c.opcoes) { if (!c.opcoes.some(([valor]) => valor === v)) v = c.padrao; }
    else v = Math.max(c.min, Math.min(c.max, v));
    p[c.id] = v;
  }
  if (def.larguraFixa && "corredor" in p) p.corredor = LARGURA_FIXA;  // (vale também para o que já estava salvo)
  if (Number.isFinite(Number(params.giro))) p.giro = normalizarGiro(Number(params.giro));
  return p;
}
export const normalizarGiro = (g) => Math.round((((g % 360) + 540) % 360 - 180) * 1000) / 1000;
export function blocoNovo(tipo, id, x = 0, y = 0, giro = 0) {
  return { id, tipo, x, y, espelhado: false, params: { ...parametrosDoBloco(tipo), giro } };
}

// ---------- A geometria de UM bloco (na posição dele: 1ª entrada em (0, 0)) ----------
// Conexões: entradas[] e saidas[] ({p, t, W}); a maioria tem uma de cada; a
// DIVISÃO tem 2 saídas e a JUNÇÃO, 2 entradas. (entrada/saida = a 1ª de cada)
const cache = new Map();
// os trechos em que o S da largura pode passar para o bloco seguinte (04/12)
const PASSA_O_S = new Set(["reta", "curva", "ligacao"]);
// larguraDeEntrada: a largura de quem vem antes (encaixado); se for outra,
// o bloco começa com ela e afunila até a dele (ver Tartaruga.transicao)
// segue: o S que o bloco de antes não terminou ({W0, W, L, feito}; ver
// Tartaruga.transicao e PASSA_O_S) — só vale se este bloco é um trecho e a
// largura dele é a do fim desse S. passa: o bloco SEGUINTE é um trecho da mesma
// largura (só então o S pode passar para ele; senão é encurtado, como sempre).
export function geometriaDoBloco(tipo, params, quantas = 1000, larguraDeEntrada = null, segue = null, passa = false, sInteiro = false) {
  const p = parametrosDoBloco(tipo, params), def = BLOCOS[tipo];
  const W0 = def.inverso || def.semEntrada || def.solto || !("corredor" in p) || !(larguraDeEntrada > 0) || Math.abs(larguraDeEntrada - p.corredor) < 1 ? null : Math.round(larguraDeEntrada);
  if (!W0 || !PASSA_O_S.has(tipo) || !segue || Math.abs(segue.W - p.corredor) >= 1) segue = null;
  passa = !!(passa && PASSA_O_S.has(tipo));
  // (PORTAL AZUL, 09/12, visto pelo usuário: encaixado numa peça larga — o Começo:
  // Reto tem 800 —, o S de 800 para 160 cabia em ~70 px e virava um "canto";
  // o portal cresce para caber um S arredondado (ver caber, abaixo). Só nas pistas
  // feitas depois da ULTIMA_VERSAO_SEM_S_NO_PORTAL: as de antes não mudam)
  sInteiro = !!(sInteiro && W0 && def.portal === "entrada");
  const chave = `${tipo}|${quantas}|${W0}|${segue ? `${segue.W0},${segue.L},${segue.feito}` : ""}|${passa ? 1 : 0}|${sInteiro ? 1 : 0}|${JSON.stringify({ ...p, giro: 0 })}`;
  if (cache.has(chave)) return cache.get(chave);
  let g;
  if (def.inverso) g = inverter(geometriaDoBloco(def.inverso, params, quantas));
  else {
    const t = new Tartaruga(p.corredor ?? 160);
    // (o S da largura termina dentro do bloco: mede o caminho dele antes — ver Tartaruga.transicao)
    // (os FINAIS não: a chegada termina o S antes da linha sozinha — Tartaruga.chegada;
    // medido, o caminho dele até a linha é quase 0 e o S virava um funil de 40 px:
    // 02/12, o usuário viu "muito feia" com uma reta larga antes do Final)
    let caber = Infinity;
    // (o S do PORTAL: do tamanho da diferença de largura, no mínimo 300 — 800 → 160
    // em 640 px, ombros de ~45° arredondados; o S de sempre, 4×, dava 2.000 px)
    if (sInteiro) caber = Math.max(300, Math.abs(W0 - (p.corredor ?? 160)));
    if (W0 && !def.final && !sInteiro) {
      const t0 = new Tartaruga(p.corredor ?? 160);
      if (!def.semEntrada && !def.solto) t0.comecarBordas();
      def.aplicar(t0, p, { quantas });
      const cm = [[0, 0], ...t0.caminho];
      caber = 0;
      for (let i = 1; i < cm.length; i++) caber += Math.hypot(cm[i][0] - cm[i - 1][0], cm[i][1] - cm[i - 1][1]);
      caber *= 0.95;
    }
    // (o S que veio de antes e não termina aqui, sem trecho depois para continuar:
    // recomeça da largura que chegou e termina dentro deste bloco, como sempre)
    if (segue && !passa && segue.L - segue.feito > caber) segue = null;
    if (segue) t.continuarTransicao(segue);
    else if (W0) t.transicao(W0, caber, passa);
    if (!def.semEntrada && !def.solto) t.comecarBordas();
    def.aplicar(t, p, { quantas });
    const W = p.corredor ?? 160;
    g = t.pronta(def.nome);
    g.entradas = def.semEntrada || def.solto ? [] : [{ p: [0, 0], t: 0, W }];
    g.saidas = def.final || def.solto || def.semSaida ? [] : [{ p: [...t.p], t: t.t, W: t.W }, ...t.saidasExtras];
    if (t.alvo && g.saidas[0] && passa) g.saidas[0].segue = { W0: t.alvo.W0, W: t.alvo.W, L: t.alvo.L, feito: t.alvo.feito };
  }
  g.entrada = g.entradas[0] || null; g.saida = g.saidas[0] || null;
  // (sem piso, como o TURBO solto, o BUMPER e a CAIXA: a caixa vem da peça)
  if (!g.zonas.length && (g.turbos.length || (g.bumpers || []).length || (g.caixas || []).length || (g.saidasDePortal || []).length || (g.botoes || []).length || (g.portas || []).length || (g.freios || []).length)) {
    const pts = [...g.turbos, ...(g.freios || [])].flatMap((x) => x.poligono);
    for (const u of g.botoes || []) pts.push(...contornoDoBotao(u));
    for (const q of g.portas || []) pts.push(...contornoDaPorta({ ...q, eixo: [0, 1] }));
    for (const s of g.saidasDePortal || []) pts.push(...contornoDaSaidaDePortal(s));
    for (const u of g.bumpers || []) pts.push([u.centro[0] - u.raio, u.centro[1] - u.raio], [u.centro[0] + u.raio, u.centro[1] + u.raio]);
    for (const c of g.caixas || []) pts.push(...cantosDaCaixa(c));
    g.caixa = { x1: Math.min(...pts.map((q) => q[0])), y1: Math.min(...pts.map((q) => q[1])), x2: Math.max(...pts.map((q) => q[0])), y2: Math.max(...pts.map((q) => q[1])) };
  }
  if (cache.size > 400) cache.clear();
  cache.set(chave, g);
  return g;
}
const FREIO_LENTO = 20;   // (%: o FREIO até aqui, fechando o corredor, vira aviso)
// O contorno da poça do FREIO (de 0 a L para a frente, W de largura): cantos bem redondos
// e a borda ondulada, sempre por DENTRO do retângulo. Sem sorteio: igual em toda página
export function contornoDaPoca(L, W) {
  const m = Math.min(L, W), r = m * 0.42, a = L - 2 * r, b = W - 2 * r, q = (Math.PI * r) / 2, volta = 2 * (a + b) + 4 * q;
  const n = Math.max(32, Math.min(110, Math.round(volta / 18))), o1 = Math.max(3, Math.min(14, Math.round(volta / 210))), o2 = o1 + 2, amp = Math.min(8, m * 0.05), pts = [];
  // os 4 lados e os 4 cantos, na ordem: [comprimento, ponto e normal (para fora) em s]
  const canto = (cx, cy, t0) => (s) => { const t = t0 + s / r; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r, Math.cos(t), Math.sin(t)]; };
  const partes = [[a, (s) => [r + s, -W / 2, 0, -1]], [q, canto(L - r, -W / 2 + r, -Math.PI / 2)], [b, (s) => [L, -W / 2 + r + s, 1, 0]], [q, canto(L - r, W / 2 - r, 0)],
                  [a, (s) => [L - r - s, W / 2, 0, 1]], [q, canto(r, W / 2 - r, Math.PI / 2)], [b, (s) => [0, W / 2 - r - s, -1, 0]], [q, canto(r, -W / 2 + r, Math.PI)]];
  for (let i = 0; i < n; i++) {
    let s = (volta * i) / n, k = 0;
    while (k < 7 && s > partes[k][0]) s -= partes[k++][0];
    const [x, y, nx, ny] = partes[k][1](s), f = (i / n) * Math.PI * 2, d = amp * (1 + 0.6 * Math.sin(o1 * f + 1) + 0.4 * Math.sin(o2 * f));
    pts.push([Number((x - nx * d).toFixed(2)), Number((y - ny * d).toFixed(2))]);
  }
  return pts;
}
// Os 4 cantos da CAIXA (centro, lado, angulo)
export function cantosDaCaixa(c) {
  const h = c.lado / 2, co = Math.cos(c.angulo || 0), si = Math.sin(c.angulo || 0);
  return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => [c.centro[0] + x * co - y * si, c.centro[1] + x * si + y * co]);
}
// O contorno do PORTAL ROSA no chão (o editor escolhe por ele; W = a largura do portão)
export const LARGURA_DA_SAIDA_DE_PORTAL = 160;
// (02/12: o Rosa é um CÍRCULO — no editor, visto de cima, o círculo da largura dele)
export function contornoDaSaidaDePortal(s, W = LARGURA_DA_SAIDA_DE_PORTAL) {
  const r = W / 2 + 10;
  return Array.from({ length: 16 }, (_, i) => [s.centro[0] + Math.cos((i * Math.PI) / 8) * r, s.centro[1] + Math.sin((i * Math.PI) / 8) * r]);
}
// BOTÃO + PORTA (07/12): o raio do botão (fixo) e a grossura da porta (a de uma parede grossa)
export const BOTAO = { raio: 26 };
export const PORTA = { espessura: 16 };
export const contornoDoBotao = (u) => Array.from({ length: 16 }, (_, i) => [u.centro[0] + Math.cos((i * Math.PI) / 8) * u.raio, u.centro[1] + Math.sin((i * Math.PI) / 8) * u.raio]);
// o retângulo da porta (centro, eixo = a direção do comprimento, comprimento); deslize = quanto já andou
export function contornoDaPorta(q, deslize = 0) {
  const [ex, ey] = q.eixo, h = q.comprimento / 2, e = (q.espessura || PORTA.espessura) / 2, cx = q.centro[0] + ex * deslize, cy = q.centro[1] + ey * deslize;
  return [[cx - ex * h + ey * e, cy - ey * h - ex * e], [cx + ex * h + ey * e, cy + ey * h - ex * e], [cx + ex * h - ey * e, cy + ey * h + ex * e], [cx - ex * h - ey * e, cy - ey * h + ex * e]];
}
// O contorno do BUMPER (para escolher no editor e ver se encosta em outro bloco)
const contornoDoBumper = (u) => Array.from({ length: 16 }, (_, i) => [u.centro[0] + Math.cos((i * Math.PI) / 8) * u.raio, u.centro[1] + Math.sin((i * Math.PI) / 8) * u.raio]);
// JUNÇÃO = a DIVISÃO andando ao contrário e ESPELHADA (pedido do usuário,
// 28/11: para não parecer a Divisão): as duas entradas à esquerda, a saída à
// direita. O desenho é o da Divisão girado 180° (ela é simétrica: girar é o
// mesmo que espelhar), com as forças viradas; a 1ª entrada fica em (0, 0).
function inverter(d) {
  const s0 = d.saidas[0].p, mapa = ([x, y]) => [s0[0] - x, s0[1] - y];
  const zonas = d.zonas.map((z) => {
    const n = { ...z, poligono: z.poligono.map(mapa) };
    // (andar ao contrário vira a força; girar 180° vira de novo: fica igual)
    if (z.centro) n.centro = mapa(z.centro);
    if (z.alvo) n.alvo = mapa(z.alvo);
    if (z.sentido) n.sentido = -z.sentido;
    delete n.nariz;   // (03/12: a Junção não tem a faixa do nariz — lá as bolinhas saem pelo lado do nariz)
    return n;
  });
  const g = {
    ...d, zonas, pisos: d.pisos.map((q) => q.map(mapa)),
    paredes: d.paredes.map(([a, b, c, e]) => [...mapa([a, b]), ...mapa([c, e])]),
    postes: d.postes.map(([x, y, r]) => [...mapa([x, y]), r]), obstaculos: d.obstaculos.map((o) => o.map(mapa)),
    caminho: [...d.caminho].reverse().map(mapa),
    entradas: d.saidas.map((k) => ({ p: mapa(k.p), t: k.t, W: k.W })), saidas: d.entradas.map((k) => ({ p: mapa(k.p), t: k.t, W: k.W })),
    original: d, mapa,
  };
  const xs = [], ys = [];
  for (const z of zonas) for (const [x, y] of z.poligono) { xs.push(x); ys.push(y); }
  g.caixa = { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
  return g;
}

// ---------- Girar e pôr no lugar ----------
export function transformacao(b) {
  const a = (((b.params && b.params.giro) || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), x0 = Number(b.x) || 0, y0 = Number(b.y) || 0;
  const ponto = ([x, y]) => [x0 + x * c - y * s, y0 + x * s + y * c];
  const dir = ([x, y]) => [x * c - y * s, x * s + y * c];
  return { ponto, dir, angulo: a, x: x0, y: y0 };
}
// As conexões do bloco no mundo: {entradas, saidas, entrada, saida}; cada uma {p, t (radianos), W}
// O TESTE do editor roda também sem o Final (01/12, pedido do usuário: testar um
// pedaço a partir do CHECKPOINT): vale se o único problema é a falta dele
// Quanto do caminho da pista (pista.caminho, a partir do Começo) fica antes do
// ponto — para pôr os CHECKPOINTS do teste na ordem da pista (01/12)
export function distanciaNoCaminho(pista, [x, y]) {
  const c = (pista && pista.caminho) || []; let melhor = Infinity, onde = 0, andado = 0;
  for (let i = 1; i < c.length; i++) {
    const [ax, ay] = c[i - 1], [bx, by] = c[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    const d = Math.hypot(x - ax - t * dx, y - ay - t * dy), L = Math.sqrt(l2);
    if (d < melhor) { melhor = d; onde = andado + t * L; }
    andado += L;
  }
  return onde;
}
export const podeTestar = (analise) => !!analise && !!analise.pista && analise.erros.every((e) => e.semFinal);
export function conexoesDoBloco(b, quantas = 1000) {
  if (!BLOCOS[b.tipo]) return { entradas: [], saidas: [], entrada: null, saida: null };
  const g = geometriaDoBloco(b.tipo, b.params, quantas), T = transformacao(b);
  const c = (k) => ({ p: T.ponto(k.p), t: k.t + T.angulo, W: k.W });
  const entradas = g.entradas.map(c), saidas = g.saidas.map(c);
  return { entradas, saidas, entrada: entradas[0] || null, saida: saidas[0] || null };
}
// Põe o bloco b com a conexão dele (qual: "entrada"/"saida", indice) na
// conexão k de outro bloco (mesma direção de andar). A largura do corredor
// acompanha quando a conexão é a 1ª entrada
export function encaixar(b, qual, indice, k, quantas = 1000) {
  if (qual === "entrada" && indice === 0 && !BLOCOS[b.tipo].larguraFixa && "corredor" in parametrosDoBloco(b.tipo)) b.params.corredor = k.W;
  const g = geometriaDoBloco(b.tipo, b.params, quantas), L = (qual === "entrada" ? g.entradas : g.saidas)[indice];
  if (!L) return;
  const a = k.t - L.t, c = Math.cos(a), s = Math.sin(a);
  b.params.giro = normalizarGiro((a * 180) / Math.PI);
  b.x = Math.round((k.p[0] - (L.p[0] * c - L.p[1] * s)) * 1000) / 1000;
  b.y = Math.round((k.p[1] - (L.p[0] * s + L.p[1] * c)) * 1000) / 1000;
}
export const encaixarEntrada = (b, k, quantas) => encaixar(b, "entrada", 0, k, quantas);
export const encaixarSaida = (b, k, quantas) => encaixar(b, "saida", 0, k, quantas);
export const DISTANCIA_DA_JUNTA = 1.5;
export const conectados = (a, b) => !!a && !!b && Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < DISTANCIA_DA_JUNTA &&
  Math.abs(normalizarGiro(((a.t - b.t) * 180) / Math.PI)) < 1.5;

// Pista em SEQUÊNCIA (sem giro: as oficiais e as salvas antes da montagem
// livre): cada bloco encaixado no fim do anterior, como era
export function encadear(blocos, quantas = 1000) {
  const saida = blocos.map((b) => ({ ...b, params: { ...b.params } }));
  let k = { p: [0, 0], t: 0, W: 160 };
  for (const b of saida) {
    if (!BLOCOS[b.tipo]) continue;
    if (ehComeco(b.tipo)) { b.x = 0; b.y = 0; b.params.giro = GIRO_PADRAO; }
    // (só nas oficiais: entradaNaSequencia escolhe por qual entrada o bloco
    // encaixa — a JUNÇÃO logo depois da DIVISÃO encaixa pela 2ª, senão as
    // entradas ficam trocadas de lado e sobra uma saída solta)
    else encaixar(b, "entrada", b.entradaNaSequencia || 0, k, quantas);
    const c = conexoesDoBloco(b, quantas);
    if (c.saida) k = c.saida;
  }
  return saida;
}
export const emSequencia = (blocos) => blocos.length > 0 && blocos.every((b) => !b.params || !Number.isFinite(Number(b.params.giro)));

// (03/12) As pontas e as caixas só precisam olhar as mesmas células.
// Em 200 peças soltas, a montagem rápida caiu de 16,8 para 7,0 ms.
// Caixa enorme ou fora do campo vai à parte, sem encher a grade de quadrados.
function gradeEspacial(tamanho) {
  const celulas = new Map(), todos = [], grandes = [];
  function faixa({ x1, y1, x2, y2 }) {
    const a = Math.floor(x1 / tamanho), b = Math.floor(y1 / tamanho);
    const c = Math.floor(x2 / tamanho), d = Math.floor(y2 / tamanho);
    if (![a, b, c, d].every(Number.isSafeInteger) || c < a || d < b || (c - a + 1) * (d - b + 1) > 64) return null;
    return [a, b, c, d];
  }
  function percorrer([a, b, c, d], visitar) {
    for (let x = a; x <= c; x++) for (let y = b; y <= d; y++) visitar(`${x},${y}`);
  }
  return {
    inserir(caixa, item) {
      todos.push(item);
      const f = faixa(caixa);
      if (!f) { grandes.push(item); return; }
      percorrer(f, (chave) => {
        const lista = celulas.get(chave);
        if (lista) lista.push(item); else celulas.set(chave, [item]);
      });
    },
    buscar(caixa) {
      const f = faixa(caixa);
      if (!f) return new Set(todos);
      const candidatos = new Set(grandes);
      percorrer(f, (chave) => { for (const item of celulas.get(chave) || []) candidatos.add(item); });
      return candidatos;
    },
  };
}
const caixaDaPonta = ([x, y], margem = 0) => ({ x1: x - margem, y1: y - margem, x2: x + margem, y2: y + margem });

// As LIGAÇÕES: uma saída exatamente numa entrada de outro bloco
// ([quem sai, quem entra, saída, entrada]).
function ligarBlocos(blocos, quantas = 1000) {
  const conexoes = new Map();
  for (const b of blocos) {
    try { conexoes.set(b.id, conexoesDoBloco(b, quantas)); } catch (erro) { /* (o erro aparece na montagem) */ }
  }
  return { conexoes, ligacoes: ligarPontas(blocos, conexoes) };
}
function ligarPontas(blocos, conexoes) {
  // (03/12) Só olha entradas próximas, na MESMA ordem de bloco e de ponta.
  const grade = gradeEspacial(16);
  let ordem = 0;
  for (const b of blocos) conexoes.get(b.id)?.entradas.forEach((e, j) => {
    grade.inserir(caixaDaPonta(e.p), { b, e, j, ordem: ordem++, chave: `${b.id}:${j}` });
  });
  const ligacoes = [], ocupada = new Set();
  for (const a of blocos) conexoes.get(a.id)?.saidas.forEach((s, i) => {
    let primeira = null;
    for (const p of grade.buscar(caixaDaPonta(s.p, DISTANCIA_DA_JUNTA))) {
      if (p.b !== a && (!primeira || p.ordem < primeira.ordem) && !ocupada.has(p.chave) && conectados(s, p.e)) primeira = p;
    }
    if (primeira) { ligacoes.push([a.id, primeira.b.id, i, primeira.j]); ocupada.add(primeira.chave); }
  });
  return ligacoes;
}
function largurasDasLigacoes(conexoes, ligacoes) {
  const larguras = new Map();
  for (const [a, b, i, j] of ligacoes) if (j === 0) larguras.set(b, conexoes.get(a).saidas[i].W);
  return larguras;
}
// ---------- Montar uma pista (a corrida, o editor e as oficiais) ----------
// definicao: {nome, tema, blocos}; quantas: o tamanho da caixa da largada (o
// limite de bolinhas do programa). Devolve {ok, pista, erros, avisos, ligacoes}
// (ligacoes: [idDeQuemSai, idDeQuemEntra, saida, entrada]): erros impedem
// correr; avisos não (montagem livre: conexão solta é aviso).
// lados: false = sem o lado da rampa de cada parede (ladoDasParedes = null). Só o
// editor usa, DURANTE um arrasto (é ~metade do custo e o desenho 2D não usa);
// ao soltar, ele monta de novo completo. Física, 3D e corrida: sempre completo.
// campo: o tamanho máximo da pista (px; o editor e a leitura dos códigos usam
// TAMANHO_DO_CAMPO — 02/12, pedido do usuário). Sem ele (as oficiais), não confere.
export function montarPista(definicao, { quantas = 1000, lados = true, campo = 0, encontros = true } = {}) {
  const erros = [], avisos = [];
  let blocos = Array.isArray(definicao && definicao.blocos) ? definicao.blocos.filter((b) => b && typeof b === "object") : [];
  for (const b of blocos) if (!BLOCOS[b.tipo]) erros.push({ texto: `Bloco desconhecido: ${b.tipo}.`, bloco: b.id });
  blocos = blocos.filter((b) => BLOCOS[b.tipo]);
  if (emSequencia(blocos)) blocos = encadear(blocos, quantas);
  const comecos = blocos.filter((b) => ehComeco(b.tipo)), finais = blocos.filter((b) => BLOCOS[b.tipo].final);
  if (!comecos.length) erros.push({ texto: "Falta o Começo." });
  if (comecos.length > 1) erros.push({ texto: "Só pode haver um Começo.", bloco: comecos[1].id });
  if (!finais.length) erros.push({ texto: "Falta o Final.", semFinal: true });   // (só isso: pedido do usuário, 30/11; semFinal: o TESTE deixa rodar assim — 01/12)
  if (finais.length > 1) erros.push({ texto: "Só pode haver uma chegada: o Final: Reta ou o Final: Arco.", bloco: finais[1].id });
  const pista = { nome: (definicao && definicao.nome) || "Pista", tema: (definicao && definicao.tema) || TEMA_DE_CIMA, modo: "cima",
                  jogo: definicao && typeof definicao.jogo === "string" ? definicao.jogo : null,   // (09/12: a versão em que foi feita — o rebote do BUMPER, ver versao.js)
                  paredes: [], ladoDasParedes: [], blocoDaParede: [], blocoDoPiso: [], blocoDoPoste: [], blocoDoObstaculo: [], postes: [], zonas: [], pisos: [], obstaculos: [], turbos: [], rotores: [], canhoes: [], funis: [], bumpers: [], caixas: [], arco: null, blocos: [], caminho: [], portais: [], saidasDePortal: [], botoes: [], portas: [], barreiras: [], freios: [] };
  const info = new Map(), chaoDosBlocos = new Map();
  const { conexoes, ligacoes } = ligarBlocos(blocos, quantas);
  // a largura de quem chega na 1ª entrada (para o funil da transição)
  const larguraQueChega = largurasDasLigacoes(conexoes, ligacoes);
  const sQueChega = new Map();
  // o S que não terminou num trecho passa para o seguinte (04/12; ver
  // PASSA_O_S): segue os encaixes a partir de cada trecho, na ordem dos blocos
  const proximo = new Map();
  for (const [a, b, i, j] of ligacoes) if (i === 0 && j === 0) proximo.set(a, b);
  const porId = new Map(blocos.map((b) => [b.id, b]));
  // (só passa se quem vem depois é um trecho da mesma largura — ele continua o
  // S — ou um FINAL, que cresce o que precisar para terminar o S antes da linha;
  // a Junção, o Canhão... afunilam do jeito deles: medido na Pista Cuzona, uma
  // Junção recebendo 580 derrubava muito mais, 404 → 152 chegaram)
  const passaDe = (b) => {
    const n = porId.get(proximo.get(b.id));
    if (!n || !PASSA_O_S.has(b.tipo)) return false;
    if (BLOCOS[n.tipo] && BLOCOS[n.tipo].final) return true;
    if (!PASSA_O_S.has(n.tipo)) return false;
    const pn = parametrosDoBloco(n.tipo, n.params), pb = parametrosDoBloco(b.tipo, b.params);
    return Math.abs(pn.corredor - pb.corredor) < 1;
  };
  const sInteiro = !!(definicao && typeof definicao.jogo === "string" && versaoDepoisDe(definicao.jogo, ULTIMA_VERSAO_SEM_S_NO_PORTAL));   // (o S inteiro no PORTAL — ver geometriaDoBloco)
  for (const b0 of blocos) {
    let b = b0, voltas = 0;
    while (b && PASSA_O_S.has(b.tipo) && voltas++ < blocos.length) {
      let g;
      try { g = geometriaDoBloco(b.tipo, b.params, quantas, larguraQueChega.get(b.id), sQueChega.get(b.id), passaDe(b), sInteiro); } catch (erro) { break; }
      const s = g.saidas[0], n = proximo.get(b.id);
      if (!s || !s.segue || n === undefined || sQueChega.has(n)) break;
      larguraQueChega.set(n, s.W); sQueChega.set(n, s.segue);
      b = porId.get(n);
    }
  }
  for (const b of blocos) {
    let g;
    try { g = geometriaDoBloco(b.tipo, b.params, quantas, larguraQueChega.get(b.id), sQueChega.get(b.id), passaDe(b), sInteiro); } catch (erro) { erros.push({ texto: `Não consegui montar ${nomeDoBloco(b.tipo)}.`, bloco: b.id }); continue; }
    const T = transformacao(b), P = T.ponto, D = T.dir;
    const z0 = pista.zonas.length, formas = [];
    for (const z of g.zonas) {
      const zona = { ...z, poligono: z.poligono.map(P), bloco: b.id };   // (bloco: a QUEDA DE BLOCOS desliga a zona junto)
      if (z.dir) zona.dir = D(z.dir);
      if (z.centro) zona.centro = P(z.centro);
      if (z.alvo) zona.alvo = P(z.alvo);
      if (z.nariz) zona.nariz = { p: P(z.nariz.p), u: D(z.nariz.u), n: D(z.nariz.n) };   // (03/12: a faixa do nariz da Divisão)
      pista.zonas.push(zona);
      formas.push(zona.poligono);
    }
    const meusPisos = g.pisos.map((q) => q.map(P));
    for (const q of meusPisos) { pista.pisos.push(q); pista.blocoDoPiso.push(b.id); }
    const minhasParedes = g.paredes.map(([x1, y1, x2, y2]) => [...P([x1, y1]), ...P([x2, y2])]);
    chaoDosBlocos.set(b.id, { pisos: meusPisos, miolos: contornosFechados(minhasParedes) });
    for (const w of minhasParedes) { pista.paredes.push(w); pista.blocoDaParede.push(b.id); }
    for (const [x, y, r] of g.postes) { pista.postes.push([...P([x, y]), r]); pista.blocoDoPoste.push(b.id); }
    for (const o of g.obstaculos) { pista.obstaculos.push(o.map(P)); pista.blocoDoObstaculo.push(b.id); }
    for (const t of g.turbos) {
      const turbo = { ...t, poligono: t.poligono.map(P), dir: D(t.dir), origem: P(t.origem), angulo: t.angulo + T.angulo, bloco: b.id };
      pista.turbos.push(turbo);
      formas.push(turbo.poligono);
    }
    for (const f of g.freios || []) { const fr = { ...f, poligono: f.poligono.map(P), origem: P(f.origem), angulo: f.angulo + T.angulo, bloco: b.id }; pista.freios.push(fr); formas.push(fr.poligono); }
    for (const u of g.bumpers || []) { const bu = { ...u, centro: P(u.centro), bloco: b.id }; pista.bumpers.push(bu); formas.push(contornoDoBumper(bu)); }
    for (const c of g.caixas || []) { const cx = { ...c, centro: P(c.centro), angulo: (c.angulo || 0) + T.angulo, bloco: b.id }; pista.caixas.push(cx); formas.push(cantosDaCaixa(cx)); }
    for (const q of g.barreiras || []) pista.barreiras.push({ linha: [...P(q.linha.slice(0, 2)), ...P(q.linha.slice(2))], centro: P(q.centro), dir: D(q.dir), W: q.W, bloco: b.id });
    for (const r of g.rotores || []) pista.rotores.push({ ...r, centro: P(r.centro), bloco: b.id });
    for (const c of g.canhoes || []) pista.canhoes.push({ ...c, gatilho: [...P(c.gatilho.slice(0, 2)), ...P(c.gatilho.slice(2))], dir: D(c.dir), de: P(c.de), bloco: b.id });   // (bloco: só para o editor achar o canhão)
    for (const f of g.funis || []) pista.funis.push({ ...f, bloco: b.id, centro: P(f.centro), boca: P(f.boca), dir: D(f.dir), pinos: (f.pinos || []).map(([x, y, r]) => [...P([x, y]), r]) });
    if (g.arco) pista.arco = { a: P(g.arco.a), b: P(g.arco.b) };
    // PORTAL: o Azul (o portão) e o Rosa (no ar); a ligação vem depois de todos
    if (g.portal) { const p = parametrosDoBloco(b.tipo, b.params); pista.portais.push({ bloco: b.id, numero: p.numero, canal: p.canal, linha: [...P(g.portal.linha.slice(0, 2)), ...P(g.portal.linha.slice(2))], centro: P(g.portal.centro), dir: D(g.portal.dir), W: g.portal.W, fundo: PORTAL.fundo, saida: -1 }); }
    for (const s of g.saidasDePortal || []) { const p = parametrosDoBloco(b.tipo, b.params); pista.saidasDePortal.push({ bloco: b.id, canal: p.canal, velocidade: p.velocidade / 100, centro: P(s.centro), dir: D(s.dir), W: LARGURA_DA_SAIDA_DE_PORTAL, azuis: [], altura: PORTAL.altura, tunel: PORTAL.tunel, quedaPassos: PORTAL.quedaPassos }); formas.push(contornoDaSaidaDePortal(pista.saidasDePortal.at(-1))); }
    // BOTÃO + PORTA (07/12): o par vem depois de todos, pelo número
    for (const u of g.botoes || []) { const p = parametrosDoBloco(b.tipo, b.params), bo = { bloco: b.id, numero: p.numero, centro: P(u.centro), raio: u.raio, porta: -1 }; pista.botoes.push(bo); formas.push(contornoDoBotao(bo)); }
    for (const q of g.portas || []) {
      const p = parametrosDoBloco(b.tipo, b.params), eixo = D([0, 1]), c = P(q.centro), h = q.comprimento / 2;
      const po = { bloco: b.id, numero: p.numero, centro: c, eixo, comprimento: q.comprimento, lado: q.lado >= 0 ? 1 : -1, espessura: q.espessura || PORTA.espessura,
                   a: [c[0] - eixo[0] * h, c[1] - eixo[1] * h], b: [c[0] + eixo[0] * h, c[1] + eixo[1] * h], botao: -1 };
      pista.portas.push(po); formas.push(contornoDaPorta(po));
    }
    if (ehComeco(b.tipo)) {
      // A largada: a caixa local (a grade das bolinhas) + o giro e o lugar
      pista.largada = { ...g.largada, x: T.x, y: T.y, giro: T.angulo };
      pista.porteira = [...P(g.porteira.slice(0, 2)), ...P(g.porteira.slice(2))];
      const l = g.largada, cantos = [[l.x1, l.y1], [l.x2, l.y1], [l.x2, l.y2], [l.x1, l.y2]].map(P);
      pista.vistaDaLargada = { x1: Math.min(...cantos.map((c) => c[0])), y1: Math.min(...cantos.map((c) => c[1])), x2: Math.max(...cantos.map((c) => c[0])), y2: Math.max(...cantos.map((c) => c[1])) };
      formas.push(cantos);
    }
    if (BLOCOS[b.tipo].final) { pista.chegada = [...P(g.chegada.slice(0, 2)), ...P(g.chegada.slice(2))]; pista.chegadaAtras = !!g.chegadaAtras; }
    const c = conexoes.get(b.id) || conexoesDoBloco(b, quantas);
    const registro = { id: b.id, tipo: b.tipo, zonas: [z0, pista.zonas.length], formas, caixa: caixaDe(formas.flat()),
                       entradas: c.entradas, saidas: c.saidas, entrada: c.entrada, saida: c.saida, caminho: g.caminho.map(P),
                       inicio: c.entrada || { p: [T.x, T.y], t: T.angulo, W: 0 }, fim: c.saida || c.entrada || { p: [T.x, T.y], t: T.angulo, W: 0 } };
    pista.blocos.push(registro);
    info.set(b.id, registro);
  }
  // PORTAL: cada Azul vai para o Rosa do mesmo canal (sem Rosa = erro: a
  // bolinha não teria para onde ir); Rosa sem Azul = aviso. O Rosa tem a
  // largura do maior Azul dele (o lado de cá vira o lado de lá)
  for (const a of pista.portais) {
    a.saida = pista.saidasDePortal.findIndex((s) => s.canal === a.canal);
    if (a.saida < 0) erros.push({ texto: `Portal ${a.numero}: falta a saída (o portal rosa).`, bloco: a.bloco });
    else { const s = pista.saidasDePortal[a.saida]; s.azuis.push(a.numero); s.W = Math.max(a.W, s.azuis.length > 1 ? s.W : 0); }
  }
  for (const s of pista.saidasDePortal) {
    s.azuis.sort((x, y) => x - y);
    if (!s.azuis.length) avisos.push({ texto: "Saída de portal sem portal azul.", bloco: s.bloco, livre: true });
  }
  // BOTÃO + PORTA (07/12): cada botão abre a porta do MESMO número (só uma; o
  // editor não deixa repetir). Sem par = aviso (o botão não faz nada; a porta fica parada)
  for (const [i, u] of pista.botoes.entries()) {
    const k = pista.portas.findIndex((q) => q.numero === u.numero && q.botao < 0);
    if (k >= 0) { u.porta = k; pista.portas[k].botao = i; } else avisos.push({ texto: `Botão ${u.numero}: falta a porta.`, bloco: u.bloco });
  }
  for (const q of pista.portas) if (q.botao < 0) avisos.push({ texto: `Porta ${q.numero}: falta o botão.`, bloco: q.bloco });
  // (com erro a pista não corre, mas o editor continua desenhando tudo o que
  // dá: antes, sem o FINAL, os blocos sumiam da tela — visto em 28/11)
  const seguinte = new Map();  // o 1º encaixe de cada saída (o caminho segue a 1ª saída)
  for (const [a, b, i] of ligacoes) if (!seguinte.has(a) || i === 0) seguinte.set(a, b);
  // O caminho: do COMEÇO pelos encaixes; depois, reto até a chegada
  const comeco = pista.blocos.find((b) => ehComeco(b.tipo)), final = pista.blocos.find((b) => BLOCOS[b.tipo].final);
  const vistos = new Set();
  const juntar = (pts) => { for (const q of pts) { const u = pista.caminho.at(-1); if (!u || Math.hypot(q[0] - u[0], q[1] - u[1]) > 0.5) pista.caminho.push(q); } };
  // (PORTAL, 02/12: no Azul o caminho continua no bloco embaixo de onde o Rosa
  // solta as bolinhas, a partir do ponto do caminho dele mais perto do pouso)
  for (let b = comeco, desde = 0; b && !vistos.has(b.id);) {
    vistos.add(b.id);
    juntar(desde ? b.caminho.slice(desde) : b.caminho);
    desde = 0;
    if (b === final) break;
    let prox = info.get(seguinte.get(b.id));
    const a = !prox && BLOCOS[b.tipo].portal === "entrada" ? pista.portais.find((q) => q.bloco === b.id) : null, sp = a && a.saida >= 0 ? pista.saidasDePortal[a.saida] : null;
    if (sp) {
      const q = [sp.centro[0] + sp.dir[0] * 100, sp.centro[1] + sp.dir[1] * 100], k = pista.pisos.findIndex((pp, i) => pista.blocoDoPiso[i] !== b.id && dentroDoPoligono(q[0], q[1], pp));
      prox = k >= 0 ? info.get(pista.blocoDoPiso[k]) : null;
      if (prox) { let m = Infinity; prox.caminho.forEach((c, i) => { const d = Math.hypot(c[0] - q[0], c[1] - q[1]); if (d < m) { m = d; desde = i; } }); }
    }
    b = prox;
  }
  if (final && !vistos.has(final.id)) {
    avisos.push({ texto: "Final não encaixado.", bloco: final.id, localizar: true });   // (curto: pedido do usuário, 30/11; o caminho segue reto do último encaixe até ele)
    juntar(final.caminho);
  }
  // Avisos (montagem livre: nada disso impede correr)
  const usadas = new Set(), entraram = new Set();
  for (const [a, b, i, j] of ligacoes) { usadas.add(`${a}:${i}`); entraram.add(`${b}:${j}`); }
  for (const b of pista.blocos) {
    const n = (lista) => (lista.length > 1 ? (i) => ` ${i + 1}` : () => "");
    b.entradas.forEach((_, j) => { if (!entraram.has(`${b.id}:${j}`)) avisos.push({ texto: `${nomeDoBloco(b.tipo)}: a entrada${n(b.entradas)(j)} está solta.`, bloco: b.id, livre: true }); });
    b.saidas.forEach((_, i) => { if (!usadas.has(`${b.id}:${i}`)) avisos.push({ texto: `${nomeDoBloco(b.tipo)}: a saída${n(b.saidas)(i)} está solta.`, bloco: b.id, livre: true, saida: i }); });
  }
  // (encontros: false = sem abrir — o editor, arrastando, quando a conta é pesada; ver reanalisarRapido)
  { const t0 = performance.now(); pista.paredesTiradas = encontros ? abrirEncontros(pista) : []; pista.msDosEncontros = encontros ? performance.now() - t0 : 0; }
  // BOTÃO NA PAREDE (07/12, pedido do usuário: "se parte dele for na parede, ser
  // um desenho de cima"): o botão que encosta numa parede (depois dos encontros)
  // fica marcado e a corrida desenha ele chapado, por cima da parede
  const caixas = pista.botoes.length >= 32 && pista.paredes.length >= 512 ? caixasDasParedes(pista.paredes) : null;
  for (const u of pista.botoes) {
    const lim = u.raio + ESPESSURA / 2;
    const encosta = ([x1, y1, x2, y2]) => {
      const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((u.centro[0] - x1) * dx + (u.centro[1] - y1) * dy) / L)) : 0;
      const ex = x1 + dx * t - u.centro[0], ey = y1 + dy * t - u.centro[1];
      return ex * ex + ey * ey < lim * lim;
    };
    if (!caixas) { u.naParede = pista.paredes.some(encosta); continue; }
    const [x, y] = u.centro, margem = lim + 1;  // folga para arredondamento na projeção
    u.naParede = caixas.some(c => {
      if (x < c.x1 - margem || x > c.x2 + margem || y < c.y1 - margem || y > c.y2 + margem) return false;
      for (let i = c.inicio; i < c.fim; i++) if (encosta(pista.paredes[i])) return true;
      return false;
    });
  }
  const pontos = pista.blocos.flatMap((b) => b.formas.flat()).concat(pista.paredes.flatMap(([a, b, c, d]) => [[a, b], [c, d]]));
  pista.caixa = pontos.length ? caixaDe(pontos) : { x1: -500, y1: -300, x2: 500, y2: 300 };
  if (campo && (pista.caixa.x2 - pista.caixa.x1 > campo || pista.caixa.y2 - pista.caixa.y1 > campo)) {
    const f = (v) => Math.round(v).toLocaleString("pt-BR");
    erros.push({ texto: `A pista passou do tamanho do campo (${f(campo)} × ${f(campo)}): ela tem ${f(pista.caixa.x2 - pista.caixa.x1)} × ${f(pista.caixa.y2 - pista.caixa.y1)}.`, campo: true });
  }
  pista.limites = { x1: pista.caixa.x1 - 400, y1: pista.caixa.y1 - 400, x2: pista.caixa.x2 + 400, y2: pista.caixa.y2 + 400 };
  // Trechos que se cruzam sem estar encaixados (ainda não há pontes)
  const ligados = new Set(ligacoes.map(([a, b]) => `${a}-${b}`));
  const zonasEncolhidas = [];
  const gradeDosBlocos = gradeEspacial(512);
  pista.blocos.forEach((b, i) => { if (!BLOCOS[b.tipo].solto) gradeDosBlocos.inserir(b.caixa, i); });
  for (let i = 0; i < pista.blocos.length; i++) {
    const a = pista.blocos[i], p = a.caixa;
    if (BLOCOS[a.tipo].solto) continue;
    // 02/12: a grade só tira pares distantes. Os avisos saem na ordem de antes.
    const candidatos = [...gradeDosBlocos.buscar(p)].filter((j) => j > i).sort((j, k) => j - k);
    for (const j of candidatos) {
      const b = pista.blocos[j], q = b.caixa;
      // (ENCONTRO DE PISTAS, 02/12, pedido do usuário: duas peças de pista uma
      // dentro da outra não são mais erro — as paredes que entraram uma na outra
      // saem, ver abrirEncontros; com as especiais continua sendo erro)
      if (BLOCOS_DO_ENCONTRO.has(a.tipo) && BLOCOS_DO_ENCONTRO.has(b.tipo)) continue;
      if (p.x2 < q.x1 || q.x2 < p.x1 || p.y2 < q.y1 || q.y2 < p.y1 || ligados.has(`${a.id}-${b.id}`) || ligados.has(`${b.id}-${a.id}`)) continue;
      // (pedido do usuário, 28/11: bloco dentro de outro é ERRO — não corre nem
      // salva, e o editor pinta os dois de vermelho; só valerá com pontes/subsolo)
      if (formasSeTocam(pista, a, b, zonasEncolhidas)) {
        erros.push({ texto: `${nomeDoBloco(a.tipo)} e ${nomeDoBloco(b.tipo)} estão um dentro do outro: afaste (ainda não há pontes).`, bloco: b.id, cruza: [a.id, b.id] });
        pista.cruzados = pista.cruzados || new Set();
        pista.cruzados.add(a.id); pista.cruzados.add(b.id);
      }
    }
  }
  // FREIO bem lento de ponta a ponta do corredor = aviso (não proíbe): atravessa a poça no
  // meio dela; sobrou menos de uma bolinha de chão livre dos dois lados?
  if (lados) for (const f of pista.freios) {
    if (f.velocidade > FREIO_LENTO) continue;
    const c = Math.cos(f.angulo), s = Math.sin(f.angulo), chao = (l) => { const x = f.origem[0] + c * f.comprimento / 2 - s * l, y = f.origem[1] + s * f.comprimento / 2 + c * l; return pista.pisos.some((q) => dentroDoPoligono(x, y, q)); };
    if (!chao(0)) continue;
    const livre = (l) => { const w = f.largura / 2 - 12; let k = 0; while (k < 24 && chao(l * (w + k))) k += 4; return k; };
    if (livre(1) < 24 && livre(-1) < 24) avisos.push({ texto: "Freio lento na largura toda: pode formar fila.", bloco: f.bloco });
  }
  pista.ladoDasParedes = lados ? ladosDasParedes(pista.paredes, pista.blocoDaParede, chaoDosBlocos) : null;
  return { ok: erros.length === 0, pista, erros, avisos, ligacoes, cruzados: pista.cruzados || new Set() };
}

// Uma caixa por lote de paredes, já depois dos cortes dos encontros.
const LOTE_DE_PAREDES = 32;
function caixasDasParedes(paredes) {
  const caixas = [];
  for (let inicio = 0; inicio < paredes.length; inicio += LOTE_DE_PAREDES) {
    const fim = Math.min(inicio + LOTE_DE_PAREDES, paredes.length);
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (let i = inicio; i < fim; i++) {
      const p = paredes[i];
      x1 = Math.min(x1, p[0], p[2]); y1 = Math.min(y1, p[1], p[3]);
      x2 = Math.max(x2, p[0], p[2]); y2 = Math.max(y2, p[1], p[3]);
    }
    caixas.push({ x1, y1, x2, y2, inicio, fim });
  }
  return caixas;
}
// ENCONTRO DE PISTAS (02/12, pedido do usuário: "quando uma pista entra
// dentro da outra [...] somem as paredes que entraram uma nas outras mesmo,
// deixando assim um caminho"): o trecho de parede de um bloco que fica DENTRO
// do chão de OUTRO bloco (mais que MARGEM_DO_ENCONTRO px da borda dele) sai —
// da física, do desenho, do editor e do mapa de progresso (todos usam
// pista.paredes). A parede é cortada onde cruza a borda do outro chão; parede
// sem trecho dentro fica como era (inteira: as pistas de sempre não mudam).
// Encaixe comum não conta (lá as paredes terminam NA borda do vizinho).
// Devolve os trechos que saíram ([x1, y1, x2, y2]: o editor mostra).
// Só as peças de PISTA abrem (as especiais — Começo, Final, Arco, Roleta,
// Canhão, Funil 3D — ficam com as paredes delas; dentro de uma delas continua
// sendo "um dentro do outro").
// (03/12, pedido do usuário: "retas/curvas/ligações grudadas no Final abram por trás ou do lado dele": o Final também)
export const BLOCOS_DO_ENCONTRO = new Set(["reta", "curva", "zigue", "funil", "salao", "salao_pinos", "bifurcacao", "divisao", "juncao", "ligacao", "turbo", "final", "arco", "barreira"]);   // (barreira, 26/12: é uma reta; sem isto a parede dela fechava a pista que passa por cima)
const MARGEM_DO_ENCONTRO = 10;
const CELULA_DO_ENCONTRO = 400;
function abrirEncontros(pista) {
  const tipo = new Map(pista.blocos.map((b) => [b.id, b.tipo])), abre = (id) => BLOCOS_DO_ENCONTRO.has(tipo.get(id));
  const pisos = pista.pisos.map((q, i) => { const c = caixaDe(q); return { q, id: pista.blocoDoPiso[i], abre: abre(pista.blocoDoPiso[i]), ...c }; });
  if (pisos.length < 2) return [];
  const grade = new Map(), C = CELULA_DO_ENCONTRO;
  pisos.forEach((p, k) => {
    for (let i = Math.floor(p.x1 / C); i <= Math.floor(p.x2 / C); i++) for (let j = Math.floor(p.y1 / C); j <= Math.floor(p.y2 / C); j++) {
      const chave = i * 65536 + j;
      if (!grade.has(chave)) grade.set(chave, []);
      grade.get(chave).push(k);
    }
  });
  const longeDaBorda = (x, y, q, d) => {
    for (let k = 0, j = q.length - 1; k < q.length; j = k++) {
      const ax = q[j][0], ay = q[j][1], dx = q[k][0] - ax, dy = q[k][1] - ay, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
      if (Math.hypot(x - ax - dx * t, y - ay - dy * t) <= d) return false;
    }
    return true;
  };
  const temChao = (x, y) => (grade.get(Math.floor(x / C) * 65536 + Math.floor(y / C)) || []).some((k) => dentroDoPoligono(x, y, pisos[k].q));
  // 1) cada parede com chão de outro bloco perto: cortada onde cruza a borda
  // dele; pedaço "fundo" (mais que a margem para dentro) sai; "raso" (dentro,
  // perto da borda) fica marcado
  const pedacos = [];   // { w, id, orig, fundo, raso }
  const vistos = new Int32Array(pisos.length), perto = [];
  let algum = false;
  pista.paredes.forEach((w, i) => {
    const id = pista.blocoDaParede[i], [ax, ay, bx, by] = w;
    if (!abre(id)) { pedacos.push({ w, id, orig: i }); return; }
    const x1 = Math.min(ax, bx), y1 = Math.min(ay, by), x2 = Math.max(ax, bx), y2 = Math.max(ay, by), marca = i + 1;
    perto.length = 0;
    for (let gi = Math.floor(x1 / C); gi <= Math.floor(x2 / C); gi++) for (let gj = Math.floor(y1 / C); gj <= Math.floor(y2 / C); gj++) {
      for (const k of grade.get(gi * 65536 + gj) || []) {
        if (vistos[k] === marca) continue;
        vistos[k] = marca;
        const p = pisos[k];
        if (p.id !== id && p.abre && !(x2 < p.x1 || x1 > p.x2 || y2 < p.y1 || y1 > p.y2)) perto.push(p);
      }
    }
    if (!perto.length) { pedacos.push({ w, id, orig: i }); return; }
    const ts = [0, 1], rx = bx - ax, ry = by - ay, comprimento = Math.hypot(rx, ry);
    for (const { q } of perto) for (let k = 0, j = q.length - 1; k < q.length; j = k++) {
      const cx = q[j][0], cy = q[j][1], sx = q[k][0] - cx, sy = q[k][1] - cy, den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((cx - ax) * sy - (cy - ay) * sx) / den, u = ((cx - ax) * ry - (cy - ay) * rx) / den;
      if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t);
    }
    ts.sort((p, q) => p - q);
    const meus = [];
    for (let k = 0; k < ts.length - 1; k++) {
      const t0 = ts[k], t1 = ts[k + 1];
      if ((t1 - t0) * comprimento < 0.01) continue;   // (cortes repetidos no mesmo ponto; parede minúscula — os arredondados são feitos de pedacinhos — também conta: o 0,01 é do PEDAÇO)
      // FUNDO = dentro do chão de outro bloco (não colado na borda dele) e com
      // chão dos DOIS lados da parede, a MARGEM_DO_ENCONTRO px (de qualquer
      // bloco: o próprio de um lado, o outro do outro). Pela distância à borda
      // do polígono só, a emenda entre dois pedaços de chão do mesmo bloco
      // contava como borda (02/12, achado pelo teste dos sorteios)
      const tm = (t0 + t1) / 2, mx = ax + rx * tm, my = ay + ry * tm, em = perto.filter((p) => dentroDoPoligono(mx, my, p.q));
      const L = comprimento || 1, nx = -ry / L * MARGEM_DO_ENCONTRO, ny = rx / L * MARGEM_DO_ENCONTRO;
      const fundo = em.some((p) => longeDaBorda(mx, my, p.q, 3)) && temChao(mx + nx, my + ny) && temChao(mx - nx, my - ny);
      if (fundo) algum = true;
      meus.push({ w: [ax + rx * t0, ay + ry * t0, ax + rx * t1, ay + ry * t1], id, orig: i, fundo, raso: !fundo && em.length > 0 });
    }
    if (meus.some((m) => m.fundo || m.raso)) pedacos.push(...meus); else pedacos.push({ w, id, orig: i });   // (nada dentro de outro chão: a parede inteira, como era; os pedaços que ficam voltam a ser um só no fim)
  });
  if (!algum) return [];
  // 2) a PONTA que sobra (02/12, o usuário viu "ainda sobra um pouquinho"):
  // pedaço raso que ficou com a ponta solta onde outro saiu também sai, e
  // assim por diante, até a parede sair do chão do outro
  const chave = (x, y) => `${Math.round(x * 4)},${Math.round(y * 4)}`;
  const vivos = new Map();   // ponta -> quantos pedaços que ficam têm essa ponta
  const conta = (q, d) => { for (const [x, y] of [[q.w[0], q.w[1]], [q.w[2], q.w[3]]]) { const c = chave(x, y); vivos.set(c, (vivos.get(c) || 0) + d); } };
  const aberta = new Set();  // pontas onde algum pedaço saiu
  for (const q of pedacos) if (q.fundo) { aberta.add(chave(q.w[0], q.w[1])); aberta.add(chave(q.w[2], q.w[3])); } else conta(q, 1);
  for (let volta = 0, mudou = true; mudou && volta < 200; volta++) {
    mudou = false;
    for (const q of pedacos) {
      if (q.fundo || !q.raso) continue;
      const a = chave(q.w[0], q.w[1]), b = chave(q.w[2], q.w[3]);
      if ((aberta.has(a) && vivos.get(a) === 1) || (aberta.has(b) && vivos.get(b) === 1)) {
        q.fundo = true; conta(q, -1); aberta.add(a); aberta.add(b); mudou = true;
      }
    }
  }
  // 3) o que ficou (pedaços seguidos da mesma parede: um só) e o que saiu
  const novas = [], donos = [], tirados = [];
  let atual = null;
  for (const q of pedacos) {
    if (q.fundo) { tirados.push(q.w); atual = null; continue; }
    if (atual && atual.orig === q.orig && Math.abs(atual.w[2] - q.w[0]) < 1e-6 && Math.abs(atual.w[3] - q.w[1]) < 1e-6) { atual.w[2] = q.w[2]; atual.w[3] = q.w[3]; continue; }
    atual = { orig: q.orig, w: [...q.w] };
    novas.push(atual.w); donos.push(q.id);
  }
  pista.paredes = novas; pista.blocoDaParede = donos;
  return tirados;
}
function caixaDe(pontos) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const [x, y] of pontos) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
  return { x1, y1, x2, y2 };
}
// RAMPA SÓ DO LADO DE DENTRO DO BLOCO (30/11, decisão do usuário: "a parede
// da pista de baixo não teria rampa para a pista do lado"). Para cada parede:
// de que lado fica o chão do PRÓPRIO bloco dela? 1 = à esquerda (andando de
// (x1, y1) para (x2, y2)), −1 = à direita, 0 = dos dois (ilha, pedra, a
// parede no meio do salão) ou nenhum (fica como antes: os dois lados). A
// física (empurrão da rampa) e o desenho (a sombra) usam só esse lado.
// O MIOLO de um contorno fechado de parede (ilha, pedra) não é chão, mesmo
// que o piso do bloco passe por baixo dele (a ilha da Divisão: sem isso a
// ponta dela ganhava a rampa do lado de dentro — 30/11).
const LONGE_DO_MEIO_DA_PAREDE = ESPESSURA / 2 + 3;
function contornosFechados(paredes) {
  const fechados = [];
  let atual = null;
  const fechar = () => {
    if (atual && atual.length > 3 && Math.hypot(atual[0][0] - atual.at(-1)[0], atual[0][1] - atual.at(-1)[1]) < 0.01) fechados.push(atual);
  };
  for (const [x1, y1, x2, y2] of paredes) {
    const u = atual && atual.at(-1);
    if (u && Math.abs(u[0] - x1) < 0.01 && Math.abs(u[1] - y1) < 0.01) atual.push([x2, y2]);
    else { fechar(); atual = [[x1, y1], [x2, y2]]; }
  }
  fechar();
  return fechados;
}
// (e um lado só é chão se uma BOLINHA cabe ali sem encostar em outra parede
// — de qualquer bloco: o miolo fino da ilha da Divisão, que não vem como
// contorno fechado, e a fresta de 24 px entre a ponta da ilha e a parede do
// caminho ao lado não são). Resultado: 1/−1 = rampa só desse lado, 0 = dos
// dois lados, 2 = de nenhum (não há chão de verdade junto da parede).
const CABE_UMA_BOLINHA = RAIO_DA_BOLINHA + ESPESSURA / 2;
function distanciaAoPedaco(x, y, [ax, ay, bx, by]) {
  const dx = bx - ax, dy = by - ay, n = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / n));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
const CELULA_DOS_LADOS = 64;
function ladosDasParedes(paredes, blocoDaParede, chaoDosBlocos) {
  // (uma grade das paredes, para olhar só as perto)
  const grade = new Map(), chave = (cx, cy) => cx * 100003 + cy;
  paredes.forEach(([x1, y1, x2, y2], i) => {
    const m = CABE_UMA_BOLINHA;
    for (let cx = Math.floor((Math.min(x1, x2) - m) / CELULA_DOS_LADOS); cx <= Math.floor((Math.max(x1, x2) + m) / CELULA_DOS_LADOS); cx++)
      for (let cy = Math.floor((Math.min(y1, y2) - m) / CELULA_DOS_LADOS); cy <= Math.floor((Math.max(y1, y2) + m) / CELULA_DOS_LADOS); cy++) {
        const k = chave(cx, cy);
        if (!grade.has(k)) grade.set(k, []);
        grade.get(k).push(i);
      }
  });
  const cabe = (x, y, eu) => {
    const l = grade.get(chave(Math.floor(x / CELULA_DOS_LADOS), Math.floor(y / CELULA_DOS_LADOS))) || [];
    return !l.some((i) => i !== eu && distanciaAoPedaco(x, y, paredes[i]) < CABE_UMA_BOLINHA - 1);
  };
  return paredes.map((w, i) => {
    const chao = chaoDosBlocos.get(blocoDaParede[i]);
    if (!chao) return 0;
    const [x1, y1, x2, y2] = w, dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy);
    if (l < 1e-6) return 0;
    const nx = -dy / l, ny = dx / l, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, k = CABE_UMA_BOLINHA + 1;
    const noChao = (x, y) => chao.pisos.some((q) => dentroDoPoligono(x, y, q)) && !chao.miolos.some((q) => dentroDoPoligono(x, y, q)) && cabe(x, y, i);
    const esquerda = noChao(mx + nx * k, my + ny * k), direita = noChao(mx - nx * k, my - ny * k);
    return esquerda && direita ? 0 : esquerda ? 1 : direita ? -1 : 2;
  });
}
export function dentroDoPoligono(x, y, p) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  }
  return d;
}
// (os polígonos um pouco encolhidos: encostar na emenda não conta)
function encolherZona(poly) {
  const c = poly.reduce((s, v) => [s[0] + v[0], s[1] + v[1]], [0, 0]).map((v) => v / poly.length);
  const pontos = poly.map((v) => [v[0] + (c[0] - v[0]) * 0.06, v[1] + (c[1] - v[1]) * 0.06]);
  return { pontos, caixa: caixaDe(pontos) };
}
function formasSeTocam(pista, a, b, encolhidas) {
  const cruza = (p1, p2, q1, q2) => {
    const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const d1 = d(q1, q2, p1), d2 = d(q1, q2, p2), d3 = d(p1, p2, q1), d4 = d(p1, p2, q2);
    return d1 * d2 < 0 && d3 * d4 < 0;
  };
  for (let i = a.zonas[0]; i < a.zonas[1]; i++) for (let j = b.zonas[0]; j < b.zonas[1]; j++) {
    if (pista.zonas[i].soForca || pista.zonas[j].soForca) continue;
    // 02/12: num zigue-zague as caixas dos blocos se cruzam mesmo quando
    // as curvas estão longe. Só confere as pontas e bordas das curvas perto.
    const u = encolhidas[i] ??= encolherZona(pista.zonas[i].poligono);
    const v = encolhidas[j] ??= encolherZona(pista.zonas[j].poligono);
    const c = u.caixa, d = v.caixa;
    // (1 px de folga: o teste de dentro arredonda e pode passar da caixa)
    if (c.x2 < d.x1 - 1 || d.x2 < c.x1 - 1 || c.y2 < d.y1 - 1 || d.y2 < c.y1 - 1) continue;
    const p = u.pontos, q = v.pontos;
    let toca = p.some(([x, y]) => dentroDoPoligono(x, y, q)) || q.some(([x, y]) => dentroDoPoligono(x, y, p));
    // (um atravessando o outro, sem ponta dentro: as bordas se cruzam)
    for (let k = 0; !toca && k < p.length; k++) for (let m = 0; !toca && m < q.length; m++) if (cruza(p[k], p[(k + 1) % p.length], q[m], q[(m + 1) % q.length])) toca = true;
    // FOLGA FIXA (03/12, decisão do usuário): os 6% acima dão pouca folga a
    // pedaço de chão pequeno (a Divisão nova tem o chão em ~20 pedaços: 52 px
    // de largura = 1,5 px de folga) e um código da 2.0 com 4 px de encosto
    // deixava de abrir. Só é erro se um entra MAIS de FOLGA_DO_ENCOSTO no
    // outro (medido no polígono inteiro, sem encolher). Só tira erro, nunca põe.
    if (toca && fundoDoEncontro(pista.zonas[i].poligono, pista.zonas[j].poligono) > FOLGA_DO_ENCOSTO) return true;
  }
  return false;
}
// Quanto dois pedaços de chão entram um no outro, em px (eixos separadores, no
// contorno convexo de cada um: se der para separar empurrando menos que isso
// por algum lado, é encosto, não "um dentro do outro").
export const FOLGA_DO_ENCOSTO = 10;
function contornoConvexo(pontos) {
  const p = pontos.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const giro = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const baixo = [], cima = [];
  for (const v of p) { while (baixo.length >= 2 && giro(baixo[baixo.length - 2], baixo[baixo.length - 1], v) <= 0) baixo.pop(); baixo.push(v); }
  for (let k = p.length - 1; k >= 0; k--) { const v = p[k]; while (cima.length >= 2 && giro(cima[cima.length - 2], cima[cima.length - 1], v) <= 0) cima.pop(); cima.push(v); }
  return baixo.slice(0, -1).concat(cima.slice(0, -1));
}
function fundoDoEncontro(pp, qq) {
  const p = contornoConvexo(pp), q = contornoConvexo(qq);
  let menor = Infinity;
  for (const poli of [p, q]) for (let k = 0; k < poli.length; k++) {
    const a = poli[k], b = poli[(k + 1) % poli.length], ex = b[0] - a[0], ey = b[1] - a[1], n = Math.hypot(ex, ey);
    if (!n) continue;
    const nx = -ey / n, ny = ex / n;
    let p1 = Infinity, p2 = -Infinity, q1 = Infinity, q2 = -Infinity;
    for (const [x, y] of p) { const t = x * nx + y * ny; if (t < p1) p1 = t; if (t > p2) p2 = t; }
    for (const [x, y] of q) { const t = x * nx + y * ny; if (t < q1) q1 = t; if (t > q2) q2 = t; }
    const sobra = Math.min(p2, q2) - Math.max(p1, q1);
    if (sobra < menor) menor = sobra;
    if (menor <= 0) return 0;
  }
  return menor;
}

// ---------- As pistas OFICIAIS de cima (as de teste da corrida nova) ----------
// Os ids também ficam em PISTAS de corrida.py (manter iguais). Em sequência
// (encadeadas sozinhas: ver encadear).
let proximo = 1;
const b = (tipo, params = {}) => ({ id: proximo++, tipo, x: 0, y: 0, espelhado: false, params });
export const PISTAS_OFICIAIS = {
  cima1: {
    nome: "Circuito Espacial", tema: "classico", modo: "cima",
    blocos: [
      b("comeco"), b("reta", { comprimento: 300 }), b("curva", { raio: 420, angulo: 90 }), b("turbo", { comprimento: 260 }),
      b("reta", { comprimento: 500, laterais: 3 }), b("reta", { comprimento: 160 }),
      b("salao", { largura: 560, comprimento: 1100, pedras: 2 }), b("reta", { comprimento: 200 }),
      b("curva", { raio: 380, angulo: 180, lado: 1, laterais: 1 }), b("reta", { comprimento: 200 }),
      b("funil", { comprimento: 300, largura: 120 }), b("reta", { comprimento: 250 }), b("funil", { comprimento: 200, largura: 160 }),
      b("bifurcacao", { comprimento: 650 }), b("reta", { comprimento: 250 }), b("final"),
    ],
  },
  cima2: {
    nome: "Salões e Turbos", tema: "classico", modo: "cima",
    blocos: [
      b("comeco"), b("zigue", { raio: 400, angulo: 30, vezes: 3 }), b("reta", { comprimento: 200 }),
      b("salao", { largura: 700, comprimento: 900, pedras: 3, espaco: 105 }), b("turbo", { comprimento: 300, forca: 14 }),
      b("curva", { raio: 450, angulo: 90, lado: 0 }), b("reta", { comprimento: 300 }),
      b("curva", { raio: 450, angulo: 90, lado: 0, laterais: 1 }), b("reta", { comprimento: 400, laterais: 3 }),
      b("salao", { largura: 900, comprimento: 800, pinos: 0, pedras: 4, desvio: 120 }), b("curva", { raio: 420, angulo: 90, lado: 1 }),
      b("turbo", { comprimento: 220 }), b("reta", { comprimento: 300 }), b("final"),
    ],
  },
  // (28/11, pedido do usuário: uma pista de ~2 minutos com 1.000 bolinhas.
  // Medida com a bolinha de raio 10,5 e a força 3: 1º chega em ~72 s, o último
  // em ~120 s, 1.000/1.000, sem quedas, presas ou fila)
  cima3: {
    nome: "Grande Prêmio", tema: "classico", modo: "cima",
    blocos: [
      b("comeco"), b("reta", { comprimento: 300 }), b("curva", { raio: 420, angulo: 90 }), b("turbo", { comprimento: 260 }),
      b("zigue", { angulo: 30, vezes: 3 }), b("salao", { largura: 600, comprimento: 1000, pedras: 2 }), b("reta", { comprimento: 200 }),
      b("curva", { raio: 400, angulo: 180, lado: 1 }), b("reta", { comprimento: 300 }), b("canhao", { distancia: 500 }), b("reta", { comprimento: 300 }),
      b("curva", { raio: 420, angulo: 90 }), b("roleta", { saida: 0 }), b("reta", { comprimento: 300 }), b("bifurcacao", { comprimento: 700 }),
      b("curva", { raio: 450, angulo: 90, lado: 1 }), b("funil", { comprimento: 300, largura: 120 }), b("reta", { comprimento: 250 }), b("funil", { comprimento: 200, largura: 160 }),
      b("salao", { largura: 800, comprimento: 800, pinos: 0, pedras: 3 }), b("curva", { raio: 420, angulo: 120 }), b("turbo", { comprimento: 260 }),
      b("zigue", { angulo: 25, vezes: 2 }), b("reta", { comprimento: 500 }), b("reta", { comprimento: 400 }), b("final"),
    ],
  },
};
// MARATONA (28/11, pedido do usuário: ~30 min com 1.000 bolinhas, muita ação
// e muita gente morrendo): 30 fileiras indo e voltando (curvas de 180°, raio
// 700), cada uma com um dos 3 trechos abaixo. Quedas dosadas (medido): pontes
// (~2–3% por ponte, longe da saída da roleta: logo depois dela caem 9–47%) e
// retas com uma parede só; NADA de curva sem a parede de
// fora (derruba quase todas) nem beirada aberta logo antes de funil estreito
// (derruba 1/3). Quem fica para trás a parede da morte pega no fim.
// REFEITA (28/11, pedido do usuário: "com os blocos novos e repaginados"):
// os 3 trechos agora têm o FUNIL 3D (bacia de 600, entrada no máximo para o
// lado; um gira para cada sentido) e a DIVISÃO + JUNÇÃO coladas, além da
// ROLETA, do CANHÃO (mira numa área), dos salões, da bifurcação, do turbo
// (placa) e das pontes. A versão anterior está no histórico do Git.
// (a bacia do FUNIL 3D tem 1.200 px e desloca a pista ~510 px para o lado:
// as fileiras ficam mais afastadas — era raio 700)
const RAIO_DAS_VOLTAS = 1200;
// (eram 30 fileiras; com o funil grande e as voltas mais abertas a pista
// ficou ~30% mais longa: 21 fileiras = de volta aos ~30 min)
const FILEIRAS = 21;
PISTAS_OFICIAIS.cima4 = (() => {
  const trechos = [
    () => [b("reta", { comprimento: 1200 }), b("salao", { largura: 900, comprimento: 2200, pedras: 4 }), b("reta", { comprimento: 600 }), b("roleta", { saida: 0 }),
           b("reta", { comprimento: 1000 }), b("funil3d", { mira: 100 }), b("reta", { comprimento: 800 }),
           b("funil", { comprimento: 300, largura: 90 }), b("reta", { comprimento: 400 }), b("funil", { comprimento: 300, largura: 160 }), b("reta", { comprimento: 1000 })],
    // (medido 28/11 com 1.000: ponte logo antes de um gargalo — CANHÃO, FUNIL
    // 3D — derruba quase todos, porque a fila volta até ela; e a reta com um
    // lado aberto logo depois do turbo derrubava ~15%. As pontes ficam onde
    // não há fila na frente e a reta aberta, longe do turbo.)
    () => [b("reta", { comprimento: 1200 }), b("canhao", { distancia: 900 }),
           b("reta", { comprimento: 800 }), b("divisao"), { ...b("juncao"), entradaNaSequencia: 1 }, b("reta", { comprimento: 1000 }),
           b("turbo", { comprimento: 300 }), b("reta", { comprimento: 1000 }),
           b("reta", { comprimento: 400, laterais: 1 }), b("reta", { comprimento: 600 }), b("salao", { largura: 800, comprimento: 1500, pinos: 0, pedras: 5 }),
           b("reta", { comprimento: 500 }), b("reta", { comprimento: 400, laterais: 3 }), b("reta", { comprimento: 800 })],
    () => [b("reta", { comprimento: 1000 }), b("roleta", { saida: 0, raio: 400 }), b("reta", { comprimento: 1000 }), b("bifurcacao", { comprimento: 1500 }),
           b("reta", { comprimento: 700 }), b("reta", { comprimento: 2900 }), b("funil3d", { mira: -100 }), b("reta", { comprimento: 800 }),
           b("salao", { largura: 1000, comprimento: 2000, pedras: 3 }), b("roleta", { saida: 0, sentido: -1 }), b("reta", { comprimento: 1500 })],
  ];
  const blocos = [b("comeco"), b("reta", { comprimento: 400 })];
  for (let i = 0; i < FILEIRAS; i++) {
    blocos.push(...trechos[i % 3]());
    if (i < FILEIRAS - 1) blocos.push(b("curva", { raio: RAIO_DAS_VOLTAS, angulo: 180, lado: i % 2, laterais: i % 3 === 1 ? 1 : 0 }));
  }
  blocos.push(b("reta", { comprimento: 400 }), b("final"));
  return { nome: "Maratona", tema: "classico", modo: "cima", blocos };
})();
export const ehOficial = (id) => Object.prototype.hasOwnProperty.call(PISTAS_OFICIAIS, id);
