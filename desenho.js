// cima/desenho.js — o DESENHO da corrida vista de cima (Etapa 1: demonstração).
//
// Uma plataforma levemente elevada, vista de cima com a câmera um pouco
// inclinada (projeção oblíqua: tudo que é alto aparece deslocado para cima na
// tela, "camera" px por px de altura). Assim o volume aparece sem 3D:
//  - CENÁRIO lá embaixo (o chão da sala), com a sombra da plataforma;
//  - a LATERAL da plataforma (a espessura) aparece embaixo do piso;
//  - o PISO (com um material leve) passa BEIRADA px além das paredes;
//  - SOMBRAS no piso: das paredes, dos pinos e um escurecido junto às paredes;
//  - PAREDES e PINOS com lateral sombreada (empilhada) e face de cima;
//  - BOLINHAS: sombra de contato no chão e a bolinha um raio acima dela;
//  - a face de cima das paredes vem DEPOIS das bolinhas: quem está atrás de
//    uma parede fica com a parte de baixo escondida por ela (profundidade).
// As cores vêm dos temas atuais (temas.js). Só desenho: a física não muda.
// Tudo que é experimento fica em VISUAL (o laboratório deixa mexer).

import { BEIRADA, ELEVACAO_DO_CANHAO, ESPESSURA, ESCALA, PASSO, RAIO, alturaDoQuique, alturaNoAr, emCimaDoPiso, sorteador } from "./fisica.js";
import { PORTAL } from "./tartaruga.js";
import { dentroDoPoligono } from "./blocos.js";
const TUNEL_DO_PORTAL = PORTAL.tunel;
// CHOQUE NO AR, PARA VER (02/12, pedido do usuário: com 1000 bolinhas e 2
// canhões se cruzando não dava para saber quem bateu e vai cair numa pista).
// Quem bateu e VAI POUSAR (até CHOQUE_DESTAQUES, as mais perto da câmera):
// aro branco + rastro; ao pousar, um pulso leve. Quem bateu e vai cair no
// vazio: fade desde a batida, POR TRÁS de todas, sem nome e sem a queda
// depois. Os tiros comuns ficam a CHOQUE_ALFA_COMUNS enquanto tem destaque.
// O tiro sai do meio da boca, mas esse puxão acaba em PUXAO_DA_BOCA do voo
// (era até o pouso: no cruzamento a bolinha aparecia ~30 px fora da física
// e parecia "bater no nada"). Só desenho: a corrida não muda.
export const PUXAO_DA_BOCA = 0.25;
const CHOQUE_DESTAQUES = 8, CHOQUE_ALFA_COMUNS = 0.7, CHOQUE_ADIANTE = 8;
import { TEMAS, TEMA_PADRAO } from "./temas.js";
import { adesivoDaSkin, adesivosDeImagem, brilhoDeSub, luzDaBolinha, versaoDasSkins } from "./bolinhas.js";
// ARTE EXTERNA (04/12, Test-Branch): imagens opcionais do artista no lugar do
// desenho de código (ver cima/arte.js; sem imagem = o desenho de sempre)
import { ARTE, arteDe, arteEscura, arteNoTamanho, padraoDaArte, versaoDaArte } from "./arte.js";
// (uma textura da arte, escurecida em poucos degraus — t: 0 embaixo, 1 em cima)
const arteNaAltura = (ctx, c, t, ate = 0.45) => padraoDaArte(ctx, arteEscura(c, Math.round((1 - Math.max(0, Math.min(1, t))) * 4) / 4 * ate));
const RAIO_DO_BRILHO = 2.2;   // o brilho da skin 5 em volta da bolinha (× o raio; era 3 até 02/12, o usuário pediu menor)

// VISUAL APROVADO pelo usuário (Etapa 1; revisão de 28/11): é a referência
// da corrida nova. Não mudar sem necessidade; se precisar (técnica ou
// desempenho), documentar o motivo e mostrar a mudança ao usuário antes.
// (1ª aprovação: o mesmo com o tema Gelo; antes: Clássico, câmera 0,45,
// lateral 0,12, parede 16, pino 20, plataforma 34, sombra 0,5, comprimento
// 1, placas, mesa)
export const VISUAL_PADRAO = {
  tema: "classico",    // (28/11, pedido do usuário: o Clássico como fundo de tudo; antes, Espacial)
  camera: 0.9,         // inclinação da câmera: px na tela (para cima) por px de altura
  lateral: 0.5,        // um pouco de lado: px na tela (para a esquerda) por px de altura
  // PISTA "FUNDA" (28/11, escolha do usuário no esboço "S3"): a parede é baixa
  // e larga — a borda de uma calha — e o chão escurece junto dela (a rampa da
  // física, ver RAMPA_VISUAL). Antes: parede 10 de altura, largura ESPESSURA.
  parede: 2,           // altura das paredes (px)
  larguraParede: 18,   // largura do desenho da parede (px; só o desenho — a física continua com ESPESSURA)
  poste: 10,           // altura dos pinos
  plataforma: 23,      // altura da plataforma acima do cenário
  luz: 45,             // para onde as sombras vão (graus; 45 = para baixo à direita)
  sombra: 0.25,        // força das sombras (0 a 1)
  comprimento: 0.5,    // comprimento das sombras
  chao: "granulado",   // liso | placas | granulado
  cenario: "grade",    // mesa | escuro | grade | nenhum
  giro: "motor",       // a skin gira com a física ("motor") ou fica parada ("parada")
};
// A altura de antes das paredes: as pás da ROLETA, a porteira e o FINAL: ARCO
// continuam com ela (a parede baixa da pista funda é só das paredes)
const ALTURA_DAS_PECAS = 10;
// A RAMPA no desenho (28/11, escolha do usuário no esboço "S3"): o chão
// escurece junto de TODA parede, igual nos dois lados, até `faixa` px da linha
// da parede (a face dela fica a ESPESSURA/2): escuro = forca × (1 − t)^curva
// (t = 0 na face, 1 onde o chão plano começa), no máximo 0,8; a cor do escuro
// puxa um pouco para o azul. Feito com traços empilhados ("multiply") ao longo
// das paredes: fica nos ladrilhos da plataforma, sem custo por quadro
// (medido: 12 traços ≈ +2–3 ms por ladrilho novo; 24 custavam o dobro, sem diferença visível).
const RAMPA_VISUAL = { faixa: 40, forca: 1.0, curva: 1.6, passos: 12, cor: [0.85, 0.82, 0.75] };
const TRACOS_DA_RAMPA = (() => {
  const { faixa, forca, curva, passos, cor } = RAMPA_VISUAL, face = ESPESSURA / 2, lista = [];
  let antes = [1, 1, 1];
  for (let k = 0; k < passos; k++) {
    const meia = faixa - ((faixa - face) * k) / passos;            // meia largura do traço k
    const t = (meia - (faixa - face) / passos / 2 - face) / (faixa - face);  // o meio do anel
    const e = Math.min(0.8, forca * Math.pow(1 - Math.max(0, t), curva));
    const alvo = cor.map((c) => 1 - e * c);
    // cor: a deste anel para empilhar com "multiply"; absoluta: a cor que o
    // chão fica até aqui (usada com "darken": duas paredes emendadas não
    // escurecem em dobro onde as sombras se cruzam — 30/11)
    lista.push({ largura: meia * 2, cor: alvo.map((v, i) => 255 * Math.min(1, v / antes[i])), absoluta: alvo.map((v) => 255 * v) });
    antes = alvo;
  }
  return lista;
})();
// SOMBRA SUMINDO AOS POUCOS na ponta solta (28/11, pedido do usuário: "ao
// invés de ter um risco onde simplesmente acaba"): começa a clarear
// FADE_ANTES px antes da ponta da parede e some de vez FADE_DEPOIS px depois.
const FADE_ANTES = 70, FADE_DEPOIS = 18;
let camadaDaRampa = null, camadaDoChao = null;
const camadaBranca = (atual, W, H) => {
  if (!atual || atual.width !== W || atual.height !== H) { atual = document.createElement("canvas"); atual.width = W; atual.height = H; }
  return atual;
};
// As linhas contínuas de parede (os pedacinhos emendados), na ordem. Também
// devolve, para cada pedacinho, a linha dele e a distância (ao longo da
// linha) do começo e do fim dele
function linhasDe(paredes) {
  const linhas = [], linhaDoPedaco = [], distancias = [];
  let atual = null, andado = 0;
  for (const [x1, y1, x2, y2] of paredes) {
    const u = atual && atual.at(-1);
    if (u && Math.abs(u[0] - x1) < 0.01 && Math.abs(u[1] - y1) < 0.01) atual.push([x2, y2]);
    else { atual = [[x1, y1], [x2, y2]]; linhas.push(atual); andado = 0; }
    const l = Math.hypot(x2 - x1, y2 - y1);
    linhaDoPedaco.push(linhas.length - 1);
    distancias.push([andado, andado + l]);
    andado += l;
  }
  return { linhas, linhaDoPedaco, distancias };
}
const chaveDaPonta = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
// PONTAS SOLTAS DA PISTA INTEIRA (calculadas uma vez por pista). Solta =
// nenhuma outra parede começa ou acaba ali nem perto dela. (30/11: na Divisão
// com a ponte colada, a parede do meio acaba 24 px antes da ponta da ilha;
// contada como solta, a sombra dela arredondava e sumia, deixando dois cortes
// redondos. Perto de outra parede (PERTO_DE_OUTRA px) = emendada: a sombra
// segue. Pontas de verdade, nas pontes, ficam a ~160 px. A própria linha de
// parede também conta, mas só um trecho LONGE desta ponta ao longo dela (numa
// curva os pedacinhos são curtos e a própria parede ficaria "perto"). É a
// pista INTEIRA que decide: cada ladrilho via só as paredes dele e, nas
// bordas, os ladrilhos discordavam — uma emenda reta em pé na sombra.)
// (era 30 px — a ponta da parede do meio, a 24 px da ponta da ilha, contava
// como emendada; desde 30/11 o esmaecimento fica numa camada própria e não
// apaga mais a sombra das vizinhas, então toda ponta que acaba esmaece,
// pedido do usuário. Fica só a tolerância de arredondamento.)
const PERTO_DE_OUTRA = 1;
const soltasPorPista = new WeakMap();
function pontasSoltas(todas) {
  if (soltasPorPista.has(todas)) return soltasPorPista.get(todas);
  const contagem = new Map();
  for (const [x1, y1, x2, y2] of todas) for (const k of [chaveDaPonta(x1, y1), chaveDaPonta(x2, y2)]) contagem.set(k, (contagem.get(k) || 0) + 1);
  const { linhaDoPedaco, distancias } = linhasDe(todas);
  const celula = (v) => Math.floor(v / PERTO_DE_OUTRA), grade = new Map();
  todas.forEach(([x1, y1, x2, y2], i) => {
    [[x1, y1, distancias[i][0]], [x2, y2, distancias[i][1]]].forEach(([x, y, s]) => {
      const k = `${celula(x)},${celula(y)}`;
      if (!grade.has(k)) grade.set(k, []);
      grade.get(k).push(x, y, linhaDoPedaco[i], s);
    });
  });
  const pertoDeOutra = (x, y, eu, s0) => {
    const cx = celula(x), cy = celula(y);
    for (let a = cx - 1; a <= cx + 1; a++) for (let b = cy - 1; b <= cy + 1; b++) {
      const l = grade.get(`${a},${b}`);
      if (!l) continue;
      for (let k = 0; k < l.length; k += 4) {
        if (l[k + 2] === eu && Math.abs(l[k + 3] - s0) <= 3 * PERTO_DE_OUTRA) continue;   // (a própria parede, logo ali)
        if (Math.hypot(l[k] - x, l[k + 1] - y) <= PERTO_DE_OUTRA) return true;
      }
    }
    return false;
  };
  const soltas = new Set(), pontasDaLinha = new Map();
  todas.forEach(([x1, y1, x2, y2], i) => {
    [[x1, y1, x2, y2], [x2, y2, x1, y1]].forEach(([x, y, ox, oy], lado) => {
      const k = chaveDaPonta(x, y);
      if (contagem.get(k) !== 1 || pertoDeOutra(x, y, linhaDoPedaco[i], distancias[i][lado])) return;
      soltas.add(k);
      const dx = x - ox, dy = y - oy, m = Math.hypot(dx, dy) || 1, linha = linhaDoPedaco[i];
      if (!pontasDaLinha.has(linha)) pontasDaLinha.set(linha, []);
      pontasDaLinha.get(linha).push([[x, y], [dx / m, dy / m], distancias[i][lado]]);
    });
  });
  const info = { soltas, linhaDoPedaco, pontasDaLinha, distancias };
  soltasPorPista.set(todas, info);
  return info;
}
// A rampa (a sombra junto das paredes). indices: as paredes perto deste
// ladrilho (posições em pista.paredes).
// SÓ DO LADO DE DENTRO DO BLOCO (30/11, decisão do usuário, igual à física —
// ver ladoDaParede em blocos.js e empurraoDasParedes em fisica.js): parede
// com lado tem a sombra recortada por uma FAIXA do lado de dentro dela (até
// ALCANCE_DA_SOMBRA px, passando um pouco das pontas, como o empurrão, que
// vale de um lado da reta da parede). A parede do caminho com paredes não faz
// sombra na ponte colada ao lado; ilha e pedra (lado 0) continuam com sombra
// dos dois lados. (Recortar pelo chão do próprio bloco, testado antes,
// cortava reto a sombra na divisa entre dois blocos.)
const ALCANCE_DA_SOMBRA = 48;
let camadaDasPontas = null;
function desenharRampa(ctx, pista, indices, pisos) {
  if (!indices.length) return;
  // PONTA DA PAREDE (28/11, o usuário viu uma "sombra estranha" na entrada
  // das pontes): com a ponta redonda inteira, onde a parede ACABA (o chão
  // segue sem ela) a sombra passava ~40 px da ponta e escurecia o chão aberto;
  // cortada reta ficou pior. Agora ela contorna a ponta branca (nas pontas
  // soltas cada traço recua) e, perto da ponta, vai sumindo aos poucos. Os
  // pedacinhos viram linhas contínuas (junta redonda) e as pontas que
  // encostam em outra parede não mudam.
  // (as pontas soltas e QUEM esmaece são da pista inteira: cada ladrilho via
  // só as paredes dele, e o esmaecimento mudava de um ladrilho para o outro —
  // uma emenda reta que aparecia ou não conforme o zoom; 30/11)
  const daPista = pontasSoltas(pista.paredes);
  const solta = ([x, y]) => daPista.soltas.has(chaveDaPonta(x, y));
  // (só o pedaço da linha PERTO da ponta solta, medido AO LONGO da parede:
  // o nariz da Divisão e a parede do meio são uma linha só, e um círculo em
  // volta da ponta apagava também a sombra da parede do meio, que passa perto)
  const PERTO_DA_PONTA = FADE_ANTES + 60;
  const esmaece = (i) => {
    const pontas = daPista.pontasDaLinha.get(daPista.linhaDoPedaco[i]);
    if (!pontas) return false;
    const [a, b] = daPista.distancias[i];
    return pontas.some(([, , s0]) => Math.min(Math.abs(a - s0), Math.abs(b - s0)) <= PERTO_DA_PONTA);
  };
  const recuar = (p, q, d) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = Math.min(d, l * 0.45) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
  // as paredes em trechos com o mesmo lado (pista sem essa informação: os
  // dois lados, como antes)
  const lados = pista.ladoDasParedes || [];
  // (os trechos de quem esmaece e de quem não esmaece, separados)
  const montarGrupos = (lista) => {
    const trechos = [];
    let anterior = -2, ladoAnterior = null;
    for (const i of lista) {
      const lado = lados[i] || 0;
      if (lado === 2) { anterior = -2; continue; }   // (sem chão junto dela: sem sombra)
      if (i !== anterior + 1 || lado !== ladoAnterior) trechos.push({ lado, paredes: [] });
      trechos[trechos.length - 1].paredes.push(pista.paredes[i]);
      anterior = i; ladoAnterior = lado;
    }
    return trechos.map(({ lado, paredes }) => {
      const linhas = linhasDe(paredes).linhas;
      for (const l of linhas) { const n = l.length; l.fechada = n > 2 && Math.abs(l[0][0] - l[n - 1][0]) < 0.01 && Math.abs(l[0][1] - l[n - 1][1]) < 0.01; }
      return [lado, linhas];
    });
  };
  const grupos = montarGrupos(indices.filter((i) => !esmaece(i)));
  // as linhas que esmaecem, CADA UMA com os grupos e as pontas soltas dela
  // (da pista inteira): cada uma é desenhada sozinha, para o degradê de uma
  // não apagar a sombra de outra que esteja perto (30/11)
  const porLinha = new Map();
  for (const i of indices) {
    if (!esmaece(i)) continue;
    const linha = daPista.linhaDoPedaco[i];
    if (!porLinha.has(linha)) porLinha.set(linha, []);
    porLinha.get(linha).push(i);
  }
  const queEsmaecem = [...porLinha].map(([linha, lista]) => [montarGrupos(lista), daPista.pontasDaLinha.get(linha).filter(([, , s0]) =>
    lista.some((i) => Math.min(Math.abs(daPista.distancias[i][0] - s0), Math.abs(daPista.distancias[i][1] - s0)) <= PERTO_DA_PONTA))]);
  // a faixa do lado de dentro de uma linha de parede (passa ALCANCE_DA_SOMBRA
  // das pontas, na direção dela)
  const faixaDeDentro = (g, l, lado) => {
    const n = l.length, A = ALCANCE_DA_SOMBRA, normal = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1; return [(-dy / m) * lado, (dx / m) * lado]; };
    const ida = l.map((p) => [...p]);
    // (as pontas esticadas ao longo da parede: A px para trás no começo e para a frente no fim)
    const dir = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1; return [dx / m, dy / m]; };
    const d0 = dir(l[0], l[1]), d1 = dir(l[n - 2], l[n - 1]);
    ida[0] = [l[0][0] - d0[0] * A, l[0][1] - d0[1] * A];
    ida[n - 1] = [l[n - 1][0] + d1[0] * A, l[n - 1][1] + d1[1] * A];
    const faixa = [...ida];
    for (let i = n - 1; i >= 0; i--) {
      const a = l[Math.max(0, i - 1)], b = l[Math.min(n - 1, i + 1)], [nx, ny] = normal(a, b);
      faixa.push([ida[i][0] + nx * A, ida[i][1] + ny * A]);
    }
    contorno(g, faixa);
    // (na ponta SOLTA a sombra contorna a ponta inteira, como na ponta de uma
    // ilha: pedido do usuário, 30/11, "podia ficar igual")
  };
  // Um contorno SEMPRE no mesmo sentido: com sentidos diferentes, onde duas
  // faixas se cruzam elas se anulavam no recorte e a sombra sumia (30/11)
  const contorno = (g, pts) => {
    let area = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area += (pts[j][0] - pts[i][0]) * (pts[j][1] + pts[i][1]);
    const q = area < 0 ? [...pts].reverse() : pts;
    g.moveTo(q[0][0], q[0][1]);
    for (let i = 1; i < q.length; i++) g.lineTo(q[i][0], q[i][1]);
    g.closePath();
  };
  // A sombra vai numa CAMADA à parte (branca = sem sombra), que depois é
  // multiplicada no chão: assim dá para apagá-la num degradê nas pontas
  const W = ctx.canvas.width, H = ctx.canvas.height, T = ctx.getTransform();
  camadaDaRampa = camadaBranca(camadaDaRampa, W, H);
  const g = camadaDaRampa.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
  g.setTransform(T);
  g.lineCap = "round"; g.lineJoin = "round";
  // LINHA FECHADA (o contorno de uma ilha, por exemplo) com lado: o recorte é
  // o lado de fora do contorno inteiro ou o de dentro (sem esticar pontas:
  // esticar criava um corte reto onde o contorno começa — 30/11)
  const dentroDaLinha = (x, y, l) => {
    let d = false;
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      if ((l[i][1] > y) !== (l[j][1] > y) && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) d = !d;
    }
    return d;
  };
  const recorteDaFechada = (g, l, lado) => {
    const dx = l[1][0] - l[0][0], dy = l[1][1] - l[0][1], m = Math.hypot(dx, dy) || 1;
    const qx = (l[0][0] + l[1][0]) / 2 + (-dy / m) * lado * 3, qy = (l[0][1] + l[1][1]) / 2 + (dx / m) * lado * 3;
    g.beginPath();
    for (let i = 0; i < l.length; i++) (i ? g.lineTo : g.moveTo).call(g, l[i][0], l[i][1]);
    g.closePath();
    if (dentroDaLinha(qx, qy, l)) { g.clip(); return; }   // (o chão fica dentro do contorno)
    const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), f = 4 * ALCANCE_DA_SOMBRA;
    g.rect(Math.min(...xs) - f, Math.min(...ys) - f, Math.max(...xs) - Math.min(...xs) + 2 * f, Math.max(...ys) - Math.min(...ys) + 2 * f);
    g.clip("evenodd");   // (o chão fica fora do contorno)
  };
  // cada grupo: as linhas abertas juntas (uma faixa para todas) e cada linha
  // fechada com o recorte dela
  const emPedacos = (grupos) => {
    const pedacos = [];
    for (const [lado, linhas] of grupos) {
      if (lado === 0) { pedacos.push([0, linhas, null]); continue; }
      const abertas = linhas.filter((l) => !l.fechada);
      if (abertas.length) pedacos.push([lado, abertas, null]);
      for (const l of linhas) if (l.fechada) pedacos.push([lado, [l], l]);
    }
    return pedacos;
  };
  // ESMAECENDO NA PONTA (30/11, pedido do usuário: "não chegar até o canto e
  // dar a volta, e sim ir esmaecendo perto do final"): as linhas com ponta
  // solta vão numa camada própria (camadaDasPontas), onde o degradê clareia
  // a sombra perto da ponta; depois ela entra na camada principal com
  // "darken" — o degradê não apaga a sombra das paredes vizinhas.
  const camadaLimpa = () => {
    camadaDasPontas = camadaBranca(camadaDasPontas, W, H);
    const h = camadaDasPontas.getContext("2d");
    h.setTransform(1, 0, 0, 1, 0, 0); h.globalCompositeOperation = "source-over"; h.fillStyle = "#ffffff"; h.fillRect(0, 0, W, H);
    h.setTransform(T);
    h.lineCap = "round"; h.lineJoin = "round";
    return h;
  };
  const desenharPedaco = (g, lado, linhas, fechada) => {
    if (!linhas.length) return;
    g.save();
    if (lado !== 0 && fechada) recorteDaFechada(g, fechada, lado);
    else if (lado !== 0) { g.beginPath(); for (const l of linhas) faixaDeDentro(g, l, lado); g.clip(); }   // (só do lado de dentro)
    g.globalCompositeOperation = "darken";   // (a mais escura vence: emendas sem sombra dobrada)
    for (const t of TRACOS_DA_RAMPA) {
      // (cada traço passa da ponta da parede só o raio da ponta branca + 35% do
      // que sobra: os traços de perto da parede dão a volta na ponta inteira)
      const r = t.largura / 2, pontaBranca = VISUAL_PADRAO.larguraParede / 2, d = Math.max(0, r - (pontaBranca + 0.35 * Math.max(0, r - pontaBranca)));
      g.beginPath();
      for (const l of linhas) {
        const n = l.length;
        const p0 = !l.fechada && solta(l[0]) ? recuar(l[0], l[1], d) : l[0];
        const p1 = !l.fechada && solta(l[n - 1]) ? recuar(l[n - 1], l[n - 2], d) : l[n - 1];
        g.moveTo(p0[0], p0[1]);
        for (let i = 1; i < n - 1; i++) g.lineTo(l[i][0], l[i][1]);
        g.lineTo(p1[0], p1[1]);
        if (l.fechada) g.closePath();
      }
      g.lineWidth = t.largura; g.strokeStyle = `rgb(${t.absoluta.map(Math.round).join(", ")})`; g.stroke();
    }
    g.restore();
  };
  for (const [lado, linhas, fechada] of emPedacos(grupos)) desenharPedaco(g, lado, linhas, fechada);
  for (const [gruposDaLinha, soltas] of queEsmaecem) {
    const h = camadaLimpa();
    for (const [lado, linhas, fechada] of emPedacos(gruposDaLinha)) desenharPedaco(h, lado, linhas, fechada);
    // o degradê: branco (sem sombra) chegando aos poucos até a ponta
    h.globalCompositeOperation = "source-over";
    for (const [[x, y], [ux, uy]] of soltas) {
      const grad = h.createLinearGradient(x - ux * FADE_ANTES, y - uy * FADE_ANTES, x + ux * FADE_DEPOIS, y + uy * FADE_DEPOIS);
      grad.addColorStop(0, "rgba(255, 255, 255, 0)"); grad.addColorStop(0.55, "rgba(255, 255, 255, 0.45)"); grad.addColorStop(1, "rgba(255, 255, 255, 1)");
      h.fillStyle = grad;
      h.beginPath(); h.arc(x, y, FADE_ANTES + 20, 0, Math.PI * 2); h.fill();
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "darken";
    g.drawImage(camadaDasPontas, 0, 0);
    g.restore();
  }
  // a camada no chão: só onde há chão COMO ELE APARECE (o polígono + a
  // BEIRADA, igual a encherPiso). Fora do chão o ladrilho é transparente e o
  // branco da camada apareceria; e recortar só pelo polígono cortava a sombra
  // na fresta entre dois blocos colados (a ponte colada na Divisão, 29–30/11)
  camadaDoChao = camadaBranca(camadaDoChao, W, H);
  const m = camadaDoChao.getContext("2d");
  m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, W, H);
  m.setTransform(T); encherPiso(m, pisos, "#000");
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "destination-in";
  g.drawImage(camadaDoChao, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "multiply";
  ctx.drawImage(camadaDaRampa, 0, 0);
  ctx.restore();
}

// ---------- Cores ----------
const hex = (c) => { const v = parseInt(c.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const css = ([r, g, b], a = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
const misturar = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const PRETO = [0, 0, 0], BRANCO = [255, 255, 255];
export function paletaDoTema(id) {
  const t = TEMAS[id] || TEMAS[TEMA_PADRAO];
  const fundo0 = hex(t.fundo[0]), fundo1 = hex(t.fundo[1]);
  const topo = hex(t.parede[1]), borda = hex(t.parede[0]);
  // (o cenário fica claro o bastante para a sombra da plataforma aparecer nele)
  const chao = misturar(fundo1, BRANCO, 0.2);
  return {
    terreno: t.terreno ? hex(t.terreno) : misturar(misturar(fundo0, fundo1, 0.6), BRANCO, 0.06),
    chao, chaoClaro: misturar(chao, BRANCO, 0.06), chaoEscuro: misturar(chao, PRETO, 0.12),
    lateral: misturar(chao, PRETO, 0.6),
    paredeTopo: topo, paredeLado: misturar(topo, PRETO, 0.5), paredeBorda: borda,
    posteTopo: hex(t.pino[1]), posteLado: misturar(hex(t.pino[0]), PRETO, 0.35), posteMeio: hex(t.pino[0]),
    brilho: t.brilho || null,
  };
}

// A COR MÉDIA do cenário (a textura do tema + as manchas por cima), para o
// CHÃO LISO de longe (CENARIO_LISO) ter exatamente a cor que a textura tem
// vista de longe — sem "pulo" de cor na passagem (01/12, pedido do usuário:
// "para todos os temas"; medido: a cor "terreno" pura ficava até 6/255 longe).
// As texturas têm semente (sempre iguais): a conta é feita uma vez por tema.
// Manchas giradas: a média delas não muda com o giro, então junta as duas médias.
const MEDIAS_DO_CENARIO = new Map();
function corMediaDoCenario(chave, base, manchas) {
  if (MEDIAS_DO_CENARIO.has(chave)) return MEDIAS_DO_CENARIO.get(chave);
  const medir = (c) => {
    const dados = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let r = 0, g = 0, b = 0, a = 0;
    for (let i = 0; i < dados.length; i += 4) { const al = dados[i + 3] / 255; r += dados[i] * al; g += dados[i + 1] * al; b += dados[i + 2] * al; a += al; }
    const n = c.width * c.height;
    return { cor: [r / n, g / n, b / n], alfa: a / n };   // (cor já multiplicada pelo alfa)
  };
  let cor = null;
  if (base) {
    const B = medir(base);
    cor = B.alfa > 0 ? B.cor.map((v) => v / B.alfa) : null;
    if (cor && manchas) { const M = medir(manchas); cor = cor.map((v, i) => M.cor[i] + v * (1 - M.alfa)); }
  }
  MEDIAS_DO_CENARIO.set(chave, cor);
  return cor;
}

// ---------- Texturas (feitas uma vez; o sorteio tem semente: sempre igual) ----------
// São fontes de desenho. Mantém a aceleração quando alguém lê os pixels de
// uma textura compartilhada, como no cálculo da cor média do cenário.
function textura(tipo) {
  const T = 256, c = document.createElement("canvas");
  c.width = c.height = T;
  const g = c.getContext("2d", { willReadFrequently: false }), sorte = sorteador(tipo === "placas" ? 7 : tipo === "granulado" ? 11 : 3);
  g.clearRect(0, 0, T, T);
  if (tipo === "placas") {
    // 4 placas por textura, cada uma num tom levemente diferente, com a junta
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      g.fillStyle = css(sorte() < 0.5 ? BRANCO : PRETO, 0.008 + sorte() * 0.016);
      g.fillRect(i * 128, j * 128, 128, 128);
    }
    g.fillStyle = css(PRETO, 0.13);
    g.fillRect(0, 0, T, 2); g.fillRect(0, 128, T, 2); g.fillRect(0, 0, 2, T); g.fillRect(128, 0, 2, T);
    g.fillStyle = css(BRANCO, 0.04);
    g.fillRect(0, 2, T, 1); g.fillRect(0, 130, T, 1); g.fillRect(2, 0, 1, T); g.fillRect(130, 0, 1, T);
  }
  const graos = tipo === "granulado" ? 2600 : 900, forca = tipo === "granulado" ? 0.07 : 0.035;
  for (let i = 0; i < graos; i++) {
    g.fillStyle = css(sorte() < 0.5 ? BRANCO : PRETO, forca * sorte());
    g.fillRect(sorte() * T, sorte() * T, 1 + sorte() * 1.5, 1 + sorte() * 1.5);
  }
  return c;
}
// O CHÃO de cada tema, visto de cima (30/11, escolhido pelo usuário pelas
// fotos): um ladrilho feito uma vez por tema (sorteio com semente: igual em
// todas as páginas), desenhado no lugar da grade do cenário. Só no 3D (corrida
// e TESTE 3D); o editor 2D, o TESTE simples e as miniaturas usam só a cor
// "terreno" do tema. Tema sem chão próprio = a grade de antes.
// DUAS CAMADAS (30/11, contra a repetição aparecer — pedido do usuário, tiles
// aprovados numa prévia): esta BASE só tem o detalhe miúdo; as manchas grandes
// e as florzinhas ficam em manchasDoChaoDoTema (ladrilho maior, girado).
function texturaDoChaoDoTema(id) {
  const t = TEMAS[id];
  if (!t || !t.terreno) return null;
  const T = id === "espacial" || id === "neon" ? 1024 : 512, c = document.createElement("canvas");
  c.width = c.height = T;
  const g = c.getContext("2d", { willReadFrequently: false }), r = sorteador(1234 + id.length * 17);
  // (o que passa da borda é desenhado também do outro lado: emenda sem costura)
  const dosDoisLados = (f) => { for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) { g.save(); g.translate(dx, dy); f(); g.restore(); } };
  const graos = (n, cor, tam) => { for (let i = 0; i < n; i++) { const x = r() * T, y = r() * T, s = tam(); g.fillStyle = cor(); g.fillRect(x, y, s, s); } };
  const linhas = (passo, cor, largura) => {
    g.strokeStyle = cor; g.lineWidth = largura; g.beginPath();
    for (let i = 0; i <= T; i += passo) { g.moveTo(i, -2); g.lineTo(i, T + 2); g.moveTo(-2, i); g.lineTo(T + 2, i); }
    g.stroke();
  };
  g.fillStyle = t.terreno; g.fillRect(0, 0, T, T);
  if (id === "classico") {          // planta técnica: só o quadriculado
    linhas(32, "rgba(255,255,255,0.13)", 1.5);
    linhas(128, "rgba(255,255,255,0.30)", 2.5);
  } else if (id === "vulcanico") {  // areia avermelhada escura
    graos(5000, () => `rgba(${110 + r() * 70},${28 + r() * 30},${18 + r() * 14},0.5)`, () => 1 + r() * 2.5);
    graos(1500, () => "rgba(10,3,2,0.35)", () => 1 + r() * 2);
  } else if (id === "gelo" || id === "natal") {       // neve (o Natal usa a mesma)
    graos(2200, () => `rgba(255,255,255,${0.5 + r() * 0.5})`, () => 1 + r() * 1.5);
    graos(900, () => "rgba(120,160,200,0.22)", () => 1 + r());
  } else if (id === "floresta") {   // jardim: grama
    g.lineCap = "round";
    for (let i = 0; i < 16000; i++) {   // folhinhas de grama, em vários tons
      const x = r() * T, y = r() * T, alto = 4 + r() * 8;
      g.strokeStyle = `rgba(${35 + r() * 55},${100 + r() * 75},${22 + r() * 30},0.8)`; g.lineWidth = 1 + r() * 0.8;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 3, y - alto * 0.6, x + (r() - 0.5) * 6, y - alto); g.stroke();
    }
  } else if (id === "espacial") {   // só estrelas
    graos(2600, () => `rgba(255,255,255,${0.15 + r() * 0.75})`, () => (r() < 0.9 ? 1.2 : 2.2));
    graos(250, () => `rgba(${r() < 0.5 ? "190,200,255" : "255,230,200"},${0.5 + r() * 0.5})`, () => 2 + r() * 1.5);
    dosDoisLados(() => { const rr = sorteador(41); for (let i = 0; i < 10; i++) { const x = rr() * T, y = rr() * T, s = 6 + rr() * 9; g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x, y - s); g.lineTo(x, y + s); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, 1.8, 0, Math.PI * 2); g.fill(); } });
  } else if (id === "neon") {       // grade estilo TRON: quadrados grandes (512) e quadradinhos fracos (128)
    linhas(128, "rgba(95,247,255,0.12)", 1);
    g.shadowColor = "#5ff7ff"; g.shadowBlur = 4;
    linhas(512, "rgba(95,247,255,0.24)", 2.5);
    g.shadowBlur = 0;
  } else if (id === "praia") {      // areia com marcas de vento e conchinhas
    graos(9000, () => `rgba(${175 + r() * 60},${135 + r() * 45},${75 + r() * 35},0.5)`, () => 1 + r() * 1.4);
    g.strokeStyle = "rgba(175,135,75,0.30)"; g.lineWidth = 2.5;
    for (let k = 0; k < 8; k++) { const y0 = k * 64 + 20; g.beginPath(); for (let x = 0; x <= T; x += 8) g.lineTo(x, y0 + Math.sin((x / T) * Math.PI * 2 * 3 + k * 0.7) * 6); g.stroke(); }
    dosDoisLados(() => { const rr = sorteador(13); for (let i = 0; i < 10; i++) { const x = rr() * T, y = rr() * T; g.fillStyle = "#fff4e2"; g.beginPath(); g.ellipse(x, y, 5, 3.5, rr() * 3, 0, Math.PI * 2); g.fill(); g.strokeStyle = "rgba(190,150,110,0.7)"; g.lineWidth = 1; g.stroke(); } });
  }
  return c;
}
// A 2ª camada do chão: manchas grandes e suaves (e as florzinhas do Jardim),
// transparente, num ladrilho de 1536 desenhado GIRADO (GIRO_DAS_MANCHAS): com
// tamanho e giro diferentes da base, as duas nunca se alinham e a repetição
// não aparece. Só Vulcânico, Neve e Jardim.
const GIRO_DAS_MANCHAS = 23;   // (graus)
function manchasDoChaoDoTema(id) {
  if (id !== "vulcanico" && id !== "gelo" && id !== "natal" && id !== "floresta") return null;
  const T = 1536, c = document.createElement("canvas");
  c.width = c.height = T;
  const g = c.getContext("2d", { willReadFrequently: false }), rr = sorteador(4321 + id.length * 31);
  const dosDoisLados = (f) => { for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) { g.save(); g.translate(dx, dy); f(); g.restore(); } };
  const mancha = (x, y, s, cor, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, `rgba(${cor},${a})`); gr.addColorStop(0.6, `rgba(${cor},${a * 0.6})`); gr.addColorStop(1, `rgba(${cor},0)`);
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, s, s * (0.55 + rr() * 0.4), 0, 0, Math.PI * 2); g.fill();
  };
  const lista = (n, f) => Array.from({ length: n }, f);
  if (id === "vulcanico") {
    const m = lista(46, () => [rr() * T, rr() * T, 60 + rr() * 200, rr() < 0.55 ? "15,4,3" : "120,38,20", 0.08 + rr() * 0.06]);
    dosDoisLados(() => m.forEach((p) => mancha(...p)));
  } else if (id === "gelo" || id === "natal") {
    const m = lista(40, () => [rr() * T, rr() * T, 80 + rr() * 220, "140,170,210", 0.05 + rr() * 0.05]);
    const covas = lista(500, () => [rr() * T, rr() * T, 3 + rr() * 9, rr() * 3, 0.07 + rr() * 0.06]);
    dosDoisLados(() => {
      m.forEach((p) => mancha(...p));
      for (const [x, y, s, giro, a] of covas) { g.fillStyle = `rgba(150,180,215,${a})`; g.beginPath(); g.ellipse(x, y, s * 1.6, s, giro, 0, Math.PI * 2); g.fill(); }
    });
  } else {
    const m = lista(50, () => [rr() * T, rr() * T, 70 + rr() * 200, rr() < 0.5 ? "20,70,15" : "95,155,50", 0.08 + rr() * 0.06]);
    const flores = lista(18, (_, i) => [rr() * T, rr() * T, ["#fff6a0", "#ffffff", "#ffb6d5"][i % 3]]);
    dosDoisLados(() => {
      m.forEach((p) => mancha(...p));
      for (const [x, y, cor] of flores) {
        for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2; g.fillStyle = cor; g.beginPath(); g.arc(x + Math.cos(a) * 2.6, y + Math.sin(a) * 2.6, 2, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = "#f0b429"; g.beginPath(); g.arc(x, y, 1.5, 0, Math.PI * 2); g.fill();
      }
    });
  }
  return c;
}
function texturaDoCenario(tipo) {
  const T = 512, c = document.createElement("canvas");
  c.width = c.height = T;
  const g = c.getContext("2d", { willReadFrequently: false }), sorte = sorteador(tipo === "grade" ? 5 : 9);
  if (tipo === "grade") {
    g.strokeStyle = css(BRANCO, 0.035); g.lineWidth = 2;
    for (let i = 0; i <= T; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, T); g.moveTo(0, i); g.lineTo(T, i); g.stroke(); }
    g.strokeStyle = css(BRANCO, 0.015); g.lineWidth = 1;
    for (let i = 0; i <= T; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, T); g.moveTo(0, i); g.lineTo(T, i); g.stroke(); }
  } else {
    const n = tipo === "mesa" ? 1800 : 500;
    for (let i = 0; i < n; i++) {
      g.fillStyle = css(sorte() < 0.5 ? BRANCO : PRETO, (tipo === "mesa" ? 0.03 : 0.04) * sorte());
      const r = tipo === "mesa" ? 1 + sorte() * 3 : 1;
      g.fillRect(sorte() * T, sorte() * T, r, r);
    }
  }
  return c;
}

