// cima/tartaruga.js — o MONTADOR das pistas da corrida vista de cima.
// Usado pelos blocos do editor e pelas pistas oficiais (blocos.js): todas saem daqui, com a mesma
// geometria. Uma "tartaruga" anda e vira: reta, curva, funil, salão, ilha,
// turbo, largada e chegada. Cada trecho gera:
//  - o PISO (o chão por onde a bolinha anda; fora dele, ela cai);
//  - a ZONA de força (ver fisica.js; aqui é o mesmo polígono do piso);
//  - as PAREDES das laterais, que podem ficar ABERTAS (sem parede: quem passa
//    da beirada cai e sai da corrida);
//  - o CAMINHO (a linha do meio do percurso: Top 10 e parede da morte).
// REGRA DA GEOMETRIA (decisão do usuário, 28/11): nada de quinas que prendam
// bolinha. Todo canto de parede e de piso é arredondado (filete); as curvas
// têm raio de verdade; ilhas e obstáculos são arredondados.
// REGRA DE DIREÇÃO (28/11): a força acompanha a geometria (reta: paralela;
// curva: a tangente; salão: o eixo; bifurcação: cada ramo a sua).
//
// Coordenadas em px, y para baixo. A tartaruga começa virada para a direita.

import { ESPESSURA, GARGALO, NARIZ_DA_DIVISAO, RAIO, gradeDaLargada } from "./fisica.js";
const VAO_DO_PINO = 3 * RAIO;
const FILEIRAS_DOS_ESPALHADOS = 1.25;   // (o Pinos: a distância entre as fileiras × 1,25 — 04/12, pedido do usuário)   // (1,5 bolinha: o menor vão entre um pino espalhado e a parede)

const rad = (g) => (g * Math.PI) / 180;
// (02/12, pedido do usuário — "bem mais arredondadas", a versão C da prévia: 60 → 120)
const RAIO_DO_CANTO = 120;
const TRANSICAO = { fator: 4, minimo: 300, maximo: 2000 };   // (o S entre larguras diferentes; ver transicao)
const CANTO_DA_LARGADA = 90;   // (os cantos da caixa da largada: [..., 90] em Tartaruga.largada)
const RETA_DO_AJUSTE = 90;   // DIVISÃO colada: logo depois do nariz, o trecho em que os ramos colados se separam até a emenda (03/12)
const RETA_COLADA = 220;   // DIVISÃO colada: o comprimento das duas saídas depois do nariz   // o filete padrão de um canto de parede (px)

// ---------- Filete: troca cada canto por um arco ----------
// pontos: [[x, y, raio?], ...]; fechado: o último liga no primeiro. O raio
// diminui sozinho se o canto for apertado (no máximo metade de cada lado).
export function filetar(pontos, fechado = false, raioPadrao = RAIO_DO_CANTO) {
  const n = pontos.length;
  if (n < 3) return pontos.map(([x, y]) => [x, y]);
  const saida = [];
  for (let i = 0; i < n; i++) {
    const b = pontos[i];
    if (!fechado && (i === 0 || i === n - 1)) { saida.push([b[0], b[1]]); continue; }
    const a = pontos[(i - 1 + n) % n], c = pontos[(i + 1) % n];
    const ax = a[0] - b[0], ay = a[1] - b[1], cx = c[0] - b[0], cy = c[1] - b[1];
    const la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy);
    if (la < 1e-6 || lc < 1e-6) { saida.push([b[0], b[1]]); continue; }
    const v1 = [ax / la, ay / la], v2 = [cx / lc, cy / lc];
    const cos = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1])), angulo = Math.acos(cos);
    const r = b[2] ?? raioPadrao;
    if (angulo > rad(172) || r <= 0) { saida.push([b[0], b[1]]); continue; }  // quase reto: nada a arredondar
    let t = r / Math.tan(angulo / 2);
    t = Math.min(t, la / 2, lc / 2);
    const rr = t * Math.tan(angulo / 2);
    const p1 = [b[0] + v1[0] * t, b[1] + v1[1] * t], p2 = [b[0] + v2[0] * t, b[1] + v2[1] * t];
    const bx = v1[0] + v2[0], by = v1[1] + v2[1], lb = Math.hypot(bx, by) || 1;
    const d = rr / Math.sin(angulo / 2), centro = [b[0] + (bx / lb) * d, b[1] + (by / lb) * d];
    let a1 = Math.atan2(p1[1] - centro[1], p1[0] - centro[0]), a2 = Math.atan2(p2[1] - centro[1], p2[0] - centro[0]);
    let delta = a2 - a1;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    const passos = Math.max(2, Math.ceil(Math.abs(delta) / rad(9)));
    for (let k = 0; k <= passos; k++) {
      const f = a1 + (delta * k) / passos;
      saida.push([centro[0] + Math.cos(f) * rr, centro[1] + Math.sin(f) * rr]);
    }
  }
  return saida;
}
function distancia(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, n = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / n));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
function dentro(x, y, p) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  }
  return d;
}
const linhas = (pts, fechado = false) => {
  const lista = [];
  for (let i = 0; i < pts.length - 1; i++) lista.push([...pts[i], ...pts[i + 1]]);
  if (fechado && pts.length > 2) lista.push([...pts.at(-1), ...pts[0]]);
  return lista;
};

// Os pinos do meio do Funil (o círculo é a fração do raio da bacia; raio do pino em px)
export const PINOS_DO_FUNIL = { circulo: 0.5, raio: 12 };
// A boca da saída do Funil: o retângulo encostado na parede de trás (fundo em px, de trás para a frente)
export const BOCA_DO_FUNIL = { fundo: 50, empurrao: 4 };
// O PORTAL (02/12): px de reta antes do portão azul e de fundo atrás dele; o
// AZUL é um meio-círculo da largura do corredor no chão; o ROSA, um círculo da
// largura dele com o de baixo `altura` px acima do chão (a bolinha sai do meio e
// cai: `quedaPassos` passos para cair `altura`, mais se for mais alto); `tunel`
// = meia profundidade do túnel (o desenho)
// A parede de dentro de uma curva fica a pelo menos isso do centro (04/12; ver curva)
const DENTRO_MINIMO = 30;
export const PORTAL = { antes: 70, fundo: 50, altura: 60, tunel: 16, quedaPassos: 24 };
export class Tartaruga {
  constructor(largura) {
    this.p = [0, 0];
    this.t = 0;                 // para onde aponta (radianos)
    this.W = largura;           // largura do corredor
    this.paredes = []; this.zonas = []; this.postes = []; this.obstaculos = []; this.turbos = [];
    this.esq = []; this.dir = [];   // as bordas (com parede) do corredor sendo desenhado
    this.caminho = [];              // a linha do meio do percurso (Top 10 e parede da morte)
    this.blocos = [];               // o que cada bloco do editor gerou (ver comecarBloco)
    this.saidasExtras = [];         // saídas além da principal (DIVISÃO: o 2º ramo)
    this.rotores = [];              // ROLETA: o rotor que gira (física em fisica.js)
    this.canhoes = [];              // CANHÃO: o gatilho do disparo (física em fisica.js)
    this.funis = [];                // FUNIL 3D: a bacia, o buraco e o cano por baixo (física em fisica.js)
    this.arco = null;               // FINAL: ARCO: as duas colunas (desenho)
    this.bumpers = [];              // BUMPER: {centro, raio, forca} (física em fisica.js)
    this.caixas = [];               // CAIXA: {centro, lado, area, pedacos, tempo, angulo} (física em fisica.js)
    this.portal = null;             // PORTAL AZUL: {linha, centro, dir, W} (física em fisica.js)
    this.saidasDePortal = [];       // PORTAL ROSA: {centro, dir, W} (física em fisica.js)
    this.botoes = [];               // BOTÃO (07/12): {centro, raio} — par da PORTA pelo número (física em fisica.js)
    this.barreiras = [];            // BARREIRA (26/12): {linha, centro, dir, W} — só deixa passar para a frente (física em fisica.js)
    this.freios = [];               // FREIO (26/12): {poligono, velocidade (%), origem, comprimento, largura, angulo} — a poça de piche (física em fisica.js)
    this.portas = [];               // PORTA (07/12): {centro, comprimento, lado} — escorrega quando o botão dela é apertado
  }
  get u() { return [Math.cos(this.t), Math.sin(this.t)]; }
  get n() { return [-Math.sin(this.t), Math.cos(this.t)]; }  // o lado direito (na tela)
  lado(p, s, W = this.W) { const n = this.n; return [p[0] + n[0] * s * W / 2, p[1] + n[1] * s * W / 2]; }
  // Uma borda vira parede (arredondada nos cantos); "fechar" termina as duas
  fecharBorda(qual) {
    const borda = this[qual];
    if (borda.length >= 2) this.paredes.push(...linhas(filetar(borda)));
    this[qual] = [];
  }
  fecharBordas() { this.fecharBorda("esq"); this.fecharBorda("dir"); }
  // TRANSIÇÃO DE LARGURA (pedido do usuário, 28/11): encaixado num corredor de
  // outra largura, o bloco começa com a largura de quem vem antes e vai até a
  // dele aos poucos, em vez do degrau. SUAVE (28/11, o usuário viu quinas que
  // prendiam bolinha): a largura segue um "S" (cosseno), então a parede sai
  // da emenda reta (sem quina) e chega reta; o comprimento cresce com a
  // diferença e continua pelas retas e curvas do bloco. Se o bloco acabar
  // antes, ele sai com a largura em que parou e o seguinte continua dali.
  // Chamar antes de comecarBordas(). (A saída do bloco não sai do lugar.)
  // MAIS SUAVE (02/12, pedido do usuário, versões A + B da prévia): o S dura 4×
  // a diferença (de 300 até 2000 px; era 2×, de 160 a 1000) e a largura segue
  // uma curva MACIA (começa e chega sem dobra: ver larguraNaTransicao). "caber":
  // o comprimento do próprio bloco — o S termina sempre dentro dele (antes,
  // quando não cabia, o bloco seguinte começava já na largura final e ficava
  // um degrau ou até uma abertura na parede, como na boca da Roleta).
  // PASSA PARA O SEGUINTE (04/12, pedido do usuário — a curva fechada afinando
  // de uma vez prendia bolinhas): nos trechos (Reta, Curva, Ligação) seguidos de OUTRO trecho da mesma largura (`passa`), se
  // o S não cabe no bloco, ele NÃO é encurtado (antes ficava espremido e a parede
  // virava um calombo): o bloco sai com a largura em que parou e o seguinte
  // continua o MESMO S (continuarTransicao). Quando o S cabe, nada muda.
  transicao(W0, caber = Infinity, passa = false) {
    if (!(W0 > 0) || Math.abs(W0 - this.W) < 1) return;
    // (passa: o S inteiro, sem encurtar para caber — medido em 04/12: com o S
    // de 20° a curva curta de 160 → 40 ainda prendia 86 de 100; com o inteiro,
    // ~13° de cada lado, como na curva longa, que passa 99 de 100)
    const L = Math.max(40, Math.min(passa ? Infinity : caber, TRANSICAO.maximo, Math.max(TRANSICAO.minimo, Math.abs(this.W - W0) * TRANSICAO.fator)));
    this.alvo = { W0, W: this.W, L, feito: 0 };
    this.W = W0;
  }
  // o S que veio do bloco de antes (ver transicao): continua de onde parou
  continuarTransicao(s) {
    this.alvo = { W0: s.W0, W: this.W, L: s.L, feito: s.feito };
    this.W = this.larguraNaTransicao(0);
  }
  // a largura depois de andar mais "s" px na transição
  larguraNaTransicao(s) {
    const a = this.alvo, u = Math.min(1, (a.feito + s) / a.L);
    return a.W0 + (a.W - a.W0) * u * u * u * (10 - 15 * u + 6 * u * u);   // (curva macia; era (1 - cos(πu)) / 2)
  }
  andouNaTransicao(s) {
    const a = this.alvo;
    this.W = this.larguraNaTransicao(s);
    a.feito += s;
    if (a.feito >= a.L - 0.5) { this.W = a.W; this.alvo = null; }
  }
  // um trecho reto com a largura mudando (a transição)
  retaDaTransicao(L) {
    const [ux, uy] = this.u, n = this.n, o = this.p, k = Math.max(2, Math.ceil(L / 25));
    const esq = [], dir = [];
    for (let i = 0; i <= k; i++) {
      const sl = (L * i) / k, w = this.larguraNaTransicao(sl) / 2, c = [o[0] + ux * sl, o[1] + uy * sl];
      esq.push([c[0] - n[0] * w, c[1] - n[1] * w]); dir.push([c[0] + n[0] * w, c[1] + n[1] * w]);
    }
    this.piso([...esq, ...dir.slice().reverse()], { tipo: "fixa", dir: this.u });
    this.esq.push(...esq.slice(1)); this.dir.push(...dir.slice(1));
    this.p = [o[0] + ux * L, o[1] + uy * L];
    this.andou();
    this.andouNaTransicao(L);
  }
  comecarBordas() { this.esq = [this.lado(this.p, -1)]; this.dir = [this.lado(this.p, 1)]; }
  // aberto: "esq", "dir" ou "ambos" — a lateral sem parede (quem passa cai)
  // Antes do trecho aberto, a parede daquele lado termina; depois, recomeça
  abrir(aberto, antes) {
    for (const [qual, s] of [["esq", -1], ["dir", 1]]) {
      const sem = aberto === "ambos" || aberto === qual;
      if (antes && sem) this.fecharBorda(qual);
      if (!antes && sem) this[qual] = [this.lado(this.p, s)];
    }
  }
  piso(poligono, zona) {
    this.zonas.push({ poligono, ...zona });
  }
  andou(p = this.p) { const u = this.caminho.at(-1); if (!u || Math.hypot(p[0] - u[0], p[1] - u[1]) > 0.5) this.caminho.push([p[0], p[1]]); }
  // BLOCOS (editor): marca o que cada bloco gerou (as zonas dele, para clicar
  // e destacar) e onde ele começa e termina
  comecarBloco(id) { this.blocoAtual = { id, zonas: [this.zonas.length, 0], caminho: [this.caminho.length, 0], inicio: { p: [...this.p], t: this.t, W: this.W } }; }
  terminarBloco() {
    const b = this.blocoAtual;
    if (!b) return;
    b.zonas[1] = this.zonas.length; b.caminho[1] = this.caminho.length;
    b.fim = { p: [...this.p], t: this.t, W: this.W };
    this.blocos.push(b);
    this.blocoAtual = null;
  }

