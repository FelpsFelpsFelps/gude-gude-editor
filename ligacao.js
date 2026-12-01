// cima/ligacao.js — a LIGAÇÃO AUTOMÁTICA do editor (arrastar de uma saída
// solta até uma entrada solta, como os conectores do Lucidchart).
//
// Por que existe: a Curva vai de 45° em 45° e as retas/raios de degrau em
// degrau, então uma pista que dá a volta quase nunca fecha EXATAMENTE na
// entrada do bloco de destino (o encaixe aceita no máximo 1,5 px e 1,5°).
//
// Como funciona: calcula um caminho que sai da saída (posição e direção) e
// chega na entrada (posição e direção) usando SÓ as peças que já existem —
// Curva e Reta — com valores "quebrados" (ex.: Curva de 63,417°, Reta de
// 512,3 px). O código de pista já guarda valores fora da barra (ver
// escreverParametros em codigo.js), então a pista continua valendo no
// programa da live sem nenhuma peça nova. Os blocos não saem do lugar: só
// entram as peças do meio.
//
// Formas testadas (como as curvas de Dubins, com raio livre):
//   Reta · Curva · Curva+Reta · Reta+Curva · Reta+Curva+Reta · Curva+Reta+Curva
// Regras das peças (as mesmas de blocos.js): Curva de 45° a 270° (mais que
// 270°: duas curvas iguais), raio de 150 a 1500 (e pelo menos meia largura do
// corredor + 60); Reta de 60 a 3000 (mais comprida: várias retas iguais).
// Entre as que valem, a mais CURTA primeiro (decisão do usuário).

const GRAU = Math.PI / 180;
const VOLTA = Math.PI * 2;
export const RAIO_MAXIMO = 1500;
const RETA_MINIMA = 60, RETA_MAXIMA = 3000;
const ANGULO_MINIMO = 45, ANGULO_MAXIMO = 270;
// (abaixo disto o trecho é "nada" e some: o erro que sobra fica bem dentro
// da folga do encaixe, 1,5 px)
const RETA_NULA = 0.3, ANGULO_NULO = 0.005;
const PASSO_DO_RAIO = 10;

const u = (t) => [Math.cos(t), Math.sin(t)];
const n = (t) => [-Math.sin(t), Math.cos(t)];   // o lado direito (na tela), igual à tartaruga
const voltaInteira = (a) => ((a % VOLTA) + VOLTA) % VOLTA;
const r3 = (v) => Math.round(v * 1000) / 1000;
export const raioMinimo = (W) => Math.max(150, W / 2 + 60);

// as curvas de um giro (radianos, sempre para o mesmo lado): [] = nenhuma; null = não dá
function curvas(theta, R, s, W) {
  const graus = theta / GRAU;
  if (graus < ANGULO_NULO || graus > 360 - ANGULO_NULO) return [];
  if (graus < ANGULO_MINIMO - 1e-6 || !(R >= raioMinimo(W) - 1e-6 && R <= RAIO_MAXIMO + 1e-6)) return null;
  const partes = graus <= ANGULO_MAXIMO ? [graus] : [graus / 2, graus / 2];
  return partes.map((a) => ({ tipo: "curva", params: { raio: r3(R), angulo: r3(Math.max(ANGULO_MINIMO, a)), lado: s > 0 ? 0 : 1, laterais: 0, corredor: W } }));
}
// (a mesma regra de curvas(), só o ângulo e sem montar nada)
const giroVale = (theta) => { const g = theta / GRAU; return g < ANGULO_NULO || g > 360 - ANGULO_NULO || g >= ANGULO_MINIMO - 1e-6; };
function retas(L, W) {
  if (Math.abs(L) < RETA_NULA) return [];
  if (!(L >= RETA_MINIMA - 1e-6)) return null;
  const k = Math.ceil(L / RETA_MAXIMA - 1e-9);
  return Array.from({ length: k }, () => ({ tipo: "reta", params: { comprimento: r3(Math.max(RETA_MINIMA, L / k)), laterais: 0, corredor: W } }));
}
// junta os trechos (null em qualquer um = a forma não vale)
function juntar(...trechos) { return trechos.some((x) => x === null) ? null : trechos.flat(); }
const comprimentoDe = (pecas) => pecas.reduce((s, p) => s + (p.tipo === "reta" ? p.params.comprimento : p.params.raio * p.params.angulo * GRAU), 0);
// resolve a·x + b·y = d (vetores 2D); null se a e b são paralelos
function resolver(a, b, d) {
  const det = a[0] * b[1] - a[1] * b[0];
  if (Math.abs(det) < 1e-9) return null;
  return [(d[0] * b[1] - d[1] * b[0]) / det, (a[0] * d[1] - a[1] * d[0]) / det];
}