// (02/12) A textura não muda quando troca a pista ou abre o Teste de novo.
// Só os padrões pertencem ao canvas da tela.
const TEXTURAS_DO_PISO = new Map(), TEXTURAS_DO_TEMA = new Map(), TEXTURAS_DO_CENARIO = new Map();
const LIMITE_DE_TEMAS = 2;
// A tela que a placa perde volta vazia: esquece as guardadas, e o próximo desenho refaz.
function vigiarTextura(mapa, c) { if (c) c.addEventListener("contextrestored", () => mapa.clear()); return c; }
function prepararTexturas(d, v) {
  if (!TEXTURAS_DO_PISO.has(v.chao)) TEXTURAS_DO_PISO.set(v.chao, vigiarTextura(TEXTURAS_DO_PISO, textura(v.chao)));
  d.texturaDoChao = TEXTURAS_DO_PISO.get(v.chao);
  if (d.arte.chao) {
    d.texturaDoCenario = d.arte.chao;
    d.manchasDoChao = null;
    return;
  }
  const doTema = TEXTURAS_DO_TEMA.get(v.tema) || { base: vigiarTextura(TEXTURAS_DO_TEMA, texturaDoChaoDoTema(v.tema)), manchas: vigiarTextura(TEXTURAS_DO_TEMA, manchasDoChaoDoTema(v.tema)) };
  // Ficam só os dois últimos temas usados. O que sai não é zerado: um desenho
  // aberto ainda pode usar a textura, e ela vai embora junto com ele.
  TEXTURAS_DO_TEMA.delete(v.tema); TEXTURAS_DO_TEMA.set(v.tema, doTema);
  if (TEXTURAS_DO_TEMA.size > LIMITE_DE_TEMAS) TEXTURAS_DO_TEMA.delete(TEXTURAS_DO_TEMA.keys().next().value);
  const { base, manchas } = doTema;
  if (!base && !TEXTURAS_DO_CENARIO.has(v.cenario)) TEXTURAS_DO_CENARIO.set(v.cenario, vigiarTextura(TEXTURAS_DO_CENARIO, texturaDoCenario(v.cenario)));
  d.texturaDoCenario = base || TEXTURAS_DO_CENARIO.get(v.cenario);
  d.manchasDoChao = manchas;
}

// ---------- Caminhos ----------
function caminhoDosPisos(g, pisos) {
  g.beginPath();
  for (const p of pisos) { g.moveTo(...p[0]); for (let i = 1; i < p.length; i++) g.lineTo(...p[i]); g.closePath(); }
}
function caminhoDasParedes(g, paredes, dx = 0, dy = 0) {
  g.beginPath();
  for (const [x1, y1, x2, y2] of paredes) { g.moveTo(x1 + dx, y1 + dy); g.lineTo(x2 + dx, y2 + dy); }
}
// O piso "aumentado" (passa BEIRADA além do polígono): enche e contorna grosso
function encherPiso(g, pisos, cor) {
  caminhoDosPisos(g, pisos);
  g.fillStyle = cor; g.fill();
  g.strokeStyle = cor; g.lineWidth = BEIRADA * 2; g.lineJoin = "round"; g.lineCap = "round"; g.stroke();
}

// ---------- Criar o desenho de uma pista ----------
export function criarDesenho(pista, visualInicial = VISUAL_PADRAO) {
  const d = { pista, visual: { ...VISUAL_PADRAO, ...visualInicial }, camadas: null };
  d.preparar = () => preparar(d);
  d.preparar();
  return d;
}
// O chão de UM bloco para pintar (a arena dá a forma pronta: ver contornos em arena.js)
const chaoDoBloco = (d, id) => (d.pista.contornos && d.pista.contornos.get(id)) || d.pisos.filter((_, i) => d.pista.blocoDoPiso[i] === id);
// (arena) TODO o chão de pé = o contorno de fora do maior anel que não caiu
function chaoDaArena(d, fora) {
  for (const [id, formas] of d.pista.contornos) if (!fora || !fora.has(id)) return [formas[0]];
  return [];
}
const MARGEM = 1400;
function camada(caixa, escala, desenhar) {
  const x0 = caixa.x1 - MARGEM, y0 = caixa.y1 - MARGEM, w = caixa.x2 - caixa.x1 + 2 * MARGEM, h = caixa.y2 - caixa.y1 + 2 * MARGEM;
  const s = Math.min(escala, Math.sqrt(9e6 / (w * h)));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
  const g = c.getContext("2d");
  g.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);
  desenhar(g, s);
  return { canvas: c, x0, y0, w, h };
}
// As camadas paradas (feitas uma vez por pista/ajuste): sombras borradas
function preparar(d) {
  const { pista, visual: v } = d, p = paletaDoTema(v.tema), k = v.camera;
  const L = [Math.cos((v.luz * Math.PI) / 180), Math.sin((v.luz * Math.PI) / 180)];
  d.paleta = p; d.L = L;
  // ARTE EXTERNA: as imagens que o tema tem agora (null = desenho de código)
  d.versaoDaArte = versaoDaArte();
  d.arte = {};
  for (const nome of Object.keys(ARTE)) d.arte[nome] = arteDe(v.tema, nome);
  prepararTexturas(d, v);
  d.corDoCenario = corMediaDoCenario(`${v.tema}|${v.cenario}|${d.arte.chao ? d.versaoDaArte : ""}`, d.texturaDoCenario, d.manchasDoChao) || p.terreno;
  d.padroesDoChao = null;
  // (todos no MESMO sentido — 02/12, ENCONTRO DE PISTAS: o chão é pintado num
  // caminho só, e dois pisos de sentidos contrários se sobrepondo se anulam:
  // ficava um buraco mostrando a lateral onde uma pista entra na outra)
  const area = (q) => { let a = 0; for (let i = 0, j = q.length - 1; i < q.length; j = i++) a += (q[j][0] - q[i][0]) * (q[j][1] + q[i][1]); return a; };
  const pisos = (pista.pisos || pista.zonas.map((z) => z.poligono)).map((q) => (area(q) < 0 ? [...q].reverse() : q));
  d.pisos = pisos;
  // 1) A sombra da plataforma no cenário (o cenário está "plataforma" px
  //    abaixo: aparece deslocado para baixo na tela, e a sombra vai pela luz)
  d.sombraDaPlataforma = camada(pista.caixa, 0.35, (g, s) => {
    g.filter = `blur(${((8 + v.plataforma * 0.35) * s).toFixed(2)}px)`;  // (px da camada = px da pista × escala)
    const ox = L[0] * v.plataforma * 1.1 * v.comprimento + v.lateral * v.plataforma, oy = L[1] * v.plataforma * 1.1 * v.comprimento + v.plataforma * k;
    g.translate(ox, oy);
    encherPiso(g, pisos, css(PRETO, 0.6 * v.sombra + 0.25));
  });
  // 2) As sombras no piso: o escurecido junto às paredes e a sombra das
  //    paredes, das pedras e dos pinos (só dentro do piso)
  d.sombrasDoPiso = camada(pista.caixa, 0.6, (g, s) => {
    g.save();
    caminhoDosPisos(g, pisos);
    g.lineWidth = BEIRADA * 2; g.lineJoin = "round";
    g.clip();  // (o contorno grosso não entra no recorte: a beirada fica sem sombra, tudo bem)
    g.filter = `blur(${(6 * s).toFixed(2)}px)`;
    g.lineCap = "round"; g.lineJoin = "round";
    caminhoDasParedes(g, pista.paredes);
    g.strokeStyle = css(PRETO, 0.28 * v.sombra + 0.06); g.lineWidth = ESPESSURA + 14; g.stroke();
    const sx = L[0] * v.parede * 0.9 * v.comprimento, sy = L[1] * v.parede * 0.9 * v.comprimento;
    g.filter = `blur(${(3 * s).toFixed(2)}px)`;
    caminhoDasParedes(g, pista.paredes, sx * 0.5, sy * 0.5);
    g.strokeStyle = css(PRETO, 0.5 * v.sombra); g.lineWidth = ESPESSURA + v.parede * 0.6 * v.comprimento; g.stroke();
    g.fillStyle = css(PRETO, 0.5 * v.sombra);
    for (const o of pista.obstaculos || []) { g.beginPath(); o.forEach((q, i) => (i ? g.lineTo(q[0] + sx, q[1] + sy) : g.moveTo(q[0] + sx, q[1] + sy))); g.closePath(); g.fill(); }
    const px = L[0] * v.poste * 0.9 * v.comprimento, py = L[1] * v.poste * 0.9 * v.comprimento;
    g.beginPath();
    for (const [x, y, r] of pista.postes || []) { g.moveTo(x + px * 0.6 + r * 1.1, y + py * 0.6); g.arc(x + px * 0.6, y + py * 0.6, r * 1.1, 0, Math.PI * 2); }
    g.fill();
    g.restore();
  });
  // A sombra de contato da bolinha (um adesivo borrado)
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), s = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  s.addColorStop(0, css(PRETO, 0.7)); s.addColorStop(0.45, css(PRETO, 0.35)); s.addColorStop(1, css(PRETO, 0));
  g.fillStyle = s; g.fillRect(0, 0, 64, 64);
  d.sombraDaBolinha = c;
  // DESEMPENHO (28/11): as duas sombras de cada bolinha (a da luz e o "pé")
  // numa imagem só, montada uma vez com as mesmas posições e opacidades (as
  // duas são pretas: o resultado é igual a desenhar uma depois da outra)
  // SOMBRA COLADA (pedido do usuário, 28/11: "parece que não estão tocando
  // no chão"): a bolinha aparece um raio acima do ponto em que toca o chão
  // (para cima e à esquerda); o "pé" fica entre os dois (quase todo embaixo
  // dela, aparecendo só na beirada de baixo) e a sombra da luz ficou curta
  const [ax, ay] = [-v.lateral * RAIO, -v.camera * RAIO];
  const so = RAIO * 0.35 * v.comprimento;
  const partes = [[ax * 0.35 + L[0] * so - RAIO * 1.1, ay * 0.35 + L[1] * so - RAIO * 1.1, RAIO * 2.2, Math.min(1, 0.45 + v.sombra)],
                  [ax * 0.3 - RAIO * 0.9, ay * 0.3 - RAIO * 0.9, RAIO * 1.8, 0.95]];
  const sx0 = Math.min(...partes.map((q) => q[0])), sy0 = Math.min(...partes.map((q) => q[1]));
  const sx1 = Math.max(...partes.map((q) => q[0] + q[2])), sy1 = Math.max(...partes.map((q) => q[1] + q[2])), Q = 4;
  const sc = document.createElement("canvas");
  sc.width = Math.ceil((sx1 - sx0) * Q); sc.height = Math.ceil((sy1 - sy0) * Q);
  const gs = sc.getContext("2d");
  for (const [x, y, t, alfa] of partes) { gs.globalAlpha = alfa; gs.drawImage(c, (x - sx0) * Q, (y - sy0) * Q, t * Q, t * Q); }
  d.sombraDeContato = { canvas: sc, x0: sx0, y0: sy0, w: sc.width / Q, h: sc.height / Q };
  // As caixas de cada pedaço (para cada ladrilho desenhar só o que cai nele)
  const caixaDe = (pts) => { let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity; for (const [x, y] of pts) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); } return { x1, y1, x2, y2 }; };
  d.caixasDosPisos = pisos.map(caixaDe);
  d.caixasDosObstaculos = (pista.obstaculos || []).map(caixaDe);
  // onde há plataforma (com a lateral e a beirada): fora disso, ladrilho vazio
  const folga = v.plataforma * (1 + v.lateral + v.camera) + BEIRADA + ESPESSURA + 60;
  d.caixaDaPlataforma = { x1: pista.caixa.x1 - folga, y1: pista.caixa.y1 - folga, x2: pista.caixa.x2 + folga, y2: pista.caixa.y2 + folga };
  d.ladrilhos = new Map();
  d.atlas = null;
  d.atlasPorZoom = new Map();
  d.skinsDoAtlas = null;
  // O topo de um pino (feito uma vez por tamanho)
  d.topos = new Map();
}
// (04/12, pedido do usuário: os pinos pequenos do Salão novo, raio 4, sem o aro
// do topo; os de sempre têm raio 8 ou mais)
const PINO_SEM_ARO = 6;
function topoDoPoste(d, r) {
  const chave = Math.round(r);
  if (d.topos.has(chave)) return d.topos.get(chave);
  const p = d.paleta, T = Math.ceil(r * 2 + 4) * 4, c = document.createElement("canvas");
  c.width = c.height = T;
  const g = c.getContext("2d"), R = T / 2 - 2;
  if (d.arte && d.arte.pino) {   // ARTE EXTERNA: a imagem recortada no círculo
    g.save(); g.beginPath(); g.arc(T / 2, T / 2, R, 0, Math.PI * 2); g.clip();
    g.drawImage(arteNoTamanho(g, d.arte.pino, R * 2), T / 2 - R, T / 2 - R, R * 2, R * 2); g.restore();
    d.topos.set(chave, c);
    return c;
  }
  const grad = g.createRadialGradient(T * 0.38, T * 0.36, 1, T / 2, T / 2, R);
  grad.addColorStop(0, css(misturar(p.posteTopo, BRANCO, 0.35))); grad.addColorStop(0.7, css(p.posteTopo)); grad.addColorStop(1, css(misturar(p.posteTopo, PRETO, 0.25)));
  g.fillStyle = grad; g.beginPath(); g.arc(T / 2, T / 2, R, 0, Math.PI * 2); g.fill();
  if (r >= PINO_SEM_ARO) { g.strokeStyle = css(p.posteMeio, 0.8); g.lineWidth = T * 0.06; g.beginPath(); g.arc(T / 2, T / 2, R * 0.62, 0, Math.PI * 2); g.stroke(); }
  d.topos.set(chave, c);
  return c;
}

// ---------- Um quadro ----------
// ctx: o canvas da tela; cam {x, y, zoom}; w, h: tamanho em px do canvas;
// sim: a simulação (fisica.js); fracao: entre o último passo e o próximo;
// agora: ms. A câmera inclinada: um ponto a h px de altura aparece deslocado
// de (vx·h, vy·h) na tela (para cima e um pouco para a esquerda), então as
// laterais aparecem embaixo e à direita das coisas.
const NADA = new Set();
// DESEMPENHO (pistas longas, 28/11): o que vai desenhado por cima a cada
// quadro (topo das paredes, pedras e pinos) é só o que está perto da tela. O
// recorte só muda quando a câmera passa para outro quadrado de RECORTE px
// (com MARGEM_DO_RECORTE de folga, mais que a altura e a espessura de tudo):
// o que fica de fora não aparece na tela, então o quadro sai igual.
const RECORTE = 1024, MARGEM_DO_RECORTE = 500;
// Roleta e canhão deixam o pincel configurado (ponta, espessura, cor...) para
// o que vem depois, então o que fica fora da tela passa pelo MESMO código num
// "pincel cego": as configurações valem, mas nada é pintado — assim o
// desenho seguinte sai exatamente como antes do recorte.
const SO_PINTA = new Set(["fill", "stroke", "fillRect", "strokeRect", "clearRect", "drawImage", "fillText", "strokeText", "putImageData", "clip",
                          "beginPath", "moveTo", "lineTo", "arc", "arcTo", "closePath", "rect", "roundRect", "ellipse", "bezierCurveTo", "quadraticCurveTo"]);