  // A LARGADA: uma caixa (de cantos redondos) atrás do começo do corredor.
  // tipo (teste da vazão, 28/11):
  //  - "funil": a caixa afunila logo na boca do corredor (o de antes; a
  //    porteira fecha a boca estreita: forma fila);
  //  - "larga": a porteira tem a largura da caixa e o corredor sai do MESMO
  //    tamanho, afinando devagar (1.500 px) até a largura normal;
  //  - "espalhador": sai do mesmo tamanho, mas por um campo de pinos que
  //    afina devagar: os pinos embaralham e espalham as bolinhas (ideia do
  //    usuário, como nos inícios do Marbles on Stream).
  // (canto: o raio dos cantos arredondados da caixa, para a folga da grade — ver gradeDaLargada)
  largada(caixa, profundidade, tipo = "funil", afunilado = 1500) {
    if (tipo === "larga" || tipo === "espalhador" || tipo === "reto") return this.largadaLarga(caixa, profundidade, tipo, afunilado);
    const [ux, uy] = this.u, F = Math.max(140, (caixa - this.W) / 2 * 0.7);
    const em = (tras, lateral) => [this.p[0] - ux * tras + this.n[0] * lateral, this.p[1] - uy * tras + this.n[1] * lateral];
    const fl = em(F, -caixa / 2), fr = em(F, caixa / 2), bl = em(F + profundidade, -caixa / 2), br = em(F + profundidade, caixa / 2);
    const bocaE = this.lado(this.p, -1), bocaD = this.lado(this.p, 1);
    // Cada lado da caixa já é o começo da borda do corredor (do meio do fundo
    // até a boca e daí em diante): uma parede só, com todos os cantos
    // arredondados, inclusive a junção da caixa com o corredor
    const meioDoFundo = em(F + profundidade, 0);
    this.esq = [meioDoFundo, [...bl, 90], [...fl, 90], [...bocaE, 50]];
    this.dir = [meioDoFundo, [...br, 90], [...fr, 90], [...bocaD, 50]];
    this.piso(filetar([bocaE, [...fl, 90], [...bl, 90], [...br, 90], [...fr, 90], bocaD], true, 0), { tipo: "fixa", dir: this.u });
    const xs = [bl[0], br[0], fl[0], fr[0]], ys = [bl[1], br[1], fl[1], fr[1]];
    this.largadaArea = { x1: Math.min(...xs) + 30, y1: Math.min(...ys) + 30, x2: Math.max(...xs) - 30, y2: Math.max(...ys) - 30, canto: CANTO_DA_LARGADA };
    this.porteira = [...bocaE, ...bocaD];
    this.andou(em(F + profundidade, 0)); this.andou();
    return this;
  }
  largadaLarga(caixa, profundidade, tipo, afunilado = 1500) {   // (afunilado: o comprimento do afunilado da "larga", 02/12)
    const W0 = this.W, [ux, uy] = this.u;
    this.W = caixa;
    const em = (tras, lateral) => [this.p[0] - ux * tras + this.n[0] * lateral, this.p[1] - uy * tras + this.n[1] * lateral];
    const bl = em(profundidade, -caixa / 2), br = em(profundidade, caixa / 2);
    const bocaE = this.lado(this.p, -1), bocaD = this.lado(this.p, 1), meioDoFundo = em(profundidade, 0);
    this.esq = [meioDoFundo, [...bl, 90], bocaE];
    this.dir = [meioDoFundo, [...br, 90], bocaD];
    this.piso(filetar([bocaE, [...bl, 90], [...br, 90], bocaD], true, 0), { tipo: "fixa", dir: this.u });
    const xs = [bl[0], br[0], bocaE[0], bocaD[0]], ys = [bl[1], br[1], bocaE[1], bocaD[1]];
    this.largadaArea = { x1: Math.min(...xs) + 30, y1: Math.min(...ys) + 30, x2: Math.max(...xs) - 30, y2: Math.max(...ys) - 30, canto: CANTO_DA_LARGADA };
    this.porteira = [...bocaE, ...bocaD];
    this.andou(meioDoFundo); this.andou();
    if (tipo === "larga") return this.funil(afunilado, W0);
    if (tipo === "reto") return this;   // (COMEÇO RETO, 02/12: a saída continua com a largura da caixa)
    return this.salao({ largura: caixa, comprimento: 450, entrada: 0, saida: 1100, larguraFinal: W0, postes: { espaco: 95, raio: 12 }, inicioDosPinos: 110 });
  }
  // TURBO (como o da corrida original: força constante enquanto a bolinha
  // está em cima): um trecho reto de L px com uma placa de turbo por quase
  // toda a largura. REGRA DE DIREÇÃO: empurra na direção do trecho.
  // forca: m/s² (o turbo original é 45 m/s² contra a gravidade de lado; aqui,
  // sem gravidade, 12 já dá ~2,5× a velocidade normal — EXPERIMENTO).
  turbo(L, forca = 12) {
    const inicio = this.p, [ux, uy] = this.u, n = this.n, w = (this.alvo ? this.alvo.W : this.W) / 2 - 16;
    this.reta(L);
    const em = (s, l) => [inicio[0] + ux * s + n[0] * l, inicio[1] + uy * s + n[1] * l];
    this.turbos.push({ poligono: [em(20, -w), em(L - 20, -w), em(L - 20, w), em(20, w)], dir: [ux, uy], forca,
                       origem: em(20, 0), comprimento: L - 40, largura: 2 * w, angulo: Math.atan2(uy, ux) });
    return this;
  }
  reta(L, { aberto = null } = {}) {
    if (this.alvo) {
      const Lt = Math.min(L, this.alvo.L - this.alvo.feito);
      this.retaDaTransicao(Lt);
      if (L - Lt > 0.5) this.reta(L - Lt, { aberto });
      return this;
    }
    if (aberto) this.abrir(aberto, true);
    const [ux, uy] = this.u, p2 = [this.p[0] + ux * L, this.p[1] + uy * L];
    this.piso([this.lado(this.p, -1), this.lado(p2, -1), this.lado(p2, 1), this.lado(this.p, 1)], { tipo: "fixa", dir: this.u });
    this.p = p2;
    this.andou();
    if (aberto) this.abrir(aberto, false);
    else { this.esq.push(this.lado(p2, -1)); this.dir.push(this.lado(p2, 1)); }
    if (aberto === "esq") this.dir.push(this.lado(p2, 1));
    if (aberto === "dir") this.esq.push(this.lado(p2, -1));
    return this;
  }
  // LIGAÇÃO (01/12, pedido do usuário: ligar duas partes da pista que não se
  // encontram sem mexer no que veio antes): um trecho em curva suave (Bézier
  // cúbica) da ponta de agora até (fx para a frente, fy para o lado) chegando com
  // o giro g (graus, em relação a agora). Paredes dos dois lados, chão em fatias
  // com a força seguindo a curva (regra de direção) e o caminho no meio.
  ligacao(fx, fy, g = 0) {
    const PASSO_DA_LIGACAO = rad(4);
    const W = this.W, t0 = this.t, u = this.u, n = this.n, p0 = [...this.p];
    const p3 = [p0[0] + u[0] * fx + n[0] * fy, p0[1] + u[1] * fx + n[1] * fy], t3 = t0 + rad(g), u3 = [Math.cos(t3), Math.sin(t3)];
    const d = Math.hypot(p3[0] - p0[0], p3[1] - p0[1]);
    // (01/12: com um tamanho fixo das "alças" da curva, a meia-volta apertava no
    // meio e a borda de dentro dobrava sobre ela mesma — leque. Agora escolhe,
    // entre alguns tamanhos, o que deixa o MENOR RAIO da curva o maior possível)
    const raioMinimo = (h) => {
      const a1 = [p0[0] + u[0] * h, p0[1] + u[1] * h], a2 = [p3[0] - u3[0] * h, p3[1] - u3[1] * h];
      let m = Infinity;
      for (let i = 0; i <= 24; i++) {
        const k = i / 24, b = 1 - k;
        const dx = 3 * b * b * (a1[0] - p0[0]) + 6 * b * k * (a2[0] - a1[0]) + 3 * k * k * (p3[0] - a2[0]), dy = 3 * b * b * (a1[1] - p0[1]) + 6 * b * k * (a2[1] - a1[1]) + 3 * k * k * (p3[1] - a2[1]);
        const ex = 6 * b * (a2[0] - 2 * a1[0] + p0[0]) + 6 * k * (p3[0] - 2 * a2[0] + a1[0]), ey = 6 * b * (a2[1] - 2 * a1[1] + p0[1]) + 6 * k * (p3[1] - 2 * a2[1] + a1[1]);
        const cruz = Math.abs(dx * ey - dy * ex), v = Math.hypot(dx, dy);
        m = Math.min(m, cruz < 1e-9 ? Infinity : (v * v * v) / cruz);
      }
      return m;
    };
    let h = Math.max(40, d * 0.42), melhor = raioMinimo(h);
    for (const f of [0.25, 0.33, 0.5, 0.6, 0.7, 0.85, 1, 1.2]) { const hh = Math.max(40, d * f), r = raioMinimo(hh); if (r > melhor * 1.02) { melhor = r; h = hh; } }
    const p1 = [p0[0] + u[0] * h, p0[1] + u[1] * h], p2 = [p3[0] - u3[0] * h, p3[1] - u3[1] * h];
    const B = (k) => { const a = 1 - k; return [a * a * a * p0[0] + 3 * a * a * k * p1[0] + 3 * a * k * k * p2[0] + k * k * k * p3[0], a * a * a * p0[1] + 3 * a * a * k * p1[1] + 3 * a * k * k * p2[1] + k * k * k * p3[1]]; };
    const D = (k) => { const a = 1 - k; const x = 3 * a * a * (p1[0] - p0[0]) + 6 * a * k * (p2[0] - p1[0]) + 3 * k * k * (p3[0] - p2[0]), y = 3 * a * a * (p1[1] - p0[1]) + 6 * a * k * (p2[1] - p1[1]) + 3 * k * k * (p3[1] - p2[1]); const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    // OS PONTOS (02/12, pedido do usuário: "otimizar o bloco de Ligação"): antes um
    // a cada 24 px (até 160 — uma Ligação longa tinha 320 paredes e 322 pontos no
    // chão, mesmo quase reta: pesava na física, no desenho e na QUEDA DE BLOCOS).
    // Agora, como a Curva (5°), um ponto quando a direção virou PASSO_DA_LIGACAO,
    // a largura mudou 1,5 px (transição) ou a cada 240 px: a curva fica igual na tela
    // (erro < 0,5 px) com bem menos pontos.
    const fino = Math.max(16, Math.min(1500, Math.ceil((d + 2 * h) / 6))), ks = [0];
    { let tgU = u, wU = W, distU = 0, antesQ = p0, andadoFino = 0;
      for (let i = 1; i < fino; i++) {
        const k = i / fino, q = B(k), tg = D(k);
        andadoFino += Math.hypot(q[0] - antesQ[0], q[1] - antesQ[1]); antesQ = q;
        const vira = Math.abs(Math.atan2(tgU[0] * tg[1] - tgU[1] * tg[0], tgU[0] * tg[0] + tgU[1] * tg[1]));
        const w = this.alvo ? this.larguraNaTransicao(andadoFino) : W;
        if (vira > PASSO_DA_LIGACAO || Math.abs(w - wU) > 1.5 || andadoFino - distU > 240) { ks.push(k); tgU = tg; wU = w; distU = andadoFino; }
      }
      ks.push(1); }
    const passos = ks.length - 1;
    let antes = null, andado = 0, fatia = null;
    const fatias = [], todosE = [], todosD = [];
    for (let i = 0; i <= passos; i++) {
      const k = ks[i], q = i === passos ? p3 : B(k), tg = i === 0 ? u : i === passos ? u3 : D(k), nk = [-tg[1], tg[0]];
      if (antes) andado += Math.hypot(q[0] - antes.q[0], q[1] - antes.q[1]);
      const Wk = this.alvo ? this.larguraNaTransicao(andado) : W;   // (encaixada num corredor de outra largura: o "S" da transição)
      const esq = [q[0] - nk[0] * Wk / 2, q[1] - nk[1] * Wk / 2], dir = [q[0] + nk[0] * Wk / 2, q[1] + nk[1] * Wk / 2];
      if (antes) {
        // (LEVE, 01/12: o chão em fatias juntas enquanto a curva quase não vira —
        // até 6° desde o começo da fatia; reta inteira = 1 zona —, a força pela
        // direção média da fatia; as paredes continuam com todos os pontos)
        if (!fatia) fatia = { esq: [antes.esq], dir: [antes.dir], tg0: antes.tg };
        fatia.esq.push(esq); fatia.dir.push(dir);
        const vira = Math.abs(Math.atan2(fatia.tg0[0] * tg[1] - fatia.tg0[1] * tg[0], fatia.tg0[0] * tg[0] + fatia.tg0[1] * tg[1]));
        if (vira > (6 * Math.PI) / 180 || i === passos) {
          const meio = [fatia.tg0[0] + tg[0], fatia.tg0[1] + tg[1]], lm = Math.hypot(...meio) || 1;
          fatias.push({ poligono: [...fatia.esq, ...fatia.dir.reverse()], tipo: "fixa", dir: [meio[0] / lm, meio[1] / lm] });
          fatia = null;
        }
        this.esq.push(esq); this.dir.push(dir);
        this.andou(q);
      }
      todosE.push(esq); todosD.push(dir);
      antes = { esq, dir, tg, q };
    }
    // O CHÃO numa peça só (01/12: em fatias, o editor mostrava riscos nas
    // emendas) e as fatias por cima, SÓ FORÇA (como os ramos da Bifurcação; a
    // última zona vale). Uma fatia só (quase reta) = a zona normal.
    if (fatias.length === 1) this.piso(fatias[0].poligono, { tipo: "fixa", dir: fatias[0].dir });
    else {
      this.piso([...todosE, ...todosD.reverse()], { tipo: "fixa", dir: fatias[0].dir });
      for (const f of fatias) this.zonas.push({ ...f, soForca: true });
    }
    if (this.alvo) this.andouNaTransicao(andado);
    this.p = p3; this.t = t3;
    return this;
  }
  // FUNIL EM "S" (28/11, o usuário viu quinas na entrada dos blocos de largura
  // fixa vindos de um corredor largo): a largura vai de agora até W2 num
  // cosseno, então a parede sai reta e chega reta (sem o canto do funil reto).
  // Vale a partir da largura de agora (esquece a transição que havia).
  funilS(L, W2) {
    this.alvo = { W0: this.W, W: W2, L, feito: 0 };
    this.retaDaTransicao(L);
    this.W = W2; this.alvo = null;
    return this;
  }
  // Funil: a largura muda aos poucos até W2
  funil(L, W2) {
    this.alvo = null;   // (o funil já muda a largura, a partir da de agora)
    // o canto onde o funil começa: bem arredondado (no meio do bloco; na
    // emenda com outro bloco não há canto para arredondar)
    for (const q of ["esq", "dir"]) { const b = this[q]; if (b.length > 1) { const u = b.at(-1); b[b.length - 1] = [u[0], u[1], Math.max(u[2] ?? 60, 140)]; } }
    const [ux, uy] = this.u, p2 = [this.p[0] + ux * L, this.p[1] + uy * L];
    const a = [this.lado(this.p, -1), this.lado(this.p, 1)], b = [this.lado(p2, -1, W2), this.lado(p2, 1, W2)];
    this.piso([a[0], b[0], b[1], a[1]], { tipo: "fixa", dir: this.u });
    this.p = p2; this.W = W2;
    this.andou();
    this.esq.push([...b[0], 140]); this.dir.push([...b[1], 140]);
    return this;
  }
  // Curva: raio (do meio do corredor), quantos graus e para que lado (+1 =
  // direita). aberto: "dentro" ou "fora" — a lateral sem parede
  curva(R, graus, lado = 1, { aberto = null } = {}) {
    const n = this.n, c = [this.p[0] + n[0] * R * lado, this.p[1] + n[1] * R * lado];
    const f0 = Math.atan2(this.p[1] - c[1], this.p[0] - c[0]), passos = Math.max(8, Math.ceil(graus / 5));
    const ponto = (f, r) => [c[0] + Math.cos(f) * r, c[1] + Math.sin(f) * r];
    // o lado de dentro da curva fica para o lado em que ela vira
    const qualDentro = lado > 0 ? "dir" : "esq", qualFora = lado > 0 ? "esq" : "dir";
    const semDentro = aberto === "dentro" || aberto === "ambos", semFora = aberto === "fora" || aberto === "ambos";
    if (semDentro) this.fecharBorda(qualDentro);
    if (semFora) this.fecharBorda(qualFora);
    const dentro = [], fora = [];
    // (com transição: a largura vai mudando pela curva, no "S" da transição)
    const comprimento = R * rad(graus), W0 = this.W;
    // a parede de dentro nunca passa do centro (04/12: chegando um corredor bem
    // mais largo que a curva, com raio pequeno, ela dava a volta — o "gancho")
    const rDentro = (Wk) => Math.max(R - Wk / 2, DENTRO_MINIMO);
    for (let k = 0; k <= passos; k++) {
      const f = f0 + lado * rad(graus) * (k / passos);
      const Wk = this.alvo ? this.larguraNaTransicao(comprimento * (k / passos)) : W0;
      dentro.push(ponto(f, rDentro(Wk))); fora.push(ponto(f, R + Wk / 2));
      if (k > 0 && !semDentro) this[qualDentro].push(ponto(f, rDentro(Wk)));
      if (k > 0 && !semFora) this[qualFora].push(ponto(f, R + Wk / 2));
      if (k > 0) this.andou(ponto(f, R));
    }
    if (this.alvo) this.andouNaTransicao(comprimento);
    this.piso([...dentro, ...fora.reverse()], { tipo: "arco", centro: c, sentido: lado });
    this.p = ponto(f0 + lado * rad(graus), R);
    this.t += lado * rad(graus);
    if (semDentro) this[qualDentro] = [lado > 0 ? this.lado(this.p, 1) : this.lado(this.p, -1)];
    if (semFora) this[qualFora] = [lado > 0 ? this.lado(this.p, -1) : this.lado(this.p, 1)];
    return this;
  }
  // Ilha: uma "lente" arredondada no meio do corredor (passa-se pelos dois
  // lados). REGRA DE DIREÇÃO: é uma bifurcação, então cada ramo tem a sua
  // força, seguindo o meio do ramo (entre a lente e a parede): abre na frente
  // da lente e fecha atrás dela. Fora da lente, a força é a da reta.
  ilha(L, larguraDaIlha) {
    const inicio = this.p, [ux, uy] = this.u, n = this.n, W = this.W;
    this.reta(L);
    const contorno = [];
    // (64 pontos: com 28, a ponta da lente virava uma quina de ~48°)
    for (let k = 0; k < 64; k++) {
      const f = (k / 64) * Math.PI * 2, s = L * 0.5 + Math.cos(f) * L * 0.34, l = Math.sin(f) * larguraDaIlha / 2;
      contorno.push([inicio[0] + ux * s + n[0] * l, inicio[1] + uy * s + n[1] * l]);
    }
    this.paredes.push(...linhas(contorno, true));
    this.obstaculos.push(contorno);
    // As zonas dos ramos (só força: o piso já é o da reta)
    const em = (s, l) => [inicio[0] + ux * s + n[0] * l, inicio[1] + uy * s + n[1] * l];
    const meia = (s) => { const q = (s - L * 0.5) / (L * 0.34); return q * q >= 1 ? 0 : (larguraDaIlha / 2) * Math.sqrt(1 - q * q); };
    const meio = (s) => (meia(s) + W / 2) / 2;   // o meio do ramo (a partir do eixo)
    const s0 = L * 0.5 - L * 0.34 - 40, s1 = L * 0.5 + L * 0.34 + 40, faixas = 10;
    for (const lado of [-1, 1]) {
      for (let i = 0; i < faixas; i++) {
        const a = s0 + ((s1 - s0) * i) / faixas, b = s0 + ((s1 - s0) * (i + 1)) / faixas;
        const dl = (meio(b) - meio(a)) * lado, d = Math.hypot(b - a, dl);
        const dir = [(ux * (b - a) + n[0] * dl) / d, (uy * (b - a) + n[1] * dl) / d];
        this.zonas.push({ poligono: [em(a, 0), em(b, 0), em(b, lado * W / 2), em(a, lado * W / 2)], tipo: "fixa", dir, soForca: true });
      }
    }
    return this;
  }
  // SALÃO DE PINOS (decisão do usuário, 28/11): um CORREDOR ALONGADO e
  // direcionado, não uma sala quadrada. Entra pelo corredor atual, alarga aos
  // poucos ("entrada" px), segue largo por "comprimento" px e afina de novo
  // ("saida" px) até a largura do corredor, na MESMA direção da entrada (ou
  // com um pequeno "desvio" lateral). A força segue o eixo longitudinal do
  // salão (da boca de entrada até a boca de saída): as paredes que alargam e
  // afinam é que levam as bolinhas de volta para o meio, e os pinos (em
  // fileiras alternadas por toda a largura) desviam pelo caminho.
  // postes: {espaco, raio}; obstaculos: polígonos (s ao longo do trecho
  // inteiro, l para o lado), arredondados (pino perto de pedra sai).
  // PINOS ESPALHADOS ATÉ A PAREDE (04/12, pedido do usuário: "os pinos chegarem
  // mais perto da parede para não ter bolinhas passando pelo canto ... espaçar
  // mais os pinos sem adicionar novos"; só o Pinos, o salao_pinos). A mesma
  // quantidade de pinos (ou menos) das 2 fileiras da grade de sempre, agora de
  // parede a parede: a fileira A com `a` pinos a cada D e a B com `a + 1` no meio
  // deles — a parede fica onde ficaria a próxima coluna de pinos, então o canto
  // é igual a qualquer vão do meio (sem faixa livre junto da parede). O vão do
  // pino até a parede (medido de lado, na inclinação da parede) nunca fica
  // abaixo de VAO_DO_PINO (1,5 bolinha): menos que isso prende numa cunha.
  espalharPinos(em, s, c, meia, hw, espaco, raio, linha, grade) {
    // (a grade — quantos por fileira e o passo D — sai da parte LARGA e vale
    // para o salão todo: nas partes inclinadas fica só o que cabe, sem bagunçar)
    const perto = (ESPESSURA / 2 + raio + VAO_DO_PINO) * Math.hypot(1, Math.abs(meia(s + 1) - meia(s - 1)) / 2), limite = meia(s) - perto;
    if (limite < 0) return;
    const B = linha % 2 === 1, { a, D, M } = grade;
    for (let i = 1; i <= (B ? a + 1 : a); i++) {
      const l = -M + D * (B ? i - 0.5 : i);
      if (Math.abs(l) <= limite + 1e-6) this.postes.push([...em(s, c + l), raio]);
    }
  }
  // a grade dos pinos espalhados, medida no meio da parte larga
  gradeDosPinos(meia, s, espaco, raio, margem) {
    const M = meia(s), hw = M - margem;
    const conta = (desloc) => Math.max(0, Math.floor((hw - desloc) / espaco) - Math.ceil((-hw - desloc) / espaco) + 1);
    const total = hw < 0 ? 0 : conta(0) + conta(espaco / 2), perto = ESPESSURA / 2 + raio + VAO_DO_PINO;
    let a = Math.max(0, Math.floor((total - 1) / 2));
    while (a > 0 && M / (a + 1) < perto) a--;   // (a fileira B, a mais perto da parede, fica a D/2 dela)
    return { a, D: (2 * M) / (a + 1), M };
  }

  salao({ largura, comprimento, entrada = 240, saida = 260, desvio = 0, postes = null, obstaculos = [], minimo = true, canto = 140, amortecedores = true, larguraFinal = null, inicioDosPinos = null }) {
    // (alarga a partir da largura de agora; com transição, sai na largura do
    // bloco — não na de quem veio antes)
    const Wsai = this.alvo ? this.alvo.W : this.W;
    this.alvo = null;
    const inicio = this.p, [ux, uy] = this.u, n = this.n, W = this.W, total = entrada + comprimento + saida, W2 = larguraFinal ?? Wsai;
    const em = (s, l) => [inicio[0] + ux * s + n[0] * l, inicio[1] + uy * s + n[1] * l];
    const A = em(entrada, -largura / 2), B = em(entrada + comprimento, -largura / 2);
    const C = em(entrada, largura / 2), D = em(entrada + comprimento, largura / 2);
    const saidaE = em(total, desvio - W2 / 2), saidaD = em(total, desvio + W2 / 2);
    // As paredes continuam as bordas do corredor (as juntas viram curva)
    const eE = this.esq.at(-1), eD = this.dir.at(-1);
    if (eE) { this.esq[this.esq.length - 1] = [eE[0], eE[1], 70]; this.esq.push([...A, canto], [...B, canto], [...saidaE, 70]); }
    if (eD) { this.dir[this.dir.length - 1] = [eD[0], eD[1], 70]; this.dir.push([...C, canto], [...D, canto], [...saidaD, 70]); }
    // (as emendas com o trecho de antes e o de depois ficam SEM arredondar no
    // piso: arredondadas, abriam uma cunha sem chão junto à parede — o
    // "buraco" que o usuário viu em 28/11; a parede continua arredondada)
    const piso = filetar([[...em(0, -W / 2), 0], [...A, canto], [...B, canto], [...saidaE, 0],
                          [...saidaD, 0], [...D, canto], [...C, canto], [...em(0, W / 2), 0]], true);
    const d = Math.hypot(total, desvio), dir = [(ux * total + n[0] * desvio) / d, (uy * total + n[1] * desvio) / d];
    this.piso(piso, { tipo: "fixa", dir, minimo });
    // A meia largura em cada ponto do eixo (para os pinos ficarem longe das paredes)
    const meia = (s) => {
      if (s < entrada) return W / 2 + (largura / 2 - W / 2) * (s / entrada);  // (entrada 0: nunca)
      if (s <= entrada + comprimento) return largura / 2;
      const t = (s - entrada - comprimento) / saida;
      return largura / 2 + (W2 / 2 - largura / 2) * t;   // (o desvio é pequeno: o centro quase não muda)
    };
    const centro = (s) => (s <= entrada + comprimento ? 0 : (desvio * (s - entrada - comprimento)) / saida);
    this.postesAntes = this.postes.length;
    if (postes) {
      const espaco = postes.espaco * GARGALO, raio = postes.raio;   // (o espaço entre os pinos cresce com a bolinha)
      // vão entre pino e parede de pelo menos ~3 bolinhas (não prende ninguém)
      const margem = raio + 55 * GARGALO;   // (o vão até a parede cresce com a bolinha)
      let linha = 0;
      const grade = postes.espalhar ? this.gradeDosPinos(meia, entrada + comprimento / 2, espaco, raio, margem) : null;
      for (let s = inicioDosPinos ?? entrada * 0.55; s <= total - saida * 0.4; s += espaco * 0.87 * (grade ? FILEIRAS_DOS_ESPALHADOS : 1), linha++) {   // (espalhados: fileiras mais longe uma da outra — 04/12, pedido do usuário: "mais espaçado no comprimento")
        const hw = meia(s) - margem, c = centro(s);
        if (grade) { this.espalharPinos(em, s, c, meia, hw, espaco, raio, linha, grade); continue; }
        if (hw < 0) continue;
        // fileiras alternadas, centradas no eixo (simétricas dos dois lados)
        const desloc = (linha % 2) * espaco / 2;
        const k0 = Math.ceil((-hw - desloc) / espaco), k1 = Math.floor((hw - desloc) / espaco);
        for (let k = k0; k <= k1; k++) this.postes.push([...em(s, c + desloc + k * espaco), raio]);
        // AMORTECEDOR na parede: sem ele, a faixa entre o último pino e a
        // parede vira um corredor livre (medido: 25% das bolinhas em cada
        // faixa de 100 px junto às paredes). Nas fileiras em que sobra mais
        // folga até a parede, um meio-pino grande colado nela (sem vão: não
        // prende) joga quem vem rente à parede de volta para os pinos.
        if (amortecedores && s > entrada + 40 && s < entrada + comprimento - 40) {
          const R = raio * 2.6;
          if (largura / 2 - (desloc + k1 * espaco) > margem + espaco * 0.45) this.postes.push([...em(s, largura / 2), R]);
          if (largura / 2 + (desloc + k0 * espaco) > margem + espaco * 0.45) this.postes.push([...em(s, -largura / 2), R]);
        }
      }
    }
    // REGRA DA GEOMETRIA: pedra perto da parede cria uma cunha que prende
    // (medido 28/11: uma ilha a ~10 px da parede prendia 13–16 de 1.000).
    // Se o vão até a parede ficar menor que 2,5 bolinhas (+ meia parede), a
    // pedra é empurrada para dentro até caber.
    const FOLGA = 2.5 * 2 * RAIO, VAO = FOLGA + 5;
    const novos = [];
    for (const poligono of obstaculos) {
      let fora = 0, dentroE = 0;
      for (const [s, l] of poligono) {
        const hw = meia(s), c = centro(s);
        fora = Math.max(fora, (l - c) - (hw - VAO));      // passou do limite do lado +
        dentroE = Math.max(dentroE, -(l - c) - (hw - VAO)); // e do lado −
      }
      const ajuste = fora > 0 && dentroE <= 0 ? -fora : dentroE > 0 && fora <= 0 ? dentroE : 0;
      const pts = filetar(poligono.map(([s, l, r]) => [...em(s, l + ajuste), r ?? 45]), true);
      this.paredes.push(...linhas(pts, true));
      this.obstaculos.push(pts);
      novos.push(pts);
    }
    // (mesma regra da área: pino a menos de 2,5 bolinhas de uma pedra sai)
    const longeDasPedras = ([x, y, r]) => novos.every((pts) => {
      if (dentro(x, y, pts)) return false;
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if (distancia(x, y, ax, ay, bx, by) - r < FOLGA) return false;
      }
      return true;
    });
    if (novos.length) this.postes = this.postes.filter((p, i) => i < this.postesAntes || longeDasPedras(p));
    this.andou(em(entrada, 0)); this.andou(em(entrada + comprimento, 0));
    this.p = em(total, desvio);
    this.andou();
    this.W = W2;
    return this;
  }
  // ÁREA ANTIGA (Etapas 0 e 1) — FORA DA REGRA DE DIREÇÃO (28/11): a sala
  // larga e quadrada com a saída para o lado e a força apontando, de cada
  // ponto, para a saída (tipo "saida") deixa a força torta em relação ao
  // corredor e os cantos sem uso. Nenhuma pista usa mais; mantida só para
  // referência (não usar em pistas novas: use salao()).
  // Um retângulo largo de cantos
  // redondos; a entrada é o corredor atual, a saída fica no lado oposto
  // (deslocada de "saida" para o lado). A força aponta, de cada ponto, para a
  // boca da saída ("forca: 'fixa'" = uma direção só para a área toda).
  // postes: {espaco, raio}; obstaculos: polígonos (s ao longo, l para o lado),
  // arredondados
  area({ largura, comprimento, saida = 0, postes = null, obstaculos = [], minimo = true, forca = "saida", canto = 160 }) {
    const inicio = this.p, [ux, uy] = this.u, n = this.n, W = this.W;
    const em = (s, l) => [inicio[0] + ux * s + n[0] * l, inicio[1] + uy * s + n[1] * l];
    const bl = em(0, -largura / 2), br = em(0, largura / 2), fl = em(comprimento, -largura / 2), fr = em(comprimento, largura / 2);
    const saidaE = em(comprimento, saida - W / 2), saidaD = em(comprimento, saida + W / 2);
    // As paredes da área continuam as bordas do corredor (a junção vira curva)
    const eE = this.esq.at(-1), eD = this.dir.at(-1);
    if (eE) { this.esq[this.esq.length - 1] = [eE[0], eE[1], 50]; this.esq.push([...bl, canto], [...fl, canto], [...saidaE, 50]); }
    if (eD) { this.dir[this.dir.length - 1] = [eD[0], eD[1], 50]; this.dir.push([...br, canto], [...fr, canto], [...saidaD, 50]); }
    const dx = comprimento, dl = saida, d = Math.hypot(dx, dl);
    const dir = [(ux * dx + n[0] * dl) / d, (uy * dx + n[1] * dl) / d];
    const piso = filetar([[...bl, canto], [...fl, canto], [...fr, canto], [...br, canto]], true);
    if (forca === "fixa") this.piso(piso, { tipo: "fixa", dir, minimo });
    else this.piso(piso, { tipo: "saida", alvo: em(comprimento + 60, saida), dir, minimo });
    this.postesAntes = this.postes.length;  // (os pinos de áreas anteriores não entram na conta)
    if (postes) {
      const { espaco, raio } = postes, margem = raio + 50;
      let linha = 0;
      for (let s = margem + 90; s <= comprimento - margem - 70; s += espaco * 0.87, linha++) {
        for (let l = -largura / 2 + margem + (linha % 2) * espaco / 2; l <= largura / 2 - margem; l += espaco) {
          // (longe dos cantos redondos)
          const cantoPerto = Math.min(s, comprimento - s) < canto * 0.6 && Math.abs(l) > largura / 2 - canto * 0.6;
          if (!cantoPerto) this.postes.push([...em(s, l), raio]);
        }
      }
    }
    const novos = [];
    for (const poligono of obstaculos) {
      const pts = filetar(poligono.map(([s, l, r]) => [...em(s, l), r ?? 45]), true);
      this.paredes.push(...linhas(pts, true));
      this.obstaculos.push(pts);
      novos.push(pts);
    }
    // REGRA DA GEOMETRIA: pino perto de uma pedra cria um vão que prende
    // bolinha (medido: um pino a 16 px de uma pedra prendia 2 em toda
    // corrida). Pino a menos de 2,5 bolinhas de uma pedra sai.
    const FOLGA = 2.5 * 2 * RAIO;
    const longeDasPedras = ([x, y, r]) => novos.every((pts) => {
      if (dentro(x, y, pts)) return false;
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        if (distancia(x, y, ax, ay, bx, by) - r < FOLGA) return false;
      }
      return true;
    });
    if (novos.length) this.postes = this.postes.filter((p, i) => i < this.postesAntes || longeDasPedras(p));
    this.p = em(comprimento, saida);
    return this;
  }
  // A CHEGADA: uma linha atravessando o corredor; depois dela, um trecho curto fechado
  // ---------- DIVISÃO: um corredor que vira DOIS ----------
  // Alarga, um divisor arredondado (o "nariz") separa e cada ramo faz uma
  // curva para o seu lado (cada um com a força dele: regra de direção). O
  // caminho principal segue o ramo da esquerda; o da direita vira uma saída
  // a mais (saidasExtras).
  // pontas: a direção em que cada ramo termina (0 = os dois PARALELOS; =
  // angulo: em V); afastamento: a reta entre a curva que abre e a que volta
  // colada (28/11, o padrão do bloco): sem os ramos — as duas saídas saem
  // paralelas, uma colada na outra, depois do nariz (retas de RETA_COLADA px)
  divisao({ angulo = 35, raio = 450, abertura = 220, pontas = null, afastamento = 0, ponta = 0, colada = false } = {}) {
    // (W: a largura do bloco; com transição, o funil sai da largura de quem
    // chega; "ponta": a reta antes, que agora faz parte do funil em S)
    const W = this.alvo ? this.alvo.W : this.W, g = 24;
    // COLADA (03/12, pedidos do usuário: "mais RETO o meio dele, mais junta a
    // parede, para não ter aquele vão no meio. Juntando as 2 paredes (não virar
    // 1 parede só)" e "as pistas dos cantos sigam a largura Padrão das retas e
    // curvas, e não alargue por alargar"): os dois ramos têm a largura do
    // corredor e andam COLADOS — as duas paredes de dentro encostadas (centro a
    // ESPESSURA/2 do meio) —; logo depois do nariz (RETA_DO_AJUSTE px) cada ramo desliza
    // (um "S" suave, sem mudar a largura) até a emenda de sempre (g/2 do meio):
    // as saídas não saem do lugar e as pistas salvas continuam encaixando.
    // O alargamento vai só até a largura dos dois ramos colados.
    const J = colada ? ESPESSURA / 2 : g / 2;
    this.funilS(ponta + Math.max(abertura, (W + g) * 1.1), 2 * W + 2 * J);
    const base = [...this.p], t0 = this.t, u = this.u, n = this.n;
    const em = (s, l) => [base[0] + u[0] * s + n[0] * l, base[1] + u[1] * s + n[1] * l];
    // o NARIZ: as duas paredes de dentro se juntam nele (pontudo quando colada)
    const nariz = [base[0] - u[0] * 50, base[1] - u[1] * 50, colada ? 3 : 28];
    // A FAIXA DO NARIZ (03/12, pedido do usuário: "quando ela vai bem no meio
    // ela já escorrega mais para um dos lados, sem chegar com tudo e subir no
    // meio da divisão"): um trecho na frente da ponta, no meio do alargamento,
    // onde o chão empurra de leve para o lado em que a bolinha já está (ver
    // NARIZ_DA_DIVISAO em fisica.js). Só força (meia largura do corredor, dentro do chão).
    {
      const pt = [nariz[0], nariz[1]], L = NARIZ_DA_DIVISAO.alcance, m = W * 0.5;
      const atras = (s, l) => [pt[0] - u[0] * s + n[0] * l, pt[1] - u[1] * s + n[1] * l];
      this.piso([atras(0, -m), atras(0, m), atras(L, m), atras(L, -m)], { tipo: "fixa", dir: [u[0], u[1]], soForca: true, nariz: { p: pt, u: [u[0], u[1]], n: [n[0], n[1]] } });
    }
    if (colada) {
      const F = RETA_COLADA, T = RETA_DO_AJUSTE, G = g / 2, K = 8;
      // o quanto a beira de dentro do ramo fica do meio, em cada ponto.
      // COLADAS SÓ NO NARIZ (03/12, pedido do usuário: "só na junção EM SI ser
      // junto, um pouco depois já divide mais"): o deslize até a emenda (g/2)
      // é logo DEPOIS do nariz, nos primeiros RETA_DO_AJUSTE px; o resto segue
      // separado até a saída (que não muda de lugar). Antes: coladas até perto do fim.
      const meio = (s) => (s >= T ? G : J + ((G - J) * (1 - Math.cos((Math.PI * s) / T))) / 2);
      const S = [...Array.from({ length: K + 1 }, (_, i) => (T * i) / K), F];
      const dentro = {}, fora = {};
      for (const l of [-1, 1]) {
        dentro[l] = S.map((s) => em(s, l * meio(s)));
        fora[l] = S.map((s) => em(s, l * (meio(s) + W)));
        for (let i = 0; i < S.length - 1; i++) {
          const a = em(S[i], l * (meio(S[i]) + W / 2)), b = em(S[i + 1], l * (meio(S[i + 1]) + W / 2)), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          this.piso([dentro[l][i], dentro[l][i + 1], fora[l][i + 1], fora[l][i]], { tipo: "fixa", dir: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] });
        }
      }
      // as de fora continuam as do alargamento; as de dentro, encostadas, se juntam no nariz
      this.paredes.push(...linhas(filetar([...this.esq, ...fora[-1].slice(1)])), ...linhas(filetar([...this.dir, ...fora[1].slice(1)])));
      this.paredes.push(...linhas(filetar([...dentro[-1].slice().reverse(), nariz, ...dentro[1]])));
      this.caminho.push(...S.map((s) => em(s, -(meio(s) + W / 2))));
      this.esq = []; this.dir = [];
      this.saidasExtras.push({ p: em(F, G + W / 2), t: t0, W });
      this.p = em(F, -(G + W / 2)); this.t = t0;
      this.W = W;
      return this;
    }
    // (as pistas salvas com os ramos abertos, "Em V"/"Paralelas": como antes)
    const ramo = (lado) => {
      const b = new Tartaruga(W);
      b.p = [base[0] + n[0] * lado * (W / 2 + g / 2), base[1] + n[1] * lado * (W / 2 + g / 2)];
      b.t = t0;
      return b;
    };
    const E = ramo(-1), D = ramo(1);
    E.esq = this.esq; E.dir = [E.lado(E.p, 1)];
    D.dir = this.dir; D.esq = [D.lado(D.p, -1)];
    E.andou(base); E.andou();
    const R = Math.max(raio, W / 2 + 60);
    const volta = pontas === null ? 0 : Math.max(0, angulo - pontas);
    for (const [r, s] of [[E, -1], [D, 1]]) {
      r.curva(R, angulo, s);
      if (afastamento > 0) r.reta(afastamento);
      if (volta > 0) r.curva(R, volta, -s);
      r.reta(80);
    }
    this.paredes.push(...linhas(filetar(E.esq)), ...linhas(filetar(D.dir)));
    this.paredes.push(...linhas(filetar([...E.dir.slice().reverse(), nariz, ...D.esq])));
    for (const r of [E, D]) { this.zonas.push(...r.zonas); this.postes.push(...r.postes); }
    this.caminho.push(...E.caminho.slice(1));
    this.esq = []; this.dir = [];
    this.saidasExtras.push({ p: [...D.p], t: D.t, W });
    this.p = [...E.p]; this.t = E.t;
    this.W = W;   // (cada ramo tem a largura do corredor, não a do alargamento)
    return this;
  }
  // ---------- ROLETA: um tambor redondo com pás que giram ----------
  // Entra pelo canal, o rotor (corpo da física que gira de verdade) bate
  // nas bolinhas; dentro do tambor a força acompanha o giro (desde 29/11 SEM
  // o puxão para a boca de saída: ver ROLETA_PUXA_PARA_A_SAIDA em fisica.js).
  // A saída pode ficar em qualquer ângulo (saida: graus em
  // relação a seguir reto; a mecânica justifica a direção diferente).
  roleta({ raio = 300, saida = 0, pas = 4, voltas = 120, sentido = 1, folga = 0.9 } = {}) {
    const W0 = this.W, W = this.alvo ? this.alvo.W : this.W, R = Math.max(raio, W + 60), canal = 220;  // (era 100: a entrada larga afunilava quase num degrau — 28/11)
    this.alvo = null; this.W = W;
    const t0 = this.t, u = this.u, n = this.n, o = [...this.p];
    const em = (s, l) => [o[0] + u[0] * s + n[0] * l, o[1] + u[1] * s + n[1] * l];
    const C = em(canal + R, 0);
    const ang = (a) => [C[0] + Math.cos(t0 + a) * R, C[1] + Math.sin(t0 + a) * R];
    // BOCAS LARGAS (28/11, medido com 1.000 bolinhas: com a boca do tamanho
    // do corredor a roleta passava ~23 por segundo e a fila na entrada era
    // eliminada pela parede da morte): a entrada abre até Wb na parede do
    // tambor e a saída afunila de Wb até o corredor (a saída não sai do lugar)
    const Wb = Math.min(W * 1.8 * GARGALO, R * 1.3), d = Math.asin(Math.min(0.95, Wb / 2 / R));
    // A SAÍDA nunca encosta na boca de entrada (28/11, visto pelo usuário: com
    // a saída perto de ±120° e o tambor pequeno, as duas bocas se cruzavam e
    // sobravam pedaços de parede soltos e sobrepostos): entre uma boca e a
    // outra fica sempre pelo menos 20° de parede do tambor
    // DE 45 EM 45° (28/11, pedido do usuário: "tudo grudar sempre nos 45
    // graus"; ±135° só se as bocas não se sobrepuserem): saída múltipla de 45°
    // pode ficar com só 10° de parede entre as bocas (±135° cabe com tambor
    // de ~600 ou mais); se não cabe, desce de 45 em 45° até caber (135 → 90
    // → 45). Saída fora dos 45° (pista salva antes) = o limite antigo de 20°.
    let ax;
    if (saida % 45 === 0) {
      const cabe = Math.PI - 2 * d - rad(10);
      let s45 = saida;
      while (Math.abs(rad(s45)) > cabe + 1e-9) s45 -= Math.sign(s45) * 45;
      ax = rad(s45);
    } else {
      const limite = Math.PI - 2 * d - rad(20);
      ax = Math.max(-limite, Math.min(limite, rad(saida)));
    }
    const dirX = [Math.cos(t0 + ax), Math.sin(t0 + ax)], perp = [-dirX[1], dirX[0]];
    const fimX = (lado) => [C[0] + dirX[0] * (R + canal) + perp[0] * lado * W / 2, C[1] + dirX[1] * (R + canal) + perp[1] * lado * W / 2];
    const arco = (de, ate) => { const pts = [], k = Math.max(6, Math.ceil(Math.abs(ate - de) / rad(6))); for (let i = 0; i <= k; i++) pts.push(ang(de + ((ate - de) * i) / k)); return pts; };
    // de cima (esquerda) e de baixo (direita), cada uma uma parede só
    // o canal de entrada: sai da emenda RETO e vai da largura de quem vem
    // antes até a da roleta num "S" (antes, a parede saía inclinada da emenda
    // e fazia quina quando as larguras eram diferentes — 28/11)
    const canalDe = (lado) => { const pts = []; for (let i = 0; i <= 24; i++) { const sl = (canal * i) / 24, w = W0 + (Wb - W0) * (1 - Math.cos((Math.PI * i) / 24)) / 2; pts.push(em(sl, (lado * w) / 2)); } return pts; };
    const cima = [...canalDe(-1), [...ang(Math.PI + d), 80], ...arco(Math.PI + d, 2 * Math.PI + ax - d).slice(1, -1), [...ang(2 * Math.PI + ax - d), 80], fimX(-1)];
    const baixo = [...canalDe(1), [...ang(Math.PI - d), 80], ...arco(Math.PI - d, ax + d).slice(1, -1), [...ang(ax + d), 80], fimX(1)];
    this.paredes.push(...linhas(filetar(cima)), ...linhas(filetar(baixo)));
    this.esq = []; this.dir = [];
    // piso e forças: canal de entrada, tambor, canal de saída
    const bocaE = em(canal + R - R * Math.cos(d), 0);
    // (os pisos das bocas vão só até a corda da boca, um pouco para dentro do
    // tambor: antes começavam fora do círculo e sobravam pedaços de chão para
    // fora das paredes — visto pelo usuário em 28/11)
    const corda = canal + R - R * Math.cos(d) + 4;
    this.piso([...canalDe(-1), em(corda, -Wb / 2), em(corda, Wb / 2), ...canalDe(1).reverse()], { tipo: "fixa", dir: u });
    this.piso(arco(0, 2 * Math.PI).slice(0, -1), { tipo: "roleta", centro: C, sentido: sentido >= 0 ? 1 : -1, alvo: ang(ax), dir: dirX, minimo: false });
    const s0 = [C[0] + dirX[0] * (R * Math.cos(d) - 4), C[1] + dirX[1] * (R * Math.cos(d) - 4)], s1 = [C[0] + dirX[0] * (R + canal), C[1] + dirX[1] * (R + canal)];
    this.piso([[s0[0] - perp[0] * Wb / 2, s0[1] - perp[1] * Wb / 2], [s1[0] - perp[0] * W / 2, s1[1] - perp[1] * W / 2],
               [s1[0] + perp[0] * W / 2, s1[1] + perp[1] * W / 2], [s0[0] + perp[0] * Wb / 2, s0[1] + perp[1] * Wb / 2]], { tipo: "fixa", dir: dirX });
    // PÁS PERTO DA PAREDE (29/11, pedidos do usuário: 1,75 e depois 0,9
    // bolinha, ajustável no editor — `folga`; era braco R − 55 = ~2,1
    // bolinhas): a ponta da pá (braco + meia espessura 6) fica a `folga`
    // bolinhas (diâmetros) da face da parede (R − 5)
    this.rotores.push({ centro: C, cubo: 34, braco: R - 5 - 6 - folga * 2 * RAIO, pas: Math.round(pas), espessura: 12, omega: (rad(voltas) * (sentido >= 0 ? 1 : -1)) });
    // o caminho (Top 10 e parede da morte) vira para a saída numa CURVA suave
    // pelo tambor (antes: reto até o centro e reto para a saída — a parede da
    // morte virava de uma vez; 28/11)
    this.andou(o); this.andou(bocaE);
    const E = [C[0] + dirX[0] * R * Math.cos(d), C[1] + dirX[1] * R * Math.cos(d)];
    for (let i = 1; i <= 16; i++) { const k = i / 16, a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k; this.andou([a * bocaE[0] + b * C[0] + c * E[0], a * bocaE[1] + b * C[1] + c * E[1]]); }
    this.andou(s1);
    this.p = s1; this.t = t0 + ax;
    return this;
  }
  // ---------- CANHÃO: enfileira, dispara por cima de um vão e pousa ----------
  // O canal afina até o cano; quem passa a boca do cano
  // é disparado na direção dele a "velocidade" m/s e VOA (sem bater em nada,
  // sem cair) pelo vão de "distancia" px sem chão, até pousar na plataforma do
  // outro lado (física em fisica.js; desenho: sobe e desce)
  canhao({ distancia = 500, velocidade = 16 } = {}) {
    // O CANO LARGO (28/11, medido com 1.000 bolinhas: o cano de 46 px, uma
    // bolinha por vez, passava ~11 por segundo e a parede da morte eliminava
    // quase metade na fila). Agora o cano tem 3/4 do corredor: vários tiros
    // lado a lado.
    // (TAMANHO FIXO, 28/11: W é a largura do bloco, não a de quem chega; um
    // corredor mais largo antes vira a "entrada grande", afunilando até o cano)
    const W = this.alvo ? this.alvo.W : this.W, cano = Math.min(W - 6, Math.max(60, Math.round(W * 0.75 * GARGALO)));   // (cresce com a bolinha: 28/11)
    // (o funil até o cano cresce com a largura: corredor largo afinando em
    // 220 px fazia quinas — visto em 28/11)
    // (a reta de 80 e o funil viraram UM funil em S do mesmo comprimento: a
    // entrada larga afina sem quina e a boca não sai do lugar)
    this.funilS(80 + Math.max(220, (W - cano) * 1.2), cano); this.reta(160);
    const boca = [...this.p], u = this.u, n = this.n;
    const g = cano / 2 + 10;
    // o vão (sem chão, sem paredes) e a plataforma do pouso
    const P = Math.max(W, 260, cano * 2.2);
    // MIRA NUMA ÁREA (28/11, pedido do usuário: "um pouquinho mais de caos"):
    // cada tiro cai num ponto sorteado da plataforma — de "perto" a "longe"
    // (px a partir da boca, no sentido do tiro) e até "lado" px para cada
    // lado do meio —, para as bolinhas se baterem no pouso e seguirem por
    // caminhos diferentes (sorteio com a semente: igual em todas as páginas)
    const area = { perto: distancia + 40, longe: distancia + 150, lado: Math.max(0, P / 2 - 16 - RAIO - 30) };
    this.canhoes.push({ cano, gatilho: [boca[0] + n[0] * -g, boca[1] + n[1] * -g, boca[0] + n[0] * g, boca[1] + n[1] * g],
                        dir: [...u], velocidade, duracao: (distancia + 90) / (velocidade * 30), altura: Math.min(260, 60 + distancia * 0.25), de: boca, area });
    this.fecharBordas();
    this.p = [boca[0] + u[0] * distancia, boca[1] + u[1] * distancia];
    this.andou();
    this.W = P;
    this.comecarBordas();
    this.reta(260); this.funil(Math.max(240, Math.abs(P - W) * 1.2), W); this.reta(80);
    return this;
  }
  // ---------- FUNIL 3D: uma bacia que afunda até um buraco no meio ----------
  // (ideia do usuário, 28/11, esboço aprovado). O canal entra RETO na bacia
  // redonda; "mira" (-1 a 1) é por onde ele entra: 0 = mirando o centro (a
  // bolinha desce direto, sem girar), ±1 = quase na tangente (gira muito; o
  // sinal escolhe o sentido do giro). Dentro da bacia a força puxa para o
  // centro e cresce perto do buraco (física em fisica.js, zona "funil3d").
  // Quem chega ao buraco some por baixo, passa por um CANO RETO (decisão do
  // usuário) e sai por uma boca no chão logo depois da bacia, na mesma
  // direção da entrada (a mecânica justifica o pequeno desvio para o lado).
  // TAMANHO FIXO (decisão do usuário): bacia de RAIO 600 px (28/11, escolhida
  // no visor depois da medição; era 300), buraco de 3 bolinhas.
  funil3d({ mira = 0.5, raio = 600, pinos = 0, saida = 0 } = {}) {
    const W0 = this.W, W = this.alvo ? this.alvo.W : this.W, R = raio, H = 3 * RAIO, canal = 260;
    this.alvo = null; this.W = W;
    const t0 = this.t, u = this.u, n = this.n, o = [...this.p];
    const em = (s, l) => [o[0] + u[0] * s + n[0] * l, o[1] + u[1] * s + n[1] * l];
    // o centro da bacia: para o lado oposto da mira (o canal entra de lado) e
    // longe o bastante para a largura do canal ficar pronta antes da emenda
    const { S, c, RHO } = centroDoFunil3d(mira, W, R), C = em(S, c);
    const ponto = (f) => em(S + Math.cos(f) * R, c + Math.sin(f) * R);
    // A EMENDA canal → bacia (28/11, o usuário viu quinas): em cada lado, uma
    // curva de raio RHO TANGENTE à parede do canal e ao círculo da bacia (o
    // filetar não dava conta: os pedacinhos do arco são curtos e o raio
    // encolhia até virar quina). Centro da curva: RHO para fora da parede do
    // canal e a R + RHO do centro da bacia.
    const emenda = (sinal) => {
      const lf = sinal * (W / 2 + RHO), sf = S - Math.sqrt((R + RHO) ** 2 - (lf - c) ** 2);
      const t1 = [sf, sinal * W / 2], q = R / (R + RHO), t2 = [S + (sf - S) * q, c + (lf - c) * q];
      let a1 = Math.atan2(t1[1] - lf, t1[0] - sf), a2 = Math.atan2(t2[1] - lf, t2[0] - sf);
      while (a2 - a1 > Math.PI) a2 -= 2 * Math.PI;
      while (a1 - a2 > Math.PI) a2 += 2 * Math.PI;
      const curva = [];
      for (let i = 1; i < 12; i++) { const a = a1 + ((a2 - a1) * i) / 12; curva.push(em(sf + Math.cos(a) * RHO, lf + Math.sin(a) * RHO)); }
      const norm = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      return { s: sf, curva, angulo: norm(Math.atan2(t2[1] - c, t2[0] - S)), fim: em(...t2) };
    };
    // a lateral do canal: da largura de quem chega até W num "S" (sempre nos
    // mesmos 260 px, mesmo que a parede acabe antes), depois reta até a emenda
    const lado = (s1, sinal) => {
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const sl = (canal * i) / 24;
        if (sl >= s1 - 1) break;
        pts.push(em(sl, (sinal * (W0 + (W - W0) * (1 - Math.cos((Math.PI * i) / 24)) / 2)) / 2));
      }
      pts.push(em(s1, (sinal * W) / 2));
      return pts;
    };
    const E = emenda(-1), D = emenda(1), fE = E.angulo;
    let fD = D.angulo;
    while (fD <= fE) fD += 2 * Math.PI;
    const arco = []; const k = Math.max(24, Math.ceil((fD - fE) / rad(4)));
    for (let i = 0; i <= k; i++) arco.push(ponto(fE + ((fD - fE) * i) / k));
    // UMA parede só: o lado esquerdo do canal, a emenda, a volta da bacia, a
    // outra emenda e o lado direito (sem filetar: já está tudo arredondado)
    const ladoE = lado(E.s, -1), ladoD = lado(D.s, 1);
    this.paredes.push(...linhas([...ladoE, ...E.curva, ...arco, ...D.curva.slice().reverse(), ...ladoD.slice().reverse()]));
    this.esq = []; this.dir = [];
    // pisos e forças: o canal com as emendas (reto) e a bacia (a última vale
    // onde se sobrepõem); o ponto do centro fecha o canal por dentro da bacia
    this.piso([...ladoE, ...E.curva, E.fim, C, D.fim, ...D.curva.slice().reverse(), ...ladoD.slice().reverse()], { tipo: "fixa", dir: u });
    const bacia = []; for (let i = 0; i < 96; i++) bacia.push(ponto((i / 96) * 2 * Math.PI));
    this.piso(bacia, { tipo: "funil3d", centro: C, raio: R, buraco: H, minimo: false });
    // PINOS NO MEIO (01/12, pedido do usuário): n pinos (0 a 3) num círculo
    // em volta do buraco, a PINOS_DO_FUNIL.circulo do raio da bacia, longe do
    // buraco e da parede (nada de cunha); o 1º do lado de onde o canal vem
    const P = PINOS_DO_FUNIL, nPinos = Math.max(0, Math.min(3, Math.round(pinos || 0)));
    const pinosDoFunil = [];
    for (let i = 0; i < nPinos; i++) {
      const f = Math.PI + (2 * Math.PI * i) / nPinos;
      pinosDoFunil.push([...em(S + Math.cos(f) * R * P.circulo, c + Math.sin(f) * R * P.circulo), P.raio]);
    }
    this.postes.push(...pinosDoFunil);   // (o pino de verdade: colisão e desenho, como os do Salão)
    // a saída: uma plataforma com o fundo fechado logo depois da bacia; a boca
    // do cano fica no chão dela
    // A BOCA RETANGULAR (01/12, pedido do usuário: bolinhas ficavam presas
    // atrás da boca redonda): um retângulo de cantos arredondados da largura
    // da caixa, ENCOSTADO na parede de trás dela (sem chão atrás); as bolinhas
    // saem numa faixa no meio dele. bocaFundo/bocaLargura = o buraco (sem a
    // borda de 7 px do cano); boca = o centro dele.
    // DIREÇÃO DA SAÍDA (01/12, pedido do usuário): a caixa fica em volta da bacia,
    // no ângulo escolhido (de 45 em 45°, como a Roleta). Se ela batesse no CANAL
    // de entrada (o vão da parede da bacia, onde ele chega), volta de 45 em 45°
    // em direção ao 0 até caber. 0° = exatamente o de antes.
    const vaoMeio = (fE + fD) / 2 + Math.PI, vaoMeia = Math.PI - (fD - fE) / 2, caixaMeia = Math.atan((W / 2 + 40) / (R + 60));
    const distAng = (a, b) => { let d = ((a - b) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; return Math.abs(d); };
    let graus = Math.max(-135, Math.min(135, Math.round((saida || 0) / 45) * 45));
    while (graus !== 0 && distAng(rad(graus), vaoMeio) < vaoMeia + caixaMeia + rad(12)) graus -= Math.sign(graus) * 45;
    const us = graus ? [Math.cos(t0 + rad(graus)), Math.sin(t0 + rad(graus))] : u;
    const fundoDaCaixa = [C[0] + us[0] * (R + 60), C[1] + us[1] * (R + 60)], bocaFundo = BOCA_DO_FUNIL.fundo, bocaLargura = W - 32;
    const atras = ESPESSURA / 2 + 7 + bocaFundo / 2;   // (a face da parede + a borda do cano + meio buraco)
    const boca = [fundoDaCaixa[0] + us[0] * atras, fundoDaCaixa[1] + us[1] * atras];
    this.funis.push({ centro: C, raio: R, buraco: H, boca, dir: [...us], largura: W, giro: c <= 0 ? 1 : -1, pinos: pinosDoFunil, bocaFundo, bocaLargura });
    this.andou(o); this.andou(em(canal, 0)); this.andou(C); this.andou(boca);
    this.p = fundoDaCaixa; this.t = graus ? t0 + rad(graus) : t0;
    const fundo = [...this.p];
    // (cantos de trás com raio 20: com 50 a curva entrava na boca retangular)
    this.esq = [fundo, [...this.lado(fundo, -1), 20]]; this.dir = [fundo, [...this.lado(fundo, 1), 20]];
    const zonasAntes = this.zonas.length;
    this.reta(330);
    // EMPURRÃO NA CAIXA DA SAÍDA (01/12, pedido do usuário): +BOCA_DO_FUNIL.empurrao
    // m/s² para a frente (como a descida da largada), para a multidão sair da boca
    for (const z of this.zonas.slice(zonasAntes)) z.descida = BOCA_DO_FUNIL.empurrao;
    return this;
  }
  // ---------- FINAL: ARCO ----------
  // Um trecho curto e o arco: duas colunas e a linha entre elas. Chega quem
  // cruza a linha (como o FINAL); depois dela não há chão nem caixa
  arcoDeChegada() {
    this.reta(Math.max(120, this.alvo ? this.alvo.L - this.alvo.feito : 0));
    const a = this.lado(this.p, -1), b = this.lado(this.p, 1), n = this.n;
    this.linhaDeChegada = [...a, ...b];
    const ca = [a[0] - n[0] * 14, a[1] - n[1] * 14], cb = [b[0] + n[0] * 14, b[1] + n[1] * 14];
    this.postes.push([...ca, 18], [...cb, 18]);
    this.arco = { a: ca, b: cb };
    // (03/12: a linha do Arco fica no FIM do chão — as faixas a mais vão para trás, em cima dele)
    this.chegadaAtras = true;
    this.fecharBordas();
    return this;
  }
  // ---------- PORTAL AZUL (02/12, pedido do usuário) ----------
  // Um trecho curto que termina no portão: quem cruza a linha dele (no chão)
  // vai para o PORTAL ROSA do mesmo canal (fisica.js). Atrás do portão o fundo
  // é fechado, como no Final (o caminho vai só até o portão).
  portalAzul() {
    if (this.alvo) this.reta(this.alvo.L - this.alvo.feito);
    this.reta(PORTAL.antes);
    this.portal = { linha: [...this.lado(this.p, -1), ...this.lado(this.p, 1)], centro: [...this.p], dir: this.u, W: this.W };
    const fimDoCaminho = this.caminho.length;
    this.reta(PORTAL.fundo);
    this.caminho.length = fimDoCaminho;
    const fimE = this.esq.pop(), fimD = this.dir.pop();
    this.esq.push([fimE[0], fimE[1], 30], [fimD[0], fimD[1], 30], ...this.dir.reverse());
    this.dir = [];
    this.fecharBordas();
    return this;
  }
  // ---------- BARREIRA (26/12, pedido do usuário) ----------
  // Uma reta curta com o campo no meio: quem passa para a frente não volta. Vindo
  // de outra largura, o campo fica depois do "S" (o comprimento total não muda).
  barreira(L) {
    const antes = Math.min(L, Math.max(L / 2, this.alvo ? this.alvo.L - this.alvo.feito : 0));
    this.reta(antes);
    this.barreiras.push({ linha: [...this.lado(this.p, -1), ...this.lado(this.p, 1)], centro: [...this.p], dir: this.u, W: this.W });
    if (L - antes > 0.5) this.reta(L - antes);
    return this;
  }
  chegada() {
    if (this.alvo) this.reta(this.alvo.L - this.alvo.feito);
    this.linhaDeChegada = [...this.lado(this.p, -1), ...this.lado(this.p, 1)];
    const fimDoCaminho = this.caminho.length;
    this.reta(200);
    this.caminho.length = fimDoCaminho;   // (o caminho vai só até a linha)
    // O fundo fechado: a borda da esquerda dá a volta e continua pela da
    // direita, de trás para a frente (uma parede só, cantos arredondados)
    const fimE = this.esq.pop(), fimD = this.dir.pop();
    this.esq.push([fimE[0], fimE[1], 40], [fimD[0], fimD[1], 40], ...this.dir.reverse());
    this.dir = [];
    this.fecharBordas();
    return this;
  }
  pronta(nome) {
    this.fecharBordas();
    const xs = [], ys = [];
    if (this.linhaDeChegada) { xs.push(this.linhaDeChegada[0], this.linhaDeChegada[2]); ys.push(this.linhaDeChegada[1], this.linhaDeChegada[3]); }
    for (const z of this.zonas) for (const [x, y] of z.poligono) { xs.push(x); ys.push(y); }
    for (const p of this.paredes) { xs.push(p[0], p[2]); ys.push(p[1], p[3]); }
    const caixa = { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
    return {
      nome, paredes: this.paredes, postes: this.postes, zonas: this.zonas, obstaculos: this.obstaculos, turbos: this.turbos,
      // (as zonas "soForca" só mudam a direção, ex. os ramos da ilha: não são piso)
      pisos: this.zonas.filter((z) => !z.soForca).map((z) => z.poligono),
      largada: this.largadaArea, porteira: this.porteira, chegada: this.linhaDeChegada, chegadaAtras: !!this.chegadaAtras, caixa,
      limites: { x1: caixa.x1 - 400, y1: caixa.y1 - 400, x2: caixa.x2 + 400, y2: caixa.y2 + 400 },
      caminho: this.caminho, blocos: this.blocos,
      rotores: this.rotores, canhoes: this.canhoes, funis: this.funis, bumpers: this.bumpers, caixas: this.caixas, arco: this.arco, saidasExtras: this.saidasExtras,
      portal: this.portal, saidasDePortal: this.saidasDePortal, botoes: this.botoes, portas: this.portas, barreiras: this.barreiras, freios: this.freios,
    };
  }
}