// Todas as ligações possíveis de `saida` até `entrada` ({p, t, W}), da mais
// curta para a mais comprida. Cada uma: {pecas: [{tipo, params}], comprimento}
// lado (o PUXÃO, pedido do usuário, 01/12): 1 = a primeira curva vira para a
// direita (de quem anda na saída), -1 = para a esquerda, 0 = tanto faz. Sem
// nenhuma ligação para esse lado, volta todas (a mais curta primeiro).
export function ligacoesPossiveis(saida, entrada, lado = 0) {
  const W = saida.W, A = saida.p, B = entrada.p, tA = saida.t, tB = entrada.t;
  const d = [B[0] - A[0], B[1] - A[1]], Rmin = raioMinimo(W);
  const raios = [Rmin];
  for (let R = Math.ceil(Rmin / PASSO_DO_RAIO) * PASSO_DO_RAIO; R <= RAIO_MAXIMO; R += PASSO_DO_RAIO) if (R > Rmin + 1e-6) raios.push(R);
  const achadas = [];
  const guardar = (pecas) => { if (pecas && pecas.length) achadas.push({ pecas, comprimento: comprimentoDe(pecas) }); };
  const uA = u(tA), uB = u(tB), vira = voltaInteira(tB - tA);
  const mesmaDirecao = vira < ANGULO_NULO * GRAU || vira > VOLTA - ANGULO_NULO * GRAU;

  // RETA: mesma direção e a entrada bem na frente
  if (mesmaDirecao) {
    const L = d[0] * uA[0] + d[1] * uA[1], lado = d[0] * n(tA)[0] + d[1] * n(tA)[1];
    if (Math.abs(lado) < RETA_NULA) guardar(retas(L, W));
  }
  for (const s of [1, -1]) {
    const theta = voltaInteira(s * (tB - tA)), v = [n(tA)[0] - n(tB)[0], n(tA)[1] - n(tB)[1]], sv = [s * v[0], s * v[1]];
    if (!mesmaDirecao) {
      // CURVA só: o deslocamento tem de ser exatamente o da curva
      const vv = sv[0] * sv[0] + sv[1] * sv[1], R = (d[0] * sv[0] + d[1] * sv[1]) / vv;
      if (Math.hypot(d[0] - R * sv[0], d[1] - R * sv[1]) < RETA_NULA) guardar(curvas(theta, R, s, W));
      // CURVA + RETA e RETA + CURVA
      const cs = resolver(sv, uB, d);
      if (cs) guardar(juntar(curvas(theta, cs[0], s, W), retas(cs[1], W)));
      const sc = resolver(uA, sv, d);
      if (sc) guardar(juntar(retas(sc[0], W), curvas(theta, sc[1], s, W)));
      // RETA + CURVA + RETA (o raio é livre: um de cada da lista)
      for (const R of raios) {
        const ll = resolver(uA, uB, [d[0] - R * sv[0], d[1] - R * sv[1]]);
        if (ll) guardar(juntar(retas(ll[0], W), curvas(theta, R, s, W), retas(ll[1], W)));
      }
    }
    // CURVA + RETA + CURVA (cada curva com o seu raio e o seu lado). São
    // milhares de combinações: confere os números antes de montar as peças
    const [nAx, nAy] = n(tA), [nBx, nBy] = n(tB);
    for (const s2 of [1, -1]) {
      for (const R1 of raios) {
        const c1x = A[0] + s * R1 * nAx, c1y = A[1] + s * R1 * nAy;
        for (const R2 of raios) {
          const Dx = B[0] + s2 * R2 * nBx - c1x, Dy = B[1] + s2 * R2 * nBy - c1y, k = s2 * R2 - s * R1, DD = Dx * Dx + Dy * Dy;
          if (DD < k * k) continue;
          const L = Math.sqrt(DD - k * k);
          if (L >= RETA_NULA && L < RETA_MINIMA - 1e-6) continue;
          const phi = Math.atan2(Dy, Dx) - Math.atan2(k, L), th1 = voltaInteira(s * (phi - tA)), th2 = voltaInteira(s2 * (tB - phi));
          if (!giroVale(th1) || !giroVale(th2)) continue;
          // (só os números agora; as peças saem depois, para as mais curtas)
          const len = (th1 / GRAU < ANGULO_NULO || th1 / GRAU > 360 - ANGULO_NULO ? 0 : R1 * th1) + (L < RETA_NULA ? 0 : L) + (th2 / GRAU < ANGULO_NULO || th2 / GRAU > 360 - ANGULO_NULO ? 0 : R2 * th2);
          achadas.push({ comprimento: len, montar: [th1, R1, s, L, th2, R2, s2] });
        }
      }
    }
  }
  // da mais curta à mais comprida, sem repetidas (só as primeiras: o editor
  // testa umas poucas, e com a lista de raios saem dezenas de milhares)
  achadas.sort((a, b) => a.comprimento - b.comprimento);
  const vistas = new Set(), lista = [];
  for (const x of achadas) {
    if (x.montar) {
      const [th1, R1, s1, L, th2, R2, s2] = x.montar;
      x.pecas = juntar(curvas(th1, R1, s1, W), retas(L, W), curvas(th2, R2, s2, W));
      delete x.montar;
      if (!x.pecas || !x.pecas.length) continue;
      x.comprimento = comprimentoDe(x.pecas);
    }
    const primeira = x.pecas.find((q) => q.tipo === "curva");
    if (lado && primeira && (primeira.params.lado === 1 ? -1 : 1) !== lado) continue;
    const c = JSON.stringify(x.pecas);
    if (vistas.has(c)) continue;
    vistas.add(c); lista.push(x);
    if (lista.length >= MAXIMO_DE_OPCOES) break;
  }
  if (lado && !lista.length) return ligacoesPossiveis(saida, entrada, 0);
  return lista;
}
const MAXIMO_DE_OPCOES = 200;