const cegos = new WeakMap();
function pincelCego(ctx) {
  if (!cegos.has(ctx)) cegos.set(ctx, new Proxy(ctx, {
    get: (alvo, nome) => { const v = alvo[nome]; return typeof v === "function" ? (SO_PINTA.has(nome) ? () => {} : v.bind(alvo)) : v; },
    set: (alvo, nome, valor) => { alvo[nome] = valor; return true; },
  }));
  return cegos.get(ctx);
}
function recorteDaTela(d, vis) {
  const q = (n) => Math.floor(n / RECORTE) * RECORTE;
  const x1 = q(vis.x1 - MARGEM_DO_RECORTE), y1 = q(vis.y1 - MARGEM_DO_RECORTE), x2 = q(vis.x2 + MARGEM_DO_RECORTE) + RECORTE, y2 = q(vis.y2 + MARGEM_DO_RECORTE) + RECORTE;
  const chave = `${x1}|${y1}|${x2}|${y2}`, c = d.recorte;
  if (c && c.chave === chave && c.pista === d.pista) return c;
  const { pista } = d, dentro = (a1, b1, a2, b2) => a2 >= x1 && a1 <= x2 && b2 >= y1 && b1 <= y2;
  const r = { chave, pista, x1, y1, x2, y2 };
  const sem = d.semRecorte || NADA;  // (só para comparar em teste: o que não é recortado)
  r.paredes = sem.has("paredes") ? pista.paredes : pista.paredes.filter(([a, b, c2, e]) => dentro(Math.min(a, c2), Math.min(b, e), Math.max(a, c2), Math.max(b, e)));
  r.obstaculos = sem.has("obstaculos") ? pista.obstaculos || [] : (pista.obstaculos || []).filter((_, i) => { const k = d.caixasDosObstaculos[i]; return dentro(k.x1, k.y1, k.x2, k.y2); });
  r.postes = sem.has("postes") ? pista.postes || [] : (pista.postes || []).filter(([x, y, raio]) => dentro(x - raio, y - raio, x + raio, y + raio));
  r.perto = sem.has("resto") ? () => true : (x, y, raio) => dentro(x - raio, y - raio, x + raio, y + raio);
  d.recorte = r;
  return r;
}
// antesDasBolinhas(ctx): o que a corrida desenha no piso por cima do cenário
// e embaixo das bolinhas (ex.: a parede da morte); opcional
// zoom da câmera: a partir de "de" a textura do cenário aparece inteira; até "ate", só a cor
export const CENARIO_LISO = { de: 0.45, ate: 0.25 };
// LIBERAR (03/12, pedido do usuário: "liberar a memória quando fechar a pista,
// para não ficar acumulando"): a pista trocou — os canvas DESTA pista
// (ladrilhos, guardados, sombras, atlas, fotos, topos) viram 0 × 0 na hora:
// a placa de vídeo devolve a memória já, sem esperar o navegador limpar.
// As texturas do tema são de todas as pistas e ficam.
// A ARTE mudou (imagem chegou, foi trocada ou tirada): refaz o que foi guardado
// pronto (ladrilhos, fotos, topos) com a arte nova. Só acontece quando um
// arquivo muda na pasta CORRIDA/arte — nunca durante uma corrida normal.
function refazerComArte(d) {
  const zerar = (c) => { if (c && c.width !== undefined) { c.width = 0; c.height = 0; } };
  for (const m of [d.ladrilhos, d.ladrilhosFixos]) if (m) { for (const t of m.values()) zerar(t.canvas); m.clear(); }
  d.ladrilhosFixos = null; d.niveisGuardados = null;
  if (d.turbosGuardados) { for (const e of d.turbosGuardados.values()) for (const c of e.fases) zerar(c); d.turbosGuardados.clear(); d.pixelsDosTurbos = 0; }
  if (d.fotos) { for (const f of d.fotos.values()) zerar(f && f.canvas); d.fotos.clear(); }
  if (d.topos) { for (const c of d.topos.values()) zerar(c); }
  preparar(d);
}
// Os padrões do piso (a arte "piso" ou a textura de código)
function padraoDoPiso(ctx, d) {
  return d.arte && d.arte.piso ? padraoDaArte(ctx, d.arte.piso) : ctx.createPattern(d.texturaDoChao, "repeat");
}
export function liberarDesenho(d) {
  if (!d || d.liberado) return;
  d.liberado = true;
  const zerar = (c) => { if (c && c.width !== undefined) { c.width = 0; c.height = 0; } };
  for (const m of [d.ladrilhos, d.ladrilhosFixos, d.atlasPorZoom]) if (m) { for (const t of m.values()) zerar(t.canvas); m.clear(); }
  for (const l of [d.telasLivres, d.telasSaindo]) if (l) { for (const c of l) zerar(c); l.length = 0; }
  for (const camada of [d.sombraDaPlataforma, d.sombrasDoPiso, d.sombraDeContato, d.atlas]) if (camada) zerar(camada.canvas);
  if (d.fotos) { for (const f of d.fotos.values()) zerar(f && f.canvas); d.fotos.clear(); }
  if (d.topos) { for (const c of d.topos.values()) zerar(c); d.topos.clear(); }
}
// o raio DESENHADO neste quadro e a altura do centro da bolinha (nas corridas, RAIO;
// no BATTLE ROYALE a bolinha é maior — pista.tamanhoDaBolinha — e tem um mínimo de longe)
let raioDoQuadro = RAIO, alturaDoQuadro = RAIO;
export function desenharQuadro(d, ctx, cam, w, h, dpr, sim, fracao, agora, antesDasBolinhas = null) {
  const { pista, visual: v, paleta: p, L } = d;
  // (só para medir o custo de cada parte: d.pular = Set de nomes; vazio = tudo)
  const pula = d.pular || NADA;
  if (d.versaoDaArte !== versaoDaArte()) refazerComArte(d);
  const vx = -v.lateral, vy = -v.camera, alto = (h2) => [vx * h2, vy * h2];
  d.novosDoQuadro = NOVOS_POR_QUADRO; d.inicioDoQuadro = performance.now();   // (ver desenharLadrilhos)
  // (as telas dos ladrilhos que saíram no quadro anterior podem ser reaproveitadas agora — ver ladrilho)
  if (d.telasSaindo && d.telasSaindo.length) {
    const livres = d.telasLivres || (d.telasLivres = []);
    for (const c of d.telasSaindo) { if (livres.length < TELAS_LIVRES) livres.push(c); else { c.width = 0; c.height = 0; } }
    d.telasSaindo.length = 0;
  }
  // O cenário (o chão da sala, lá embaixo)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // (a cor média da textura: perto a textura cobre tudo; de longe é o chão liso)
  ctx.fillStyle = css(d.corDoCenario || p.terreno); ctx.fillRect(0, 0, w, h);
  const z = cam.zoom * dpr;
  alturaDoQuadro = RAIO * (pista.tamanhoDaBolinha || 1); raioDoQuadro = Math.max(alturaDoQuadro, (d.raioMinimo || 0) / z);
  ctx.setTransform(z, 0, 0, z, w / 2 - cam.x * z, h / 2 - cam.y * z);
  const vis = { x1: cam.x - w / 2 / z, y1: cam.y - h / 2 / z, x2: cam.x + w / 2 / z, y2: cam.y + h / 2 / z };
  ajustarLimiteDeLadrilhos(d, z, w, h);
  const rec = recorteDaTela(d, vis);
  const [cx, cy] = alto(-v.plataforma);   // (o cenário está "plataforma" px abaixo)
  // DE LONGE, CHÃO LISO (01/12, pedido do usuário: com zoom out e seguindo uma
  // bolinha o fundo ficava "MUITO ruim de ver" — a grade/textura miúda vira um
  // xadrez que tremeluz): abaixo de CENARIO_LISO.ate o cenário é só a cor
  // "terreno" do tema (a mesma do fundo da textura); entre .ate e .de some aos poucos
  const nitidez = Math.max(0, Math.min(1, (cam.zoom - CENARIO_LISO.ate) / (CENARIO_LISO.de - CENARIO_LISO.ate)));
  if (v.cenario !== "nenhum" && !pula.has("cenario") && nitidez > 0) {
    ctx.save();
    ctx.globalAlpha = nitidez;
    ctx.translate(cx, cy);
    // (os padrões são feitos uma vez por pista e por tela)
    if (!d.padroesDoChao || d.padroesDoChao.ctx !== ctx) {
      const manchas = d.manchasDoChao && ctx.createPattern(d.manchasDoChao, "repeat");
      if (manchas) manchas.setTransform(new DOMMatrix().rotateSelf(0, 0, GIRO_DAS_MANCHAS));
      d.padroesDoChao = { ctx, base: d.arte && d.arte.chao ? padraoDaArte(ctx, d.arte.chao) : ctx.createPattern(d.texturaDoCenario, "repeat"), manchas };
    }
    ctx.fillStyle = d.arte && d.arte.chao ? padraoDaArte(ctx, d.arte.chao) : d.padroesDoChao.base;
    ctx.fillRect(vis.x1 - 600, vis.y1 - 600, vis.x2 - vis.x1 + 1200, vis.y2 - vis.y1 + 1200);
    if (d.padroesDoChao.manchas) {
      ctx.fillStyle = d.padroesDoChao.manchas;
      ctx.fillRect(vis.x1 - 600, vis.y1 - 600, vis.x2 - vis.x1 + 1200, vis.y2 - vis.y1 + 1200);
    }
    ctx.restore();
  }
  const queda = d.queda && !pula.has("queda") ? d.queda : null;
  tremorDoQuadro = queda ? tremores(queda, cam.zoom) : null;
  // (o bloco sai dos ladrilhos na hora; a FOTO dele, tirada antes, faz o fade por cima)
  if (queda && queda.caidos) for (const id of queda.caidos) if (!d.semBlocos || !d.semBlocos.has(id)) tirarBlocoDoDesenho(d, id, z, dpr, vis, queda.agora - (queda.hora.get(id) ?? -99) < FADE_DO_BLOCO);
  const sp = d.sombraDaPlataforma;
  if (!pula.has("sombraPlataforma")) ctx.drawImage(sp.canvas, sp.x0, sp.y0, sp.w, sp.h);
  // Quem caiu: desce para o cenário (atrás da plataforma) e some
  desenharQuedas(d, ctx, sim, alto, false, fracao);
  // A PLATAFORMA (lateral, piso, material, sombras no piso, chegada e as
  // laterais das paredes, pedras e pinos) não se mexe: vem pronta dos
  // LADRILHOS (desempenho, 28/11: redesenhá-la a cada quadro custava ~20 ms
  // de placa de vídeo de perto). O desenho é o mesmo (desenharPlataforma).
  // d.direto = sem ladrilhos e sem atlas (o jeito antigo, para comparar).
  // (o vermelho de quem JÁ CAIU vai POR BAIXO da plataforma — 08/12: um bloco caído
  // em cima de outro que continua de pé, ENCONTRO DE PISTAS, deixava o vermelho
  // cobrindo a pista que ainda existe e as bolinhas andavam "no vermelho")
  if (queda) desenharCaidos(d, ctx, vis, sim, alto, fracao, queda, cam.zoom);
  if (d.direto || pula.size) desenharPlataforma(d, ctx, cam.zoom, pula, null);
  else desenharLadrilhos(d, ctx, z, dpr, vis);
  bordaPorQuadro(d, ctx, vis, cam.zoom, alto);
  riscosPorQuadro(d, ctx, vis, cam.zoom);
  if (queda && pista.contornos && queda.tremendo.length) adiantarOAnel(d, z, dpr, vis);
  if (queda) desenharQuedaDosBlocos(d, ctx, z, dpr, vis, sim, alto, fracao, queda, cam.zoom);
  // Quem cai pelo lado da FRENTE (o lado da lateral que a câmera vê) desce
  // por cima da plataforma, junto da lateral dela: dá para ver caindo
  desenharQuedas(d, ctx, sim, alto, true, fracao);
  // Os turbos (no piso; as setas andam, então não vão nos ladrilhos)
  const caidos = queda && queda.caidos && queda.caidos.size ? queda.caidos : null;
  if (pista.turbos && pista.turbos.length) {
    const lista = caidos || tremorDoQuadro ? pista.turbos.filter((t) => !(caidos && caidos.has(t.bloco)) && !(tremorDoQuadro && tremorDoQuadro.has(t.bloco))) : pista.turbos;
    desenharTurbos(ctx, lista, agora, vis, d);
    if (tremorDoQuadro) for (const t of pista.turbos) if (tremorDoQuadro.has(t.bloco) && !(caidos && caidos.has(t.bloco))) comTremor(ctx, t.bloco, () => desenharTurbos(ctx, [t], agora, vis, d));
  }
  if (pista.freios && pista.freios.length) {
    const some = (f) => caidos && caidos.has(f.bloco), treme = (f) => tremorDoQuadro && tremorDoQuadro.has(f.bloco);
    desenharFreios(ctx, pista.freios.filter((f) => !some(f) && !treme(f)), agora, vis, d, cam.zoom);
    if (tremorDoQuadro) for (const f of pista.freios) if (treme(f) && !some(f)) comTremor(ctx, f.bloco, () => desenharFreios(ctx, [f], agora, vis, d, cam.zoom));
    pisadasNoPiche(ctx, sim, fracao, vis);
  }
  if (pista.barreiras && pista.barreiras.length) desenharBarreiras(ctx, pista, sim, alto, (sim.passos || 0) + fracao, vis, "chao");
  for (const c of pista.canhoes || []) {
    if (caidos && caidos.has(c.bloco)) continue; const L = c.velocidade * 30 * c.duracao; desenharPouso(d, rec.perto(c.de[0] + c.dir[0] * L, c.de[1] + c.dir[1] * L, 400) ? ctx : pincelCego(ctx), c); }
  // PORTAL: o lado de trás do portão azul e a sombra do rosa (embaixo das bolinhas)
  if (pista.portais && pista.portais.length) desenharPortais(ctx, d, alto, agora, vis, "atras", caidos, queda, cam.zoom);
  if (antesDasBolinhas) { ctx.save(); antesDasBolinhas(ctx); ctx.restore(); }
  const passo = Math.max(1, 1.2 / Math.max(0.2, cam.zoom) / Math.max(0.15, Math.hypot(vx, vy)));
  // As bolinhas: primeiro as sombras de contato, depois elas (um raio acima).
  // Só as que aparecem na tela (as de fora não mudam nada no quadro)
  const vivas = [], voando = [], caindoNoBuraco = [], folga = RAIO * 6, funis = pista.funis || [];
  // ROLETA: as laterais das pás (embaixo das bolinhas; o topo vem depois)
  const rotores = sim.rotores || [], ctxDoRotor = rotores.map((r) => (rec.perto(r.centro[0], r.centro[1], r.braco + 100) ? ctx : pincelCego(ctx)));
  rotores.forEach((r, i) => { if (!r.caiu) comTremor(ctxDoRotor[i], r.bloco, () => desenharRotor(ctxDoRotor[i], r, d, fracao, alto, "lado")); });
  // BUMPER e CAIXA: as laterais (embaixo das bolinhas; o topo vem depois)
  const agoraNaFisica = (sim.passos || 0) + fracao;
  desenharBumpers(ctx, pista, sim, d, alto, agoraNaFisica, vis, "lado");
  desenharCaixas(ctx, pista, sim, alto, vis, "lado", d);
  // BOTÃO + PORTA: o botão (no chão, por cima das paredes) e a lateral da porta
  if (pista.botoes && pista.botoes.length) desenharBotoes(ctx, pista, sim, alto, agoraNaFisica, vis, null, !!d.numerosDosBotoes);
  if (pista.portas && pista.portas.length) desenharPortas(ctx, pista, sim, alto, fracao, vis, "lado");
  for (const b of sim.bolinhas) {
    if (!b.viva) continue;
    const x = b.ax + (b.x - b.ax) * fracao, y = b.ay + (b.y - b.ay) * fracao;
    if (x < vis.x1 - folga || x > vis.x2 + folga || y < vis.y1 - folga || y > vis.y2 + folga) {
      // NO AR (04/12, feedback de jogadores: a bolinha do canhão sumia com o chão
      // dela abaixo da borda da tela): ela é desenhada até ~altura px acima do
      // chão — a folga cresce com a altura máxima do voo, só para o lado em que
      // o desenho sobe (conta de 4 números, só para quem está fora da tela)
      if (!b.voo) continue;
      const H = (b.voo.altura || 0) + ELEVACAO_DO_CANHAO + RAIO * 2, hx = vx * H, hy = vy * H;
      if (x < vis.x1 - folga - Math.max(0, hx) || x > vis.x2 + folga + Math.max(0, -hx) ||
          y < vis.y1 - folga - Math.max(0, hy) || y > vis.y2 + folga + Math.max(0, -hy)) continue;
    }
    if (b.voo) { voando.push([b, x, y]); continue; }  // (CANHÃO: no ar, vai por cima de tudo)
    // FUNIL 3D: no cano não aparece (só a descida no buraco, logo no começo)
    if (b.tubo) { if (sim.passos + fracao - b.tubo.inicio < 16) caindoNoBuraco.push(b); continue; }
    let esc = 1;
    const px = x, py = y;
    // dentro da bacia: um pouco menor perto do buraco (está mais funda)
    for (const f of funis) {
      const r = Math.hypot(x - f.centro[0], y - f.centro[1]);
      if (r >= f.raio) continue;
      esc = 1 - 0.18 * (profundidadeNoFunil(f, r) / FUNDO_DO_FUNIL);
      break;
    }
    // saindo do cano: "sobe" da boca (cresce em 0,25 s)
    if (b.saiuDoCano !== undefined) { const t = (sim.passos + fracao - b.saiuDoCano) / 15; if (t < 1) esc = 0.55 + 0.45 * t; }
    vivas.push([b, px, py, esc, b.quique ? alturaDoQuique(sim, b, fracao) : 0]);
  }
  if (pula.has("bolinhas")) vivas.length = 0;
  const sc = d.sombraDeContato;
  // TAMANHO MÍNIMO (12/12, BATTLE ROYALE, pedido do usuário): `d.raioMinimo` (px da
  // tela) = de muito longe a bolinha para de encolher, com a mesma skin e luz (só o
  // desenho cresce). Sem ele (as corridas), nada muda
  const cresce = raioDoQuadro / RAIO;
  // CHOQUE NO AR: onde vai pousar (a mesma conta da física, uma vez por voo) e
  // se tem chão lá E um pouco à frente (CHOQUE_ADIANTE passos: quem pousa na
  // beirada escorrega para fora). Corrida nova = tudo do zero (os números das
  // bolinhas se repetem)
  if (d.simDosChoques !== sim) { d.simDosChoques = sim; d.soltas = new Map(); d.pulsos = []; d.sumiramNoAr = new Set(); d.voltando = new Map(); }
  const agoraF = (sim.passos || 0) + fracao, destaques = new Set(), vaoCair = new Set();
  {
    const candidatos = [];
    for (const [b, x, y] of voando) {
      const L = b.voo.livre;
      if (!L || b.voo.portal) continue;   // (PORTAL: quem cai do rosa não é choque no ar)
      let q = d.soltas.get(b);
      if (!q || q.desde !== L.desde) {
        let h = L.h, vz = L.vz, n = 0;
        while (h > 0 && n < 900) { h += vz; vz -= L.g; n++; }
        const v = b.corpo.linvel(), k = ESCALA * PASSO, px = b.x + v.x * k * n, py = b.y + v.y * k * n;
        const ax = px + v.x * k * CHOQUE_ADIANTE, ay = py + v.y * k * CHOQUE_ADIANTE;
        q = { desde: L.desde, inicio: sim.passos, fim: sim.passos + n, chao: emCimaDoPiso(sim, px, py) && emCimaDoPiso(sim, ax, ay), rastro: [] };
        d.soltas.set(b, q);
      }
      if (q.chao) candidatos.push([b, Math.hypot(x - cam.x, y - cam.y)]); else vaoCair.add(b);
    }
    candidatos.sort((a, c) => a[1] - c[1]);
    for (let i = 0; i < Math.min(CHOQUE_DESTAQUES, candidatos.length); i++) destaques.add(candidatos[i][0]);
    // o voo acabou: pousou com destaque = pulso; ia cair = some (sem a queda);
    // ia cair mas ficou na pista = reaparece aos poucos
    for (const [b, q] of d.soltas) {
      if (b.viva && b.voo && b.voo.livre && b.voo.livre.desde === q.desde) continue;
      if (b.viva && !b.voo && q.chao && q.mostrado) d.pulsos.push({ x: b.x, y: b.y, t: agoraF });
      if (!q.chao) d.sumiramNoAr.add(b.id);
      if (!q.chao && b.viva && !b.voo) d.voltando.set(b.id, agoraF);
      d.soltas.delete(b);
    }
    for (const b of destaques) d.soltas.get(b).mostrado = true;
  }
  for (const v of voando) if (vaoCair.has(v[0])) desenharVoando(v[0], v[1], v[2], true);
  for (const [bs, x, y, e0] of vivas) {
    const esc = e0 * cresce;
    if (d.voltando.has(bs.id)) continue;   // (reaparecendo: sem a sombra até voltar)
    if (esc === 1) ctx.drawImage(sc.canvas, x + sc.x0, y + sc.y0, sc.w, sc.h);
    else ctx.drawImage(sc.canvas, x + sc.x0 * esc, y + sc.y0 * esc, sc.w * esc, sc.h * esc);
  }
  const pulso = 0.6 + 0.4 * Math.sin(agora / 250), [bx, by] = alto(alturaDoQuadro);
  const atlas = d.direto ? null : atlasDasBolinhas(d, z * cresce);
  // FUNIL 3D: quem acabou de chegar no buraco afunda nele e some
  for (const b of caindoNoBuraco) {
    const f = b.tubo.funil, t = Math.min(1, (sim.passos + fracao - b.tubo.inicio) / 16), [hx, hy] = alto(-14 * t);
    const x = b.tubo.de[0] + (f.centro[0] - b.tubo.de[0]) * t + hx + bx * 0.8, y = b.tubo.de[1] + (f.centro[1] - b.tubo.de[1]) * t + hy + by * 0.8, r = RAIO * 0.8 * (1 - 0.6 * t);
    ctx.globalAlpha = 1 - t;
    ctx.save(); ctx.translate(x, y); ctx.rotate(b.g || 0); ctx.drawImage(adesivoDaSkin(b.skin), -r, -r, r * 2, r * 2); ctx.restore();
    ctx.drawImage(luzDaBolinha, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }
  // (quem está ENTRANDO num canhão de costas para a câmera é desenhado só pelo
  // próprio canhão, por cima da porta e sumindo aos poucos — senão a metade de
  // fora ficava inteira por baixo do fade; ver desenharCanhao)
  const [cqx, cqy] = alto(-1), portas = [];
  for (const c of pista.canhoes || []) if (c.dir[0] * cqx + c.dir[1] * cqy < 0) portas.push([c, traseiraDoCanhao(c)]);
  const entrandoNoCanhao = (x, y) => {
    for (const [c, XT] of portas) {
      const u = (x - c.de[0]) * c.dir[0] + (y - c.de[1]) * c.dir[1];
      if (u > XT - 14 && u < XT + 90 && Math.abs((x - c.de[0]) * -c.dir[1] + (y - c.de[1]) * c.dir[0]) < 160) return true;
    }
    return false;
  };
  for (const [b, x0, y0, esc, hq] of vivas) {
    if (portas.length && entrandoNoCanhao(x0, y0)) continue;
    // (hq: o pulinho de quem bateu forte e a parede segurou; a sombra fica no chão)
    const [qx, qy] = hq ? alto(hq) : [0, 0];
    const x = x0 + bx * esc + qx, y = y0 + by * esc + qy, tam = esc * cresce, R = RAIO * tam;
    let volta = 1;   // (CHOQUE NO AR: previu cair e ficou — reaparece aos poucos)
    if (d.voltando.has(b.id)) { volta = Math.max(0, (agoraF - d.voltando.get(b.id) - 10) / 18); if (volta >= 1) { d.voltando.delete(b.id); volta = 1; } else if (volta <= 0) continue; }
    if (b.skin === 5) {   // (o brilho da skin 5, piscando; na cor do dono — ver pintarBrilhoDeSub)
      const r = R * RAIO_DO_BRILHO;
      ctx.globalAlpha = pulso * volta;
      ctx.drawImage(brilhoDeSub, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = volta;
    let a = 0;
    if (v.giro === "motor") {
      let dg = b.g - b.ag;
      if (dg > Math.PI) dg -= 2 * Math.PI; else if (dg < -Math.PI) dg += 2 * Math.PI;
      a = b.ag + dg * fracao;
    }
    if (atlas) {
      // a skin já girada com a luz por cima (a mesma composição de antes)
      const f = ((Math.round((a / (2 * Math.PI)) * GIROS) % GIROS) + GIROS) % GIROS, skin = atlas.linha[b.skin] ?? 0;
      ctx.drawImage(atlas.canvas, (f % atlas.colunas) * atlas.s, (skin * atlas.linhas + Math.floor(f / atlas.colunas)) * atlas.s, atlas.s, atlas.s,
                    x - atlas.meio * tam, y - atlas.meio * tam, atlas.lado * tam, atlas.lado * tam);
      continue;
    }
    const adesivo = adesivoDaSkin(b.skin);
    if (v.giro === "motor") {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.drawImage(adesivo, -R, -R, R * 2, R * 2);
      ctx.restore();
    } else ctx.drawImage(adesivo, x - R, y - R, R * 2, R * 2);
    ctx.drawImage(luzDaBolinha, x - R, y - R, R * 2, R * 2);
  }
  ctx.globalAlpha = 1;
  // QUEM CHEGOU some num "fade out" rápido (pedido do usuário, 28/11), andando
  // mais um pouco na direção em que vinha
  if (!pula.has("bolinhas") && sim.chegaram && sim.chegaram.length) desenharChegadas(ctx, sim, bx, by, v.giro === "motor", fracao);
  // QUEM A PAREDE DA MORTE PEGOU fica vermelho-escuro e some (pedido do usuário, 28/11)
  if (!pula.has("bolinhas") && sim.mortes && sim.mortes.length) desenharMortes(ctx, sim, bx, by, v.giro === "motor", vis, fracao);
  // (o topo das paredes e das pedras não é mais desenhado aqui: vai nos
  // ladrilhos, ver desenharTopoDasParedes; o topo dos pinos continua aqui)
  const [qx, qy] = alto(v.poste);
  if (caidos || tremorDoQuadro) {   // (QUEDA DE BLOCOS: os pinos tremem, somem no fade e saem com o bloco)
    if (!d.blocoDoPino) d.blocoDoPino = new Map((pista.postes || []).map((q, i) => [q, pista.blocoDoPoste ? pista.blocoDoPoste[i] : undefined]));
    for (const q of rec.postes) {
      const [x, y, r] = q, bl = d.blocoDoPino.get(q), t = topoDoPoste(d, r);
      let alfa = 1, dx = 0, dy = 0;
      if (caidos && caidos.has(bl)) { alfa = 1 - (queda.agora - (queda.hora.get(bl) ?? -99)) / FADE_DO_BLOCO; if (alfa <= 0) continue; }
      const tr = tremorDoQuadro && tremorDoQuadro.get(bl);
      if (tr) [dx, dy] = tr;
      if (alfa < 1) ctx.globalAlpha = alfa;
      ctx.drawImage(t, x + qx + dx - r - 1, y + qy + dy - r - 1, (r + 1) * 2, (r + 1) * 2);
      ctx.globalAlpha = 1;
    }
  } else for (const [x, y, r] of rec.postes) {
    const t = topoDoPoste(d, r);
    ctx.drawImage(t, x + qx - r - 1, y + qy - r - 1, (r + 1) * 2, (r + 1) * 2);
  }
  rotores.forEach((r, i) => { if (!r.caiu) comTremor(ctxDoRotor[i], r.bloco, () => desenharRotor(ctxDoRotor[i], r, d, fracao, alto, "topo")); });
  desenharBumpers(ctx, pista, sim, d, alto, agoraNaFisica, vis, "topo");
  desenharCaixas(ctx, pista, sim, alto, vis, "topo", d);
  if (pista.portas && pista.portas.length) desenharPortas(ctx, pista, sim, alto, fracao, vis, "topo", !!d.numerosDosBotoes);
  if (pista.barreiras && pista.barreiras.length) desenharBarreiras(ctx, pista, sim, alto, agoraNaFisica, vis, "topo");
  // (o BOTÃO NA PAREDE: chapado, visto de cima, por cima da parede e das bolinhas — 07/12)
  if (pista.botoes && pista.botoes.some((u) => u.naParede)) desenharBotoes(ctx, pista, sim, alto, agoraNaFisica, vis, d.visual.parede, !!d.numerosDosBotoes);
  if (sim.pedacos && sim.pedacos.length) desenharPedacos(ctx, sim, fracao, agoraNaFisica, alto, vis, d);
  if (pista.arco) desenharArco(ctx, pista.arco, d, alto);
  // CANHÃO: o cano por cima do fim do canal (quem está dentro fica escondido)
  // e o clarão na boca logo depois de um disparo
  // (do mais LONGE da câmera para o mais PERTO: com dois canhões um por cima do
  // outro na tela, o de trás não cobre mais o da frente — visto pelo usuário,
  // 30/11. "Perto" = mais para o lado de onde a câmera olha: o contrário do
  // deslocamento do alto; o meio do canhão, que vai 200 px para trás da boca)
  const [lx, ly] = alto(-1);
  const profundidade = (c) => (c.de[0] - c.dir[0] * 100) * lx + (c.de[1] - c.dir[1] * 100) * ly;
  // CANHÃO DE COSTAS (boca virada para longe da câmera — pedido do usuário,
  // 30/11): o clarão e as bolinhas dele que estão ATRÁS da boca são desenhados
  // ANTES do corpo, que cobre o que está atrás dele; as outras voando continuam
  // por cima de tudo, depois
  const jaDesenhadas = new Set();
  // (01/12, pedido do usuário: mais leve) o desenho em 2× (superAmostrar) só com
  // menos de CANHAO_SEM_2X canhões na tela — hoje 0 = nunca
  canhoesNaTela = (pista.canhoes || []).filter((c) => rec.perto(c.de[0], c.de[1], 500)).length;
  for (const c of [...(pista.canhoes || [])].sort((p1, p2) => profundidade(p1) - profundidade(p2))) {
    let disparo = Infinity;
    // (o clarão é só do canhão que atirou: antes todos piscavam juntos — visto pelo usuário, 30/11)
    for (const [b] of voando) if (b.voo.canhao === c) disparo = Math.min(disparo, sim.passos + fracao - b.voo.inicio);
    const pincel = rec.perto(c.de[0], c.de[1], 500) ? ctx : pincelCego(ctx);
    // (QUEDA DE BLOCOS: treme com o bloco; caído, some em FADE_DO_CANHAO s)
    let sumindo = 1;
    if (caidos && caidos.has(c.bloco)) {
      sumindo = 1 - (queda.agora - (queda.hora.get(c.bloco) ?? -99)) / FADE_DO_CANHAO;
      if (sumindo <= 0) continue;
    }
    const tremor = tremorDoQuadro && tremorDoQuadro.get(c.bloco);
    pincel.save();
    if (tremor) pincel.translate(tremor[0], tremor[1]);
    if (sumindo < 1) pincel.globalAlpha = sumindo;
    // (a bolinha dele que ainda não saiu para o lado da câmera fica atrás do
    // corpo: de costas = todas, pois vão para longe; de frente = só as que
    // ainda estão dentro do cano, antes da boca)
    const deCostas = c.dir[0] * lx + c.dir[1] * ly < 0;
    const boca = c.de[0] * lx + c.de[1] * ly, fundo = (c.de[0] - c.dir[0] * 200) * lx + (c.de[1] - c.dir[1] * 200) * ly;
    const limite = Math.max(boca, fundo);
    for (const v of voando) if (v[0].voo.canhao === c && v[1] * lx + v[2] * ly <= limite) { desenharVoando(...v); jaDesenhadas.add(v[0]); }
    // (as bolinhas da esteira que estão ENTRANDO: o canhão as desenha de novo
    // dentro da abertura — pedido do usuário, 30/11: pareciam passar por baixo)
    const dentro = (g, ok) => {
      for (const [b, x0, y0, esc] of vivas) {
        const alfa = ok(x0, y0);   // (false = não desenha; número = transparência)
        if (!alfa) continue;
        const x = x0 + bx * esc, y = y0 + by * esc, R = RAIO * esc;
        g.globalAlpha = alfa === true ? 1 : alfa;
        g.save(); g.translate(x, y); g.rotate(b.g || 0); g.drawImage(adesivoDaSkin(b.skin), -R, -R, R * 2, R * 2); g.restore();
        g.drawImage(luzDaBolinha, x - R, y - R, R * 2, R * 2);
      }
      g.globalAlpha = 1;
    };
    if (deCostas) {
      desenharCanhao(pincel, c, d, alto, disparo, "clarao");
      desenharCanhao(pincel, c, d, alto, disparo, "corpo", false, dentro);
    } else desenharCanhao(pincel, c, d, alto, disparo, null, false, dentro);
    pincel.restore();
  }
  // CHOQUE NO AR: o pulso leve onde a destacada pousou (0,5 s)
  {
    const lw = Math.max(1.5, 2.5 / Math.max(0.2, cam.zoom));
    for (let i = d.pulsos.length - 1; i >= 0; i--) {
      const u = d.pulsos[i], t = (agoraF - u.t) / 30;
      if (t >= 1 || t < 0) { d.pulsos.splice(i, 1); continue; }
      ctx.globalAlpha = 0.35 * (1 - t); ctx.strokeStyle = "#7df9ff"; ctx.lineWidth = lw * 0.7 * (1 - 0.5 * t);
      ctx.beginPath(); ctx.arc(u.x, u.y, RAIO * (1.1 + 1.6 * t), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // A porteira fechada (o roxo da corrida atual) — 09/12, visto pelo usuário: ANTES
  // do portal (o rosa posto no Começo ficava com a linha passando por cima dele)
  if (sim.porteira && pista.porteira) {
    const [x1, y1, x2, y2] = pista.porteira;
    for (let a = 0; a <= ALTURA_DAS_PECAS; a += passo) {
      const [ox, oy] = alto(a);
      ctx.strokeStyle = a >= ALTURA_DAS_PECAS - passo ? "#c4b5fd" : "#6d4fc4"; ctx.lineWidth = ESPESSURA;
      ctx.beginPath(); ctx.moveTo(x1 + ox, y1 + oy); ctx.lineTo(x2 + ox, y2 + oy); ctx.stroke();
    }
  }
  // PORTAL ROSA (09/12, visto pelo usuário): quem saiu dele para o lado de LONGE da
  // câmera (atrás do círculo) vai ANTES do rosa, que cobre o que está atrás dele;
  // quem saiu para o lado da câmera continua depois, na frente
  if (pista.saidasDePortal && pista.saidasDePortal.length) {
    const [fx, fy] = alto(1);
    for (const v of voando) {
      const s = v[0].voo && v[0].voo.portal;
      if (!s || jaDesenhadas.has(v[0]) || vaoCair.has(v[0])) continue;
      if ((v[1] - s.centro[0]) * fx + (v[2] - s.centro[1]) * fy > 0) { desenharVoando(...v); jaDesenhadas.add(v[0]); }
    }
  }
  // PORTAL: a frente do azul e o rosa inteiro (no ar, por cima; quem cai dele vem depois, na frente)
  if (pista.portais && pista.portais.length) desenharPortais(ctx, d, alto, agora, vis, "frente", caidos, queda, cam.zoom);
  for (const v of voando) if (!jaDesenhadas.has(v[0])) desenharVoando(...v);
  // CHOQUE NO AR: um clarão rápido onde as duas bateram
  if (sim.choques) for (let k = sim.choques.length - 1; k >= 0; k--) {
    const q = sim.choques[k], t = (sim.passos + fracao - q.passo) / 60;
    if (t > 0.35) break;
    const [ox, oy] = alto(RAIO + q.h), a = 1 - t / 0.35;
    // (menor e bem mais fraco — pedido do usuário, 30/11)
    ctx.globalAlpha = 0.3 * a; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(q.x + ox, q.y + oy, RAIO * (0.9 + t * 2.5), 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // CANHÃO: quem está voando (sobe e desce em arco; a sombra fica no chão)
  function desenharVoando(b, x0, y0, atras = false) {
    const cair = vaoCair.has(b);
    if (cair && !atras) return;   // (as que vão cair já foram desenhadas, por trás de todas)
    let fade = 1;
    if (cair) { const q = d.soltas.get(b); fade = Math.max(0, 1 - (agoraF - q.inicio) / Math.max(1, (q.fim - q.inicio) * 0.8)); if (fade <= 0) return; }
    // (a altura vem da física: o arco do canhão, o pulinho da parede ou a
    // queda solta depois de um choque no ar)
    const { h: hh, arco, f } = alturaNoAr(sim, b, fracao);
    // (o tiro sai sempre do MEIO da boca — pedido do usuário, 30/11: o desenho
    // desloca a bolinha para o eixo do canhão no começo e solta até PUXAO_DA_BOCA
    // do voo — 02/12: até o pouso, no cruzamento ficava ~30 px fora da física;
    // a física não muda)
    const cv = b.voo.canhao;
    if (cv && b.voo.de) {
      const s = (b.voo.de[0] - cv.de[0]) * -cv.dir[1] + (b.voo.de[1] - cv.de[1]) * cv.dir[0];
      const puxa = Math.max(0, 1 - f / PUXAO_DA_BOCA) ** 2;
      x0 -= -cv.dir[1] * s * puxa; y0 -= cv.dir[0] * s * puxa;
    }
    const [ox, oy] = alto(RAIO + hh);   // (o tiro sai da altura da boca)
    // (a sombra só aparece em cima da pista: no vão sem chão não há onde ela
    // cair — pedido do usuário, 28/11)
    if (emCimaDoPiso(sim, x0, y0)) {
      ctx.globalAlpha = fade * 0.5 * (1 - 0.6 * Math.min(1, hh / Math.max(1, b.voo.altura)));
      ctx.drawImage(sc.canvas, x0 + sc.x0, y0 + sc.y0, sc.w, sc.h);
      ctx.globalAlpha = 1;
    }
    const escala = 1 + 0.35 * (arco / Math.max(1, b.voo.altura)), r = RAIO * escala;
    b.noArX = x0 + ox; b.noArY = y0 + oy; b.noArR = r;   // (o aro de quem está sendo seguida: ver mostrarASeguida)
    const destaque = destaques.has(b), comum = !b.voo.livre && b.voo.canhao;
    if (destaque) {   // (o rastro de quem vai pousar: os últimos lugares, sumindo)
      const R = d.soltas.get(b).rastro;
      R.push([x0 + ox, y0 + oy]); if (R.length > 9) R.shift();
      ctx.fillStyle = "#7df9ff";
      for (let i = 0; i < R.length - 1; i++) { ctx.globalAlpha = 0.5 * (i + 1) / R.length; ctx.beginPath(); ctx.arc(R[i][0], R[i][1], r * (0.35 + 0.5 * (i + 1) / R.length), 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = cair ? fade : comum && destaques.size ? CHOQUE_ALFA_COMUNS : 1;
    ctx.save(); ctx.translate(x0 + ox, y0 + oy); ctx.rotate(b.g || 0);
    ctx.drawImage(adesivoDaSkin(b.skin), -r, -r, r * 2, r * 2);
    ctx.restore();
    ctx.drawImage(luzDaBolinha, x0 + ox - r, y0 + oy - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
    if (destaque) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(2, r * 0.28); ctx.beginPath(); ctx.arc(x0 + ox, y0 + oy, r + ctx.lineWidth * 0.6, 0, Math.PI * 2); ctx.stroke(); }
  }
}
// A PLATAFORMA (tudo o que fica parado embaixo das bolinhas). zoom = o da
// câmera (só decide quantas camadas empilhar nas laterais); janela = só a
// geometria que cai nesse retângulo (ladrilho), ou null = tudo.
const perto = (j, x1, y1, x2, y2, f = 0) => Math.max(x1, x2) + f >= j.x1 && Math.min(x1, x2) - f <= j.x2 && Math.max(y1, y2) + f >= j.y1 && Math.min(y1, y2) - f <= j.y2;
// O TOPO das paredes e das pedras. DESEMPENHO + PISTA FUNDA (28/11, medido na
// Maratona com 1.000 bolinhas e a pista toda na tela: 58 → 60 FPS, quadros
// acima de 20 ms 37 → 0): era desenhado a cada quadro, POR CIMA das bolinhas
// (com a parede alta, quem estava atrás ficava escondido) — com a parede
// baixa (2 px) a bolinha é mais alta que ela e o certo é aparecer por cima da
// borda; então o topo vai nos ladrilhos da plataforma (feito uma vez). O topo
// dos pinos (altos) continua por cima, a cada quadro. Efeito: o rastro
// vermelho da parede da morte também tinge a metade de dentro da borda.
const PADROES_DAS_LISTRAS = new Map();
function padraoDasListras(ctx, tema, [cor, fundo, P]) {
  if (!PADROES_DAS_LISTRAS.has(tema)) {
    const q = document.createElement("canvas"); q.width = q.height = P;
    const g = q.getContext("2d"); g.fillStyle = fundo; g.fillRect(0, 0, P, P); g.fillStyle = cor;
    // (faixas a 45°, 1/4 de P cada, a cada P/2: o padrão emenda sem costura)
    for (let k = -P; k <= P; k += P / 2) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + P / 4, 0); g.lineTo(k + P / 4 + P, P); g.lineTo(k + P, P); g.closePath(); g.fill(); }
    PADROES_DAS_LISTRAS.set(tema, ctx.createPattern(q, "repeat"));
  }
  return PADROES_DAS_LISTRAS.get(tema);
}
// ---------- PORTAL (02/12, desenho escolhido pelo usuário em várias prévias) ----------
// Um portão EM PÉ atravessando o corredor, em TÚNEL CURTO: duas faces iguais
// (com ONDAS de vórtice dentro — no azul encolhem, sugando; no rosa abrem,
// soltando) ligadas pela faixa do túnel. FORMAS (02/12, pedido do usuário): o
// azul é um MEIO-CÍRCULO (arco apoiado no chão, da largura do corredor) e o
// rosa um CÍRCULO inteiro no ar (o de baixo dele em PORTAL.altura; as bolinhas
// saem do meio dele). Do mais longe da câmera
// para o mais perto: a face de trás (FACE_DE_TRAS de opacidade), o túnel, a
// face da frente. O azul fica no chão (a face de trás vai embaixo das
// bolinhas, a da frente por cima); o rosa fica PORTAL.altura px acima, com a
// sombra no chão, e vai inteiro por cima das bolinhas.
export const COR_DO_PORTAL = { azul: "#3aa0ff", rosa: "#ff5fb0" };
// (02/12, pedido do usuário: as 2 faces um pouco mais juntas — só no desenho; a
// física continua com PORTAL.tunel) e a SOMBRA do rosa desfocada, rosa-escura
const TUNEL_DO_DESENHO = TUNEL_DO_PORTAL * 0.6, SOMBRA_DO_ROSA = "138, 31, 86";
const FACE_DE_TRAS = 0.7, ONDAS_DO_PORTAL = 4, PONTOS_DO_PORTAL = 28;
function desenharPortais(ctx, d, alto, agora, vis, parte, caidos, queda, zoom) {
  const pista = d.pista, t = agora / 1000, [lx, ly] = alto(1), lw = Math.max(3, 1.6 / Math.max(0.05, zoom));
  const lista = [];
  for (const a of pista.portais || []) lista.push([a, 0, COR_DO_PORTAL.azul, false]);
  for (const s of pista.saidasDePortal || []) lista.push([s, s.altura, COR_DO_PORTAL.rosa, true]);
  for (const [o, z0, cor, sai] of lista) {
    const c = o.centro, u = o.dir, RV = o.W / 2, D = TUNEL_DO_DESENHO, n = [-u[1], u[0]];
    // o ponto do contorno no ângulo a (f: o tamanho, para as ondas): o azul vai
    // de 0 a π (o arco; o chão fecha), o rosa de 0 a 2π em volta do meio
    const VOLTA = sai ? Math.PI * 2 : Math.PI, MEIO = sai ? z0 + RV : z0;
    const ponto = (a, f, du) => { const [ox, oy] = alto(MEIO + Math.sin(a) * RV * f), l = Math.cos(a) * RV * f; return [c[0] + u[0] * du + n[0] * l + ox, c[1] + u[1] * du + n[1] * l + oy]; };
    if (c[0] < vis.x1 - RV - 200 || c[0] > vis.x2 + RV + 200 || c[1] < vis.y1 - RV - 200 || c[1] > vis.y2 + RV + 400) continue;
    let alfa = 1;
    if (caidos && caidos.has(o.bloco)) { alfa = 1 - (queda.agora - (queda.hora.get(o.bloco) ?? -99)) / FADE_DO_CANHAO; if (alfa <= 0) continue; }
    const dot = u[0] * lx + u[1] * ly, longe = Math.abs(dot) < 0.05 ? 0 : dot > 0 ? 1 : -1, atras = longe || -1;
    const anel = (du, f) => {
      ctx.beginPath();
      const N = sai ? PONTOS_DO_PORTAL : PONTOS_DO_PORTAL / 2;
      for (let i = 0; i <= N - (sai ? 1 : 0); i++) {
        const [x, y] = ponto((i / N) * VOLTA, f, du);
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
    };
    const arteDoPortal = d.arte && (sai ? d.arte.portal_saida : d.arte.portal_entrada);
    const face = (lado, op) => {
      const du = lado * D;
      if (arteDoPortal) {   // ARTE EXTERNA: a imagem em pé, no plano da face (o canto de cima à esquerda)
        const [ox, oy] = alto(MEIO + RV);
        ctx.save(); ctx.globalAlpha = op * alfa;
        ctx.transform(n[0], n[1], -lx, -ly, c[0] + u[0] * du - n[0] * RV + ox, c[1] + u[1] * du - n[1] * RV + oy);
        ctx.drawImage(arteNoTamanho(ctx, arteDoPortal, RV * 2), 0, 0, RV * 2, sai ? RV * 2 : RV);
        ctx.restore();
        return;
      }
      ctx.fillStyle = cor; ctx.strokeStyle = cor;
      anel(du, 1); ctx.globalAlpha = 0.25 * op * alfa; ctx.fill();
      ctx.save(); ctx.clip(); ctx.lineWidth = lw * 0.7;
      for (let k = 0; k < ONDAS_DO_PORTAL; k++) {
        let f = (t * 0.6 + k / ONDAS_DO_PORTAL) % 1;
        if (!sai) f = 1 - f;
        anel(du, f); ctx.globalAlpha = (sai ? 1 - f : f) * op * alfa; ctx.stroke();
      }
      ctx.restore();
      // (o contorno preto por fora foi testado e tirado a pedido do usuário, 02/12)
      anel(du, 1); ctx.globalAlpha = op * alfa; ctx.strokeStyle = cor; ctx.lineWidth = lw; ctx.stroke();
    };
    const tunel = () => {
      ctx.fillStyle = cor; ctx.globalAlpha = 0.5 * alfa;
      ctx.beginPath();
      const N = sai ? PONTOS_DO_PORTAL : PONTOS_DO_PORTAL / 2;
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * VOLTA, a1 = ((i + 1) / N) * VOLTA;
        const p1 = ponto(a0, 1, -D), p2 = ponto(a1, 1, -D), p3 = ponto(a1, 1, D), p4 = ponto(a0, 1, D);
        ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.lineTo(p3[0], p3[1]); ctx.lineTo(p4[0], p4[1]); ctx.closePath();
      }
      ctx.fill();
    };
    if (parte === "atras") {
      if (sai) {   // a sombra do rosa no chão
        ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(Math.atan2(u[1], u[0]));
        // (desfocada: um degradê do meio para a borda, sem filtro — leve a cada quadro)
        const ry = RV * 1.05, rx = Math.max(D + 22, RV * 0.45);
        ctx.scale(rx / ry, 1);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
        g.addColorStop(0, `rgba(${SOMBRA_DO_ROSA}, 0.55)`); g.addColorStop(0.55, `rgba(${SOMBRA_DO_ROSA}, 0.3)`); g.addColorStop(1, `rgba(${SOMBRA_DO_ROSA}, 0)`);
        ctx.globalAlpha = alfa; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, ry, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else { face(atras, longe ? FACE_DE_TRAS : 1); tunel(); }
    } else if (sai) { face(atras, longe ? FACE_DE_TRAS : 1); tunel(); face(-atras, 1); }
    else face(-atras, 1);
  }
  ctx.globalAlpha = 1;
}
function desenharTopoDasParedes(ctx, d, paredes, obstaculos) {
  const { visual: v, paleta: p, L } = d, alto = (h2) => [-v.lateral * h2, -v.camera * h2];
  const [tx, ty] = alto(v.parede);
  ctx.lineWidth = v.larguraParede || ESPESSURA;
  ctx.strokeStyle = css(p.paredeTopo);
  // BENGALA DOCE (tema Natal, 02/12): o topo com listras diagonais — um padrãozinho
  // feito uma vez por tema e guardado; vai nos ladrilhos (nada por quadro)
  const listras = TEMAS[v.tema] && TEMAS[v.tema].listras;
  if (listras) ctx.strokeStyle = padraoDasListras(ctx, v.tema, listras);
  const arteDoTopo = d.arte && d.arte.parede ? padraoDaArte(ctx, d.arte.parede) : null;
  if (arteDoTopo) ctx.strokeStyle = arteDoTopo;
  caminhoDasParedes(ctx, paredes, tx, ty); ctx.stroke();
  if (obstaculos.length) {
    for (const o of obstaculos) {
      const xs = o.map((q) => q[0] + tx), ys = o.map((q) => q[1] + ty);
      const x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Math.min(...ys), y2 = Math.max(...ys);
      const g = ctx.createLinearGradient(x1 + (x2 - x1) * (0.5 - L[0] * 0.5), y1 + (y2 - y1) * (0.5 - L[1] * 0.5),
                                         x1 + (x2 - x1) * (0.5 + L[0] * 0.5), y1 + (y2 - y1) * (0.5 + L[1] * 0.5));
      g.addColorStop(0, css(misturar(p.paredeTopo, BRANCO, 0.08))); g.addColorStop(1, css(misturar(p.paredeTopo, PRETO, 0.28)));
      ctx.beginPath(); o.forEach((q, i) => (i ? ctx.lineTo(q[0] + tx, q[1] + ty) : ctx.moveTo(q[0] + tx, q[1] + ty))); ctx.closePath();
      ctx.fillStyle = arteDoTopo || g; ctx.fill();
    }
  }
  // um fio na cor de borda do tema no meio do topo (o "acabamento" da parede;
  // com a arte do topo trocada, a imagem é o topo inteiro: sem o fio)
  if (arteDoTopo) { if (p.brilho) { ctx.lineWidth = ESPESSURA + 10; ctx.strokeStyle = p.brilho; caminhoDasParedes(ctx, paredes, tx, ty); ctx.stroke(); } return; }
  ctx.lineWidth = Math.max(1.2, ESPESSURA * 0.22);
  ctx.strokeStyle = css(p.paredeBorda, 0.55);
  caminhoDasParedes(ctx, paredes, tx - 0.6, ty - 0.6); ctx.stroke();
  if (p.brilho) { ctx.lineWidth = ESPESSURA + 10; ctx.strokeStyle = p.brilho; caminhoDasParedes(ctx, paredes, tx, ty); ctx.stroke(); }
}
// ---------- FUNIL 3D (só desenho; a física é plana) ----------
// (28/11, o usuário: "o buraco não está no meio") A bacia é CONCÊNTRICA: o
// buraco fica no centro de verdade (onde a física o põe) e a profundidade vem
// só da LUZ — anéis escurecendo até o buraco e a encosta virada para a luz
// (de cima à esquerda) mais clara que a de costas. A bolinha lá dentro fica
// um pouco menor perto do buraco (sem sair do lugar).
const FUNDO_DO_FUNIL = 46;
function profundidadeNoFunil(f, r) {
  const t = Math.max(0, Math.min(1, (r - f.buraco) / (f.raio - f.buraco)));
  return FUNDO_DO_FUNIL * Math.pow(1 - t, 2.2);
}
// A bacia, o buraco e a boca da saída (no chão: vai nos ladrilhos)
function desenharFunis(ctx, d, janela, alto) {
  const p = d.paleta, L = d.L;
  for (const f of d.pista.funis || []) {
    if ((d.semBlocos && d.semBlocos.has(f.bloco)) || (d.soBloco !== undefined && f.bloco !== d.soBloco)) continue;
    const [X, Y] = f.centro, R = f.raio;
    if (!janela || perto(janela, X - R, Y - R, X + R, Y + R, 120)) {
      ctx.save();
      ctx.beginPath(); ctx.arc(X, Y, R - ESPESSURA / 2, 0, Math.PI * 2); ctx.clip();
      // ARTE EXTERNA no piso: a imagem primeiro e a profundidade por cima (um degradê
      // escuro com a mesma curva dos anéis; a imagem é opaca e cobriria os anéis)
      if (d.arte.piso) {
        ctx.fillStyle = padraoDoPiso(ctx, d); ctx.beginPath(); ctx.arc(X, Y, R, 0, Math.PI * 2); ctx.fill();
        const fundo = ctx.createRadialGradient(X, Y, f.buraco, X, Y, R);
        for (let i = 0; i <= 10; i++) { const r = f.buraco + ((R - f.buraco) * i) / 10; fundo.addColorStop(i / 10, css(PRETO, 0.04 + 0.42 * (profundidadeNoFunil(f, r) / FUNDO_DO_FUNIL))); }
        ctx.fillStyle = fundo; ctx.fill();
      }
      // os anéis, mais escuros quanto mais fundos (de fora para dentro)
      const N = d.arte.piso ? -1 : 22;
      for (let i = 0; i <= N; i++) {
        const r = R - ((R - f.buraco) * i) / N, t = profundidadeNoFunil(f, r) / FUNDO_DO_FUNIL;
        ctx.fillStyle = css(misturar(p.chao, PRETO, 0.04 + 0.42 * t));
        ctx.beginPath(); ctx.arc(X, Y, r, 0, Math.PI * 2); ctx.fill();
        if (i % 3 === 0 && i) { ctx.strokeStyle = css(PRETO, 0.06); ctx.lineWidth = 1.5; ctx.stroke(); }
      }
      // a LUZ na encosta: o lado de cima à esquerda (de costas para a luz)
      // escurece e o de baixo à direita (virado para ela) clareia
      const luz = ctx.createLinearGradient(X - L[0] * R, Y - L[1] * R, X + L[0] * R, Y + L[1] * R);
      luz.addColorStop(0, css(PRETO, 0.22)); luz.addColorStop(0.42, css(PRETO, 0)); luz.addColorStop(0.58, css(BRANCO, 0)); luz.addColorStop(1, css(BRANCO, 0.09));
      ctx.fillStyle = luz; ctx.beginPath(); ctx.arc(X, Y, R, 0, Math.PI * 2); ctx.fill();
      // o material do chão e a "rampa" junto da parede, por cima dos anéis
      ctx.beginPath(); ctx.arc(X, Y, R, 0, Math.PI * 2);
      if (!d.arte.piso) { ctx.fillStyle = padraoDoPiso(ctx, d); ctx.fill(); }
      ctx.globalCompositeOperation = "multiply";
      for (const t of TRACOS_DA_RAMPA) { ctx.lineWidth = t.largura; ctx.strokeStyle = `rgb(${t.cor.map(Math.round).join(", ")})`; ctx.stroke(); }
      ctx.globalCompositeOperation = "source-over";
      // o buraco: a borda gasta, a parede de dentro (a de baixo aparece, a
      // câmera olha de cima um pouco inclinada) e o fundo preto
      ctx.fillStyle = css(misturar(p.chao, PRETO, 0.62)); ctx.beginPath(); ctx.arc(X, Y, f.buraco + 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = css(misturar(p.chao, PRETO, 0.78)); ctx.beginPath(); ctx.arc(X, Y, f.buraco, 0, Math.PI * 2); ctx.fill();
      const [hx, hy] = alto(-14);
      ctx.save(); ctx.beginPath(); ctx.arc(X, Y, f.buraco, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = "#040406"; ctx.beginPath(); ctx.arc(X + hx, Y + hy, f.buraco, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.restore();
    }
    desenharBocaDoCano(ctx, d, f, janela, alto);
  }
}
// A BOCA do cano na saída (28/11, o usuário: "muito retangular, poderia ser
// mais 3D"): a ponta redonda de um cano saindo do chão — a lateral empilhada
// (como os pinos), o anel de cima, a parede de dentro e o fundo escuro. As
// bolinhas sobem de dentro dela (ver fisica.js: o ponto da saída fica dentro).
const ALTURA_DA_BOCA = 9;
// A BOCA RETANGULAR (01/12, pedido do usuário): um retângulo de cantos
// arredondados da largura da caixa, encostado na parede de trás, com o mesmo
// relevo da boca redonda de antes. caminhoDaBoca traça a forma crescida de
// "cresce" px (0 = o buraco; 7 = a borda do cano), deslocada de (ox, oy).
const CANTO_DA_BOCA = 14;
function caminhoDaBoca(ctx, f, cresce, ox = 0, oy = 0) {
  const a = f.bocaFundo / 2 + cresce, b = f.bocaLargura / 2 + cresce, rc = Math.max(1, Math.min(a, b, CANTO_DA_BOCA + cresce));
  const ux = f.dir[0], uy = f.dir[1], nx = -uy, ny = ux, X = f.boca[0] + ox, Y = f.boca[1] + oy;
  const ponto = (s, l) => [X + ux * s + nx * l, Y + uy * s + ny * l];
  ctx.beginPath();
  // os 4 cantos (s para a frente, l para o lado), cada um um quarto de círculo
  const cantos = [[a - rc, b - rc, 0], [-(a - rc), b - rc, Math.PI / 2], [-(a - rc), -(b - rc), Math.PI], [a - rc, -(b - rc), Math.PI * 1.5]];
  let primeiro = true;
  for (const [cs, cl, a0] of cantos) for (let k = 0; k <= 6; k++) {
    const t = a0 + (Math.PI / 2) * (k / 6), [x, y] = ponto(cs + Math.cos(t) * rc, cl + Math.sin(t) * rc);
    if (primeiro) { ctx.moveTo(x, y); primeiro = false; } else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
const tamanhoDaBoca = (f) => Math.hypot(f.bocaFundo / 2, f.bocaLargura / 2);
function desenharBocaDoCano(ctx, d, f, janela, alto) {
  const p = d.paleta, x = f.boca[0], y = f.boca[1], r = tamanhoDaBoca(f);
  if (janela && !perto(janela, x - r - 40, y - r - 40, x + r + 40, y + r + 40)) return;
  // a sombra no chão (para o lado da luz)
  ctx.fillStyle = css(PRETO, 0.28 * d.visual.sombra + 0.1);
  caminhoDaBoca(ctx, f, 8, d.L[0] * 7, d.L[1] * 7); ctx.fill();
  // a lateral do cano (empilhada: mais escura embaixo)
  for (let h = 0; h < ALTURA_DA_BOCA; h += 1) {
    const [ox, oy] = alto(h);
    ctx.fillStyle = d.arte && d.arte.cano ? arteNaAltura(ctx, d.arte.cano, h / ALTURA_DA_BOCA, 0.4) : css(misturar(p.posteLado, p.posteTopo, (h / ALTURA_DA_BOCA) * 0.3));
    caminhoDaBoca(ctx, f, 7, ox, oy); ctx.fill();
  }
  const [tx, ty] = alto(ALTURA_DA_BOCA);
  // a borda de cima (com a luz de cima à esquerda)
  const anel = ctx.createLinearGradient(x + tx - (r + 7), y + ty - (r + 7), x + tx + (r + 7), y + ty + (r + 7));
  anel.addColorStop(0, css(misturar(p.posteTopo, BRANCO, 0.3))); anel.addColorStop(1, css(misturar(p.posteTopo, PRETO, 0.25)));
  ctx.fillStyle = d.arte && d.arte.cano ? padraoDaArte(ctx, d.arte.cano) : anel; caminhoDaBoca(ctx, f, 7, tx, ty); ctx.fill();
  // a parede de dentro (escura em cima, onde a câmera vê o lado de dentro) e o fundo
  ctx.save();
  caminhoDaBoca(ctx, f, -1, tx, ty); ctx.clip();
  ctx.fillStyle = css(misturar(p.posteLado, PRETO, 0.55)); ctx.fillRect(x + tx - r, y + ty - r, r * 2, r * 2);
  const [fx, fy] = alto(-18);
  const fundo = ctx.createRadialGradient(x + fx, y + fy, 2, x + fx, y + fy, r);
  fundo.addColorStop(0, "#020203"); fundo.addColorStop(1, "#0b0c10");
  ctx.fillStyle = fundo; caminhoDaBoca(ctx, f, 0, fx, fy); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = css(p.paredeBorda, 0.5); ctx.lineWidth = 1.6;
  caminhoDaBoca(ctx, f, 3.5, tx, ty); ctx.stroke();
}
// O CANO por baixo (antes da lateral da plataforma: só aparece no vão entre a
// bacia e a saída, como um cano de verdade passando embaixo)
function desenharCanosDosFunis(ctx, d, janela, alto) {
  const p = d.paleta, [ox, oy] = alto(-d.visual.plataforma - 10);
  for (const f of d.pista.funis || []) {
    if ((d.semBlocos && d.semBlocos.has(f.bloco)) || (d.soBloco !== undefined && f.bloco !== d.soBloco)) continue;
    const [x1, y1] = f.centro, [x2, y2] = f.boca;
    if (janela && !perto(janela, x1, y1, x2, y2, 200)) continue;
    ctx.lineCap = "round";
    const cano = d.arte && d.arte.cano;   // ARTE EXTERNA: a textura do cano (3 tons: borda, corpo e brilho)
    for (const [largura, cor] of cano ? [[56, padraoDaArte(ctx, arteEscura(cano, 0.45))], [44, padraoDaArte(ctx, cano)], [14, "rgba(255, 255, 255, 0.18)"]]
                                      : [[56, css(misturar(p.paredeLado, PRETO, 0.35))], [44, css(p.paredeLado)], [14, css(misturar(p.paredeTopo, BRANCO, 0.1), 0.5)]]) {
      ctx.lineWidth = largura; ctx.strokeStyle = cor;
      ctx.beginPath(); ctx.moveTo(x1 + ox, y1 + oy - (largura === 14 ? 10 : 0)); ctx.lineTo(x2 + ox, y2 + oy - (largura === 14 ? 10 : 0)); ctx.stroke();
    }
  }
}
function desenharPlataforma(d, ctx, zoom, pula, janela) {
  const { pista, visual: v, paleta: p } = d;
  const vx = -v.lateral, vy = -v.camera, alto = (h2) => [vx * h2, vy * h2];
  const [cx, cy] = alto(-v.plataforma);
  // (a altura desloca as coisas: a folga cobre a lateral e as paredes)
  const f = v.plataforma * (1 + v.lateral + v.camera) + v.parede * (1 + v.lateral + v.camera) + BEIRADA * 2 + ESPESSURA + 40;
  if (pista.funis && pista.funis.length && !pula.has("lateral")) desenharCanosDosFunis(ctx, d, janela, alto);
  // (QUEDA DE BLOCOS: o que caiu não entra — sem chão, lateral, paredes, sombra)
  const fora = d.semBlocos && d.semBlocos.size ? d.semBlocos : null, so = d.soBloco;
  const fica = so !== undefined ? (lista, i) => !!lista && lista[i] === so : (lista, i) => !fora || !lista || !fora.has(lista[i]);
  const filtra = janela || fora || so !== undefined;
  const pisos = pista.contornos ? (so !== undefined ? chaoDoBloco(d, so) : chaoDaArena(d, fora)) : filtra ? d.pisos.filter((_, i) => fica(pista.blocoDoPiso, i) && (!janela || perto(janela, d.caixasDosPisos[i].x1, d.caixasDosPisos[i].y1, d.caixasDosPisos[i].x2, d.caixasDosPisos[i].y2, f))) : d.pisos;
  const indicesDasParedes = [];
  pista.paredes.forEach((q, i) => { if (fica(pista.blocoDaParede, i) && (!janela || perto(janela, q[0], q[1], q[2], q[3], f))) indicesDasParedes.push(i); });
  const paredes = filtra ? indicesDasParedes.map((i) => pista.paredes[i]) : pista.paredes;
  // (BATALHA TOTAL: a parede da borda, só desenho — ver `bordaDesenhada` em arena.js)
  // (nos ladrilhos, só na FOTO do anel de fora caindo; no resto ela é desenhada a cada
  // quadro, por cima dos ladrilhos: ver `bordaPorQuadro`)
  const borda = pista.borda && so !== undefined && so === pista.borda.id ? pista.borda.paredes : null;
  const obstaculos = filtra ? (pista.obstaculos || []).filter((_, i) => fica(pista.blocoDoObstaculo, i) && (!janela || perto(janela, d.caixasDosObstaculos[i].x1, d.caixasDosObstaculos[i].y1, d.caixasDosObstaculos[i].x2, d.caixasDosObstaculos[i].y2, f))) : pista.obstaculos;
  const postes = filtra ? (pista.postes || []).filter(([x, y, r], i) => fica(pista.blocoDoPoste, i) && (!janela || perto(janela, x - r, y - r, x + r, y + r, f))) : pista.postes || [];
  // A lateral da plataforma (a espessura, em degradê: mais escura embaixo),
  // um fio de luz na borda e o piso por cima
  if (!pula.has("lateral")) for (let i = 4; i >= 1; i--) {
    ctx.save(); ctx.translate((cx * i) / 4, (cy * i) / 4);
    encherPiso(ctx, pisos, d.arte.lateral ? padraoDaArte(ctx, arteEscura(d.arte.lateral, 0.12 + i * 0.08)) : css(misturar(p.lateral, p.chao, (4 - i) * 0.07)));
    ctx.restore();
  }
  if (!pula.has("piso")) {
    caminhoDosPisos(ctx, pisos);
    ctx.strokeStyle = css(misturar(p.chao, BRANCO, 0.22)); ctx.lineWidth = BEIRADA * 2 + 2.5; ctx.lineJoin = "round"; ctx.stroke();
    encherPiso(ctx, pisos, css(p.chao));
  }
  // O material do piso (por cima, no mesmo contorno)
  if (!pula.has("textura")) {
  ctx.save();
  caminhoDosPisos(ctx, pisos);
  ctx.fillStyle = padraoDoPiso(ctx, d); ctx.fill();
  ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = BEIRADA * 2; ctx.stroke();
  ctx.restore();
  }
  // As sombras no piso
  const sb = d.sombrasDoPiso;
  if (!pula.has("sombras")) {
    if (fora || so !== undefined) { ctx.save(); caminhoDosPisos(ctx, pisos); ctx.clip(); }
    ctx.drawImage(sb.canvas, sb.x0, sb.y0, sb.w, sb.h);
    if (fora || so !== undefined) ctx.restore();
  }
  if (pista.riscos) desenharRiscos(ctx, pista, p, zoom, pisos, janela);
  // A rampa junto das paredes (o chão escurecendo até a parede)
  if (!pula.has("rampa")) desenharRampa(ctx, pista, indicesDasParedes, pisos);
  // FUNIL 3D: a bacia afundando, o buraco e a boca da saída
  if (pista.funis && pista.funis.length && !pula.has("piso")) desenharFunis(ctx, d, janela, alto);
  // A chegada (no piso)
  // (com folga de 80: as 4 faixas passam ~64 da linha; sem ela, de zoom perto a faixa
  // sumia quando só a linha saía da tela — o usuário, 03/12)
  if (pista.chegada && so === undefined && (!janela || perto(janela, ...pista.chegada, 80))) desenharFaixasDaChegada(ctx, pista.chegada, pista.chegadaAtras, d.arte.chegada);
  // As laterais das paredes, das pedras e dos pinos (empilhadas: dá o volume)
  const passo = Math.max(1, 1.2 / Math.max(0.2, zoom) / Math.max(0.15, Math.hypot(vx, vy)));
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = v.larguraParede || ESPESSURA;
  for (let a = 0; a < (pula.has("paredesLado") ? 0 : v.parede); a += passo) {
    const t = a / Math.max(1, v.parede), [ox, oy] = alto(a);
    ctx.strokeStyle = d.arte.parede_lado ? padraoDaArte(ctx, arteEscura(d.arte.parede_lado, t < 0.5 ? 0.4 : 0.25)) : css(misturar(p.paredeLado, p.paredeTopo, t * 0.35));
    caminhoDasParedes(ctx, paredes, ox, oy); ctx.stroke();
    if (obstaculos && obstaculos.length) {
      ctx.fillStyle = ctx.strokeStyle;
      for (const o of obstaculos) { ctx.beginPath(); o.forEach((q, i) => (i ? ctx.lineTo(q[0] + ox, q[1] + oy) : ctx.moveTo(q[0] + ox, q[1] + oy))); ctx.closePath(); ctx.fill(); }
    }
  }
  for (let a = 0; a < (pula.has("postesLado") ? 0 : v.poste); a += passo) {
    const t = a / Math.max(1, v.poste), [ox, oy] = alto(a);
    ctx.fillStyle = d.arte.pino_lado ? arteNaAltura(ctx, d.arte.pino_lado, t, 0.35) : css(misturar(p.posteLado, p.posteTopo, t * 0.3));
    ctx.beginPath();
    for (const [x, yy, r] of postes) { ctx.moveTo(x + ox + r, yy + oy); ctx.arc(x + ox, yy + oy, r, 0, Math.PI * 2); }
    ctx.fill();
  }
  if (borda && borda.length && !pula.has("topo")) desenharBordaDaArena(ctx, d, borda, zoom, alto);
  if (!pula.has("topo")) desenharTopoDasParedes(ctx, d, paredes, obstaculos || []);
}
// A PAREDE DA BORDA DA ARENA (15/12, pedidos do usuário: a parede da corrida em volta do
// mapa e, de longe, "mais desenhada": não fica mais fina que `BORDA_NA_TELA` px na tela).
// De perto = a parede da corrida (a mesma largura, altura e cores). DESENHADA A CADA QUADRO
// (15/12, relato do usuário: "fica flicando com o zoom indo e voltando" — nos ladrilhos a
// grossura mínima mudava de um nível de zoom para o outro e ela PULAVA na troca; medido
// na cópia: saltos de até 23 com a câmera parada). Só os pedaços na tela: ~5 traços
function bordaPorQuadro(d, ctx, vis, zoom, alto) {
  const b = d.pista.borda;
  if (!b || (d.semBlocos && d.semBlocos.has(b.id))) return;
  const m = (BORDA_NA_TELA.largura + BORDA_NA_TELA.altura * 2) / Math.max(0.0001, zoom) + 60;
  const na = b.paredes.filter((q) => perto(vis, Math.min(q[0], q[2]), Math.min(q[1], q[3]), Math.max(q[0], q[2]), Math.max(q[1], q[3]), m));
  if (na.length) desenharBordaDaArena(ctx, d, na, zoom, alto);
}
const BORDA_NA_TELA = { largura: 6, altura: 4 };
// OS RISCOS DOS ANÉIS DE LONGE (16/12, decisão do usuário: "pode ser a cada quadro"): nos
// ladrilhos eles têm a grossura FIXA (como tudo nas corridas: não pisca na troca de zoom);
// quando de longe ficariam mais finos que `RISCO_NA_TELA` px, são desenhados de novo a cada
// quadro, por cima, com essa grossura (só os do chão que ainda existe, só os na tela: até 9
// círculos). De perto não desenha nada aqui (não passa por cima dos turbos e das caixas)
const RISCO_NA_TELA = 1.6;
function riscosPorQuadro(d, ctx, vis, zoom) {
  const pista = d.pista;
  if (!pista.riscos || !pista.contornos) return;
  const w = RISCO_NA_TELA / Math.max(0.0001, zoom), pisos = chaoDaArena(d, d.semBlocos && d.semBlocos.size ? d.semBlocos : null);
  if (!pisos.length) return;
  const fora = Math.hypot(...pisos[0][0]);
  const dx = Math.max(vis.x1, -vis.x2, 0), dy = Math.max(vis.y1, -vis.y2, 0), perto = Math.hypot(dx, dy) - w;
  const longe = Math.hypot(Math.max(Math.abs(vis.x1), Math.abs(vis.x2)), Math.max(Math.abs(vis.y1), Math.abs(vis.y2))) + w;
  let feito = false;
  for (const r of pista.riscos) {
    if (w <= r.largura || r.raio > fora - 1 || r.raio < perto || r.raio > longe) continue;
    if (!feito) { ctx.save(); ctx.lineWidth = w; feito = true; }
    ctx.strokeStyle = css(misturar(d.paleta.chao, PRETO, r.forca));
    ctx.beginPath(); ctx.arc(0, 0, r.raio, 0, Math.PI * 2); ctx.stroke();
  }
  if (feito) ctx.restore();
}
function desenharBordaDaArena(ctx, d, paredes, zoom, alto) {
  const { visual: v, paleta: p } = d, z = Math.max(0.0001, zoom);
  const w = Math.max(v.larguraParede || ESPESSURA, BORDA_NA_TELA.largura / z), h = Math.max(v.parede, BORDA_NA_TELA.altura / z);
  ctx.save();
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = w;
  for (let k = 0; k < 4; k++) {
    const [ox, oy] = alto(h * k / 4);
    ctx.strokeStyle = css(misturar(p.paredeLado, p.paredeTopo, k / 4 * 0.35));
    caminhoDasParedes(ctx, paredes, ox, oy); ctx.stroke();
  }
  const [tx, ty] = alto(h);
  ctx.strokeStyle = css(p.paredeTopo); caminhoDasParedes(ctx, paredes, tx, ty); ctx.stroke();
  ctx.restore();
}

// AS FAIXAS E OS RISCOS DO CHÃO (14/12, pedidos do usuário; só na BATALHA TOTAL:
// pista.riscos = [{ raio, largura, forca }] e pista.faixas = [{ de, ate, tom }]): o mapa
// é um alvo — cada anel de um tom (mais claro, mais escuro), o centro bem mais escuro e um
// risco da cor do chão, só que escuro, entre eles. Vão nos ladrilhos (de longe, a grossura
// mínima é desenhada a cada quadro: ver `riscosPorQuadro`)
function desenharRiscos(ctx, pista, p, zoom, pisos, janela) {
  if (!pisos.length) return;
  // (o chão de agora: do contorno de fora — com a beirada — até o furo, se for um anel só)
  const fora = Math.hypot(...pisos[0][0]), dentro = pisos[1] ? Math.hypot(...pisos[1][0]) : 0;
  let perto = 0, longe = Infinity;
  if (janela) {
    const dx = Math.max(janela.x1, -janela.x2, 0), dy = Math.max(janela.y1, -janela.y2, 0);
    perto = Math.hypot(dx, dy) - 100;
    longe = Math.hypot(Math.max(Math.abs(janela.x1), Math.abs(janela.x2)), Math.max(Math.abs(janela.y1), Math.abs(janela.y2))) + 100;
  }
  ctx.save();
  for (const f of pista.faixas || []) {
    if (f.ate > fora + 1 || f.de < dentro - 1) continue;
    const ate = f.ate > fora - 1 ? f.ate + BEIRADA : f.ate, de = dentro && f.de < dentro + 1 ? f.de - BEIRADA : f.de;
    if (ate < perto || de > longe) continue;
    ctx.beginPath(); ctx.arc(0, 0, ate, 0, Math.PI * 2); if (de > 0) { ctx.moveTo(de, 0); ctx.arc(0, 0, de, 0, Math.PI * 2, true); }
    ctx.fillStyle = f.tom > 0 ? css(BRANCO, f.tom) : css(PRETO, -f.tom); ctx.fill();
  }
  // A RAMPA DA BORDA (15/12, pedido do usuário: a rampa da corrida em volta do mapa todo):
  // a mesma sombra (RAMPA_VISUAL, "multiply"), só enquanto o anel de fora existe
  const rampa = pista.rampa;
  if (rampa && fora >= rampa.raio - 1 && rampa.raio + BEIRADA >= perto && rampa.raio - rampa.faixa <= longe) {
    const { forca, curva, cor } = RAMPA_VISUAL, de = rampa.raio - rampa.faixa, ate = rampa.raio + BEIRADA;
    const q = ctx.createRadialGradient(0, 0, de, 0, 0, ate);
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, raio = de + t * (ate - de), e = Math.min(0.8, forca * Math.pow(Math.min(1, (raio - de) / rampa.faixa), curva));
      q.addColorStop(t, `rgb(${cor.map((c) => Math.round(255 * (1 - e * c))).join(",")})`);
    }
    ctx.globalCompositeOperation = "multiply"; ctx.fillStyle = q;
    ctx.beginPath(); ctx.arc(0, 0, ate, 0, Math.PI * 2); ctx.moveTo(de, 0); ctx.arc(0, 0, de, 0, Math.PI * 2, true); ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }
  for (const r of pista.riscos) {
    if (r.raio > fora - 1 || r.raio < dentro - 1 || r.raio < perto || r.raio > longe) continue;
    ctx.lineWidth = r.largura; ctx.strokeStyle = css(misturar(p.chao, PRETO, r.forca));
    ctx.beginPath(); ctx.arc(0, 0, r.raio, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

// ---------- LADRILHOS da plataforma (desempenho) ----------
// A plataforma é desenhada em pedaços de LADRILHO × LADRILHO px, numa escala
// 2^k logo acima da da tela (fica nítido: no máximo reduz pela metade), e
// guardada. No quadro, só se copiam os ladrilhos que aparecem. Ladrilho que
// falta: no máximo NOVOS_POR_QUADRO feitos por quadro (nenhum com o zoom
// mexendo); enquanto isso, vale o melhor que já estiver guardado (ver
// desenharLadrilhos). Depois de desenhar, se sobrar vez, adianta os vizinhos
// (câmera seguindo uma bolinha).
const LADRILHO = 512, BORDA = 4, MAXIMO_DE_LADRILHOS = 96, NOVOS_POR_QUADRO = 2, ESPERA_DO_ZOOM = 120, TEMPO_DOS_LADRILHOS = 8;
// zoom mudando menos que isto (log2: 0,02 ≈ 1,4%) a cada ESPERA_DO_ZOOM ms = "parado" (ex.: a pista toda do modo visual)
const ZOOM_DEVAGAR = 0.02;
// O LIMITE ACOMPANHA A TELA (26/12, medido): em 2560×1440 a tela + os vizinhos passam
// de 96 em alguns zooms; cada ladrilho novo jogava fora um que ainda ia ser usado, e
// eles eram refeitos SEM PARAR com a câmera parada. Em 1080p continua 96 (a conta dá
// pouco mais, e só pesa se a pista encher a tela). Só cresce: dar zoom não joga fora.
const SOBRA_DE_LADRILHOS = 16, TETO_DE_LADRILHOS = 320;   // (~1 MB cada)
function ajustarLimiteDeLadrilhos(d, z, w, h) {
  const tam = LADRILHO * z / 2 ** Math.max(-7, Math.min(4, Math.ceil(Math.log2(z) - 1e-6)));   // (px de um ladrilho na tela)
  const cabem = (Math.ceil(w / tam) + 3) * (Math.ceil(h / tam) + 3) + SOBRA_DE_LADRILHOS;   // (+1 cortado e +1 vizinho de cada lado)
  d.maximoDeLadrilhos = Math.min(TETO_DE_LADRILHOS, Math.max(d.maximoDeLadrilhos || MAXIMO_DE_LADRILHOS, cabem));
}
const TELAS_LIVRES = 8;   // (telas de ladrilho guardadas para reaproveitar; ver ladrilho)
function ladrilho(d, k, i, j, dpr, fazer) {
  const chave = `${k}|${i}|${j}`, m = d.ladrilhos, fixos = d.ladrilhosFixos;
  // (os GUARDADOS da pista toda — ver guardarPistaToda — nunca saem pelo limite)
  const fixo = fixos && fixos.get(chave);
  if (fixo && !(fazer && fixo.velho)) return fixo;
  // DESEMPENHO (03/12): a tela de um ladrilho que sai (limite) ou é refeito
  // (velho) é REAPROVEITADA, limpa, no próximo — antes cada ladrilho novo
  // criava uma tela de ~1 MB e o navegador parava para limpar as velhas.
  // O desenho é o mesmo.
  // (a que sai vai para `telasSaindo` e só é usada de novo no PRÓXIMO quadro:
  // neste, ela ainda pode estar numa lista esperando ser copiada na tela)
  const livres = d.telasLivres || (d.telasLivres = []), saindo = d.telasSaindo || (d.telasSaindo = []);
  if (fixo) { fixos.delete(chave); saindo.push(fixo.canvas); }   // (velho, um bloco caiu: refeito como os outros)
  let t = m.get(chave);
  if (t && !(fazer && t.velho)) { m.delete(chave); m.set(chave, t); return t; }   // (o mais usado vai para o fim)
  if (t) { m.delete(chave); saindo.push(t.canvas); }   // (velho e com vez: refeito agora)
  if (!fazer) return null;
  t = pintarLadrilho(d, k, i, j, dpr);
  m.set(chave, t);
  while (m.size > (d.maximoDeLadrilhos || MAXIMO_DE_LADRILHOS)) { const k0 = m.keys().next().value, velho = m.get(k0); m.delete(k0); saindo.push(velho.canvas); }
  return t;
}
function pintarLadrilho(d, k, i, j, dpr) {
  const livres = d.telasLivres || (d.telasLivres = []);
  const S = 2 ** k, W = LADRILHO / S;
  let c = livres.pop(), g;
  if (c && c.width === LADRILHO + 2 * BORDA) { g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); }
  else { c = document.createElement("canvas"); c.width = c.height = LADRILHO + 2 * BORDA; g = c.getContext("2d"); }
  g.setTransform(S, 0, 0, S, BORDA - i * LADRILHO, BORDA - j * LADRILHO);
  const b = BORDA / S;
  desenharPlataforma(d, g, S / dpr, NADA, { x1: i * W - b, y1: j * W - b, x2: (i + 1) * W + b, y2: (j + 1) * W + b });
  return { canvas: c, S, W, i, j };
}
// O CHÃO SEM O ANEL, ADIANTADO (14/12, só na arena): nos segundos em que o anel treme,
// um pedaço do chão de cada vez já é pintado SEM ele; quando cai, é só trocar (pintar
// tudo no instante da queda engasgava). Nunca com o zoom mexendo
const ADIANTA_A_CADA = 8, ADIANTA_ATE = 40;   // quadros; pedaços
function tocaNoAnel(d, id, i, j, W, e, M) {
  const formas = d.pista.contornos.get(id), x1 = i * W - e, y1 = j * W - e, W2 = W + 2 * e, dentro = formas[1] ? Math.hypot(...formas[1][0]) - M : 0;
  return !(dentro > 0 && Math.hypot(Math.max(Math.abs(x1), Math.abs(x1 + W2)), Math.max(Math.abs(y1), Math.abs(y1 + W2))) < dentro);
}
function adiantarOAnel(d, z, dpr, vis) {
  const alvo = d.queda.tremendo[0], k = d.nivelDosLadrilhos;
  if (!alvo || !d.pista.contornos.has(alvo.id)) return;
  if (!d.adiantados || d.adiantados.id !== alvo.id) d.adiantados = { id: alvo.id, m: new Map(), n: 0 };
  const A = d.adiantados;
  if (++A.n % ADIANTA_A_CADA || A.m.size >= ADIANTA_ATE || performance.now() - (d.zoomMexeuEm || 0) < ESPERA_DO_ZOOM) return;
  const W = LADRILHO / 2 ** k, cp = d.caixaDaPlataforma, M = folgaDoBloco(d.visual);
  for (let i = Math.max(Math.floor(cp.x1 / W), Math.floor(vis.x1 / W)); i <= Math.min(Math.floor(cp.x2 / W), Math.floor(vis.x2 / W)); i++)
    for (let j = Math.max(Math.floor(cp.y1 / W), Math.floor(vis.y1 / W)); j <= Math.min(Math.floor(cp.y2 / W), Math.floor(vis.y2 / W)); j++) {
      const chave = `${k}|${i}|${j}`;
      if (A.m.has(chave) || !tocaNoAnel(d, alvo.id, i, j, W, BORDA / 2 ** k, M)) continue;
      const antes = d.semBlocos;
      d.semBlocos = new Set(antes || []); d.semBlocos.add(alvo.id);
      try { A.m.set(chave, pintarLadrilho(d, k, i, j, dpr)); } finally { d.semBlocos = antes; }
      return;
    }
}
const folgaDoBloco = (v) => v.plataforma * 2 + v.parede * 2 + BEIRADA * 2 + ESPESSURA + 80;
// ---------- QUEDA DE BLOCOS (02/12, pedido do usuário; corrida.js põe d.queda a cada quadro) ----------
// d.queda = { tremendo: [{ id, forca 0→1 }], caidos: Set | null, agora: s }.
// TREMENDO: o próprio desenho pronto do bloco (os ladrilhos) de novo, recortado
// pelo chão dele e sacudido, cada vez mais forte e mais vermelho. CAÍDO: no lugar
// do bloco aparece o cenário lá embaixo (com quem está caindo por ali), um
// vermelho fraco por cima e o contorno — "quase transparente". Nada é refeito
// nos ladrilhos: só o que treme ou caiu NA TELA é desenhado a cada quadro.
function formasDoBloco(d, id) {
  if (!d.formasDosBlocos) d.formasDosBlocos = new Map();
  let f = d.formasDosBlocos.get(id);
  if (f) return f;
  const P = d.pista, chao = new Path2D(), paredes = new Path2D(), pols = [];
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity, algum = false;
  const pronto = P.contornos && P.contornos.get(id);
  (pronto || P.pisos || []).forEach((q0, i) => {
    if (!pronto && P.blocoDoPiso[i] !== id) return;
    // (o piso no MESMO sentido de todos — d.pisos, de preparar: 08/12, o vermelho do
    // bloco caído tinha BURACOS onde dois pedaços de chão de sentidos contrários se
    // sobrepunham — o "nonzero" anulava os dois, como no ENCONTRO DE PISTAS de 02/12)
    const q = (!pronto && d.pisos && d.pisos[i]) || q0;
    algum = true; pols.push(q);
    chao.moveTo(q[0][0], q[0][1]); for (let k = 1; k < q.length; k++) chao.lineTo(q[k][0], q[k][1]); chao.closePath();
    for (const [x, y] of q) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
  });
  (P.paredes || []).forEach(([a, b, c, e], i) => { if (P.blocoDaParede[i] === id) { paredes.moveTo(a, b); paredes.lineTo(c, e); } });
  // (com a lateral da plataforma: o chão "varrido" até o cenário lá embaixo)
  const v = d.visual, dx = v.lateral * v.plataforma, dy = v.camera * v.plataforma, comLado = new Path2D();
  for (const t of [0, 0.34, 0.67, 1]) comLado.addPath(chao, new DOMMatrix().translate(dx * t, dy * t));
  f = algum ? { chao, comLado, paredes, pols, caixa: { x1: x1 - 40, y1: y1 - 40, x2: x2 + dx + 40, y2: y2 + dy + 40 } } : null;
  d.formasDosBlocos.set(id, f);
  return f;
}
function pintarCenario(d, ctx, alto, vis) {
  const [cx, cy] = alto(-d.visual.plataforma);
  ctx.save();
  ctx.fillStyle = css(d.corDoCenario || d.paleta.terreno);
  ctx.fillRect(vis.x1 - 100, vis.y1 - 100, vis.x2 - vis.x1 + 200, vis.y2 - vis.y1 + 200);
  if (d.padroesDoChao && d.padroesDoChao.ctx === ctx) {
    ctx.translate(cx, cy);
    ctx.fillStyle = d.padroesDoChao.base; ctx.fillRect(vis.x1 - 700, vis.y1 - 700, vis.x2 - vis.x1 + 1400, vis.y2 - vis.y1 + 1400);
    if (d.padroesDoChao.manchas) { ctx.fillStyle = d.padroesDoChao.manchas; ctx.fillRect(vis.x1 - 700, vis.y1 - 700, vis.x2 - vis.x1 + 1400, vis.y2 - vis.y1 + 1400); }
  }
  ctx.restore();
}
// o tremor de cada bloco neste quadro (id -> [dx, dy]): cada vez mais forte
// (até ~9 px na tela) e mais rápido no fim; as peças soltas usam o do bloco delas
const FADE_DO_CANHAO = 0.6;
// FADE do bloco que acabou de tremer (pedido do usuário: "bem rapidinho"): o
// bloco inteiro (lado, paredes, sombra e o vermelho do tremor) some junto
const FADE_DO_BLOCO = 0.25;
let tremorDoQuadro = null;
function tremores(queda, zoom) {
  if (!queda.tremendo.length) return null;
  const m = new Map(), t = queda.agora;
  for (const { id, forca, h } of queda.tremendo) {
    // (em px da PISTA: de longe treme pouco na tela; de perto no máximo ~9 px na tela)
    const A = Math.min(1.5 + 8 * forca * forca, (1 + 8 * forca * forca) / zoom), w = 30 + 30 * forca;
    m.set(id, [A * Math.sin(t * w + h), A * 0.8 * Math.cos(t * w * 1.3 + h * 2)]);
  }
  return m;
}
function comTremor(ctx, bloco, desenhar) {
  const tr = tremorDoQuadro && bloco !== undefined ? tremorDoQuadro.get(bloco) : null;
  if (!tr) return desenhar();
  ctx.save(); ctx.translate(tr[0], tr[1]);
  try { return desenhar(); } finally { ctx.restore(); }
}
// Um bloco caiu: os ladrilhos em volta dele são jogados fora (refeitos sem ele,
// NOVOS_POR_QUADRO por quadro) e a sombra dele no cenário é apagada (uma vez)
// (arena, 14/12) A sombra do chão que SOBROU, refeita num degradê em círculo: apagar o
// anel com desfoque numa tela de 3000 × 3000 engasgava a cada anel que caía
function sombraDaArena(d) {
  const sp = d.sombraDaPlataforma, v = d.visual, L = d.L, formas = chaoDaArena(d, d.semBlocos);
  // (um degradê não precisa de 3000 px: com menos, a placa de vídeo recebe 6× menos)
  if (sp.canvas.width > 1200) { sp.canvas.height = Math.round(sp.canvas.height * 1200 / sp.canvas.width); sp.canvas.width = 1200; }
  const g = sp.canvas.getContext("2d"), s = sp.canvas.width / sp.w;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, sp.canvas.width, sp.canvas.height);
  if (!formas.length) return;
  g.setTransform(s, 0, 0, s, -sp.x0 * s, -sp.y0 * s);
  const x = L[0] * v.plataforma * 1.1 * v.comprimento + v.lateral * v.plataforma, y = L[1] * v.plataforma * 1.1 * v.comprimento + v.plataforma * v.camera;
  const R = Math.hypot(...formas[0][0]) + BEIRADA, e = (8 + v.plataforma * 0.35) * 2, de = Math.max(0, R - e), cor = 0.6 * v.sombra + 0.25, q = g.createRadialGradient(x, y, de, x, y, R + e);
  for (const [t, a] of [[0, 1], [0.25, 0.84], [0.5, 0.5], [0.75, 0.16], [1, 0]]) q.addColorStop(t, css(PRETO, cor * a));
  g.fillStyle = q; g.beginPath(); g.arc(x, y, R + e, 0, Math.PI * 2); g.fill();
}
function tirarBlocoDoDesenho(d, id, z, dpr, vis, comFoto) {
  if (!d.semBlocos) d.semBlocos = new Set();
  const f = formasDoBloco(d, id);
  // (a foto: só se ele aparece na tela; tirada antes de ele sair do desenho)
  if (f && comFoto && naTela(f.caixa, vis)) {
    if (!d.fotos) d.fotos = new Map();
    d.fotos.set(id, fotoDoBloco(d, id, f, z, dpr, vis));
  }
  d.semBlocos.add(id);
  if (!f) return;
  d.pressaDosLadrilhos = 12;   // (uns quadros com mais ladrilhos novos: a volta dele fica pronta logo)
  const v = d.visual, P0 = d.pista, M = folgaDoBloco(v), c = f.caixa;
  // (arena: o que está todo DENTRO do anel que caiu não muda — não é refeito)
  const naArena = P0.contornos && P0.contornos.has(id);
  if (naArena) {
    d.anelCaiuEm = performance.now();
    // (os pedaços já pintados sem ele entram no lugar dos de antes)
    if (d.adiantados && d.adiantados.id === id) for (const [chave, t] of d.adiantados.m) {
      const fixo = d.ladrilhosFixos && d.ladrilhosFixos.get(chave), velho = d.ladrilhos.get(chave);
      for (const a of [fixo, velho]) if (a) (d.telasSaindo || (d.telasSaindo = [])).push(a.canvas);
      if (fixo) d.ladrilhosFixos.delete(chave);
      d.ladrilhos.delete(chave); d.ladrilhos.set(chave, t); t.semAnel = id;
    }
    d.adiantados = null;
  }
  for (const [chave, t] of [...d.ladrilhos, ...(d.ladrilhosFixos || [])]) {
    // (com a BEIRADA do ladrilho: BORDA px da tela — de longe são centenas de px
    // da pista, e o vizinho guardava ali um pedaço do bloco: o "mini artifício")
    const e = BORDA / t.S, x1 = t.i * t.W - e, y1 = t.j * t.W - e, W2 = t.W + 2 * e;
    if (naArena && (t.semAnel === id || !tocaNoAnel(d, id, t.i, t.j, t.W, e, M))) continue;
    // (fica VELHO: continua cobrindo até ser refeito na vez dele — jogar fora deixava
    // buraco e, com o zoom mexendo, fazia na hora ladrilhos de longe, caros)
    // (02/12, o usuário viu "uma mini piscada" do bloco ao dar zoom: os de nível
    // longe do zoom de agora saem; os perto ficam VELHOS e são refeitos antes de
    // precisar — ver o fim de desenharLadrilhos)
    if (x1 + W2 >= c.x1 - M && x1 <= c.x2 + M && y1 + W2 >= c.y1 - M && y1 <= c.y2 + M) {
      if (!t.fixo && d.nivelDosLadrilhos !== undefined && Math.abs(Math.log2(t.S) - d.nivelDosLadrilhos) > 2) d.ladrilhos.delete(chave);
      else t.velho = true;
    }
  }
  const sp = d.sombraDaPlataforma, P = d.pista;
  if (sp && P.contornos) sombraDaArena(d);
  else if (sp && P.blocoDoPiso) {
    const g = sp.canvas.getContext("2d"), s = sp.canvas.width / sp.w, L = d.L;
    const ox = L[0] * v.plataforma * 1.1 * v.comprimento + v.lateral * v.plataforma, oy = L[1] * v.plataforma * 1.1 * v.comprimento + v.plataforma * v.camera;
    g.save();
    g.setTransform(s, 0, 0, s, -sp.x0 * s, -sp.y0 * s);
    g.globalCompositeOperation = "destination-out";
    g.filter = `blur(${((8 + v.plataforma * 0.35) * s).toFixed(2)}px)`;
    g.translate(ox, oy);
    // (com uma borda grossa: o borrado da sombra vai além do chão, e apagar só o
    // chão borrado deixava um resto na beirada)
    const doBloco = chaoDoBloco(d, id);
    encherPiso(g, doBloco, "#000");
    caminhoDosPisos(g, doBloco); g.lineJoin = "round"; g.lineWidth = (8 + v.plataforma * 0.35) * 3; g.strokeStyle = "#000"; g.stroke();
    g.restore();
  }
}
// a bolinha caiu porque o chão dela sumiu (QUEDA DE BLOCOS)? então cai por baixo de tudo
// RÁPIDO (03/12, medido no APOCALIPSE de uma pista de 199 blocos: ~0,6 ms por
// bolinha — cada uma conferia TODOS os blocos já caídos, peça por peça; um
// bloco lotado caindo = ~300 bolinhas juntas = 179 ms num quadro). Agora uma
// GRADE (CELULA_DOS_CAIDOS px) diz quais blocos caídos passam por cada
// pedaço, e cada peça tem a caixa dela: a resposta é a MESMA, só mais rápida.
const CELULA_DOS_CAIDOS = 256;
function gradeDosCaidos(d, caidos) {
  let g = d.gradeDosCaidos;
  // (uma por corrida: o conjunto dos caídos é da física desta corrida)
  if (!g || g.de !== caidos) g = d.gradeDosCaidos = { de: caidos, celulas: new Map(), feitos: new Set() };
  if (g.feitos.size === caidos.size) return g;
  for (const id of caidos) {
    if (g.feitos.has(id)) continue;
    g.feitos.add(id);
    const f = formasDoBloco(d, id), c = f && f.caixa;
    if (!c) continue;
    for (let i = Math.floor(c.x1 / CELULA_DOS_CAIDOS); i <= Math.floor(c.x2 / CELULA_DOS_CAIDOS); i++)
      for (let j = Math.floor(c.y1 / CELULA_DOS_CAIDOS); j <= Math.floor(c.y2 / CELULA_DOS_CAIDOS); j++) {
        const chave = i * 65536 + j, lista = g.celulas.get(chave);
        if (lista) lista.push(id); else g.celulas.set(chave, [id]);
      }
  }
  return g;
}
function caiuComOBloco(d, q) {
  const caidos = d.queda && d.queda.caidos;
  if (!caidos || !caidos.size) return false;
  const lista = gradeDosCaidos(d, caidos).celulas.get(Math.floor(q.x / CELULA_DOS_CAIDOS) * 65536 + Math.floor(q.y / CELULA_DOS_CAIDOS));
  if (!lista) return false;
  for (const id of lista) {
    const f = formasDoBloco(d, id), c = f && f.caixa;
    if (!f || q.x < c.x1 || q.x > c.x2 || q.y < c.y1 || q.y > c.y2) continue;
    if (!f.caixasDasPecas) f.caixasDasPecas = f.pols.map((pol) => {
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const [x, y] of pol) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
      return [x1, y1, x2, y2];
    });
    for (let n = 0; n < f.pols.length; n++) {
      const cx = f.caixasDasPecas[n];
      if (q.x < cx[0] || q.x > cx[2] || q.y < cx[1] || q.y > cx[3]) continue;
      const pol = f.pols[n];
      let dentro = false;
      for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
        const [xi, yi] = pol[i], [xj, yj] = pol[j];
        if ((yi > q.y) !== (yj > q.y) && q.x < ((xj - xi) * (q.y - yi)) / (yj - yi) + xi) dentro = !dentro;
      }
      if (dentro) return true;
    }
  }
  return false;
}
// o bloco sozinho (com a sombra dele e o vermelho do fim do tremor), uma vez, na queda
// (02/12, medido com zoom de perto: a foto do bloco inteiro chegava a 2048² —
// 16 MB por bloco para a placa de vídeo; agora só o pedaço na tela, no tamanho da tela)
function fotoDoBloco(d, id, f, z, dpr, vis) {
  const v = d.visual, L = d.L, M = v.plataforma * 2 + v.parede * 2 + BEIRADA * 2 + ESPESSURA + 60;
  const x0 = Math.max(f.caixa.x1 - M, vis.x1 - 40), y0 = Math.max(f.caixa.y1 - M, vis.y1 - 40);
  const w = Math.max(1, Math.min(f.caixa.x2 + M, vis.x2 + 40) - x0), h = Math.max(1, Math.min(f.caixa.y2 + M, vis.y2 + 40) - y0);
  const S = Math.max(0.02, Math.min(z, (d.pista.contornos ? 1000 : 1600) / Math.max(w, h)));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w * S)); c.height = Math.max(1, Math.ceil(h * S));
  const g = c.getContext("2d");
  g.setTransform(S, 0, 0, S, -x0 * S, -y0 * S);
  if (d.pista.contornos) { const sv = sombraVermelha(d, f); g.drawImage(sv.canvas, sv.x0, sv.y0, sv.w, sv.h); }   // (arena: a do tremor, já pronta — desfocar aqui engasgava)
  else {
    g.save();
    g.filter = `blur(${((8 + v.plataforma * 0.35) * S).toFixed(2)}px)`;
    g.translate(L[0] * v.plataforma * 1.1 * v.comprimento + v.lateral * v.plataforma, L[1] * v.plataforma * 1.1 * v.comprimento + v.plataforma * v.camera);
    encherPiso(g, f.pols, css(PRETO, 0.6 * v.sombra + 0.25));
    g.restore();
  }
  d.soBloco = id;
  try { desenharPlataforma(d, g, S / dpr, NADA, { x1: x0, y1: y0, x2: x0 + w, y2: y0 + h }); } finally { d.soBloco = undefined; }
  g.save();
  g.globalCompositeOperation = "source-atop";   // (só por cima do que é o bloco: topo, lateral e a sombra — a base)
  g.fillStyle = "rgba(239, 68, 68, 0.7)"; g.fillRect(x0, y0, w, h);
  g.restore();
  return { canvas: c, x0, y0, w, h };
}
// a sombra do bloco, borrada e VERMELHA (feita uma vez, pequena: é borrada)
function sombraVermelha(d, f) {
  if (f.sombraVermelha) return f.sombraVermelha;
  const v = d.visual, L = d.L, c = f.caixa;
  const ox = L[0] * v.plataforma * 1.1 * v.comprimento + v.lateral * v.plataforma, oy = L[1] * v.plataforma * 1.1 * v.comprimento + v.plataforma * v.camera;
  f.sombraVermelha = camada({ x1: c.x1 + Math.min(0, ox) - 40, y1: c.y1 + Math.min(0, oy) - 40, x2: c.x2 + Math.max(0, ox) + 40, y2: c.y2 + Math.max(0, oy) + 40 }, d.pista.contornos ? Math.min(0.35, 1200 / (c.x2 - c.x1 + 2 * MARGEM)) : 0.35, (g, e) => {
    g.filter = `blur(${((8 + v.plataforma * 0.35) * e).toFixed(2)}px)`;
    g.translate(ox, oy);
    encherPiso(g, f.pols, `rgba(220, 38, 38, ${Math.min(1, 0.6 * v.sombra + 0.35).toFixed(2)})`);
  });
  return f.sombraVermelha;
}
const naTela = (c, vis) => !(c.x2 < vis.x1 || c.x1 > vis.x2 || c.y2 < vis.y1 || c.y1 > vis.y2);
// os que já caíram: o cenário, quem cai por ali, o vermelho fraco e o contorno
// (desenhado ANTES da plataforma: o que continua de pé fica por cima)
function desenharCaidos(d, ctx, vis, sim, alto, fracao, queda, zoom) {
  if (queda.caidos && queda.caidos.size) {
    // (o lado, a sombra, as paredes e as emendas já saíram dos ladrilhos: aqui
    // só o miolo, num vermelho liso sem a textura do cenário, e o contorno)
    // (o caminho de todos os caídos é feito uma vez a cada bloco que cai, não a
    // cada quadro — 02/12, medido: juntar as Ligações, com centenas de pontos, a cada quadro)
    const fundo = css(d.corDoCenario || d.paleta.terreno), vermelho = "rgba(239, 68, 68, 0.38)";
    if (!d.caminhoDosCaidos || d.caminhoDosCaidos.n !== queda.caidos.size) {
      const miolo = new Path2D(), contorno = new Path2D();
      let algum = false;
      for (const id of queda.caidos) {
        const f = formasDoBloco(d, id);
        if (!f) continue;
        miolo.addPath(f.chao); contorno.addPath(f.paredes); algum = true;   // (o contorno = as paredes do bloco: a borda de fora, sem as linhas de dentro)
      }
      d.caminhoDosCaidos = { n: queda.caidos.size, miolo, contorno, algum };
    }
    const { miolo, contorno, algum } = d.caminhoDosCaidos;

    if (algum) {
      ctx.save();
      ctx.clip(miolo, "nonzero");
      ctx.fillStyle = fundo;
      ctx.fillRect(vis.x1 - 100, vis.y1 - 100, vis.x2 - vis.x1 + 200, vis.y2 - vis.y1 + 200);
      desenharQuedas(d, ctx, sim, alto, false, fracao);   // (quem cai por ali aparece descendo, POR BAIXO do vermelho)
      ctx.fillStyle = vermelho;
      ctx.fillRect(vis.x1 - 100, vis.y1 - 100, vis.x2 - vis.x1 + 200, vis.y2 - vis.y1 + 200);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = "rgba(248, 113, 113, 0.85)"; ctx.lineWidth = Math.max(6, 2 / zoom); ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.stroke(contorno);
      ctx.restore();
    }
  }
}
function desenharQuedaDosBlocos(d, ctx, z, dpr, vis, sim, alto, fracao, queda, zoom) {
  if (queda.caidos && queda.caidos.size) {
    // (o FADE: a foto do bloco inteiro sumindo por cima)
    const sumindo = [];   // ([foto, 0→1])
    if (d.fotos) for (const [id, foto] of d.fotos) {
      const passou = queda.agora - (queda.hora.get(id) ?? -99);
      if (passou < FADE_DO_BLOCO) sumindo.push([foto, Math.max(0, passou / FADE_DO_BLOCO)]); else d.fotos.delete(id);
    }
    for (const [foto, e] of sumindo) {
      ctx.globalAlpha = 1 - e;
      ctx.drawImage(foto.canvas, foto.x0, foto.y0, foto.w, foto.h);
      ctx.globalAlpha = 1;
    }
  }
  // os que tremem (cada vez mais: até ~9 px na tela e mais rápido no fim)
  for (const { id, forca } of queda.tremendo) {
    const f = formasDoBloco(d, id);
    if (!f || !naTela(f.caixa, vis)) continue;
    const [ox, oy] = tremorDoQuadro.get(id);
    // (a BASE — a sombra dele lá embaixo — fica vermelha junto, cada vez mais)
    const sv = sombraVermelha(d, f);
    ctx.globalAlpha = 0.25 + 0.75 * forca;
    ctx.drawImage(sv.canvas, sv.x0 + ox, sv.y0 + oy, sv.w, sv.h);
    ctx.globalAlpha = 1;
    const caixa = { x1: Math.max(vis.x1, f.caixa.x1 - 20), y1: Math.max(vis.y1, f.caixa.y1 - 20), x2: Math.min(vis.x2, f.caixa.x2 + 20), y2: Math.min(vis.y2, f.caixa.y2 + 20) };
    ctx.save();
    ctx.clip(f.comLado, "nonzero");
    pintarCenario(d, ctx, alto, caixa);
    ctx.translate(ox, oy);
    desenharLadrilhos(d, ctx, z, dpr, caixa);
    ctx.fillStyle = `rgba(239, 68, 68, ${(0.2 + 0.5 * forca).toFixed(3)})`;
    ctx.fill(f.comLado);   // (o topo e a base/lateral ficam vermelhos juntos)
    ctx.restore();
  }
}
function copiarLadrilho(ctx, t, z) {
  // passa 1 px da tela de cada lado (a borda tem o desenho de verdade): sem fresta entre ladrilhos
  const e = Math.min(BORDA, t.S / z), u = e / t.S;
  ctx.drawImage(t.canvas, BORDA - e, BORDA - e, LADRILHO + 2 * e, LADRILHO + 2 * e, t.i * t.W - u, t.j * t.W - u, t.W + 2 * u, t.W + 2 * u);
}
// A PISTA TODA GUARDADA (03/12, pedido do usuário: no modo M, a troca para a
// cena da pista toda travava 100–220 ms a cada ~17 s numa pista de 199 blocos —
// os ladrilhos de longe custam 40–110 ms cada para pintar, eram feitos na hora
// e jogados fora nas cenas de perto). Feita no CARREGANDO do lobby ("deixa
// guardado no carregamento da pista"): os ladrilhos dos zooms de LONGE que o
// modo M usa (`zooms` = z da tela, já × dpr: a pista toda, o 1,08× dela e o
// zoom médio dos trechos) ficam em d.ladrilhosFixos, fora do limite. Um bloco
// que cai deixa os dele velhos e eles são refeitos como os outros.
// MAXIMO_GUARDADO: ~1 MB de placa de vídeo cada (03/12: a do usuário tem 16 GB);
// passando, guarda os níveis de mais longe que couberem.
// Devolve quantos guardou.
export const MAXIMO_GUARDADO = 200;
export function guardarPistaToda(d, zooms, dpr) {
  const cp = d.caixaDaPlataforma, nivel = (zz) => Math.max(-7, Math.min(4, Math.ceil(Math.log2(zz) - 1e-6)));
  const ks = zooms.map(nivel), niveis = [];
  for (let k = Math.min(...ks); k <= Math.max(...ks); k++) niveis.push(k);
  const chave = niveis.join(",");
  if (d.niveisGuardados === chave) return d.ladrilhosFixos ? d.ladrilhosFixos.size : 0;
  if (d.ladrilhosFixos) for (const t of d.ladrilhosFixos.values()) { t.canvas.width = 0; t.canvas.height = 0; }   // (tela mudou: os de antes saem)
  d.niveisGuardados = chave;
  d.ladrilhosFixos = new Map();
  const lista = [];
  for (const k of niveis) {   // (do mais longe ao mais perto; para no limite)
    const W = LADRILHO / 2 ** k, deste = [];
    for (let i = Math.floor(cp.x1 / W); i <= Math.floor(cp.x2 / W); i++)
      for (let j = Math.floor(cp.y1 / W); j <= Math.floor(cp.y2 / W); j++) deste.push([k, i, j]);
    if (lista.length + deste.length > MAXIMO_GUARDADO) break;
    lista.push(...deste);
  }
  for (const [k, i, j] of lista) {
    const t = ladrilho(d, k, i, j, dpr, true);
    d.ladrilhos.delete(`${k}|${i}|${j}`);
    t.fixo = true;
    d.ladrilhosFixos.set(`${k}|${i}|${j}`, t);
  }
  // (o Chrome só pinta um canvas quando alguém usa ele: copiando todos para um
  // canvas de 1 px e lendo esse 1 px, a pintura acontece AGORA, no carregando)
  const um = document.createElement("canvas"); um.width = um.height = 1;
  const g = um.getContext("2d");
  for (const t of d.ladrilhosFixos.values()) g.drawImage(t.canvas, 0, 0, 1, 1);
  g.getImageData(0, 0, 1, 1);
  return d.ladrilhosFixos.size;
}
function desenharLadrilhos(d, ctx, z, dpr, vis) {
  const k = Math.max(-7, Math.min(4, Math.ceil(Math.log2(z) - 1e-6))), cp = d.caixaDaPlataforma;
  const faixa = (kk, f = 0) => {
    const W = LADRILHO / 2 ** kk;
    return [Math.max(Math.floor(cp.x1 / W), Math.floor(vis.x1 / W) - f), Math.min(Math.floor(cp.x2 / W), Math.floor(vis.x2 / W) + f),
            Math.max(Math.floor(cp.y1 / W), Math.floor(vis.y1 / W) - f), Math.min(Math.floor(cp.y2 / W), Math.floor(vis.y2 / W) + f)];
  };
  // ZOOM MEXENDO (01/12, pedido do usuário: zoom rápido ficava pixelado e
  // travando): enquanto o zoom muda, não se fazem ladrilhos novos do nível
  // da tela (o nível troca a cada poucos quadros e eles nunca ficavam
  // prontos), só os de 2× menos detalhe; ESPERA_DO_ZOOM ms parado = faz.
  const agora = performance.now();
  d.nivelDosLadrilhos = k;
  // (03/12, relato do usuário: no modo visual (M) a cena da PISTA TODA ficava
  // bem pixelada — ela aproxima devagarinho (1,08× em 5 s), o zoom mudava todo
  // quadro e contava como "mexendo" a cena inteira. Agora só conta mudança
  // RÁPIDA: mais que ZOOM_DEVAGAR (em "oitavas" = log2) desde a última marca;
  // o zoom indo devagar move a marca sem dizer que mexeu)
  const lz = Math.log2(z);
  if (d.zoomDosLadrilhos === undefined) { d.zoomDosLadrilhos = lz; d.zoomMarcadoEm = agora; }
  if (Math.abs(lz - d.zoomDosLadrilhos) > ZOOM_DEVAGAR) { d.zoomDosLadrilhos = lz; d.zoomMarcadoEm = d.zoomMexeuEm = agora; }
  else if (agora - d.zoomMarcadoEm >= ESPERA_DO_ZOOM) { d.zoomDosLadrilhos = lz; d.zoomMarcadoEm = agora; }
  const mexendo = agora - (d.zoomMexeuEm || 0) < ESPERA_DO_ZOOM;
  // (02/12, medido com zoom indo e voltando enquanto os blocos caem: a cota era
  // de cada chamada e a pressa valia com o zoom mexendo — até ~200 ms num quadro.
  // Agora a cota é do quadro inteiro, a pressa só com o zoom parado e nenhum
  // ladrilho novo depois de TEMPO_DOS_LADRILHOS ms de desenho no quadro)
  let novos = d.novosDoQuadro ?? NOVOS_POR_QUADRO;
  // (03/12, medido no APOCALIPSE de uma pista de 199 blocos: 1.653 ladrilhos
  // refeitos em 25 s e quadros de 50–100 ms — cada um custa ~8–10 ms para a
  // placa pintar, e o tempo do JS não vê isso. Com blocos caindo SEM PARAR, a
  // pressa (+3 por quadro) e o adiantar os de outros zooms (lá embaixo) só
  // gastam: o próximo bloco estraga de novo. No apocalipse: no máximo
  // NOVOS_POR_QUADRO por quadro, só os da tela; o velho continua cobrindo e o
  // buraco do bloco caído é desenhado por cima)
  const apocalipse = !!d.queda;
  if (apocalipse) d.pressaDosLadrilhos = 0;
  if (d.anelCaiuEm && agora - d.anelCaiuEm < 400) novos = Math.min(novos, 1);   // (arena: logo depois do anel cair, um por quadro)
  if (d.pressaDosLadrilhos > 0 && !mexendo && novos === NOVOS_POR_QUADRO) { d.pressaDosLadrilhos--; novos += 3; }
  if (d.inicioDoQuadro !== undefined && agora - d.inicioDoQuadro > TEMPO_DOS_LADRILHOS) novos = 0;
  const [i1, i2, j1, j2] = faixa(k), prontos = [], faltam = [];
  for (let i = i1; i <= i2; i++) for (let j = j1; j <= j2; j++) {
    let t = ladrilho(d, k, i, j, dpr, false);
    if ((!t || t.velho) && novos > 0 && !mexendo) { t = ladrilho(d, k, i, j, dpr, true); novos--; }
    // (VELHO = ainda com o bloco que caiu: nunca aparece — ver abaixo)
    if (t && !t.velho) prontos.push(t); else faltam.push(i, j);
  }
  const faltou = faltam.length > 0;
  if (faltou) {
    // No lugar do que falta, o MELHOR QUE JÁ ESTIVER GUARDADO: por baixo o de
    // 2× (senão 4×) menos detalhe; por cima os de 2× MAIS detalhe (do zoom de
    // antes, ao afastar). Só se nada cobrir, faz o de 4× menos (barato).
    const [c1, c2, d1, d2] = faixa(k + 1), porBaixo = new Map(), porCima = new Map();
    for (let n = 0; n < faltam.length; n += 2) {
      const i = faltam[n], j = faltam[n + 1];
      let embaixo = null;
      for (const kk of [k - 1, k - 2]) {
        const s = 2 ** (k - kk), a = Math.floor(i / s), b = Math.floor(j / s);
        let t = ladrilho(d, kk, a, b, dpr, false);
        // zoom mexendo: a vez de fazer ladrilho vai para o de 2× menos (cobre
        // 4 da tela: fica pronto em poucos quadros e só um pouco macio)
        if ((!t || t.velho) && kk === k - 1 && mexendo && novos > 0) { t = ladrilho(d, kk, a, b, dpr, true); novos--; }
        if (t && !t.velho) { porBaixo.set(`${kk}|${t.i}|${t.j}`, t); embaixo = t; break; }
      }
      let filhos = 0;
      for (let a = 2 * i; a <= 2 * i + 1; a++) for (let b = 2 * j; b <= 2 * j + 1; b++) {
        if (a < c1 || a > c2 || b < d1 || b > d2) { filhos++; continue; }  // fora da plataforma: nada a cobrir
        const t = ladrilho(d, k + 1, a, b, dpr, false);
        if (t && !t.velho) { porCima.set(`${a}|${b}`, t); filhos++; }
      }
      if (!embaixo && filhos < 4) {
        const t = ladrilho(d, k - 2, Math.floor(i / 4), Math.floor(j / 4), dpr, true);
        porBaixo.set(`${k - 2}|${t.i}|${t.j}`, t);
      }
    }
    // o de menos detalhe primeiro (4×, depois 2×), os mais nítidos por cima
    // (12/12, bug visto pelo usuário no BATTLE ROYALE: os VELHOS iam embaixo de
    // tudo, mas o novo é TRANSPARENTE onde o bloco caiu — com o zoom mexendo, o
    // bloco caído aparecia pelo buraco até o ladrilho ser refeito. O que falta já
    // está sempre coberto pelos novos, então os velhos não aparecem mais)
    for (const t of [...porBaixo.values()].sort((a, b) => a.S - b.S)) copiarLadrilho(ctx, t, z);
    for (const t of porCima.values()) copiarLadrilho(ctx, t, z);
  }
  for (const t of prontos) copiarLadrilho(ctx, t, z);
  // adianta os vizinhos
  if (novos > 0 && !faltou && !mexendo) {
    const [r1, r2, s1, s2] = faixa(k, 1);
    for (let i = r1; i <= r2 && novos > 0; i++) for (let j = s1; j <= s2 && novos > 0; j++) {
      if (i >= i1 && i <= i2 && j >= j1 && j <= j2) continue;
      const t = ladrilho(d, k, i, j, dpr, false);
      if (!t || t.velho) { ladrilho(d, k, i, j, dpr, true); novos--; }
    }
  }
  // um VELHO de um nível perto (k-2 a k+1) refeito por quadro, com tempo sobrando:
  // ao dar zoom ele já está pronto sem o bloco que caiu (nada de piscada)
  if (!apocalipse && novos > 0 && performance.now() - (d.inicioDoQuadro ?? agora) < TEMPO_DOS_LADRILHOS / 2) {
    for (const t of d.ladrilhos.values()) {
      if (!t.velho) continue;
      const kk = Math.round(Math.log2(t.S));
      if (kk < k - 2 || kk > k + 1) continue;
      ladrilho(d, kk, t.i, t.j, dpr, true); novos--;
      break;
    }
  }
  d.novosDoQuadro = novos;
}

// ---------- ATLAS das bolinhas (desempenho) ----------
// Cada skin (a imagem ORIGINAL, ou a cor) já girada em GIROS ângulos, com a
// camada de luz por cima (sem girar), no tamanho exato da tela. É a mesma
// composição de antes (skin girada + luz), feita uma vez em vez de a cada
// bolinha a cada quadro: 1 cópia por bolinha em vez de 3 e sem save/restore.
// Refeito quando o tamanho na tela muda ou uma imagem de skin chega. Muito
// de perto (bolinha com mais de 48 px), volta ao jeito direto.
const GIROS = 128, SKINS_DO_ATLAS = [1, 2, 3, 4, 5], LIMITE_DE_ATLAS = 2;
function descartarAtlas(guardados, z) {
  const { canvas } = guardados.get(z);
  guardados.delete(z);
  canvas.width = 0; canvas.height = 0;
}
// Depois da restauração, até o mesmo adesivo pode ter sido repintado.
// Uma geração invalida os atlas sem prender os desenhos aos adesivos.
let geracaoDosAtlas = 0;
function esquecerAtlas() { geracaoDosAtlas++; }
function atlasDasBolinhas(d, z) {
  const s = Math.ceil(RAIO * 2 * z) + 2;
  if (s > 48) return null;
  const chave = `${s}|${versaoDasSkins}|${Object.keys(adesivosDeImagem).sort().join(",")}`;
  if (d.geracaoDoAtlas !== geracaoDosAtlas) {
    for (const zoom of d.atlasPorZoom.keys()) descartarAtlas(d.atlasPorZoom, zoom);
    d.atlas = null;
    d.geracaoDoAtlas = geracaoDosAtlas;
  }
  if (d.atlas && d.atlas.chave === chave) return d.atlas;
  // (02/12) Se volta ao zoom anterior, usa o mesmo atlas. O tamanho
  // arredondado só vale para o atlas ativo: a imagem e a posição usam o z exato.
  const adesivos = SKINS_DO_ATLAS.map(adesivoDaSkin), guardados = d.atlasPorZoom;
  if (!d.skinsDoAtlas || adesivos.some((a, i) => a !== d.skinsDoAtlas[i])) {
    for (const zoom of guardados.keys()) descartarAtlas(guardados, zoom);
    d.atlas = null;
  }
  d.skinsDoAtlas = adesivos;
  const pronto = guardados.get(z);
  if (pronto && pronto.chave === chave) {
    guardados.delete(z); guardados.set(z, pronto);
    return d.atlas = pronto;
  }
  const colunas = 16, linhas = GIROS / colunas, r = RAIO * z;
  const c = document.createElement("canvas");
  for (const fonte of [...adesivos, luzDaBolinha, c]) fonte.addEventListener("contextrestored", esquecerAtlas);
  c.width = colunas * s; c.height = linhas * s * adesivos.length;
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  const linha = {};
  adesivos.forEach((adesivo, n) => {
    linha[SKINS_DO_ATLAS[n]] = n;
    for (let f = 0; f < GIROS; f++) {
      const cx = (f % colunas) * s + s / 2, cy = (n * linhas + Math.floor(f / colunas)) * s + s / 2;
      g.setTransform(1, 0, 0, 1, cx, cy); g.rotate((f / GIROS) * Math.PI * 2);
      g.drawImage(adesivo, -r, -r, r * 2, r * 2);
      g.setTransform(1, 0, 0, 1, cx, cy);
      g.drawImage(luzDaBolinha, -r, -r, r * 2, r * 2);
    }
  });
  d.atlas = { chave, canvas: c, s, colunas, linhas, linha, lado: s / z, meio: s / z / 2 };
  if (pronto) descartarAtlas(guardados, z);
  guardados.set(z, d.atlas);
  if (guardados.size > LIMITE_DE_ATLAS) descartarAtlas(guardados, guardados.keys().next().value);
  return d.atlas;
}
// TURBO: o mesmo visual do turbo da corrida original (desenharTurbos de
// blocos.js): placa laranja clarinha com setas andando no sentido dele
// O TURBO é uma PLACA colocada no chão (pedido do usuário, 28/11, com o
// Crash Team Racing de referência): plana (sem altura), com moldura de metal,
// parafusos nos cantos e um painel escuro onde as setas laranja andam.
function caminhoArredondado(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
// O TURBO SÓ NO CHÃO (30/11, pedidos do usuário): cada turbo é pintado numa tela
// à parte, recortado pelos pisos, com as PAREDES apagadas (não sobe nelas) e a
// sombra da rampa (o "esmaecido" junto da parede) aplicada POR CIMA dele — a
// mesma dos ladrilhos (TRACOS_DA_RAMPA), escurecendo só o que é turbo. Depois a
// tela vai para o quadro. Sem tela (pincel cego), o jeito simples.
let TELA_DO_TURBO = null;
function desenharTurbos(ctx, lista, agora, vis, d) {
  if (d) d.quadroDosTurbos = (d.quadroDosTurbos || 0) + 1;
  for (const t of lista) {
    const [x, y] = t.origem, m = t.comprimento + t.largura;
    if (x + m < vis.x1 || x - m > vis.x2 || y + m < vis.y1 || y - m > vis.y2) continue;
    if (d && d.pisos && ctx.canvas && ctx.getTransform && turboNoChao(ctx, t, agora, d)) continue;
    desenharUmTurbo(ctx, t, agora, undefined, d.arte);
  }
}
// O TURBO NO CHÃO, GUARDADO (01/12, pedido do usuário: era o pior jeito — cada
// turbo era recortado pelo chão, com a sombra da rampa e as paredes apagadas, a
// CADA QUADRO). Agora cada turbo tem os seus 3 desenhos (uma por fase da luz das
// setas) feitos uma vez por "degrau" de zoom (de 8 em 8%) e guardados em d; a cada
// quadro só o da fase é colado. O desenho é o mesmo de antes (pintarTurboNoChao).
const DEGRAU_DO_ZOOM_DO_TURBO = 1.08, MAIOR_TELA_DO_TURBO = 2048;
// (memória: no máximo ~16 milhões de pixels guardados, ~64 MB; os turbos que
// não foram desenhados há mais tempo saem primeiro e são refeitos se voltarem)
const PIXELS_DOS_TURBOS = 16e6;
// (02/12, medido na pista "Não volta", 21 turbos: com o zoom indo e voltando a cada
// 8% todos os da tela refaziam os 3 desenhos — 12 fps. Agora: com o zoom MEXENDO
// fica o desenho que já tem, esticado; parado, no máximo TURBOS_POR_QUADRO refeitos
// por quadro; e cada fase da luz só é feita quando aparece)
const TURBOS_POR_QUADRO = 3;
// (16/12, relato do usuário: "os turbos demoram para atualizar, o zoom faz eles ficarem meio
// borrados" — medido na cópia, zoom contínuo para perto: esticados até 6,85× por ~0,9 s.
// Agora, MESMO com o zoom mexendo, o que já está esticado mais de `ESTICA_NO_MAXIMO` é
// refeito, `TURBOS_MEXENDO` por quadro; afastando, o desenho encolhe e não borra: fica)
const ESTICA_NO_MAXIMO = 1.5, TURBOS_MEXENDO = 3;
const DEGRAUS_DA_ESTICADA = Math.ceil(Math.log(ESTICA_NO_MAXIMO) / Math.log(DEGRAU_DO_ZOOM_DO_TURBO));
function turboNoChao(ctx, t, agora, d) {
  const T = ctx.getTransform();
  if (Math.abs(T.b) > 1e-6 || Math.abs(T.c) > 1e-6 || !(T.a > 0)) return false;   // (a câmera não gira; se girar, o desenho antigo)
  // a caixa do turbo (o retângulo girado), com uma folga para a sombra da rampa
  const [x, y] = t.origem, co = Math.cos(t.angulo), si = Math.sin(t.angulo), L = t.comprimento, Wt = t.largura, F = 4;
  let bx = Infinity, by = Infinity, ex = -Infinity, ey = -Infinity;
  for (const [u, v] of [[0, -Wt / 2], [L, -Wt / 2], [L, Wt / 2], [0, Wt / 2]]) {
    const px = x + co * u - si * v, py = y + si * u + co * v;
    bx = Math.min(bx, px); by = Math.min(by, py); ex = Math.max(ex, px); ey = Math.max(ey, py);
  }
  bx -= F; by -= F; ex += F; ey += F;
  const kz = Math.round(Math.log(T.a) / Math.log(DEGRAU_DO_ZOOM_DO_TURBO));
  const esc = Math.min(Math.pow(DEGRAU_DO_ZOOM_DO_TURBO, kz), MAIOR_TELA_DO_TURBO / Math.max(ex - bx, ey - by));
  const Wc = Math.max(1, Math.ceil((ex - bx) * esc)), Hc = Math.max(1, Math.ceil((ey - by) * esc));
  if (!d.turbosGuardados) { d.turbosGuardados = new Map(); d.pixelsDosTurbos = 0; }
  let e = d.turbosGuardados.get(t);
  if (d.quadroDosFeitos !== d.inicioDoQuadro) { d.quadroDosFeitos = d.inicioDoQuadro; d.turbosFeitos = 0; }
  if (e && e.kz !== kz) {
    const mexendo = performance.now() - (d.zoomMexeuEm || 0) < ESPERA_DO_ZOOM;
    const esticado = kz - e.kz >= DEGRAUS_DA_ESTICADA;
    if (mexendo ? esticado && d.turbosFeitos < TURBOS_MEXENDO : d.turbosFeitos < TURBOS_POR_QUADRO) { d.pixelsDosTurbos -= e.pixels; d.turbosGuardados.delete(t); e = null; }
  }
  if (!e) {
    d.turbosFeitos++;
    e = { kz, esc, Wc, Hc, bx, by, pixels: Wc * Hc * (t.poligono && t.velocidade ? 1 : TURBO_LUZ.fases), fases: [] };
    d.pixelsDosTurbos += e.pixels;
    // (o teto: sai o que foi usado há mais tempo — o Map guarda na ordem de uso)
    // (nunca sai um que foi usado NESTE quadro: bem de perto, os da tela podem passar do
    // teto e eram jogados fora e refeitos a cada quadro — 31 fps, medido em 01/12)
    for (const [outro, o] of d.turbosGuardados) { if (d.pixelsDosTurbos <= PIXELS_DOS_TURBOS) break; if (o.quadro === d.quadroDosTurbos) continue; d.pixelsDosTurbos -= o.pixels; d.turbosGuardados.delete(outro); }
  } else d.turbosGuardados.delete(t);
  e.quadro = d.quadroDosTurbos;
  d.turbosGuardados.set(t, e);   // (vai para o fim: o mais recente)
  const f = t.velocidade ? 0 : faseDoTurbo(agora);   // (o FREIO tem um desenho só)
  if (!e.fases[f]) {   // (a fase da luz só é feita quando aparece)
    const c = document.createElement("canvas"); c.width = e.Wc; c.height = e.Hc;
    const g = c.getContext("2d");
    g.setTransform(e.esc, 0, 0, e.esc, -e.bx * e.esc, -e.by * e.esc);
    pintarTurboNoChao(g, t, d, f);
    e.fases[f] = c;
  }
  ctx.drawImage(e.fases[f], e.bx, e.by, e.Wc / e.esc, e.Hc / e.esc);
  return true;
}
// (o desenho do turbo no chão, numa tela já com a transformação do mundo)
function pintarTurboNoChao(g, t, d, fase) {
  const [x, y] = t.origem, m = t.comprimento + t.largura;
  const caixa = { x1: x - m - 60, y1: y - m - 60, x2: x + m + 60, y2: y + m + 60 };
  // 1) o turbo, recortado pelo chão
  g.save();
  caminhoDosPisos(g, d.pisos.filter((_, i) => perto(caixa, d.caixasDosPisos[i].x1, d.caixasDosPisos[i].y1, d.caixasDosPisos[i].x2, d.caixasDosPisos[i].y2)));
  g.clip();
  if (t.velocidade) desenharPoca(g, t); else desenharUmTurbo(g, t, 0, fase, d.arte);
  g.restore();
  const paredes = (d.pista.paredes || []).filter(([a1, b1, a2, b2]) => perto(caixa, a1, b1, a2, b2));
  if (paredes.length) {
    g.lineCap = "round"; g.lineJoin = "round";
    // 2) a sombra da rampa por cima (só onde já tem turbo: "source-atop")
    g.globalCompositeOperation = "source-atop";
    for (const tr of TRACOS_DA_RAMPA) {
      const escuro = 1 - (tr.cor[0] + tr.cor[1] + tr.cor[2]) / 765;
      if (escuro <= 0.002) continue;
      caminhoDasParedes(g, paredes); g.lineWidth = tr.largura; g.strokeStyle = `rgba(0, 0, 0, ${escuro.toFixed(3)})`; g.stroke();
    }
    // 3) as paredes apagadas (o turbo não sobe nelas)
    g.globalCompositeOperation = "destination-out";
    caminhoDasParedes(g, paredes); g.lineWidth = (d.visual.larguraParede || 18) + 1; g.strokeStyle = "#000"; g.stroke();
    g.globalCompositeOperation = "source-over";
  }
}
// AS SETAS DO TURBO (01/12, ideia do usuário): PARADAS, acendendo em sequência
// de 3 (uma acesa, as outras apagadas; a luz "corre" para a frente). Assim o
// turbo só tem 3 desenhos e eles ficam GUARDADOS prontos (ver turboNoChao) —
// antes as setas andavam e o turbo era recortado e pintado de novo a cada quadro
export const TURBO_LUZ = { fases: 3, ms: 350 };   // (01/12: 120 → 250 → 350 ms por troca, pedidos do usuário: "muito rápido", "um pouco mais lento ainda")
const faseDoTurbo = (agora) => Math.floor(agora / TURBO_LUZ.ms) % TURBO_LUZ.fases;
function desenharUmTurbo(ctx, t, agora, fase = faseDoTurbo(agora), arte = null) {   // (save no começo, restore no fim)
  {
    ctx.save();
    const [x, y] = t.origem, L = t.comprimento, W = t.largura, f = Math.max(4, Math.min(11, W * 0.12, L * 0.12)), r = Math.min(14, W * 0.2);
    ctx.translate(x, y); ctx.rotate(t.angulo); ctx.translate(0, -W / 2);
    // ARTE EXTERNA: a imagem do turbo esticada no retângulo (as 3 fases da luz, se houver)
    const img = arte && ((fase === 1 && arte.turbo_2) || (fase === 2 && arte.turbo_3) || arte.turbo);
    if (img) { ctx.drawImage(arteNoTamanho(ctx, img, L), 0, 0, L, W); ctx.restore(); return; }
    // a moldura (metal escuro, com um fio claro na beirada de cima e escuro na de baixo)
    ctx.beginPath(); caminhoArredondado(ctx, 0, 0, L, W, r);
    ctx.fillStyle = "rgba(150, 158, 175, 0.55)"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = "rgba(0, 0, 0, 0.45)"; ctx.stroke();
    ctx.beginPath(); caminhoArredondado(ctx, 1.5, 1.5, L - 3, W - 3, r - 1.5);
    ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(235, 238, 245, 0.6)"; ctx.stroke();
    // o painel (escuro, com o laranja acendendo para a frente)
    const px = f, py = f, pw = L - 2 * f, ph = W - 2 * f;
    if (pw > 4 && ph > 4) {
      const fundo = ctx.createLinearGradient(px, 0, px + pw, 0);
      // (CLARO e meio transparente: as bolinhas que passam por cima aparecem bem — 28/11)
      fundo.addColorStop(0, "rgba(251, 146, 60, 0.16)"); fundo.addColorStop(1, "rgba(251, 146, 60, 0.30)");
      ctx.beginPath(); caminhoArredondado(ctx, px, py, pw, ph, r * 0.6);
      ctx.fillStyle = fundo; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(251, 146, 60, 0.55)"; ctx.stroke();
      // as setas (em fileiras; cada uma um "V" grosso), andando para a frente
      ctx.save();
      ctx.beginPath(); caminhoArredondado(ctx, px, py, pw, ph, r * 0.6); ctx.clip();
      const filas = Math.max(1, Math.round(ph / 70)), alt = ph / filas, a = Math.min(alt * 0.32, 26), passo = Math.max(22, a * 2.1);
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      // as setas paradas, centradas no painel; a k-ésima acende quando k % 3 = fase
      const quantas = Math.max(1, Math.floor((pw - a * 0.75) / passo) + 1), comeco = px + (pw - (quantas - 1) * passo - a * 0.75) / 2;
      const setas = (qual, largura, cor) => {
        ctx.lineWidth = largura; ctx.strokeStyle = cor; ctx.beginPath();
        for (let fila = 0; fila < filas; fila++) {
          const meio = py + alt * (fila + 0.5);
          for (let k = 0; k < quantas; k++) {
            if (!qual(k)) continue;
            const cx = comeco + k * passo;
            ctx.moveTo(cx, meio - a); ctx.lineTo(cx + a * 0.75, meio); ctx.lineTo(cx, meio + a);
          }
        }
        ctx.stroke();
      };
      const acesa = (k) => k % TURBO_LUZ.fases === fase;
      setas((k) => !acesa(k), a * 0.34, "rgba(251, 146, 60, 0.28)");   // apagadas
      setas(acesa, a * 0.7, "rgba(251, 146, 60, 0.28)");                 // o brilho da acesa
      setas(acesa, a * 0.34, "rgba(255, 196, 120, 0.98)");              // a acesa
      ctx.restore();
    }
    // os parafusos dos cantos
    if (f >= 6) {
      ctx.fillStyle = "#e5e7eb";
      ctx.beginPath();
      for (const [bx, by] of [[f / 2, f / 2], [L - f / 2, f / 2], [L - f / 2, W - f / 2], [f / 2, W - f / 2]]) { ctx.moveTo(bx + f * 0.22, by); ctx.arc(bx, by, f * 0.22, 0, Math.PI * 2); }
      ctx.fill();
    }
    ctx.restore();
  }
}
// BUMPER (29/11): um pino largo com relevo (lateral na cor das paredes), anel
// na cor do topo das paredes e o miolo rosa; ao rebater alguém, acende e
// "pula" um pouco (0,2 s). "lado" = a lateral; "topo" = a face de cima
const ALTURA_DO_BUMPER = 12, BRILHO_DO_BUMPER = 12;
function desenharBumpers(ctx, pista, sim, d, alto, agora, vis, parte) {
  const lista = pista.bumpers || [];
  if (!lista.length) return;
  const p = d.paleta;
  lista.forEach((u, i) => comTremor(ctx, u.bloco, () => {
    const [x, y] = u.centro, R = u.raio;
    if (x + R + 30 < vis.x1 || x - R - 30 > vis.x2 || y + R + 30 < vis.y1 || y - R - 30 > vis.y2) return;
    const est = sim.bumpers && sim.bumpers[i], t = est ? (agora - est.batida) / BRILHO_DO_BUMPER : 9, aceso = t >= 0 && t < 1 ? 1 - t : 0;
    if (est && est.caiu) return;   // (QUEDA DE BLOCOS)
    if (parte === "lado") {
      for (let h = 0; h < ALTURA_DO_BUMPER; h += 2) {
        const [ox, oy] = alto(h);
        ctx.fillStyle = d.arte && d.arte.bumper_lado ? arteNaAltura(ctx, d.arte.bumper_lado, h / ALTURA_DO_BUMPER, 0.4) : css(misturar(p.paredeLado, p.paredeTopo, (h / ALTURA_DO_BUMPER) * 0.35));
        ctx.beginPath(); ctx.arc(x + ox, y + oy, R, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }
    const [ox, oy] = alto(ALTURA_DO_BUMPER), cx = x + ox, cy = y + oy, k = 1 + 0.06 * aceso;
    if (aceso > 0) {
      const g = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.9);
      g.addColorStop(0, `rgba(244, 114, 182, ${0.55 * aceso})`); g.addColorStop(1, "rgba(244, 114, 182, 0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.9, 0, Math.PI * 2); ctx.fill();
    }
    if (d.arte && d.arte.bumper) {   // ARTE EXTERNA: a imagem no círculo (o brilho da batida continua)
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R * k, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(arteNoTamanho(ctx, d.arte.bumper, R * k * 2), cx - R * k, cy - R * k, R * k * 2, R * k * 2); ctx.restore();
      return;
    }
    ctx.fillStyle = css(p.paredeTopo); ctx.beginPath(); ctx.arc(cx, cy, R * k, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(1.5, R * 0.06); ctx.strokeStyle = css(p.paredeBorda, 0.7); ctx.stroke();
    ctx.fillStyle = css(misturar([236, 72, 153], BRANCO, 0.15 + 0.55 * aceso)); ctx.beginPath(); ctx.arc(cx, cy, R * 0.68 * k, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(1.2, R * 0.05); ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.5 * k, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)"; ctx.beginPath(); ctx.arc(cx, cy, R * 0.18 * k, 0, Math.PI * 2); ctx.fill();
  }));
}
// FREIO (26/12, aprovado na prévia pelo usuário): a POÇA DE PICHE — preta, de borda
// ondulada, com um brilho. Só no chão e guardada pronta, igual ao Turbo (turboNoChao); por
// quadro, só as bolhas (poucas) e o piche em volta de quem está dentro
function desenharPoca(g, f) {
  const L = f.comprimento, W = f.largura, m = Math.min(L, W);
  const contorno = (k) => {   // (k px para dentro, puxando cada ponto para o meio)
    const c = Math.cos(f.angulo), s = Math.sin(f.angulo), fx = 1 - (2 * k) / L, fy = 1 - (2 * k) / W;
    const pts = f.poligono.map(([x, y]) => { const dx = x - f.origem[0], dy = y - f.origem[1], u = L / 2 + (dx * c + dy * s - L / 2) * fx, v = (-dx * s + dy * c) * fy; return [f.origem[0] + u * c - v * s, f.origem[1] + u * s + v * c]; });
    // (curva passando pelo meio de cada lado: a borda fica lisa mesmo de perto)
    const n = pts.length, meio = (i) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
    g.beginPath(); g.moveTo(...meio(0)); for (let i = 1; i <= n; i++) g.quadraticCurveTo(...pts[i % n], ...meio(i)); g.closePath();
  };
  g.save(); g.lineJoin = "round"; g.lineCap = "round";
  contorno(0); g.lineWidth = 5; g.strokeStyle = "rgba(0, 0, 0, 0.28)"; g.stroke(); g.fillStyle = "#17151a"; g.fill();
  contorno(Math.min(10, m * 0.09)); g.fillStyle = "#24212a"; g.fill();
  // o brilho: um risco comprido e um pingo, perto da borda de cima da tela
  const cima = Math.cos(f.angulo) >= 0 ? -1 : 1, v = cima * W * 0.3, ini = cima < 0 ? L / 2 - Math.min(L * 0.3, 150) : L / 2 + Math.min(L * 0.3, 150), dir = cima < 0 ? 1 : -1, r = Math.min(L * 0.32, 130);
  g.translate(...f.origem); g.rotate(f.angulo);
  g.strokeStyle = "rgba(190, 184, 210, 0.38)"; g.lineWidth = Math.max(2.5, Math.min(6, m * 0.04));
  g.beginPath(); g.moveTo(ini, v); g.quadraticCurveTo(ini + (dir * r) / 2, v + cima * W * 0.06, ini + dir * r, v); g.moveTo(ini + dir * (r + 16), v); g.lineTo(ini + dir * (r + 21), v); g.stroke();
  g.restore();
}
// os lugares das bolhas de uma poça: dentro dela e longe das paredes (feito uma vez)
const BOLHAS_DO_FREIO = new WeakMap();
function bolhasDaPoca(f, pista) {
  let lista = BOLHAS_DO_FREIO.get(f);
  if (lista) return lista;
  lista = [];
  const n = Math.max(3, Math.min(14, Math.round((f.comprimento * f.largura) / 5500))), c = Math.cos(f.angulo), s = Math.sin(f.angulo);
  for (let i = 0; i < n; i++) {
    const u = f.comprimento * (0.12 + 0.76 * ((i * 0.7549 + 0.2) % 1)), v = f.largura * 0.7 * (((i * 0.5698 + 0.55) % 1) - 0.5);
    const x = f.origem[0] + u * c - v * s, y = f.origem[1] + u * s + v * c;
    if (pista.pisos.some((q) => dentroDoPoligono(x, y, q)) && !pista.paredes.some((w) => pertoDaParede(x, y, w, 22))) lista.push([x, y, (i * 0.37) % 1, 0.8 + ((i * 0.53) % 1) * 0.5]);
  }
  BOLHAS_DO_FREIO.set(f, lista);
  return lista;
}
const pertoDaParede = (x, y, [x1, y1, x2, y2], r) => { const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) < r; };
function desenharFreios(ctx, lista, agora, vis, d, zoom) {
  for (const f of lista) {
    const [x, y] = f.origem, m = f.comprimento + f.largura;
    if (x + m < vis.x1 || x - m > vis.x2 || y + m < vis.y1 || y - m > vis.y2) continue;
    if (!(d && d.pisos && ctx.canvas && ctx.getTransform && turboNoChao(ctx, f, agora, d))) desenharPoca(ctx, f);
    if (zoom < 0.3) continue;   // (de longe as bolhas nem aparecem)
    ctx.lineWidth = 1.6;
    for (const [bx, by, fase, r] of bolhasDaPoca(f, d.pista)) {
      const k = (agora / 3200 + fase) % 1;
      ctx.strokeStyle = `rgba(165, 158, 185, ${(0.6 * (1 - k)).toFixed(2)})`; ctx.beginPath(); ctx.arc(bx, by, (2 + k * 7) * r, 0, Math.PI * 2); ctx.stroke();
    }
  }
}
// o piche em volta de quem está na poça (um desenho só para todas)
function pisadasNoPiche(ctx, sim, fracao, vis) {
  let tem = false;
  for (const b of sim.bolinhas) {
    if (!b.viva || !b.noFreio || b.voo) continue;
    const x = b.ax + (b.x - b.ax) * fracao, y = b.ay + (b.y - b.ay) * fracao;
    if (x < vis.x1 || x > vis.x2 || y < vis.y1 || y > vis.y2) continue;
    if (!tem) { tem = true; ctx.beginPath(); }
    ctx.moveTo(x + RAIO + 3.5, y); ctx.arc(x, y, RAIO + 3.5, 0, Math.PI * 2);
  }
  if (tem) { ctx.fillStyle = "#0c0b0e"; ctx.fill(); }
}
// o FREIO visto de cima (editor, miniaturas e o teste 2D do editor público)
export function desenharFreiosSimples(g, p) { for (const f of p.freios || []) desenharPoca(g, f); }
// BARREIRA (26/12, o desenho C escolhido pelo usuário): a CORTINA DE LUZ — faixas
// azul-claras no chão, cada vez mais fortes até a linha branca do campo — e, por
// cima das bolinhas, a cortina baixa e transparente; quem tenta voltar acende um
// clarão curto onde bateu. Só cores lisas (sem degradê nem sombra): leve por quadro.
const FAIXAS_DA_BARREIRA = 6, FUNDO_DA_BARREIRA = 48, CLARAO_DA_BARREIRA = 27;   // (px antes da linha; passos do clarão)
const COR_DA_BARREIRA = "120, 230, 255";
function faixasDaBarreira(g, fundo, meia) {
  const f = fundo / FAIXAS_DA_BARREIRA;
  for (let k = 0; k < FAIXAS_DA_BARREIRA; k++) { g.fillStyle = `rgba(${COR_DA_BARREIRA}, ${0.08 + k * 0.11})`; g.fillRect(-fundo + k * f, -meia, f, meia * 2); }
}
function desenharBarreiras(ctx, pista, sim, alto, agora, vis, parte) {
  pista.barreiras.forEach((q, i) => {
    const est = sim.barreiras && sim.barreiras[i], M = q.W / 2 + 80, [x, y] = q.centro;
    if ((est && est.caiu) || x + M < vis.x1 || x - M > vis.x2 || y + M < vis.y1 || y - M > vis.y2) return;
    comTremor(ctx, q.bloco, () => {
      const [ux, uy] = q.dir, h = q.W / 2 - ESPESSURA / 2;
      if (parte === "chao") {
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(uy, ux));
        faixasDaBarreira(ctx, FUNDO_DA_BARREIRA, h);
        ctx.fillStyle = "#d8f8ff"; ctx.fillRect(-1.5, -h, 3, h * 2);
        ctx.restore();
        return;
      }
      const [ox, oy] = alto(ALTURA_DAS_PECAS), ponto = (l) => [x - uy * l, y + ux * l], a = ponto(-h), b = ponto(h);
      ctx.fillStyle = `rgba(${COR_DA_BARREIRA}, 0.3)`;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0] + ox, b[1] + oy); ctx.lineTo(a[0] + ox, a[1] + oy); ctx.closePath(); ctx.fill();
      ctx.lineCap = "round"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(216, 248, 255, 0.95)";
      ctx.beginPath(); ctx.moveTo(a[0] + ox, a[1] + oy); ctx.lineTo(b[0] + ox, b[1] + oy); ctx.stroke();
      for (const t of est ? est.batidas : []) {
        const k = (agora - t.passo) / CLARAO_DA_BARREIRA;
        if (k < 0 || k >= 1) continue;
        const p = ponto(Math.max(-h, t.lado - 22)), r = ponto(Math.min(h, t.lado + 22));
        ctx.lineWidth = 8; ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * (1 - k)})`;
        ctx.beginPath(); ctx.moveTo(p[0] + ox * 0.5, p[1] + oy * 0.5); ctx.lineTo(r[0] + ox * 0.5, r[1] + oy * 0.5); ctx.stroke();
      }
    });
  });
}
// a mesma, vista de cima (editor, miniaturas e o teste 2D do editor público)
function desenharBarreirasSimples(g, p, z, sim) {
  (p.barreiras || []).forEach((q, i) => {
    if (sim && sim.barreiras && sim.barreiras[i] && sim.barreiras[i].caiu) return;
    const h = q.W / 2 - ESPESSURA / 2, e = Math.max(4, 2.5 / z);
    g.save(); g.translate(q.centro[0], q.centro[1]); g.rotate(Math.atan2(q.dir[1], q.dir[0]));
    faixasDaBarreira(g, FUNDO_DA_BARREIRA, h);
    g.fillStyle = "#d8f8ff"; g.fillRect(-e / 2, -h, e, h * 2);
    g.restore();
  });
}
// BOTÃO + PORTA (07/12, esboço aprovado pelo usuário): os dois em ÂMBAR (o azul e
// o rosa são do Portal). O botão é um disco baixo com o número: aceso (com
// brilho) até ser apertado; apertado, afunda e fica escuro, com uma onda de luz
// logo depois. A porta é uma parede âmbar da altura das peças (como as pás da
// Roleta), com as faixas escuras de "tábua" e o número em cima; escorrega com a
// física (a posição é a da física, com a fração do passo). Leve: poucos
// caminhos por peça e só as que aparecem na tela.
export const COR_DO_BOTAO = [255, 176, 32], COR_DO_BOTAO_APAGADO = [122, 76, 0];
const ALTURA_DO_BOTAO = 4, ONDA_DO_BOTAO = 36;   // (passos da onda de luz depois de apertado)
// naParede: null = os botões do CHÃO (o desenho com lateral, antes das bolinhas);
// um número = os botões que encostam numa parede, CHAPADOS (sem lateral, como
// vistos de cima) na altura da parede, depois das bolinhas
// comNumero: só no Teste do Editor (na corrida, sem números — como os portais; 07/12)
function desenharBotoes(ctx, pista, sim, alto, agora, vis, naParede, comNumero = false) {
  const chapado = naParede !== null;
  pista.botoes.forEach((u, i) => { if (!!u.naParede === chapado) comTremor(ctx, u.bloco, () => {
    const est = sim.botoes && sim.botoes[i];
    if (est && est.caiu) return;
    const [x, y] = u.centro, R = u.raio;
    if (x + R + 60 < vis.x1 || x - R - 60 > vis.x2 || y + R + 60 < vis.y1 || y - R - 60 > vis.y2) return;
    const t = est && est.apertado !== null ? agora - est.apertado : null, h = chapado ? naParede : t === null ? ALTURA_DO_BOTAO : ALTURA_DO_BOTAO * 0.25;
    const [ox, oy] = alto(h), cx = x + ox, cy = y + oy;
    if (chapado) {
      // a borda escura (um anel), sem lateral; apertado = a face escura
      ctx.fillStyle = css(misturar(COR_DO_BOTAO_APAGADO, PRETO, 0.3)); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    } else {
      // a base (anel escuro) no chão, a lateral e a face de cima
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)"; ctx.beginPath(); ctx.arc(x, y, R + 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = css(misturar(COR_DO_BOTAO_APAGADO, PRETO, 0.3)); ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
    }
    if (t === null) {
      const g = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 1.8);
      g.addColorStop(0, "rgba(255, 176, 32, 0.45)"); g.addColorStop(1, "rgba(255, 176, 32, 0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = css(t === null ? COR_DO_BOTAO : COR_DO_BOTAO_APAGADO); ctx.beginPath(); ctx.arc(cx, cy, R * 0.84, 0, Math.PI * 2); ctx.fill();
    if (t === null) { ctx.fillStyle = "rgba(255, 255, 255, 0.35)"; ctx.beginPath(); ctx.ellipse(cx - R * 0.25, cy - R * 0.3, R * 0.32, R * 0.18, -0.5, 0, Math.PI * 2); ctx.fill(); }
    if (comNumero) {
      ctx.fillStyle = t === null ? "rgba(59, 38, 0, 0.95)" : "rgba(217, 176, 112, 0.8)";
      ctx.font = `700 ${Math.round(R * (u.numero > 99 ? 0.62 : u.numero > 9 ? 0.8 : 0.95))}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(u.numero), cx, cy + R * 0.06);
    }
    if (t !== null && t < ONDA_DO_BOTAO) {
      const k = t / ONDA_DO_BOTAO;
      ctx.lineWidth = 4; ctx.strokeStyle = `rgba(255, 176, 32, ${1 - k})`; ctx.beginPath(); ctx.arc(cx, cy, R + 6 + k * R * 2.2, 0, Math.PI * 2); ctx.stroke();
    }
  }); });
}
// os 4 cantos da porta, já escorregada `deslize` px (a mesma conta de contornoDaPorta em blocos.js)
function cantosDaPortaNoDesenho(q, deslize) {
  const [ex, ey] = q.eixo, h = q.comprimento / 2, e = q.espessura / 2, cx = q.centro[0] + ex * deslize, cy = q.centro[1] + ey * deslize;
  return [[cx - ex * h + ey * e, cy - ey * h - ex * e], [cx + ex * h + ey * e, cy + ey * h - ex * e], [cx + ex * h - ey * e, cy + ey * h + ex * e], [cx - ex * h - ey * e, cy - ey * h + ex * e]];
}
const deslizeDaPorta = (est, fracao) => (est ? est.anterior + (est.deslize - est.anterior) * fracao : 0);
function desenharPortas(ctx, pista, sim, alto, fracao, vis, parte, comNumero = false) {
  pista.portas.forEach((q, i) => comTremor(ctx, q.bloco, () => {
    const est = sim.portas && sim.portas[i];
    if (est && est.caiu) return;
    const s = deslizeDaPorta(est, fracao), cx = q.centro[0] + q.eixo[0] * s, cy = q.centro[1] + q.eixo[1] * s, M = q.comprimento / 2 + 40;
    if (cx + M < vis.x1 || cx - M > vis.x2 || cy + M < vis.y1 || cy - M > vis.y2) return;
    const cantos = cantosDaPortaNoDesenho(q, s), caminho = (ox, oy) => { ctx.beginPath(); cantos.forEach(([x, y], k) => (k ? ctx.lineTo(x + ox, y + oy) : ctx.moveTo(x + ox, y + oy))); ctx.closePath(); };
    if (parte === "lado") {
      ctx.lineJoin = "round";
      ctx.fillStyle = "rgba(0, 0, 0, 0.3)"; caminho(...alto(-3)); ctx.fill();   // (a sombra no chão)
      for (let h = 0; h < ALTURA_DAS_PECAS; h += 2) { ctx.fillStyle = css(misturar(COR_DO_BOTAO_APAGADO, COR_DO_BOTAO, (h / ALTURA_DAS_PECAS) * 0.5)); caminho(...alto(h)); ctx.fill(); }
      return;
    }
    const [ox, oy] = alto(ALTURA_DAS_PECAS);
    ctx.fillStyle = css(COR_DO_BOTAO); caminho(ox, oy); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(122, 76, 0, 0.9)"; ctx.stroke();
    // as faixas de "tábua" atravessando a porta
    const [ex, ey] = q.eixo, n = Math.max(2, Math.round(q.comprimento / 40)), e = q.espessura / 2 - 2;
    ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0, 0, 0, 0.22)"; ctx.beginPath();
    for (let k = 1; k < n; k++) { const f = -q.comprimento / 2 + (k * q.comprimento) / n, px = cx + ox + ex * f, py = cy + oy + ey * f; ctx.moveTo(px + ey * e, py - ex * e); ctx.lineTo(px - ey * e, py + ex * e); }
    ctx.stroke();
    if (comNumero) {
      ctx.fillStyle = "rgba(59, 38, 0, 0.95)"; ctx.font = `700 ${Math.round(q.espessura * 0.9)}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(q.numero), cx + ox, cy + oy + 0.5);
    }
  }));
}
// BOTÃO + PORTA vistos de cima (editor, miniaturas e o teste 2D do editor
// público): o botão âmbar com o número e a porta âmbar (no teste, com a
// posição da física: sim e fracao)
export function desenharBotoesEPortasSimples(g, p, z, sim = null, fracao = 0) {
  desenharBarreirasSimples(g, p, z, sim);
  (p.portas || []).forEach((q, i) => {
    const est = sim && sim.portas && sim.portas[i];
    if (est && est.caiu) return;
    const c = cantosDaPortaNoDesenho(q, deslizeDaPorta(est, fracao));
    g.beginPath(); c.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.fillStyle = css(COR_DO_BOTAO); g.fill(); g.lineJoin = "round"; g.lineWidth = Math.max(2, 1.2 / z); g.strokeStyle = css(COR_DO_BOTAO_APAGADO); g.stroke();
  });
  (p.botoes || []).forEach((u, i) => {
    const est = sim && sim.botoes && sim.botoes[i];
    if (est && est.caiu) return;
    const [x, y] = u.centro, R = Math.max(u.raio, 3 / z), ap = !!(est && est.apertado !== null);
    g.fillStyle = "#59606f"; g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
    g.fillStyle = css(ap ? COR_DO_BOTAO_APAGADO : COR_DO_BOTAO); g.beginPath(); g.arc(x, y, R * 0.8, 0, Math.PI * 2); g.fill();
    if (R * z > 9 && u.numero !== undefined) {   // (a miniatura da biblioteca não tem número)
      g.fillStyle = ap ? "rgba(217, 176, 112, 0.8)" : "#3b2600"; g.font = `700 ${Math.round(R * (u.numero > 99 ? 0.62 : u.numero > 9 ? 0.8 : 0.95))}px system-ui, sans-serif`;
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(u.numero), x, y + R * 0.06);
    }
  });
}
// CAIXA (29/11): um caixote de madeira (tábuas e o "X" do reforço) com
// relevo; quebrada, some (os pedaços são desenhados em desenharPedacos)
const ALTURA_DA_CAIXA = 18, MADEIRA = [192, 132, 67], MADEIRA_ESCURA = [122, 74, 34];
function desenharCaixas(ctx, pista, sim, alto, vis, parte, d) {
  const lista = pista.caixas || [];
  lista.forEach((c, i) => comTremor(ctx, c.bloco, () => {
    if (sim.caixas && sim.caixas[i] && (sim.caixas[i].quebrou !== null || sim.caixas[i].caiu)) return;
    const [x, y] = c.centro, h = c.lado / 2, m = h * 1.5 + 30;
    if (x + m < vis.x1 || x - m > vis.x2 || y + m < vis.y1 || y - m > vis.y2) return;
    if (c.fixa) return desenharQuadrado(ctx, c, alto, parte, d);
    const quadrado = (ox, oy) => { ctx.save(); ctx.translate(x + ox, y + oy); ctx.rotate(c.angulo || 0); ctx.beginPath(); caminhoArredondado(ctx, -h, -h, h * 2, h * 2, Math.min(6, h * 0.12)); };
    if (parte === "lado") {
      for (let a = 0; a < ALTURA_DA_CAIXA; a += 2) {
        const [ox, oy] = alto(a);
        quadrado(ox, oy); ctx.fillStyle = d && d.arte && d.arte.caixa_lado ? arteNaAltura(ctx, d.arte.caixa_lado, a / ALTURA_DA_CAIXA, 0.4) : css(misturar(MADEIRA_ESCURA, MADEIRA, (a / ALTURA_DA_CAIXA) * 0.4)); ctx.fill(); ctx.restore();
      }
      return;
    }
    const [ox, oy] = alto(ALTURA_DA_CAIXA);
    quadrado(ox, oy);
    const arteDaCaixa = d.arte && d.arte.caixa;
    if (arteDaCaixa) { ctx.clip(); ctx.drawImage(arteNoTamanho(ctx, arteDaCaixa, h * 2), -h, -h, h * 2, h * 2); ctx.restore(); return; }   // ARTE EXTERNA
    ctx.fillStyle = css(MADEIRA); ctx.fill();
    ctx.lineWidth = Math.max(2, h * 0.08); ctx.strokeStyle = css(MADEIRA_ESCURA); ctx.stroke();
    // as tábuas e o reforço em X
    const b = h * 0.78;
    ctx.lineWidth = Math.max(1, h * 0.035); ctx.strokeStyle = css(MADEIRA_ESCURA, 0.55);
    ctx.beginPath(); for (const f of [-0.33, 0.33]) { ctx.moveTo(-b, f * h * 2 * 0.75); ctx.lineTo(b, f * h * 2 * 0.75); } ctx.stroke();
    ctx.lineWidth = Math.max(2, h * 0.14); ctx.strokeStyle = css(misturar(MADEIRA, MADEIRA_ESCURA, 0.35));
    ctx.beginPath(); ctx.moveTo(-b, -b); ctx.lineTo(b, b); ctx.moveTo(b, -b); ctx.lineTo(-b, b); ctx.stroke();
    ctx.lineWidth = Math.max(2, h * 0.1); ctx.strokeStyle = css(misturar(MADEIRA, BRANCO, 0.15), 0.9);
    ctx.beginPath(); caminhoArredondado(ctx, -b, -b, b * 2, b * 2, 3); ctx.stroke();
    ctx.restore();
  }));
}
// O QUADRADO do BATTLE ROYALE (12/12): a caixa que não quebra, nas cores das
// paredes do tema. Leve: de longe só o contorno e o topo
const alturaDoQuadrado = (c) => Math.max(26, c.lado * 0.06);   // (o gigante é mais alto)
function desenharQuadrado(ctx, c, alto, parte, d) {
  const h = c.lado / 2, alt = alturaDoQuadrado(c), T = ctx.getTransform(), naTelaPx = c.lado * Math.hypot(T.a, T.b), p = d.paleta, co = Math.cos(c.angulo), si = Math.sin(c.angulo);
  const caminho = ([ox, oy], q) => {
    const x = c.centro[0] + ox, y = c.centro[1] + oy;
    ctx.beginPath();
    for (const [u, v] of [[-q, -q], [q, -q], [q, q], [-q, q]]) ctx.lineTo(x + u * co - v * si, y + u * si + v * co);
    ctx.closePath();
  };
  ctx.lineJoin = "round";
  if (parte === "lado") {
    if (naTelaPx < 14) return;
    caminho([d.L[0] * alt * 0.6, d.L[1] * alt * 0.6], h + 4); ctx.fillStyle = "rgba(0, 0, 0, 0.28)"; ctx.fill();   // (a sombra no chão)
    ctx.fillStyle = css(p.paredeLado);
    const passo = naTelaPx < 60 ? alt : Math.max(3, 1.5 * c.lado / naTelaPx);
    for (let a = 0; a < alt; a += passo) { caminho(alto(a), h); ctx.fill(); }
    return;
  }
  const em = alto(alt);
  caminho(em, h); ctx.fillStyle = css(p.paredeTopo); ctx.fill();
  if (naTelaPx < 14) return;
  ctx.lineWidth = 4; ctx.strokeStyle = css(misturar(p.paredeTopo, PRETO, 0.35)); ctx.stroke();
  caminho(em, Math.max(h * 0.72, h - 60)); ctx.fillStyle = css(misturar(p.paredeTopo, PRETO, 0.12)); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = css(p.paredeBorda, 0.7); ctx.stroke();
}
// Os PEDAÇOS da caixa: voando (sobem e descem, por cima de tudo), no chão
// (madeira com borda escura) e, no fim, o fade de 0,5 s; quem caiu fora do
// piso encolhe e some (cai da pista)
const ALTURA_DO_PEDACO = 8, VOO_DO_PEDACO = 60, FADE_DO_PEDACO = 30, QUEDA_DO_PEDACO = 40;
function desenharPedacos(ctx, sim, fracao, agora, alto, vis, d) {
  const arteTopo = d && d.arte && d.arte.caixa, arteLado = d && d.arte && (d.arte.caixa_lado || d.arte.caixa);
  for (const p of sim.pedacos) {
    let alfa = 1, esc = 1, sobe = 0;
    if (p.sumiu !== null) { alfa = 1 - (agora - p.sumiu) / FADE_DO_PEDACO; if (alfa <= 0) continue; }
    if (p.caiu !== null) { const t = (agora - p.caiu) / QUEDA_DO_PEDACO; if (t >= 1) continue; alfa = 1 - t; esc = 1 - 0.5 * t; sobe = -40 * t; }
    const voando = p.caiu === null && agora < p.cai;
    if (voando) { const f = Math.max(0, Math.min(1, (agora - p.inicio) / Math.max(1, p.cai - p.inicio))); sobe = VOO_DO_PEDACO * 4 * f * (1 - f); esc = 1 + 0.3 * (sobe / VOO_DO_PEDACO); }
    const parado = p.corpo === null;
    const x = parado ? p.x : p.ax + (p.x - p.ax) * fracao, y = parado ? p.y : p.ay + (p.y - p.ay) * fracao, g = p.g;
    if (x + 120 < vis.x1 || x - 120 > vis.x2 || y + 120 < vis.y1 || y - 120 > vis.y2) continue;
    const forma = (ox, oy) => { ctx.save(); ctx.translate(x + ox, y + oy); ctx.rotate(g); ctx.scale(esc, esc); ctx.beginPath(); p.forma.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); };
    ctx.globalAlpha = Math.max(0, alfa);
    if (voando) { ctx.fillStyle = "rgba(0, 0, 0, 0.22)"; forma(0, 0); ctx.fill(); ctx.restore(); }
    for (let a = 0; a < ALTURA_DO_PEDACO; a += 2) { const [ox, oy] = alto(a + sobe); forma(ox, oy); ctx.fillStyle = arteLado ? padraoDaArte(ctx, arteEscura(arteLado, 0.45)) : css(MADEIRA_ESCURA); ctx.fill(); ctx.restore(); }
    const [ox, oy] = alto(ALTURA_DO_PEDACO + sobe);
    forma(ox, oy); ctx.fillStyle = arteTopo ? padraoDaArte(ctx, arteTopo) : css(MADEIRA); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = css(MADEIRA_ESCURA); ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
    ctx.globalAlpha = 1;
  }
}
// ROLETA: o rotor no giro da física (interpolado entre os passos). "lado":
// a espessura das pás (embaixo das bolinhas); "topo": a face de cima
function desenharRotor(ctx, r, d, fracao, alto, parte) {
  const p = d.paleta, v = d.visual, a0 = (r.anterior ?? 0) + ((r.angulo ?? 0) - (r.anterior ?? 0)) * fracao;
  const pecas = (ox, oy) => {
    ctx.beginPath();
    for (let j = 0; j < r.pas; j++) {
      const a = a0 + (j * Math.PI * 2) / r.pas, c = Math.cos(a), s = Math.sin(a);
      ctx.moveTo(r.centro[0] + c * r.cubo + ox, r.centro[1] + s * r.cubo + oy); ctx.lineTo(r.centro[0] + c * r.braco + ox, r.centro[1] + s * r.braco + oy);
    }
    ctx.stroke();
    ctx.beginPath(); ctx.arc(r.centro[0] + ox, r.centro[1] + oy, r.cubo, 0, Math.PI * 2); ctx.fill();
  };
  ctx.lineCap = "round"; ctx.lineWidth = r.espessura;
  if (parte === "lado") {
    for (let h = 0; h < ALTURA_DAS_PECAS; h += 2) {
      const [ox, oy] = alto(h), cor = d.arte && d.arte.parede_lado ? arteNaAltura(ctx, d.arte.parede_lado, h / ALTURA_DAS_PECAS, 0.4) : css(misturar(p.paredeLado, p.paredeTopo, (h / ALTURA_DAS_PECAS) * 0.35));
      ctx.strokeStyle = cor; ctx.fillStyle = cor; pecas(ox, oy);
    }
    return;
  }
  const [ox, oy] = alto(ALTURA_DAS_PECAS);
  if (d.arte && d.arte.rotor) { ctx.strokeStyle = ctx.fillStyle = padraoDaArte(ctx, d.arte.rotor); }   // ARTE EXTERNA
  else { ctx.strokeStyle = css(p.paredeTopo); ctx.fillStyle = css(misturar(p.paredeTopo, BRANCO, 0.1)); }
  pecas(ox, oy);
  ctx.lineWidth = Math.max(1.2, r.espessura * 0.22); ctx.strokeStyle = css(p.paredeBorda, 0.6);
  ctx.beginPath(); ctx.arc(r.centro[0] + ox, r.centro[1] + oy, r.cubo * 0.55, 0, Math.PI * 2); ctx.stroke();
}
// CANHÃO (refeito em 28/11, pedido do usuário: nas artes da pista): o cano é
// feito como as paredes e os pinos — lateral empilhada (relevo) na cor da
// lateral da parede, face de cima na cor da parede com o fio de acabamento,
// anéis e boca na cor dos pinos e a culatra com o topo de um pino. Afina da
// culatra até a boca. disparo: passos desde o último tiro (clarão curto)
// parte: "corpo" (tudo menos o clarão), "clarao" (só ele) ou nada = tudo
// (o tiro do CANHÃO sai da altura da boca: o eixo dela (36) menos o raio da bolinha)
function marcasDoPouso() {
  // (28/11: as marcas ficaram sujas demais; agora é uma marca BEM LEVE: o
  // chão um pouco mais escuro e gasto onde as bolinhas caem)
  if (marcasDoPouso.c) return marcasDoPouso.c;
  const W = 640, H = 420, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d"), sorte = sorteador(17);
  const fundo = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, H / 2);
  fundo.addColorStop(0, "rgba(0, 0, 0, 0.22)"); fundo.addColorStop(0.6, "rgba(0, 0, 0, 0.11)"); fundo.addColorStop(1, "rgba(0, 0, 0, 0)");
  g.save(); g.translate(W / 2, H / 2); g.scale(W / H, 1); g.translate(-W / 2, -H / 2);
  g.fillStyle = fundo; g.fillRect(0, 0, W, H); g.restore();
  const normal = () => (sorte() + sorte() + sorte() - 1.5) / 1.5;
  for (let i = 0; i < 40; i++) {
    const x = W / 2 + normal() * W * 0.3, y = H / 2 + normal() * H * 0.28;
    g.fillStyle = `rgba(0, 0, 0, ${0.04 + sorte() * 0.06})`;
    g.beginPath(); g.arc(x, y, 3 + sorte() * 5, 0, Math.PI * 2); g.fill();
  }
  marcasDoPouso.c = c;
  return c;
}
function desenharPouso(d, ctx, c) {
  const L = c.velocidade * 30 * c.duracao, x = c.de[0] + c.dir[0] * L, y = c.de[1] + c.dir[1] * L;
  const m = (d.arte && d.arte.pouso) || marcasDoPouso(), w = 640 * 0.62, h = 420 * 0.62;   // (a arte do pouso fica no mesmo tamanho)
  ctx.save();
  // (só no chão: recorta pelos pisos perto do pouso; a mancha começa logo
  // depois da beirada da plataforma, onde a bolinha bate primeiro)
  const caixa = { x1: x - w, y1: y - w, x2: x + w, y2: y + w };
  caminhoDosPisos(ctx, d.pisos.filter((_, i) => perto(caixa, d.caixasDosPisos[i].x1, d.caixasDosPisos[i].y1, d.caixasDosPisos[i].x2, d.caixasDosPisos[i].y2)));
  ctx.clip();
  ctx.translate(x, y); ctx.rotate(Math.atan2(c.dir[1], c.dir[0]));
  ctx.drawImage(d.arte && d.arte.pouso ? arteNoTamanho(ctx, m, w) : m, -60, -h / 2, w, h);
  ctx.restore();
}
// FINAL: ARCO: duas colunas altas e a faixa quadriculada por cima, ligando as duas
function desenharArco(ctx, arco, d, alto) {
  const arteColuna = d.arte && d.arte.arco_coluna;
  const p = d.paleta, H = Math.max(40, ALTURA_DAS_PECAS * 5), [ax, ay] = arco.a, [bx, by] = arco.b;
  for (let h = 0; h <= H; h += 2) {
    const [ox, oy] = alto(h);
    ctx.fillStyle = arteColuna ? arteNaAltura(ctx, arteColuna, h / H) : css(misturar(p.paredeLado, p.paredeTopo, (h / H) * 0.5));
    for (const [x, y] of [[ax, ay], [bx, by]]) { ctx.beginPath(); ctx.arc(x + ox, y + oy, 16, 0, Math.PI * 2); ctx.fill(); }
  }
  const [ox, oy] = alto(H), l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l, n = Math.max(2, Math.round(l / 18)), q = l / n;
  if (d.arte && d.arte.chegada) {   // ARTE EXTERNA: a faixa do alto com a imagem da chegada
    const img = d.arte.chegada, w = (img.width * 18) / img.height;
    ctx.save(); ctx.translate(ax + ox, ay + oy); ctx.rotate(Math.atan2(uy, ux));
    ctx.beginPath(); ctx.rect(0, -9, l, 18); ctx.clip();
    const red = arteNoTamanho(ctx, img, w);
    for (let x = 0; x < l; x += w) ctx.drawImage(red, x, -9, w, 18);
    ctx.restore();
  } else
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    ctx.fillStyle = (i + j) % 2 ? "#111114" : "#f4f4f5";
    const x = ax + ox + ux * q * i - uy * 9 * (j ? 1 : -1) * 0 , y = ay + oy + uy * q * i;
    const px = -uy * 9, py = ux * 9, sx = j ? 0 : -1;
    ctx.beginPath();
    ctx.moveTo(x + px * sx, y + py * sx); ctx.lineTo(x + ux * q + px * sx, y + uy * q + py * sx);
    ctx.lineTo(x + ux * q + px * (sx + 1), y + uy * q + py * (sx + 1)); ctx.lineTo(x + px * (sx + 1), y + py * (sx + 1)); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = arteColuna ? padraoDaArte(ctx, arteColuna) : css(p.paredeTopo);
  for (const [x, y] of [[ax, ay], [bx, by]]) { ctx.beginPath(); ctx.arc(x + ox, y + oy, 16, 0, Math.PI * 2); ctx.fill(); }
}
// A LINHA DE CHEGADA: quadradinhos de ~16 px em FAIXAS. 4 FAIXAS (03/12, pedido
// do usuário — eram 2: uma antes e uma depois da linha): a de antes + 3 para
// DENTRO do bloco (depois da linha); os quadrados continuam do mesmo tamanho.
// (o mesmo desenho no jogo, no editor e no teste do público)
// atras = o FINAL: ARCO (a linha no fim do chão): as faixas a mais vão para TRÁS,
// em cima do chão dele, em vez de ficarem penduradas depois da linha (o usuário, 03/12)
export function desenharFaixasDaChegada(ctx, [x1, y1, x2, y2], atras = false, arte = null) {
  const l = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.round(l / 16)), ux = (x2 - x1) / l, uy = (y2 - y1) / l;
  const q = l / n, vx = -uy * q, vy = ux * q;
  if (arte) {   // ARTE EXTERNA: a imagem cobre as 4 faixas e se repete ao longo da linha
    const alt = 4 * q, y0 = (atras ? 0 : -3) * q, w = (arte.width * alt) / arte.height;
    ctx.save(); ctx.translate(x1, y1); ctx.rotate(Math.atan2(uy, ux));
    ctx.beginPath(); ctx.rect(0, y0, l, alt); ctx.clip();
    const img = arteNoTamanho(ctx, arte, w);
    for (let x = 0; x < l; x += w) ctx.drawImage(img, x, y0, w, alt);
    ctx.restore();
    return;
  }
  // (k = a faixa: −1 = logo depois da linha, 0 = logo antes; vx/vy aponta para trás)
  // (no Arco as 4 ficam TODAS antes da linha, no chão: a que passava da ponta ficava
  // por cima da lateral da plataforma no 3D e parecia uma 2ª faixa embaixo — o usuário, 03/12)
  const faixas = atras ? [0, 1, 2, 3] : [-3, -2, -1, 0];
  // (no Arco a do chão é mais ESCURA, a 80%: a faixa do alto, entre as colunas, se
  // confundia com ela no 3D — sugestão do usuário, 03/12)
  const claro = atras ? "rgba(140, 140, 150, 0.8)" : "#f4f4f5", escuro = atras ? "rgba(28, 28, 32, 0.8)" : "#111114";   // (4 faixas, as 2 novas para dentro do Final — 03/12)
  for (let i = 0; i < n; i++) for (const k of faixas) {
    ctx.fillStyle = (((i + k) % 2) + 2) % 2 ? claro : escuro;
    const ox = x1 + ux * q * i + vx * k, oy = y1 + uy * q * i + vy * k;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + ux * q, oy + uy * q); ctx.lineTo(ox + ux * q + vx, oy + uy * q + vy); ctx.lineTo(ox + vx, oy + vy); ctx.closePath(); ctx.fill();
  }
}
// QUEDAS: a bolinha que passou da beirada continua um pouco para fora,
// desce até o cenário (pela inclinação da câmera, para baixo na tela) e
// escurece até sumir. Quem cai pelo lado de TRÁS é desenhado antes da
// plataforma (ela esconde a bolinha, como de verdade); quem cai pelo lado da
// FRENTE (indo para onde a câmera vê a lateral), depois dela — antes, essa
// também sumia por baixo da pista e não parecia cair (usuário, 28/11).
const DURACAO_DA_QUEDA = 1.1;  // s (do relógio da física)
// FRENTE OU TRÁS, pela GEOMETRIA (28/11): antes era pela velocidade, e quem
// saía pela borda de dentro de uma curva sem parede (andando quase paralelo
// à borda) era dado como "de trás" e sumia por baixo da pista. A bolinha que
// desce aparece deslocada para baixo e para a direita na tela; a plataforma
// só a esconde se houver piso nesse sentido, logo depois dela.
function caiPelaFrente(sim, q, v) {
  const l = Math.hypot(v.lateral, v.camera) || 1, ux = v.lateral / l, uy = v.camera / l;
  for (let s = 6; s <= 150; s += 12) if (emCimaDoPiso(sim, q.x + ux * s, q.y + uy * s)) return false;
  return true;
}
// Onde está (no mundo, já com a altura) e quão visível está quem caiu: a
// MESMA conta para o desenho da bolinha e para o NOME que acompanha a queda
// (cima/corrida.js — pedido do usuário, 30/11). null = a queda já acabou.
export function posicaoDaQueda(d, sim, q, fracao = 0) {
  const t = Math.max(0, (sim.passos + fracao - q.passo) / 60);
  if (t > DURACAO_DA_QUEDA) return null;
  const v = d.visual, desce = 0.5 * 600 * t * t;  // px (a "gravidade" da queda, só no desenho)
  const h = alturaDoQuadro - desce, ox = -v.lateral * h, oy = -v.camera * h;
  const anda = t * (1 - 0.2 * Math.min(1, t / DURACAO_DA_QUEDA)), x0 = q.ax ?? q.x, y0 = q.ay ?? q.y;
  // (fica inteira no começo da queda e some no fim)
  return { x: x0 + q.vx * anda + ox, y: y0 + q.vy * anda + oy, h, alfa: Math.max(0, Math.min(1, 1.6 * (1 - t / DURACAO_DA_QUEDA))) };
}
function desenharQuedas(d, ctx, sim, alto, frente, fracao = 0) {
  const v = d.visual;
  for (const q of sim.quedas) {
    // SEM TRAVADINHA (30/11, visto pelo usuário e medido): a queda continua de
    // onde a bolinha estava DESENHADA (as vivas são desenhadas um passo atrás:
    // ax → x), com a fração do passo e na mesma velocidade, freando aos poucos
    // (antes: pulava 1 passo à frente, ficava parada até o passo seguinte e
    // caía para 60% da velocidade de uma vez — a 144 Hz, quadros com 0 px)
    if ((sim.passos + fracao - q.passo) / 60 > DURACAO_DA_QUEDA) continue;
    if (q.frente === undefined) q.frente = !caiuComOBloco(d, q) && caiPelaFrente(sim, q, v);
    // (09/12, visto pelo usuário: quem cai pela frente e, descendo, passa por cima de
    // OUTRA pista — que está mais perto da câmera — aparecia por cima dela; já
    // abaixo do chão e com chão no ponto em que é desenhada = vai para trás da
    // plataforma até o fim da queda, e a pista a cobre)
    const p = posicaoDaQueda(d, sim, q, fracao);
    if (!p) continue;
    if (q.frente && !q.paraTras && p.h < 0 && emCimaDoPiso(sim, p.x, p.y)) q.paraTras = true;
    if ((q.frente && !q.paraTras) !== frente) continue;
    if (d.sumiramNoAr && d.sumiramNoAr.has(q.id)) continue;   // (CHOQUE NO AR: já sumiu no fade)
    const b = sim.bolinhas[q.id];
    const { x, y } = p;
    ctx.globalAlpha = p.alfa;
    // (no giro em que estava — pedido do usuário, 30/11: caía "de pé", na
    // posição original da skin; a luz fica parada por cima, como nas vivas)
    ctx.save(); ctx.translate(x, y); if (v.giro === "motor") ctx.rotate(b.g || 0);
    ctx.drawImage(adesivoDaSkin(b.skin), -raioDoQuadro, -raioDoQuadro, raioDoQuadro * 2, raioDoQuadro * 2);
    ctx.restore();
    ctx.drawImage(luzDaBolinha, x - raioDoQuadro, y - raioDoQuadro, raioDoQuadro * 2, raioDoQuadro * 2);
    ctx.globalAlpha = 1;
  }
}

// A PAREDE DA MORTE (28/11, pedido do usuário): a bolinha que ela pega fica
// VERMELHO-ESCURA logo (em ~0,15 s) e some num fade de DURACAO_DA_MORTE s
// SEM TRAVAR NA CÂMERA LENTA (01/12, visto pelo usuário): o tempo do fade e da
// chegada conta com a fração do passo (antes só os passos inteiros: a 20%,
// um degrau a cada ~5 quadros) e começa de onde a bolinha estava DESENHADA
// (as vivas vão um passo atrás: ax → x). posicaoDaMorte/posicaoDaChegada são
// a MESMA conta para a bolinha e para o NOME que some junto (cima/corrida.js).
const DURACAO_DA_MORTE = 0.7;
export function posicaoDaMorte(sim, m, fracao = 0) {
  const t = Math.max(0, (sim.passos + fracao - m.passo) / 60);
  if (t > DURACAO_DA_MORTE) return null;
  const b = sim.bolinhas[m.id];
  return { x: b.ax ?? m.x, y: b.ay ?? m.y, g: b.ag ?? m.g, alfa: 1 - t / DURACAO_DA_MORTE, vermelho: Math.min(1, t / 0.15) };
}
function desenharMortes(ctx, sim, bx, by, gira, vis, fracao) {
  for (let i = sim.mortes.length - 1; i >= 0; i--) {
    const m = sim.mortes[i], p = posicaoDaMorte(sim, m, fracao);
    if (!p) break;   // (em ordem: as de antes já sumiram)
    const x = p.x + bx, y = p.y + by;
    if (x < vis.x1 - 40 || x > vis.x2 + 40 || y < vis.y1 - 40 || y > vis.y2 + 40) continue;
    const b = sim.bolinhas[m.id];
    ctx.globalAlpha = p.alfa;
    ctx.save(); ctx.translate(x, y); if (gira) ctx.rotate(p.g || 0);
    ctx.drawImage(adesivoDaSkin(b.skin), -raioDoQuadro, -raioDoQuadro, raioDoQuadro * 2, raioDoQuadro * 2);
    ctx.restore();
    ctx.fillStyle = `rgba(70, 4, 8, ${0.82 * p.vermelho})`;
    ctx.beginPath(); ctx.arc(x, y, raioDoQuadro, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(luzDaBolinha, x - raioDoQuadro, y - raioDoQuadro, raioDoQuadro * 2, raioDoQuadro * 2);
  }
  ctx.globalAlpha = 1;
}
const DURACAO_DA_CHEGADA = 0.35;  // s (do relógio da física)
export function posicaoDaChegada(sim, b, fracao = 0) {
  const c = b.chegada;
  if (!c) return null;
  const t = Math.max(0, (sim.passos + fracao - c.passo) / 60);
  if (t > DURACAO_DA_CHEGADA) return null;
  const k = 1 - t / DURACAO_DA_CHEGADA;
  return { x: (b.ax ?? b.x) + c.vx * t, y: (b.ay ?? b.y) + c.vy * t, g: b.g, alfa: k * k };
}
function desenharChegadas(ctx, sim, bx, by, gira, fracao) {
  for (let i = sim.chegaram.length - 1; i >= 0; i--) {
    const b = sim.chegaram[i];
    if (!b.chegada) continue;
    const p = posicaoDaChegada(sim, b, fracao);
    if (!p) break;   // (em ordem de chegada: as de antes já sumiram)
    const x = p.x + bx, y = p.y + by;
    ctx.globalAlpha = p.alfa;
    // (no giro em que estava: sem isso a skin voltava para a posição original)
    ctx.save(); ctx.translate(x, y); if (gira) ctx.rotate(p.g || 0);
    ctx.drawImage(adesivoDaSkin(b.skin), -raioDoQuadro, -raioDoQuadro, raioDoQuadro * 2, raioDoQuadro * 2);
    ctx.restore();
    ctx.drawImage(luzDaBolinha, x - raioDoQuadro, y - raioDoQuadro, raioDoQuadro * 2, raioDoQuadro * 2);
  }
  ctx.globalAlpha = 1;
}

// ---------- A pista PEQUENA (cartões da seleção e do editor) ----------
// O desenhinho de cada pista no cartão: o piso, as paredes, os pinos, os
// turbos e a porteira, nas cores do tema (de cima, sem relevo). Usado na
// seleção de pistas e no editor
// SEMPRE A PISTA INTEIRA (02/12, pedido do usuário: "queria que sempre fosse
// inteira em todos os lugares" — no painel a foto serve para conferir se
// desenharam algo com os blocos, e o meio não aparecia). Até 02/12, pista longa
// mostrava só o COMEÇO, uma barra "/" e o FINAL (28/11); saiu: a inteira é até
// mais leve (desenha uma vez, a cortada desenhava duas).
const MINIATURAS = new Map(), IDS_DAS_MINIATURAS = new WeakMap();
const LIMITE_DE_MINIATURAS = 64, LIMITE_DE_PIXELS_DAS_MINIATURAS = 4_000_000;
const MINIMO_DE_SEGMENTOS_PARA_CACHE = 1_000;
let proximaMiniatura = 0, pixelsDasMiniaturas = 0;
// (02/12) Nos cartões, a tela acabou de ser limpa. Se voltamos à mesma
// definição (ou à mesma geometria já montada), basta copiar o desenho pronto.
export function desenharPistaPequena(g, p, w, h, margem, definicao = null) {
  // Nas pistas pequenas, desenhar direto custa menos que copiar o primeiro quadro.
  if (definicao === null || p.paredes.length < MINIMO_DE_SEGMENTOS_PARA_CACHE ||
      g.canvas.width !== w || g.canvas.height !== h || !(w * h) || w * h > LIMITE_DE_PIXELS_DAS_MINIATURAS) {
    return pintarPistaPequena(g, p, w, h, margem);
  }
  let id = definicao;
  if (typeof definicao === "object") {
    if (!IDS_DAS_MINIATURAS.has(definicao)) IDS_DAS_MINIATURAS.set(definicao, ++proximaMiniatura);
    id = [IDS_DAS_MINIATURAS.get(definicao)];   // (lista: não se confunde com quem passar um número)
  }
  // A mesma definição pode ter outra caixa conforme o número de bolinhas na largada.
  const { x1, y1, x2, y2 } = p.caixa;
  const chave = JSON.stringify([id, p.jogo, p.tema || "classico", x1, y1, x2, y2, w, h, margem]);
  const pronta = MINIATURAS.get(chave);
  if (pronta) {
    MINIATURAS.delete(chave); MINIATURAS.set(chave, pronta);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(pronta, 0, 0);
    return;
  }
  pintarPistaPequena(g, p, w, h, margem);
  while (MINIATURAS.size && (MINIATURAS.size >= LIMITE_DE_MINIATURAS || pixelsDasMiniaturas + w * h > LIMITE_DE_PIXELS_DAS_MINIATURAS)) {
    const [antiga, tela] = MINIATURAS.entries().next().value;
    pixelsDasMiniaturas -= tela.width * tela.height;
    MINIATURAS.delete(antiga);
    tela.width = 0; tela.height = 0;
  }
  const tela = document.createElement("canvas");
  tela.width = w; tela.height = h;
  // Guarda a miniatura pronta em memória da CPU. Se o destino também estiver
  // na CPU, as próximas cópias não esperam pela GPU.
  tela.getContext("2d", { willReadFrequently: true }).drawImage(g.canvas, 0, 0);
  MINIATURAS.set(chave, tela);
  pixelsDasMiniaturas += w * h;
}
function pintarPistaPequena(g, p, w, h, margem) {
  const paleta = paletaDoTema(p.tema || "classico"), c = p.caixa;
  const z = Math.min((w - margem * 2) / (c.x2 - c.x1), (h - margem * 2) / (c.y2 - c.y1));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = css(paleta.terreno); g.fillRect(0, 0, w, h);
  g.setTransform(z, 0, 0, z, w / 2 - ((c.x1 + c.x2) / 2) * z, h / 2 - ((c.y1 + c.y2) / 2) * z);
  desenharMiniatura(g, p, paleta, z);
}
// BUMPER e CAIXA simples (miniaturas e editor): o bumper (anel + miolo rosa)
// e a caixa (madeira com o X); comArea = o círculo tracejado da área dos
// pedaços em volta da caixa (só no editor)
// O PORTAL visto de cima (editor e miniaturas): o oval atravessando o
// corredor, com as ondas (segundos: elas andam; sem: paradas) e a borda.
// acesa = o rosa que vai receber outro (arrastando um rosa por cima dele)
export function desenharPortaisSimples(g, p, z, segundos = null, acesa = null, comSeta = true) {
  const lista = [...(p.portais || (p.portal ? [p.portal] : [])).map((o) => [o, COR_DO_PORTAL.azul, false]),   // (p.portal: a miniatura da biblioteca, um bloco só)
                  ...(p.saidasDePortal || []).map((o) => [o, COR_DO_PORTAL.rosa, true])];
  for (const [o, cor, sai] of lista) {
    // (02/12, pedido do usuário: o azul é um MEIO-CÍRCULO — virado para quem
    // chega, a reta dele no portão — e o rosa um CÍRCULO inteiro)
    const [ux, uy] = o.dir, b = o.W / 2, a = sai ? b : Math.min(b, PORTAL.antes - 4), t = segundos === null ? 0.3 : segundos;
    const forma = (f, extra = 0) => { g.beginPath(); if (sai) g.ellipse(0, 0, Math.max(0.5, a * f + extra), Math.max(0.5, b * f + extra), 0, 0, Math.PI * 2); else { g.ellipse(0, 0, Math.max(0.5, a * f + extra), Math.max(0.5, b * f + extra), 0, Math.PI / 2, Math.PI * 1.5); g.closePath(); } };
    g.save(); g.translate(o.centro[0], o.centro[1]); g.rotate(Math.atan2(uy, ux));
    g.fillStyle = cor; g.strokeStyle = cor;
    g.globalAlpha = 0.3; forma(1); g.fill();
    g.lineWidth = Math.max(3, 1.2 / z);
    for (let k = 0; k < ONDAS_DO_PORTAL; k++) {
      let f = (t * 0.6 + k / ONDAS_DO_PORTAL) % 1;
      if (!sai) f = 1 - f;
      g.globalAlpha = sai ? 1 - f : f; forma(f); g.stroke();
    }
    g.globalAlpha = 1; g.lineWidth = Math.max(5, 2.2 / z); forma(1); g.stroke();
    // o ROSA mostra para que LADO as bolinhas saem (02/12, pedido do usuário): uma
    // seta do lado de fora do círculo, na direção do giro dele
    if (sai && comSeta) {
      const L = Math.max(34, 16 / z), w = L * 0.7, x0 = b + Math.max(10, 5 / z);
      g.beginPath(); g.moveTo(x0, -w / 2); g.lineTo(x0 + L, 0); g.lineTo(x0, w / 2); g.closePath();
      g.fillStyle = cor; g.fill(); g.lineJoin = "round"; g.lineWidth = Math.max(2, 1.2 / z); g.strokeStyle = "#ffffff"; g.stroke();
    }
    if (acesa !== null && o.bloco === acesa) { g.strokeStyle = "#ffffff"; g.lineWidth = Math.max(6, 4 / z); forma(1, 14); g.stroke(); }
    g.restore();
  }
}
export function desenharSoltosSimples(g, p, paleta, z, comArea) {
  for (const u of p.bumpers || []) {
    const [x, y] = u.centro, R = Math.max(u.raio, 2 / z);
    g.fillStyle = css(paleta.paredeTopo); g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ec4899"; g.beginPath(); g.arc(x, y, R * 0.66, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(255, 255, 255, 0.85)"; g.beginPath(); g.arc(x, y, R * 0.2, 0, Math.PI * 2); g.fill();
  }
  for (const c of p.caixas || []) {
    const [x, y] = c.centro, h = c.lado / 2;
    if (comArea) {
      g.strokeStyle = "rgba(192, 132, 67, 0.75)"; g.lineWidth = Math.max(3, 1.5 / z); g.setLineDash([16, 12]);
      g.beginPath(); g.arc(x, y, c.area, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    }
    g.save(); g.translate(x, y); g.rotate(c.angulo || 0);
    g.fillStyle = css(MADEIRA); g.fillRect(-h, -h, h * 2, h * 2);
    g.strokeStyle = css(MADEIRA_ESCURA); g.lineWidth = Math.max(h * 0.12, 1.5 / z);
    g.strokeRect(-h, -h, h * 2, h * 2);
    g.beginPath(); g.moveTo(-h, -h); g.lineTo(h, h); g.moveTo(h, -h); g.lineTo(-h, h); g.stroke();
    g.restore();
  }
}
// O FUNIL 3D simples (miniaturas e editor): anéis escurecendo até o buraco e
// o cano por baixo tracejado até a boca da saída
export function desenharFunilSimples(g, f, paleta, z) {
  const [X, Y] = f.centro;
  for (let i = 1; i <= 5; i++) {
    g.fillStyle = css(PRETO, 0.09); g.beginPath(); g.arc(X, Y, f.buraco + (f.raio - f.buraco) * (1 - i / 6), 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = "#050507"; g.beginPath(); g.arc(X, Y, f.buraco, 0, Math.PI * 2); g.fill();
  g.strokeStyle = css(paleta.posteMeio, 0.85); g.lineWidth = Math.max(8, 2 / z); g.setLineDash([22, 16]);
  g.beginPath(); g.moveTo(X, Y); g.lineTo(...f.boca); g.stroke(); g.setLineDash([]);
  g.fillStyle = css(paleta.posteTopo); caminhoDaBoca(g, f, 7); g.fill();
  g.fillStyle = "#07070a"; caminhoDaBoca(g, f, -1); g.fill();
}
// (o sinal diz o sentido do contorno; a mesma conta do preparar)
function areaDoPiso(q) {
  let a = 0;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) a += (q[j][0] - q[i][0]) * (q[j][1] + q[i][1]);
  return a;
}
// o desenho da miniatura com a escala z já posta em g
function desenharMiniatura(g, p, paleta, z) {
  g.fillStyle = css(paleta.chao); g.strokeStyle = css(paleta.chao); g.lineWidth = 24; g.lineJoin = "round";
  g.beginPath();
  // (09/12: todos os pisos no MESMO sentido, como no desenho grande — pistas
  // POR DENTRO de outras: dois pisos de sentidos opostos se anulavam no
  // preenchimento e a thumbnail ficava com buracos/faixas sem chão)
  for (const piso of p.pisos) {
    const q = areaDoPiso(piso) < 0 ? [...piso].reverse() : piso;
    g.moveTo(...q[0]); for (let i = 1; i < q.length; i++) g.lineTo(...q[i]); g.closePath();
  }
  g.fill(); g.stroke();
  g.fillStyle = "rgba(245, 158, 11, 0.6)";
  for (const t of p.turbos || []) { g.beginPath(); t.poligono.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); g.fill(); }
  desenharFreiosSimples(g, p);
  g.strokeStyle = css(paleta.paredeTopo); g.lineWidth = Math.max(10, 2 / z); g.lineCap = "round";
  g.beginPath();
  for (const [x1, y1, x2, y2] of p.paredes) { g.moveTo(x1, y1); g.lineTo(x2, y2); }
  g.stroke();
  g.fillStyle = css(paleta.posteTopo);
  g.beginPath();
  for (const [x, y, r] of p.postes || []) { g.moveTo(x + r, y); g.arc(x, y, Math.max(r, 1.2 / z), 0, Math.PI * 2); }
  g.fill();
  if (p.chegada) {
    g.strokeStyle = "#f4f4f5"; g.lineWidth = Math.max(20, 3 / z);
    g.beginPath(); g.moveTo(p.chegada[0], p.chegada[1]); g.lineTo(p.chegada[2], p.chegada[3]); g.stroke();
  }
  if (p.porteira) {
    const [px1, py1, px2, py2] = p.porteira;
    g.strokeStyle = "#a78bfa"; g.lineWidth = Math.max(14, 3 / z);
    g.beginPath(); g.moveTo(px1, py1); g.lineTo(px2, py2); g.stroke();
  }
  // ROLETA na miniatura: o cubo e as pás paradas
  for (const r of p.rotores || []) {
    g.strokeStyle = css(paleta.paredeTopo); g.fillStyle = css(paleta.paredeTopo); g.lineWidth = Math.max(r.espessura, 2 / z);
    g.beginPath();
    for (let j = 0; j < r.pas; j++) { const a = (j * Math.PI * 2) / r.pas; g.moveTo(r.centro[0] + Math.cos(a) * r.cubo, r.centro[1] + Math.sin(a) * r.cubo); g.lineTo(r.centro[0] + Math.cos(a) * r.braco, r.centro[1] + Math.sin(a) * r.braco); }
    g.stroke(); g.beginPath(); g.arc(r.centro[0], r.centro[1], r.cubo, 0, Math.PI * 2); g.fill();
  }
  // CANHÃO na miniatura: o voo (tracejado) por cima do vão
  for (const c of p.canhoes || []) {
    g.strokeStyle = "rgba(251, 191, 36, 0.9)"; g.lineWidth = Math.max(6, 2 / z); g.setLineDash([24, 18]);
    const L = c.velocidade * 30 * c.duracao;
    g.beginPath(); g.moveTo(...c.de); g.lineTo(c.de[0] + c.dir[0] * L, c.de[1] + c.dir[1] * L); g.stroke(); g.setLineDash([]);
    desenharCanhaoDeCima(g, c, paleta);
    g.fillStyle = "rgba(0, 0, 0, 0.35)"; g.beginPath(); g.arc(c.de[0] + c.dir[0] * L, c.de[1] + c.dir[1] * L, 90, 0, Math.PI * 2); g.fill();
  }
  // FUNIL 3D na miniatura: a bacia escurecendo, o buraco e o cano (tracejado)
  for (const f of p.funis || []) desenharFunilSimples(g, f, paleta, z);
  desenharSoltosSimples(g, p, paleta, z, false);
  desenharPortaisSimples(g, p, z);
  desenharBotoesEPortasSimples(g, p, z);
  // (o TURBO solto, sozinho na miniatura: a seta dele)
  if (!p.pisos.length && p.turbos && p.turbos.length) {
    const t = p.turbos[0], [ox, oy] = t.origem, L = t.comprimento, w = t.largura;
    g.save(); g.translate(ox, oy); g.rotate(t.angulo);
    g.fillStyle = "rgba(245, 158, 11, 0.95)";
    for (let x = L * 0.2; x < L * 0.9; x += L * 0.3) { g.beginPath(); g.moveTo(x, -w * 0.3); g.lineTo(x + L * 0.15, 0); g.lineTo(x, w * 0.3); g.closePath(); g.fill(); }
    g.restore();
  }
}

// O CANHÃO (o LANÇADOR, refeito em 30/11 com o usuário, depois de várias rodadas na
// prévia): base de parede a parede (traseira com a PORTA DE CARREGAMENTO por onde a
// esteira entra + carreta baixa), uma TORRE de disparo larga e curta em cima da
// frente (traseira inclinada, quinas chanfradas, fios azul-claros) e a boca em
// retângulo de cantos arredondados. Cores do tema: corpo no azul do chão, acabamento
// no topo da parede, fios na borda da parede. As paredes da esteira entram na
// traseira por rampas baixas. Só desenho: a boca (c.de), a direção e o tiro são os
// mesmos da física. Recusados pelo usuário: rodas, anéis em relevo, faixas no cano,
// cano comprido com boca redonda, portinhola com dobradiças.
// (SUAVIZAR — pedido do usuário, 30/11: o corpo é desenhado numa tela 2× maior e
// reduzido com boa qualidade; tira os degraus das bordas sem borrar. Telas que já
// têm 2× de densidade não precisam)
let TELA_DO_CANHAO = null;
// (14/12: a placa de vídeo caiu e o navegador devolveu as telas VAZIAS: os
// desenhos guardados aqui são refeitos na próxima vez que forem usados)
export function esquecerDesenhosProntos() {
  PADROES_DAS_LISTRAS.clear();
  TELA_DO_CANHAO = camadaDaRampa = camadaDoChao = camadaDasPontas = marcasDoPouso.c = null;
  TEXTURAS_DO_PISO.clear(); TEXTURAS_DO_TEMA.clear(); TEXTURAS_DO_CENARIO.clear();
  for (const tela of MINIATURAS.values()) { tela.width = 0; tela.height = 0; }
  MINIATURAS.clear(); pixelsDasMiniaturas = 0;
  esquecerAtlas();
}
let canhoesNaTela = 0;   // (quantos canhões estão perto da tela neste quadro; ver superAmostrar)
// (01/12: o usuário não viu diferença nenhuma — o 2× desligou SEMPRE; para religar
// com poucos canhões, ponha aqui a partir de quantos canhões ele desliga, ex.: 2)
export const CANHAO_SEM_2X = 0;
// onde fica a traseira (a porta) do canhão, ao longo da direção dele (o mesmo XT de desenharCanhao)
const traseiraDoCanhao = (c) => -200 - ((c.cano || 46) / 2 + 13 + 14) * 0.62;
function superAmostrar(ctx, c, desenhar) {
  if ((globalThis.devicePixelRatio || 1) >= 1.75 || !ctx.canvas || !ctx.getTransform) return false;
  if (canhoesNaTela >= CANHAO_SEM_2X) return false;
  // (canhão pequeno na tela = sem suavizar: o serrilhado não aparece e economiza
  // ~1 ms por quadro com a pista toda na tela — medido em 30/11)
  { const T0 = ctx.getTransform(); if (Math.hypot(T0.a, T0.b) < 0.8) return false; }
  const T = ctx.getTransform(), F = 2, R = 270, cx = c.de[0] - c.dir[0] * 120, cy = c.de[1] - c.dir[1] * 120;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [px, py] of [[cx - R, cy - R], [cx + R, cy - R], [cx + R, cy + R], [cx - R, cy + R]]) {
    const X = T.a * px + T.c * py + T.e, Y = T.b * px + T.d * py + T.f;
    x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y);
  }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(ctx.canvas.width, Math.ceil(x1)); y1 = Math.min(ctx.canvas.height, Math.ceil(y1));
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return true;
  if (w * h * F * F > 9e6) return false;
  if (!TELA_DO_CANHAO) TELA_DO_CANHAO = document.createElement("canvas");
  const tela = TELA_DO_CANHAO;
  if (tela.width < w * F || tela.height < h * F) { tela.width = Math.max(tela.width, w * F); tela.height = Math.max(tela.height, h * F); }
  const g = tela.getContext("2d");
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w * F, h * F);
  g.setTransform(T.a * F, T.b * F, T.c * F, T.d * F, (T.e - x0) * F, (T.f - y0) * F);
  desenhar(g);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(tela, 0, 0, w * F, h * F, x0, y0, w, h); ctx.restore();
  return true;
}
function desenharCanhao(ctx, c, d, alto, disparo, parte = null, jaAmostrado = false, dentro = null) {
  if (parte !== "clarao" && !jaAmostrado && superAmostrar(ctx, c, (g) => desenharCanhao(g, c, d, alto, disparo, "corpo", true, dentro))) {
    if (parte !== "corpo") desenharCanhao(ctx, c, d, alto, disparo, "clarao");
    return;
  }
  const p = d.paleta, a = Math.atan2(c.dir[1], c.dir[0]), R0 = (c.cano || 46) / 2 + 13, R1 = R0 + 14, COMPRIDO = 200;
  const rcap = R1 * 0.62, XT = -COMPRIDO - rcap, XB = -COMPRIDO * 0.75;   // (o fundo da traseira e onde ela acaba)
  const zc = 36, Hb = 50, Hc = 10;             // (o eixo do cano, os raios, as alturas)
  const em = (ox, oy, f) => { ctx.save(); ctx.translate(c.de[0] + ox, c.de[1] + oy); ctx.rotate(a); f(); ctx.restore(); };
  const [lx, ly] = alto(1), nx = -c.dir[1], ny = c.dir[0];
  const n1 = Math.hypot(lx, ly) || 1, ux = lx / n1, uy = ly / n1;   // ("para cima" na tela)
  const deFrente = c.dir[0] * -lx + c.dir[1] * -ly > 0;              // (a boca virada para a câmera)
  const H = zc * 2;
  if (parte === "clarao") { desenharClarao(); return; }

  // até as paredes da pista dos dois lados (medido uma vez por canhão)
  if (!c.ateAsParedes2) {
    const ate = (x) => [1, -1].map((s) => {
      const px = c.de[0] + c.dir[0] * x, py = c.de[1] + c.dir[1] * x, rx = nx * s, ry = ny * s;
      let melhor = 400;
      for (const [x1, y1, x2, y2] of d.pista.paredes) {
        const ex = x2 - x1, ey = y2 - y1, den = rx * ey - ry * ex;
        if (Math.abs(den) < 1e-9) continue;
        const tt = ((x1 - px) * ey - (y1 - py) * ex) / den, u2 = ((x1 - px) * ry - (y1 - py) * rx) / den;
        if (tt > 5 && u2 >= 0 && u2 <= 1 && tt < melhor) melhor = tt;
      }
      return melhor < 400 ? melhor : R1;
    });
    c.ateAsParedes2 = { fundo: ate(XT), meio: ate(XB), boca: ate(-4) };
  }
  const cobre = (d.visual.larguraParede || 18) / 2 + 3, P = c.ateAsParedes2;

  // ---- a sombra no chão (esmaecida) ----
  {
    const cx = (XT + 6) / 2, comp = (6 - XT) / 2 + 20, larg = Math.max(P.meio[0], P.meio[1]) + 10;
    ctx.save(); ctx.translate(c.de[0] + c.dir[0] * cx, c.de[1] + c.dir[1] * cx); ctx.rotate(a); ctx.scale(1, larg / comp);
    const s = ctx.createRadialGradient(0, 0, 0, 0, 0, comp);
    s.addColorStop(0, "rgba(0,0,0,0.12)"); s.addColorStop(0.7, "rgba(0,0,0,0.05)"); s.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = s; ctx.beginPath(); ctx.arc(0, 0, comp, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  // ---- as cores ----
  const ferroBaixo = misturar(p.chao, PRETO, 0.4), ferroAlto = misturar(p.chao, BRANCO, 0.22);
  const metal = (t) => css(misturar(ferroBaixo, ferroAlto, Math.pow(Math.max(0, Math.min(1, t)), 1.1)));
  const escuro = (t) => css(misturar(misturar(p.paredeBorda, PRETO, 0.5), p.paredeBorda, t));
  const anel = (t) => css(misturar(misturar(p.paredeTopo, p.paredeBorda, 0.75), p.paredeTopo, Math.max(0, Math.min(1, t))));
  const fio = (k = 0) => css(misturar(p.paredeBorda, BRANCO, k));
  // ARTE EXTERNA: a textura do metal da torre e da base (o volume continua das fatias)
  const arteTorre = d.arte && d.arte.canhao, arteBase = (d.arte && d.arte.canhao_base) || arteTorre;

  // ---- O LANÇADOR (30/11, pedido do usuário: compacto, largo e blindado, sem cano comprido) ----
  // duas peças empilhadas fatia por fatia (de baixo para cima: uma cobre a outra certo):
  // a BASE, de parede a parede, da porta até a frente, com a quina de cima chanfrada;
  // e a TORRE de disparo em cima da frente: larga, traseira inclinada, frente um pouco
  // recuada no alto e as quinas de cima chanfradas (corte octogonal)
  // a BASE (a mesma de antes — pedido do usuário, 30/11: "pode usar a base atual,
  // só mudar o canhão"): carreta baixa e traseira de parede a parede com a porta
  const carreta = (g) => { g.beginPath(); g.moveTo(XB - 10, P.meio[0] + cobre); g.lineTo(6, P.boca[0] + cobre); g.lineTo(6, -P.boca[1] - cobre); g.lineTo(XB - 10, -P.meio[1] - cobre); g.closePath(); };
  const traseira = (g, h) => {
    const RR = 20, dz = Math.max(0, h - (Hb - RR)), chanfro = RR - Math.sqrt(Math.max(0, RR * RR - dz * dz));
    const fe = P.fundo[0] + cobre - chanfro, fd = P.fundo[1] + cobre - chanfro, me = P.meio[0] + cobre - chanfro, md = P.meio[1] + cobre - chanfro;
    g.beginPath(); g.moveTo(XT + chanfro * 0.6, fe); g.lineTo(XB - chanfro * 0.6, me); g.lineTo(XB - chanfro * 0.6, -md); g.lineTo(XT + chanfro * 0.6, -fd); g.closePath();
  };
  const HL = 70, CL = 18, WL = 72, XL = -150;
  const frenteDaTorre = (h) => 2 - 12 * (h / HL);
  const torre = (g, h) => {
    const ch = Math.max(0, h - (HL - CL)), w = WL - ch, xr = XL + 56 * (h / HL) + ch * 0.4, xf = frenteDaTorre(h) - ch * 0.4;
    g.beginPath(); g.roundRect(xr, -w, xf - xr, 2 * w, 4);
  };
  // DE LONGE, MENOS CAMADAS (30/11, pedido do usuário): o passo das fatias cresce
  // quando o canhão fica pequeno na tela (até 8 px); é decidido a cada quadro, então
  // ao aproximar ele volta inteiro no quadro seguinte (nada fica guardado)
  const escala = ctx.getTransform ? Math.hypot(ctx.getTransform().a, ctx.getTransform().b) : 1;
  const passoH = escala >= 0.8 ? 1 : escala >= 0.4 ? 2 : escala >= 0.2 ? 4 : 8;
  const alturas = new Set([Hb, HL - CL, HL]);
  for (let h = 0; h <= HL; h += passoH) alturas.add(h);
  if (deFrente) encaixes();
  for (const h of [...alturas].sort((x, y) => x - y)) {
    const [ox, oy] = alto(h);
    em(ox, oy, () => {
      if (h <= Hc) { ctx.fillStyle = arteBase ? arteNaAltura(ctx, arteBase, 0.3 * h / Hc, 0.6) : escuro(0.35 + (h / Hc) * 0.4); carreta(ctx); ctx.fill(); }
      if (h <= Hb) { ctx.fillStyle = arteBase ? arteNaAltura(ctx, arteBase, h / Hb) : metal(h / Hb); traseira(ctx, h); ctx.fill(); }
      ctx.fillStyle = arteTorre ? arteNaAltura(ctx, arteTorre, h / HL) : css(misturar(misturar(ferroBaixo, ferroAlto, 0.2 + 0.8 * (h / HL)), BRANCO, 0.04)); torre(ctx, h); ctx.fill();
      if (h === HL - CL) { ctx.strokeStyle = fio(0.25); ctx.lineWidth = 1.6; ctx.stroke(); }
      if (h === HL) { ctx.strokeStyle = fio(0.45); ctx.lineWidth = 1.4; ctx.stroke(); }
    });
  }
  const plano = (cx, cy, ex, ey, fx, fy) => { ctx.save(); ctx.transform(ex, ey, fx, fy, cx, cy); };

  // ---- a BOCA DE DISPARO na frente da torre (quando ela está virada para a câmera):
  // retângulo de cantos arredondados, moldura azul-clara discreta, interior escuro ----
  if (deFrente) {
    const k = 12 / HL, xf = frenteDaTorre(zc) + 0.6;
    plano(c.de[0] + c.dir[0] * xf + lx * zc, c.de[1] + c.dir[1] * xf + ly * zc, nx, ny, lx - c.dir[0] * k, ly - c.dir[1] * k);
    ctx.strokeStyle = fio(0.2); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(-34, -23, 68, 46, 12); ctx.stroke();
    const fb = ctx.createLinearGradient(0, 19, 0, -19);
    fb.addColorStop(0, css(misturar(p.chao, PRETO, 0.93))); fb.addColorStop(0.6, css(misturar(p.chao, PRETO, 0.82))); fb.addColorStop(1, css(misturar(p.chao, PRETO, 0.62)));
    ctx.fillStyle = fb; ctx.beginPath(); ctx.roundRect(-29, -19, 58, 38, 9); ctx.fill();
    ctx.restore();
  }

  // ---- a PORTA DE CARREGAMENTO atrás (quando a traseira está virada para a câmera) ----
  if (!deFrente) {
    const fx = c.de[0] + c.dir[0] * (XT - 1), fy = c.de[1] + c.dir[1] * (XT - 1);
    const pt = (s, h, recuo = 0) => { const [ox, oy] = alto(h); return [fx + nx * s + ox - c.dir[0] * recuo, fy + ny * s + oy - c.dir[1] * recuo]; };
    const quad = (A, B, C, D) => { ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.lineTo(...C); ctx.lineTo(...D); ctx.closePath(); };
    const le = P.fundo[0] - (d.visual.larguraParede || 18) / 2, ld = P.fundo[1] - (d.visual.larguraParede || 18) / 2, alt = 30, b = 9;
    const azul = (k) => css(misturar(p.chao, PRETO, k));
    const grad = (A, B, paradas) => { const g = ctx.createLinearGradient(A[0], A[1], B[0], B[1]); for (const [o, cor] of paradas) g.addColorStop(o, cor); return g; };
    const s0 = -ld + b, s1 = le - b, fundo = 70;
    // a sombra de contato no chão da esteira, logo antes da porta
    quad(pt(-ld, 0), pt(le, 0), pt(le, 0, 22), pt(-ld, 0, 22));
    ctx.fillStyle = grad(pt(0, 0), pt(0, 0, 22), [[0, "rgba(0,0,0,0.3)"], [1, "rgba(0,0,0,0)"]]); ctx.fill();
    // a MOLDURA: chapa branca em volta da abertura, com fio azul-claro em cima
    quad(pt(-ld, 0), pt(-ld, alt + b), pt(le, alt + b), pt(le, 0));
    ctx.fillStyle = grad(pt(0, 0), pt(0, alt + b), [[0, anel(0.35)], [1, anel(1)]]); ctx.fill();
    quad(pt(-ld, alt + b - 3), pt(-ld, alt + b), pt(le, alt + b), pt(le, alt + b - 3)); ctx.fillStyle = fio(0.25); ctx.fill();
    // O INTERIOR visto pela abertura (recortado por ela): superfícies de verdade, em perspectiva
    ctx.save();
    quad(pt(s0, 0), pt(s0, alt), pt(s1, alt), pt(s1, 0)); ctx.clip();
    ctx.fillStyle = azul(0.82); ctx.fill();
    quad(pt(s0 - 40, 0, -fundo), pt(s0 - 40, alt + 40, -fundo), pt(s1 + 40, alt + 40, -fundo), pt(s1 + 40, 0, -fundo)); ctx.fillStyle = azul(0.85); ctx.fill();
    quad(pt(s0, 0), pt(s1, 0), pt(s1, 0, -fundo), pt(s0, 0, -fundo));
    ctx.fillStyle = grad(pt(0, 0), pt(0, 0, -fundo), [[0, azul(0.45)], [0.45, azul(0.75)], [1, azul(0.9)]]); ctx.fill();
    for (const s of [s0, s1]) {
      quad(pt(s, 0), pt(s, alt), pt(s, alt, -fundo), pt(s, 0, -fundo));
      ctx.fillStyle = grad(pt(s, alt / 2), pt(s, alt / 2, -fundo), [[0, azul(0.45)], [1, azul(0.88)]]); ctx.fill();
    }
    // as bolinhas que já entraram: dentro do túnel, sumindo no escuro
    const local = (x, y) => [(x - c.de[0]) * c.dir[0] + (y - c.de[1]) * c.dir[1], (x - c.de[0]) * nx + (y - c.de[1]) * ny];
    // o FADE OUT de quem entra (pedido do usuário, 30/11: com metade da bolinha
    // já para dentro ela tem de estar sumindo): começa com o centro na moldura e
    // termina ~1 bolinha e meia depois — o mesmo nas duas camadas (porta e dentro)
    const sumindo = (u) => { const f = 1 - Math.max(0, u - XT) / (RAIO * 3); return f > 0.02 ? Math.min(1, f) : false; };
    if (dentro) {
      dentro(ctx, (x, y) => { const [u, v] = local(x, y); if (!(u >= XT + RAIO + 2 && u < XT + fundo && v > -ld && v < le)) return false;
        return sumindo(u); });
      const esc = css(misturar(p.chao, PRETO, 0.85), 0), meio = css(misturar(p.chao, PRETO, 0.85), 0.3), tudo = css(misturar(p.chao, PRETO, 0.85), 0.95);
      quad(pt(s0, 0), pt(s0, alt), pt(s1, alt), pt(s1, 0));
      ctx.fillStyle = grad(pt(0, 0, 0), pt(0, 0, -fundo * 0.7), [[0, esc], [0.35, meio], [1, tudo]]); ctx.fill();
    }
    quad(pt(s0, 0), pt(s0, alt), pt(s1, alt), pt(s1, 0));
    ctx.fillStyle = grad(pt(0, alt), pt(0, alt * 0.35), [[0, "rgba(0,0,0,0.6)"], [1, "rgba(0,0,0,0)"]]); ctx.fill();
    ctx.restore();
    // a ESPESSURA da moldura: chanfro claro embaixo e fio azul-claro em volta
    const ch = 5;
    quad(pt(s0, 0), pt(s1, 0), pt(s1 - ch, 0, -ch), pt(s0 + ch, 0, -ch)); ctx.fillStyle = fio(0.35); ctx.fill();
    ctx.strokeStyle = fio(0); ctx.lineWidth = 2.5; quad(pt(s0, 0), pt(s0, alt), pt(s1, alt), pt(s1, 0)); ctx.stroke();
    // as que estão bem na porta (ainda do lado de fora): por cima da moldura
    // (recortadas abaixo da borda de cima da porta: o que passa dela já está lá dentro.
    // Só troca para "dentro" quando a bolinha INTEIRA passou da moldura — antes ela
    // aparecia atrás da borda de baixo ainda na porta, visto pelo usuário em 30/11)
    if (dentro) {
      ctx.save(); quad(pt(-ld - 40, alt), pt(le + 40, alt), pt(le + 40, -300), pt(-ld - 40, -300)); ctx.clip();
      dentro(ctx, (x, y) => { const [u] = local(x, y); return u > XT - 14 && u < XT + RAIO + 2 && sumindo(u); });
      ctx.restore();
    }
  }

  if (!deFrente) encaixes();
  // OS ENCAIXES: onde cada parede da esteira termina, um bloquinho branco (lado azul-claro)
  // um pouco mais alto que a parede, colado na traseira — a parede "entra" no canhão
  function encaixes() {
    const larg = (d.visual.larguraParede || 18), comp = 28, hE = 9;
    for (const [lado, dist] of [[1, P.fundo[0]], [-1, P.fundo[1]]]) {
      for (let h = 0; h <= hE; h += passoH === 1 ? 0.5 : passoH) {
        const [ox, oy] = alto(h), k = h / hE, x0 = XT - comp * (1 - k) - 1;
        em(ox, oy, () => {
          ctx.fillStyle = css(misturar(misturar(p.paredeTopo, p.paredeBorda, 0.6), p.paredeTopo, k));
          ctx.beginPath(); ctx.roundRect(x0, lado * dist - larg / 2, XT + 1 - x0, larg, Math.min(larg / 2, 4)); ctx.fill();
        });
      }
    }
  }
  if (parte !== "corpo") desenharClarao();
  // o clarão do disparo, na boca (na altura do eixo do cano)
  function desenharClarao() {
    if (!(disparo < 8)) return;
    const f = 1 - disparo / 8, [fx2, fy2] = alto(zc);
    em(fx2, fy2, () => {
      const rr = 22 + 26 * (1 - f), brilho = ctx.createRadialGradient(18, 0, 1, 18, 0, rr);
      brilho.addColorStop(0, `rgba(255, 250, 230, ${0.85 * f})`); brilho.addColorStop(0.5, `rgba(253, 224, 140, ${0.45 * f})`); brilho.addColorStop(1, "rgba(253, 224, 140, 0)");
      ctx.fillStyle = brilho; ctx.beginPath(); ctx.arc(18, 0, rr, 0, Math.PI * 2); ctx.fill();
    });
  }
}

// O CANHÃO VISTO DE CIMA (miniaturas, editor e TESTE simples): o mesmo modelo do 3D,
// achatado — traseira larga com a porta de carregamento, cano afinando com 2 anéis
// e a boca reforçada; azul do chão, acabamento branco e fios azul-claros
export function desenharCanhaoDeCima(g, c, paleta) {
  const XT = -237, XB = -150, W = 92;
  const azul = (k) => css(misturar(paleta.chao, PRETO, k)), branco = css(paleta.paredeTopo), fio = css(paleta.paredeBorda);
  g.save(); g.translate(...c.de); g.rotate(Math.atan2(c.dir[1], c.dir[0]));
  // a traseira (de parede a parede)
  g.fillStyle = azul(0.3); g.beginPath(); g.roundRect(XB - 20, -W, 26 - XB, 2 * W, 10); g.fill();
  g.fillStyle = azul(0.15); g.strokeStyle = fio; g.lineWidth = 6;
  g.beginPath(); g.roundRect(XT, -W, XB - XT, 2 * W, 16); g.fill(); g.stroke();
  // a porta de carregamento atrás: moldura branca e o interior escuro
  g.fillStyle = branco; g.beginPath(); g.roundRect(XT, -W + 12, 16, 2 * W - 24, 4); g.fill();
  g.fillStyle = azul(0.75); g.fillRect(XT + 4, -W + 22, 26, 2 * W - 44);
  // a TORRE de disparo (larga e curta): o topo, a faixa do chanfro e o fio azul-claro
  g.fillStyle = azul(0.1); g.beginPath(); g.roundRect(-150, -72, 152, 144, 6); g.fill();
  g.fillStyle = css(misturar(paleta.chao, BRANCO, 0.12)); g.beginPath(); g.roundRect(-120, -54, 108, 108, 5); g.fill();
  g.strokeStyle = fio; g.lineWidth = 4; g.stroke();
  g.restore();
}


// A BANDEIRA do CHECKPOINT do teste (01/12): no editor (onde ela fica) e no TESTE
// (Início e os números, para escolher onde começa). (x, y) = o pé do mastro, na tela.
// (01/12, pedidos do usuário: "só a bandeira", "o ícone de bandeira normal do
// pacote de ícones", "sem fundo"): o ícone "ti-flag-filled" dos Tabler Icons,
// na cor dela, com um contorno escuro para ver em cima da pista; sempre do mesmo
// tamanho na TELA. O nome (no teste) numa plaquinha escura em cima.
export const TAMANHO_DA_BANDEIRA = 44;
const ICONE_DA_BANDEIRA = String.fromCharCode(0xf67a);   // (ti-flag-filled: o código do ícone no tabler-icons.min.css)
export function desenharBandeira(g, x, y, cor, nome, acesa = true) {
  const S = TAMANHO_DA_BANDEIRA, gx = x - S * 5 / 24, gy = y - S * 21 / 24;   // (no ícone, o pé do mastro fica em 5/24, 21/24)
  g.save();
  g.globalAlpha = acesa ? 1 : 0.6;
  g.font = `${S}px "tabler-icons"`; g.textAlign = "left"; g.textBaseline = "top";
  g.fillStyle = "rgba(2, 6, 23, 0.85)";   // (o contorno: o mesmo ícone escuro em volta)
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) g.fillText(ICONE_DA_BANDEIRA, gx + dx, gy + dy);
  g.fillStyle = cor; g.fillText(ICONE_DA_BANDEIRA, gx, gy);
  g.globalAlpha = 1;
  if (nome) {
    g.font = `700 ${acesa ? 14 : 13}px system-ui, sans-serif`;
    const w = Math.max(24, g.measureText(nome).width + 14), bx = x - 6, by = y - S - 18;
    g.beginPath(); g.roundRect(bx, by, w, 22, 6); g.fillStyle = "rgba(15, 23, 42, 0.92)"; g.fill();
    g.lineWidth = acesa ? 2 : 1.5; g.strokeStyle = cor; g.stroke();
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = acesa ? "#ffffff" : "rgba(226, 232, 240, 0.8)"; g.fillText(nome, bx + w / 2, by + 11);
  }
  g.restore();
}

// ---------- MODELOS DA ARTE EXTERNA (04/12, pedido do usuário) ----------
// Uma imagem de cada espaço da arte (ver ARTE em cima/arte.js) com a cara que o
// jogo desenha HOJE, no tamanho e na escala certos, para o artista ver e trocar.
// Gerados uma vez para as pastas CORRIDA/arte/<tema>/ (enquanto o arquivo for
// igual ao modelo, o programa o ignora e fica o desenho de código — ver
// arte_disponivel em corrida.py). Só usado pela página que gera os modelos.
export function modelosDaArte(tema) {
  const v = { ...VISUAL_PADRAO, tema }, p = paletaDoTema(tema), t = TEMAS[tema] || {}, M = {};
  const tela = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); return c; };
  const liso = (cor, T = 256) => tela(T, T, (g) => { g.fillStyle = cor; g.fillRect(0, 0, T, T); });
  const dobro = (c) => tela(Math.min(2048, c.width * 2), Math.min(2048, c.height * 2), (g, w, h) => g.drawImage(c, 0, 0, w, h));
  // a estrutura
  M.chao = dobro(texturaDoChaoDoTema(tema) || texturaDoCenario(v.cenario));
  M.piso = dobro(tela(256, 256, (g) => { g.fillStyle = css(p.chao); g.fillRect(0, 0, 256, 256); g.drawImage(textura(v.chao, p), 0, 0); }));
  // (bengala doce: 2 px da imagem por px da pista, e a imagem com 2 listras inteiras de
  // cada lado — assim ela emenda sem costura e fica do tamanho do jogo; 04/12, a de
  // 256 px cortava a listra no meio e mostrava um "rasgo" na parede)
  M.parede = t.listras ? tela(t.listras[2] * 4, t.listras[2] * 4, (g, w) => { g.scale(2, 2); g.fillStyle = padraoDasListras(g, tema, t.listras); g.fillRect(0, 0, w / 2, w / 2); }) : liso(css(p.paredeTopo));
  M.parede_lado = liso(css(misturar(p.paredeLado, p.paredeTopo, 0.2)));
  M.lateral = liso(css(misturar(p.lateral, p.chao, 0.1)));
  // as peças
  M.pino = topoDoPoste({ paleta: p, topos: new Map(), arte: {} }, 16);
  M.pino_lado = liso(css(misturar(p.posteLado, p.posteTopo, 0.15)));
  M.caixa = tela(256, 256, (g) => {
    const h = 124; g.translate(128, 128);
    g.beginPath(); caminhoArredondado(g, -h, -h, h * 2, h * 2, 6); g.fillStyle = css(MADEIRA); g.fill();
    g.lineWidth = h * 0.08; g.strokeStyle = css(MADEIRA_ESCURA); g.stroke();
    const b = h * 0.78;
    g.lineWidth = h * 0.035; g.strokeStyle = css(MADEIRA_ESCURA, 0.55);
    g.beginPath(); for (const f of [-0.33, 0.33]) { g.moveTo(-b, f * h * 1.5); g.lineTo(b, f * h * 1.5); } g.stroke();
    g.lineWidth = h * 0.14; g.strokeStyle = css(misturar(MADEIRA, MADEIRA_ESCURA, 0.35));
    g.beginPath(); g.moveTo(-b, -b); g.lineTo(b, b); g.moveTo(b, -b); g.lineTo(-b, b); g.stroke();
    g.lineWidth = h * 0.1; g.strokeStyle = css(misturar(MADEIRA, BRANCO, 0.15), 0.9);
    g.beginPath(); caminhoArredondado(g, -b, -b, b * 2, b * 2, 3); g.stroke();
  });
  M.caixa_lado = liso(css(misturar(MADEIRA_ESCURA, MADEIRA, 0.2)));
  M.bumper = tela(256, 256, (g) => {
    const R = 126, c = 128;
    g.fillStyle = css(p.paredeTopo); g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill();
    g.lineWidth = R * 0.06; g.strokeStyle = css(p.paredeBorda, 0.7); g.stroke();
    g.fillStyle = css(misturar([236, 72, 153], BRANCO, 0.15)); g.beginPath(); g.arc(c, c, R * 0.68, 0, Math.PI * 2); g.fill();
    g.lineWidth = R * 0.05; g.strokeStyle = "rgba(255, 255, 255, 0.55)"; g.beginPath(); g.arc(c, c, R * 0.5, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "rgba(255, 255, 255, 0.85)"; g.beginPath(); g.arc(c, c, R * 0.18, 0, Math.PI * 2); g.fill();
  });
  M.bumper_lado = liso(css(misturar(p.paredeLado, p.paredeTopo, 0.2)));
  ["turbo", "turbo_2", "turbo_3"].forEach((nome, fase) => { M[nome] = tela(480, 240, (g) => desenharUmTurbo(g, { origem: [0, 120], comprimento: 480, largura: 240, angulo: 0 }, 0, fase)); });
  const portal = (cor, inteiro) => tela(512, inteiro ? 512 : 256, (g) => {
    const R = 248, cy = inteiro ? 256 : 256;
    const caminho = (r) => { g.beginPath(); if (inteiro) g.arc(256, cy, r, 0, Math.PI * 2); else { g.arc(256, cy, r, Math.PI, Math.PI * 2); g.closePath(); } };
    caminho(R); g.globalAlpha = 0.25; g.fillStyle = cor; g.fill();
    g.save(); caminho(R); g.clip(); g.strokeStyle = cor; g.lineWidth = 5;
    for (let k = 1; k <= 4; k++) { caminho(R * k / 5); g.globalAlpha = k / 5; g.stroke(); }
    g.restore();
    caminho(R); g.globalAlpha = 1; g.strokeStyle = cor; g.lineWidth = 8; g.stroke();
  });
  M.portal_entrada = portal(COR_DO_PORTAL.azul, false);
  M.portal_saida = portal(COR_DO_PORTAL.rosa, true);
  const ferroBaixo = misturar(p.chao, PRETO, 0.4), ferroAlto = misturar(p.chao, BRANCO, 0.22);
  M.canhao = liso(css(misturar(ferroAlto, BRANCO, 0.04)));
  M.canhao_base = liso(css(ferroAlto));
  M.chegada = tela(256, 128, (g) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) { g.fillStyle = (i + k) % 2 ? "#f4f4f5" : "#111114"; g.fillRect(i * 32, k * 32, 32, 32); } });
  M.arco_coluna = liso(css(misturar(p.paredeLado, p.paredeTopo, 0.5)));
  M.rotor = liso(css(p.paredeTopo));
  M.cano = liso(css(p.paredeLado));
  M.pouso = marcasDoPouso();
  void ferroBaixo;
  return M;
}