// FUNIL 3D: onde fica o centro da bacia no bloco (S: ao longo; c: para o
// lado), para a mira e a largura W. A emenda mais perto da entrada começa a
// pelo menos 280 px (os 260 do "S" da largura + 20): sem isso, vindo de um
// corredor de outra largura, a parede fazia quina na emenda (28/11).
// FUNIL 3D: o quanto o canal pode ir para o lado (100% da mira) — o MÁXIMO
// (28/11, pedido do usuário): a parede de fora do canal fica a 10 px de
// tangenciar a bacia (era 30)
export const maximoDaMira = (W, R = 300) => R - W / 2 - 10;
export function centroDoFunil3d(mira, W, R = 300) {
  const RHO = 90, e = Math.max(-1, Math.min(1, mira)) * maximoDaMira(W, R), c = -e;
  const recuo = Math.max(...[-1, 1].map((s) => Math.sqrt((R + RHO) ** 2 - (s * (W / 2 + RHO) - c) ** 2)));
  return { S: 280 + recuo, c, RHO };
}
// A caixa da largada cresce com o número de bolinhas (cabe todo mundo)
// (02/12: com a folga das paredes, cresce para trás até caber todo mundo na grade de verdade)
export function profundidadeDaLargada(quantas, caixa) {
  const d = 2 * RAIO + 2, porLinha = Math.max(1, Math.floor((caixa - 66) / d));   // (a grade da largada: uma bolinha + 2 px)
  let P = Math.max(300, Math.ceil(quantas / porLinha) * d + 100);
  const cabem = (P) => gradeDaLargada({ x1: 30, y1: 30, x2: caixa - 30, y2: P - 30, canto: CANTO_DA_LARGADA }).length;
  for (let i = 0; i < 200 && cabem(P) < quantas; i++) P += d;
  return P;
}