// O meio do corredor de uma ligação, de `passo` em `passo` px: [[x, y, t, s]]
// (t = a direção ali, s = quanto já andou)
export function caminhoDaLigacao(saida, pecas, passo = 40) {
  let p = [...saida.p], t = saida.t, s = 0;
  const pontos = [[p[0], p[1], t, 0]];
  for (const q of pecas) {
    if (q.tipo === "reta") {
      const L = q.params.comprimento, k = Math.max(1, Math.ceil(L / passo)), [ux, uy] = u(t);
      for (let i = 1; i <= k; i++) pontos.push([p[0] + (ux * L * i) / k, p[1] + (uy * L * i) / k, t, s + (L * i) / k]);
      p = [p[0] + ux * L, p[1] + uy * L]; s += L;
    } else {
      const lado = q.params.lado === 1 ? -1 : 1, R = q.params.raio, a = q.params.angulo * GRAU, [nx, ny] = n(t);
      const c = [p[0] + nx * R * lado, p[1] + ny * R * lado], k = Math.max(2, Math.ceil((R * a) / passo));
      for (let i = 1; i <= k; i++) {
        const ti = t + (lado * a * i) / k, [mx, my] = n(ti);
        pontos.push([c[0] - mx * R * lado, c[1] - my * R * lado, ti, s + (R * a * i) / k]);
      }
      t += lado * a; p = [c[0] - n(t)[0] * R * lado, c[1] - n(t)[1] * R * lado]; s += R * a;
    }
  }
  return pontos;
}

// A ligação passa por cima de algum bloco (obstaculos: [{caixa, formas}]) ou
// por cima dela mesma? (o editor marca isso como erro: "um dentro do outro")
export function ligacaoAtravessa(pontos, W, obstaculos, dentroDoPoligono) {
  const m = W / 2;
  for (const [x, y, t] of pontos) {
    const [nx, ny] = n(t);
    for (const f of [0, 0.95, -0.95]) {
      const px = x + nx * m * f, py = y + ny * m * f;
      for (const o of obstaculos) {
        const c = o.caixa;
        if (px < c.x1 || px > c.x2 || py < c.y1 || py > c.y2) continue;
        if (o.formas.some((forma) => dentroDoPoligono(px, py, forma))) return true;
      }
    }
  }
  // (ela mesma: dois pontos perto um do outro, mas longe no caminho)
  for (let i = 0; i < pontos.length; i++) for (let j = i + 1; j < pontos.length; j++) {
    if (pontos[j][3] - pontos[i][3] < W * 2.5) continue;
    if (Math.hypot(pontos[i][0] - pontos[j][0], pontos[i][1] - pontos[j][1]) < W) return true;
  }
  return false;
}
