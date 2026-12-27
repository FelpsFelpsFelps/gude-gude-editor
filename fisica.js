// cima/fisica.js — a física da corrida (vista de cima), usada pela /corrida.
//
// A ideia (auditoria de 28/11):
//  - Mundo SEM gravidade: o chão é o plano da tela.
//  - O "atrito do chão" é o amortecimento linear do corpo (o Rapier 2D não tem
//    atrito com um chão por baixo): ele freia mais quem está mais rápido, então
//    a velocidade se ajeita sozinha, sem limite artificial.
//  - O que faz andar: ZONAS de força. Cada trecho da pista é uma zona (um
//    polígono) com uma direção, como um chão levemente inclinado naquela
//    direção: aceleração = inclinação × direção. Reta: direção fixa; curva: a
//    tangente do arco no ponto; área/salão: uma direção só para a área toda.
//    Sem zona, só o atrito. Zonas sobrepostas: vale a última da lista.
//  - Velocidade de cruzeiro ≈ inclinação ÷ atrito (ex.: 3 m/s² ÷ 0,6 /s = 5 m/s).
//  - Contra travamento (opcional): quem anda MENOS que um mínimo no sentido da
//    zona ganha um empurrão extra até ele (não soma: quem já é rápido não sente).
//  - Colisões (bolinha com bolinha, paredes, postes) são inteiramente do motor.
//
// DETERMINISMO (decisão do usuário: todas as páginas mostram a MESMA corrida):
// nada aqui usa Math.random nem o relógio. A largada é sorteada por uma semente
// (sorteador), o passo é fixo (1/60 s) e as bolinhas são sempre tratadas na
// mesma ordem. Mesma pista + mesma semente + mesmo ajuste + mesmo número de
// passos = mesmo estado. assinatura() resume o estado num número para comparar.

import { reboteDaPista } from "./versao.js";   // (09/12: o rebote do BUMPER pela versão da pista)
export const ESCALA = 30;            // 30 px = 1 metro (igual à corrida atual)
// O tamanho das bolinhas (28/11, decisão do usuário depois das medições: era
// 8,5; agora 10,5 — bolinhas maiores em relação à pista, sem aumentar a pista).
// Um tamanho só, sem seletor. Vãos, largada e gargalos são calculados a partir dele.
export const RAIO = 10.5;
// o quanto os gargalos cresceram junto com a bolinha (a pista foi desenhada para 8,5)
export const GARGALO = RAIO / 8.5;
export const PASSO = 1 / 60;         // passo fixo da física
export const ESPESSURA = 10;         // espessura das paredes (px; o desenho usa a mesma)
// A plataforma da pista passa BEIRADA px além do piso (é a borda que se vê).
// QUEDA: a bolinha só cai quando o CENTRO dela passa dessa borda (fora de todo
// piso e a mais de BEIRADA px dele). Encostada na borda, com mais da metade
// ainda em cima, ela não cai (uma bola de verdade também não).
export const BEIRADA = 12;
const m = (px) => px / ESCALA;

// Os valores que o laboratório deixa mexer (m/s², 1/s, m/s, coeficientes).
// FÍSICA APROVADA pelo usuário (Etapa 1; revisão de 28/11): é a referência
// da corrida nova. Não mudar sem necessidade; se precisar (técnica ou
// desempenho), documentar o motivo e mostrar a mudança ao usuário antes.
// Velocidade de avanço ≈ 2 ÷ 0,3 ≈ 6,7 m/s (200 px/s).
export const AJUSTE_PADRAO = {
  inclinacao: 2.5,     // m/s²: o quanto o chão "puxa" na direção da zona (28/11: era 2; com as bolinhas maiores, 3 deixa a corrida ~25% mais curta sem fila nos gargalos — decisão do usuário; depois 3 → 3,5, pedido do usuário: "velocidade um pouco maior"; 01/12 3,5 → 2,5, pedido do usuário: "mais lentas para acompanhar" — medido com 1.000: ~15–20% mais lentas, corridas ~20% mais longas, sem fila)
  atrito: 0.3,         // 1/s: o atrito do chão (amortecimento linear)
  minimo: 0.5,         // m/s: anti-travamento — abaixo disso no sentido, empurra mais
  forcaDoMinimo: 1.2,  // m/s²: o empurrão extra do anti-travamento (0 = desligado)
  quiqueBolinha: 0.1,  // restituição entre bolinhas
  quiqueParede: 0.25,  // restituição das paredes
  quiquePoste: 0.25,   // restituição dos postes/pinos
  giro: 0.8,           // 1/s: amortecimento do giro (só o visual da bolinha)
};
// (aprovações anteriores, só para registro — 1ª da Etapa 1: atrito 0,25,
// mínimo 0,3, quiques 0,1 / 0,5 / 0,5; Etapa 0: inclinação 3, atrito 0,6,
// mínimo 0,6, força do mínimo 2, quiques 0,5 / 0,4 / 0,6)

// ---------- Sorteio com semente (mulberry32) ----------
export function sorteador(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Zonas de força ----------
// zona: { poligono: [[x, y], ...], tipo: "fixa", dir: [ux, uy] }
//     | { poligono, tipo: "arco", centro: [cx, cy], sentido: 1 | -1 }
//       (sentido 1 = horário na tela, que tem o y para baixo)
//     | { poligono, tipo: "saida", alvo: [x, y], dir }  (cada ponto aponta para o alvo)
// minimo: false desliga o anti-travamento naquela zona (ex.: um salão onde
// as bolinhas podem parar entre os pinos de propósito)
function dentroDoPoligono(x, y, p) {
  let dentro = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    // (sem desmontar os pares: a mesma conta, ~mais rápida — 08/12; é o trecho mais chamado do passo)
    const pi = p[i], pj = p[j], xi = pi[0], yi = pi[1], xj = pj[0], yj = pj[1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}
const CELULA = 120;  // px: a grade para achar a zona de um ponto rápido
const CELULA_PADRAO = CELULA;
function montarGrade(zonas, folga = 0, CELULA = CELULA_PADRAO) {
  const grade = new Map();
  for (let indice = 0; indice < zonas.length; indice++) {
    const poligono = zonas[indice].poligono;
    let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
    // (sem os vetores xs/ys e sem o spread: o mesmo mínimo e máximo, um laço só)
    for (let n = 0; n < poligono.length; n++) { const q = poligono[n]; x1 = Math.min(x1, q[0]); x2 = Math.max(x2, q[0]); y1 = Math.min(y1, q[1]); y2 = Math.max(y2, q[1]); }
    const i0 = Math.floor((x1 - folga) / CELULA), i1 = Math.floor((x2 + folga) / CELULA);
    const j0 = Math.floor((y1 - folga) / CELULA), j1 = Math.floor((y2 + folga) / CELULA);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const k = i * 65536 + j, lista = grade.get(k);
        if (lista) lista.push(indice); else grade.set(k, [indice]);
      }
    }
  }
  return grade;
}
// (o editor: as setas do "Sentido da pista" usam a MESMA regra da física —
// a mesma zona vence onde duas se cruzam, roleta gira, funil 3D vai para o
// buraco, salão vai para a saída. Só leitura: não muda a física)
export function direcoesDaPista(pista) {
  const sim = { pista, grade: montarGrade(pista.zonas || []) };
  return (x, y) => direcaoNoPonto(sim, x, y);
}
// A direção da força no ponto (ou null fora de qualquer zona) e a zona
export function direcaoNoPonto(sim, x, y) {
  const lista = sim.grade.get(Math.floor(x / CELULA) * 65536 + Math.floor(y / CELULA));
  if (!lista) return null;
  let achada = null;
  for (let n = lista.length - 1; n >= 0 && !achada; n--) {  // a última da lista vale
    if (dentroDoPoligono(x, y, sim.pista.zonas[lista[n]].poligono)) achada = sim.pista.zonas[lista[n]];
  }
  // Fora de todas, mas na BEIRADA (ainda em cima da plataforma): vale a zona
  // mais perto (medido: sem isso, uma bolinha ficava parada na borda, sem força)
  if (!achada) {
    let menor = BEIRADA + RAIO;
    for (const i of lista) {
      const p = sim.pista.zonas[i].poligono;
      for (let k = 0, j = p.length - 1; k < p.length; j = k++) {
        const d = distanciaAoSegmento(x, y, p[j][0], p[j][1], p[k][0], p[k][1]);
        if (d < menor) { menor = d; achada = sim.pista.zonas[i]; }
      }
    }
  }
  return achada ? direcaoDaZona(achada, x, y) : null;
}
function direcaoDaZona(z, x, y) {
  if (z.tipo === "arco") {
    const rx = x - z.centro[0], ry = y - z.centro[1], d = Math.hypot(rx, ry) || 1;
    return { zona: z, ux: (-ry / d) * z.sentido, uy: (rx / d) * z.sentido };
  }
  if (z.tipo === "roleta") {
    const rx = x - z.centro[0], ry = y - z.centro[1], d = Math.hypot(rx, ry) || 1;
    return { zona: z, ux: (-ry / d) * z.sentido, uy: (rx / d) * z.sentido };
  }
  if (z.tipo === "funil3d") {
    // FUNIL 3D: a força aponta para o centro (o chão afunda até o buraco)
    const rx = z.centro[0] - x, ry = z.centro[1] - y, d = Math.hypot(rx, ry) || 1;
    return { zona: z, ux: rx / d, uy: ry / d, r: d };
  }
  if (z.tipo === "saida") {
    // Salão/área: de cada ponto, na direção da SAÍDA (alvo). Com uma direção
    // só para a área toda, o canto do lado de lá da saída vira armadilha
    // (medido: 40 de 300 presas ali); assim, todo ponto "desce" para a boca
    const dx = z.alvo[0] - x, dy = z.alvo[1] - y, d = Math.hypot(dx, dy);
    if (d > 1) return { zona: z, ux: dx / d, uy: dy / d };
    return { zona: z, ux: z.dir[0], uy: z.dir[1] };
  }
  return { zona: z, ux: z.dir[0], uy: z.dir[1] };
}

// ---------- O piso (onde a bolinha pode estar sem cair) ----------
function distanciaAoSegmento(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, n = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / n));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
// O BLOCO cujo chão está embaixo do ponto (null = nenhum). Para a ordem da
// queda (corrida.js: por onde as bolinhas passam de verdade)
export function blocoEmbaixo(sim, x, y) {
  const P = sim.pista;
  if (!sim.gradeDosPisos || !P.blocoDoPiso) return null;
  const lista = sim.gradeDosPisos.get(Math.floor(x / CELULA) * 65536 + Math.floor(y / CELULA));
  if (lista) for (const i of lista) if (dentroDoPoligono(x, y, P.pisos[i])) return P.blocoDoPiso[i];
  return null;
}
export function emCimaDoPiso(sim, x, y) {
  if (!sim.gradeDosPisos) return true;  // pista sem piso marcado: nunca cai
  const lista = sim.gradeDosPisos.get(Math.floor(x / CELULA) * 65536 + Math.floor(y / CELULA));
  if (!lista) return false;
  for (const i of lista) if (dentroDoPoligono(x, y, sim.pista.pisos[i])) return true;
  // fora de todos: ainda na beirada?
  for (const i of lista) {
    const p = sim.pista.pisos[i];
    for (let k = 0, j = p.length - 1; k < p.length; j = k++) {
      if (distanciaAoSegmento(x, y, p[j][0], p[j][1], p[k][0], p[k][1]) <= BEIRADA) return true;
    }
  }
  return false;
}

// ---------- Células (desempenho, 28/11) ----------
// Achar a zona e conferir o piso de cada bolinha a cada passo custava ~1/3
// do passo (2 ms de 6 com 2.000 bolinhas). Uma grade fina guarda as células
// de LADO px que ficam INTEIRAS dentro de uma zona (e do piso): nelas, a
// resposta é a mesma em qualquer ponto, então vale direto. Perto de qualquer
// borda (sem zona ou piso confirmado) faz a conta exata de sempre. O resultado é
// IDÊNTICO ao de antes (conferido pela assinatura); só fica mais rápido.
const LADO = 15, MEIA_DIAGONAL = LADO * Math.SQRT1_2 + 0.01;  // (120 é múltiplo de 15: cada célula cai numa só da grade grossa)
const LADO_DO_BLOCO = CELULA / LADO, CELULAS_POR_BLOCO = LADO_DO_BLOCO ** 2;
// (12/12) Toda a linha da grade tem o mesmo y. Guarda onde o raio cruza o
// polígono, com a mesma conta de dentroDoPoligono, e só os segmentos que
// podem estar perto. Como t vai de 0 a 1, os resíduos em y nas duas
// pontas limitam o resíduo em qualquer t. Dá folga ao arredondamento
// do hypot e faz a conta exata de sempre nos segmentos que sobraram.
const LIMITE_DO_CONTORNO = MEIA_DIAGONAL + 1e-9;
function contornoNaLinha(p, y) {
  const cortes = [], segmentos = [];
  for (let k = 0, j = p.length - 1; k < p.length; j = k++) {
    const a = p[j], b = p[k], ay = a[1], by = b[1];
    if ((by > y) !== (ay > y)) cortes.push(((a[0] - b[0]) * (y - by)) / (ay - by) + b[0]);
    const dy = by - ay, ry = y - ay;
    if (ry - Math.max(0, dy) > LIMITE_DO_CONTORNO || ry - Math.min(0, dy) < -LIMITE_DO_CONTORNO) continue;
    const dx = b[0] - a[0];
    segmentos.push(a[0], dx, dy, ry, dx * dx + dy * dy || 1);
  }
  return { cortes, segmentos, x: NaN, classe: 0 };
}
function dentroNaLinha(x, cortes) {
  let dentro = false;
  for (let i = 0; i < cortes.length; i++) if (x < cortes[i]) dentro = !dentro;
  return dentro;
}
function pertoDoContorno(x, s) {
  // (12/12) A projeção é a de sempre. Se um dos resíduos sozinho já passa
  // da diagonal, nem precisa do hypot (deixa a mesma folga de arredondamento).
  for (let i = 0; i < s.length; i += 5) {
    const rx = x - s[i], dx = s[i + 1], dy = s[i + 2], ry = s[i + 3];
    if (rx - Math.max(0, dx) > LIMITE_DO_CONTORNO || rx - Math.min(0, dx) < -LIMITE_DO_CONTORNO) continue;
    const t = Math.max(0, Math.min(1, (rx * dx + ry * dy) / s[i + 4]));
    const px = rx - t * dx, py = ry - t * dy;
    if (Math.abs(px) <= LIMITE_DO_CONTORNO && Math.abs(py) <= LIMITE_DO_CONTORNO && Math.hypot(px, py) <= MEIA_DIAGONAL) return true;
  }
  return false;
}
function classeNoContorno(x, c) {
  if (c.x !== x) {
    c.x = x;
    c.classe = pertoDoContorno(x, c.segmentos) ? 2 : dentroNaLinha(x, c.cortes) ? 1 : 0;
  }
  return c.classe;
}
// A zona e o piso consultam o bloco a cada passo. Indexa direto por linha
// e coluna, salvo em caixas muito esparsas (mais de 64 bytes por chave).
function indiceDosBlocos(tamanho, chaves) {
  if (tamanho > 16 * chaves) return new Map();
  const numeros = new Uint32Array(tamanho);  // zero é ausência de bloco
  return {
    size: 0,
    set(k, base) { numeros[k] = base / CELULAS_POR_BLOCO + 1; this.size++; },  // cada bloco entra uma única vez
    get(k) { const n = numeros[k]; return n ? (n - 1) * CELULAS_POR_BLOCO : undefined; },
  };
}
function iniciarCelulas(sim) {
  const zonas = sim.pista.zonas || [];
  if (!zonas.length) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const z of zonas) for (const [x, y] of z.poligono) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
  x1 = Math.floor(x1 / LADO) * LADO; y1 = Math.floor(y1 / LADO) * LADO;
  const nx = Math.ceil((x2 - x1) / LADO) + 1, ny = Math.ceil((y2 - y1) / LADO) + 1;
  // (12/12) Na Maratona da 2.95, iniciarCelulas caiu de 3,4–4,8 s pra
  // 0,21–0,27 s no Node. Em janela, largar do checkpoint caiu de
  // 3.009 pra 204 ms. A memória da grade foi de 41,2 pra 7,6 MiB.
  // A pista na diagonal pode deixar quase toda a caixa vazia.
  // Guarda um bloco de 8 × 8 só onde a grade grossa tem zona ou piso.
  const coluna0 = Math.floor(x1 / CELULA), linha0 = Math.floor(y1 / CELULA);
  const coluna1 = Math.floor((x1 + (nx - 0.5) * LADO) / CELULA), linha1 = Math.floor((y1 + (ny - 0.5) * LADO) / CELULA);
  const dx = x1 / LADO - coluna0 * LADO_DO_BLOCO, dy = y1 / LADO - linha0 * LADO_DO_BLOCO;
  const colunas = coluna1 - coluna0 + 1, linhas = new Map();
  const chaves = new Set(sim.grade.keys());
  if (sim.gradeDosPisos) for (const chave of sim.gradeDosPisos.keys()) chaves.add(chave);
  const blocos = indiceDosBlocos(colunas * (linha1 - linha0 + 1), chaves.size);
  for (const chave of chaves) {
    // A chave grossa é coluna * 65536 + linha, inclusive com linha negativa.
    // Enumera só as coordenadas com essa chave que cabem na caixa antiga.
    const inicio = Math.max(linha0, chave - coluna1 * 65536), fim = Math.min(linha1, chave - coluna0 * 65536);
    for (let linha = chave - Math.floor((chave - inicio) / 65536) * 65536; linha <= fim; linha += 65536) {
      const bx = (chave - linha) / 65536 - coluna0, by = linha - linha0;
      const base = blocos.size * CELULAS_POR_BLOCO;
      blocos.set(by * colunas + bx, base);
      if (!linhas.has(by)) linhas.set(by, []);
      linhas.get(by).push({ bx, base, zona: sim.grade.get(chave), piso: sim.gradeDosPisos?.get(chave) });
    }
  }
  const valores = new Uint32Array(blocos.size * CELULAS_POR_BLOCO);
  const pisos = sim.pista.pisos, vazio = sim.gradeDosPisos ? 0 : 1;
  // (12/12) O piso e a zona costumam ser o mesmo polígono. Usam a mesma
  // conta no centro da célula, cada um com a lista da sua própria grade.
  const indiceDoPoligono = new Map(zonas.map((z, i) => [z.poligono, i]));
  const indicesDosPisos = pisos?.map((p, i) => indiceDoPoligono.get(p) ?? zonas.length + i);
  // (12/12) Esta classificação e a de refazerCelula (depois da queda)
  // têm que mudar juntas pra dar a mesma resposta.
  function preencherLinha(by, linha, n) {   // (n: qual das 8 linhas de células do bloco)
    const j0 = by * LADO_DO_BLOCO - dy;
    for (let j = Math.max(0, j0 + n); j < Math.min(ny, j0 + n + 1); j++) {
      const cy = y1 + (j + 0.5) * LADO, deslocamento = (j - j0) * LADO_DO_BLOCO;
      const contornos = [];
      for (const { bx, base, zona, piso } of linha) {
        const i0 = bx * LADO_DO_BLOCO - dx;
        for (let i = Math.max(0, i0); i < Math.min(nx, i0 + LADO_DO_BLOCO); i++) {
          const cx = x1 + (i + 0.5) * LADO;
          let achada = -1, temPiso = vazio;
          if (zona) {
            for (const n of zona) {
              const c = contornos[n] ??= contornoNaLinha(zonas[n].poligono, cy);
              const classe = classeNoContorno(cx, c);
              if (classe === 2) { achada = -1; break; }
              if (classe === 1) achada = n;  // a última da lista vale
            }
          }
          if (piso) {
            for (const n of piso) {
              const indice = indicesDosPisos[n], c = contornos[indice] ??= contornoNaLinha(pisos[n], cy);
              const classe = classeNoContorno(cx, c);
              if (classe === 2) { temPiso = 0; break; }
              if (classe === 1) temPiso = 1;
            }
          }
          // Bit de baixo: piso confirmado. Nos demais: índice da zona + 1.
          valores[base + deslocamento + i - i0] = ((achada + 1) << 1) | temPiso;
        }
      }
    }
  }
  const c = { x1, y1, nx, ny, dx, dy, colunas, blocos, valores, vazio, feitas: null };
  // A corrida pode andar com a grade pela metade: antes de preencher, a célula
  // vale 0 e cai na conta exata; c.feitas marca as já feitas sob demanda (uma
  // célula feita perto da borda pode valer 0, ou 1 se só o piso foi confirmado).
  function* etapas() {
    for (const [by, linha] of linhas) for (let n = 0; n < LADO_DO_BLOCO; n++) { preencherLinha(by, linha, n); yield; }
  }
  let fila = null;
  function completar(pausar) {   // (true = terminou)
    fila ??= etapas();
    // (se der erro no meio, a próxima tentativa refaz do começo: a fila de um gerador que falhou parece pronta)
    try { while (!fila.next().done) if (pausar && pausar()) return false; }
    catch (e) { fila = null; throw e; }
    c.feitas = null;   // (tudo pronto: ninguém mais precisa confirmar)
    return true;
  }
  return { celulas: c, completar };
}
function indiceDaCelula(c, i, j) {
  const ix = i + c.dx, iy = j + c.dy;
  const base = c.blocos.get(Math.floor(iy / LADO_DO_BLOCO) * c.colunas + Math.floor(ix / LADO_DO_BLOCO));
  return base === undefined ? -1 : base + (iy % LADO_DO_BLOCO) * LADO_DO_BLOCO + (ix % LADO_DO_BLOCO);
}
const CELULAS_POR_PASSO = 250;   // (~1 ms; o Começo grande = ~30 passos)
function refazerCelulas(sim) {
  const fila = sim.celulasPorRefazer, c = sim.celulas;
  const ate = Math.min(fila.length, (sim.celulasFeitas || 0) + CELULAS_POR_PASSO);
  for (let n = sim.celulasFeitas || 0; n < ate; n++) {
    const k = fila[n], i = k % c.nx, j = Math.floor(k / c.nx);
    c.valores[indiceDaCelula(c, i, j)] = refazerCelula(sim, c, i, j);
  }
  if (ate >= fila.length) { sim.celulasPorRefazer = null; sim.celulasFeitas = 0; } else sim.celulasFeitas = ate;
}
// (12/12) Devolve o valor guardado: bit de baixo = piso confirmado,
// os demais guardam o índice da zona + 1 (zero se ela não foi confirmada).
// Fora da caixa dá 0. Dentro, sem bloco guardado, dá c.vazio (1 numa
// pista sem piso marcado, 0 nas outras).
// Com a grade adiada, a primeira bolinha que chega numa célula ainda não feita
// grava nela a resposta que o preenchimento daria (até CELULAS_POR_PASSO por
// passo). Perto da borda uma célula já feita pode valer 0 (ou 1 se só o piso
// estiver confirmado): c.feitas marca a célula feita para não reclassificar.
let porConfirmarNoPasso = 0;
function confirmarCelula(sim, c, k, i, j) {
  const valor = refazerCelula(sim, c, i, j);
  c.valores[k] = valor;
  c.feitas[k] = 1;
  return valor;
}
function celula(c, x, y, sim) {
  const i = Math.floor((x - c.x1) / LADO), j = Math.floor((y - c.y1) / LADO);
  if (!(i >= 0 && j >= 0 && i < c.nx && j < c.ny)) return 0;
  const k = indiceDaCelula(c, i, j);
  if (k < 0) return c.vazio;
  const v = c.valores[k];
  if (v || !porConfirmarNoPasso || !c.feitas || c.feitas[k] || !sim) return v;
  porConfirmarNoPasso--;
  return confirmarCelula(sim, c, k, i, j);
}
// (12/12) A classificação depois da queda tem que mudar junto com a de
// iniciarCelulas, pra dar a mesma resposta.
function refazerCelula(sim, c, i, j) {
  const x = c.x1 + (i + 0.5) * LADO, y = c.y1 + (j + 0.5) * LADO;
  const chave = Math.floor(x / CELULA) * 65536 + Math.floor(y / CELULA);
  const zonas = sim.grade.get(chave), pisos = sim.gradeDosPisos?.get(chave);
  let zona = -1, piso = c.vazio;
  if (zonas) for (const n of zonas) {
    const classe = classeNoPonto(x, y, sim.pista.zonas[n].poligono);
    if (classe === 2) { zona = -1; break; }
    if (classe === 1) zona = n;
  }
  if (pisos) for (const n of pisos) {
    const classe = classeNoPonto(x, y, sim.pista.pisos[n]);
    if (classe === 2) { piso = 0; break; }
    if (classe === 1) piso = 1;
  }
  return ((zona + 1) << 1) | piso;
}
// Após a queda, poucas células vizinhas precisam da conta exata. Ler o
// contorno diretamente evita criar vetores de cortes para cada célula.
function classeNoPonto(x, y, poligono) {
  // (26/12: a borda inteira de um lado só, fora da folga, está longe com certeza: nem faz a conta)
  const f = MEIA_DIAGONAL + 1, x1 = x - f, x2 = x + f, y1 = y - f, y2 = y + f;
  for (let k = 0, j = poligono.length - 1; k < poligono.length; j = k++) {
    const a = poligono[j], b = poligono[k];
    if ((a[0] < x1 && b[0] < x1) || (a[0] > x2 && b[0] > x2) || (a[1] < y1 && b[1] < y1) || (a[1] > y2 && b[1] > y2)) continue;
    if (distanciaAoSegmento(x, y, a[0], a[1], b[0], b[1]) <= MEIA_DIAGONAL) return 2;
  }
  return dentroDoPoligono(x, y, poligono) ? 1 : 0;
}

// ---------- Criar a simulação ----------
// pista: { paredes: [[x1, y1, x2, y2]], postes: [[x, y, r]], zonas: [...],
//          turbos: [{poligono, dir: [ux, uy], forca (m/s²)}] (opcional),
//          pisos: [[[x, y], ...]] (opcional: onde há chão; fora dele, cai),
//          largada: {x1, y1, x2, y2}, porteira: [x1, y1, x2, y2] | null,
//          chegada: [x1, y1, x2, y2] (uma linha: cruzou, chegou), limites: {x1, y1, x2, y2} }
// opcoes: { quantas, semente, ajuste }
// A simulação em DUAS PARTES (28/11, pedido do usuário: tirar a travada da
// largada): criarMundo monta a pista no Rapier (o pesado: ~2 s numa pista de
// 30 min) e pode ser feito já no lobby; colocarBolinhas põe as bolinhas na
// hora da largada. É exatamente a mesma sequência de antes (pista, depois as
// bolinhas, sem nenhum passo no meio): o resultado é o mesmo.
export function criarSimulacao(RAPIER, pista, opcoes = {}) {
  return colocarBolinhas(criarMundo(RAPIER, pista, opcoes), opcoes);
}
// (12/12) A pista montada é uma foto do editor. Recomeçar usa a mesma foto.
// Se mexer nos blocos, chega outra. As grades e medidas são só de leitura,
// e a pista também: nada pode mudar pista.caixas, pista.largada nem
// pista.paredes depois de montada, senão o próximo mundo usa o preparo velho.
// O preparo vive enquanto a pista viver (o WeakMap deixa ela ir embora).
// Na Maratona da 2.95, largar do checkpoint caiu de 2.684 pra 35 ms
// em janela (medido na 2.95).
const dadosDasPistas = new WeakMap();
function dadosDaPista(pista) {
  let dados = dadosDasPistas.get(pista);
  if (!dados) {
    dados = { preparo: null, largada: null };
    dadosDasPistas.set(pista, dados);
  }
  return dados;
}
function prepararPista(pista, adiarCelulas = false) {
  const dados = dadosDaPista(pista);
  if (dados.preparo) {
    const { preparo } = dados;
    if (!Object.is(preparo.faixaDaRampa, RAMPA.faixa)) {
      preparo.gradeDasParedes = montarGradeDasParedes(pista.paredes);
      preparo.faixaDaRampa = RAMPA.faixa;
    }
    if (!adiarCelulas && preparo.completarCelulas) {
      preparo.completarCelulas();
      preparo.completarCelulas = null;
    }
    return preparo;
  }
  const grade = montarGrade(pista.zonas || []);
  // A grade dos pisos alcança também quem está na beirada.
  const gradeDosPisos = pista.pisos ? montarGrade(pista.pisos.map((p) => ({ poligono: p })), BEIRADA + 2) : null;
  const gradeDosTurbos = pista.turbos && pista.turbos.length ? montarGrade(pista.turbos) : null;
  const gradeDosFreios = pista.freios && pista.freios.length ? montarGrade(pista.freios) : null;
  const paredes = pista.paredes.map(([x1, y1, x2, y2]) => ({
    extremos: [x1, y1, x2, y2],
    forma: formaDaParede(x1, y1, x2, y2),
    quadrados: quadradosDaPeca(Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)),
  }));
  const postes = (pista.postes || []).map(([x, y, r]) => ({
    x: m(x), y: m(y), raio: m(r), quadrados: quadradosDaPeca(x - r, y - r, x + r, y + r),
  }));
  const porteira = pista.porteira ? formaDaParede(...pista.porteira) : null;
  const bumpers = (pista.bumpers || []).map((u) => {
    const [x, y] = u.centro, r = u.raio;
    return { u, x: m(x), y: m(y), raio: m(r), quadrados: quadradosDaPeca(x - r, y - r, x + r, y + r) };
  });
  const caixas = (pista.caixas || []).map((c) => ({
    c, x: m(c.centro[0]), y: m(c.centro[1]), meia: m(c.lado / 2), angulo: c.angulo || 0,
  }));
  const rotores = (pista.rotores || []).map((r) => {
    const meio = (r.cubo + r.braco) / 2, meiaPa = (r.braco - r.cubo) / 2, pas = [];
    for (let j = 0; j < r.pas; j++) {
      const ang = (j * Math.PI * 2) / r.pas;
      pas.push([m(Math.cos(ang) * meio), m(Math.sin(ang) * meio), ang - Math.PI / 2]);
    }
    return { r, x: m(r.centro[0]), y: m(r.centro[1]), cubo: m(r.cubo), meiaPa: m(meiaPa), meiaEspessura: m(r.espessura / 2), pas };
  });
  const barreiras = (pista.barreiras || []).map((q) => ({
    q, meia: m(q.W / 2), x: m(q.centro[0]), y: m(q.centro[1]), angulo: Math.atan2(q.dir[1], q.dir[0]),
  }));
  let paredeDaRoleta;
  // PULO DA PAREDE: quais paredes são da roleta (o limite dela é maior)
  if (pista.blocoDaParede && pista.blocos) {
    const roletas = new Set(pista.blocos.filter((k) => k.tipo === "roleta").map((k) => k.id));
    if (roletas.size) paredeDaRoleta = Uint8Array.from(pista.blocoDaParede, (id) => (roletas.has(id) ? 1 : 0));
  }
  const funis = pista.funis || [];
  const montagem = iniciarCelulas({ pista, grade, gradeDosPisos });
  if (montagem && !adiarCelulas) montagem.completar();
  if (montagem && adiarCelulas) montagem.celulas.feitas = new Uint8Array(montagem.celulas.valores.length);
  dados.preparo = {
    grade, gradeDosPisos, gradeDosTurbos, gradeDosFreios, celulas: montagem?.celulas ?? null, completarCelulas: adiarCelulas ? montagem?.completar ?? null : null,
    gradeDasParedes: montarGradeDasParedes(pista.paredes), faixaDaRampa: RAMPA.faixa,
    pontasDasParedes: pontasDasParedes(pista.paredes),
    narizes: (pista.zonas || []).filter((z) => z.nariz).map((z) => z.nariz.p),   // (as pontas dos narizes das Divisões: sem pulo nelas)
    // de que lado de cada parede fica a rampa (blocos.js, ladosDasParedes): 1/−1 = só desse lado, 0 = dos dois, 2 = nenhum
    ladoDasParedes: Int8Array.from(pista.ladoDasParedes || pista.paredes.map(() => 0)),
    paredes, postes, porteira, bumpers, caixas, rotores, barreiras, paredeDaRoleta,
    canhoes: pista.canhoes || [], funis, temPinosNoFunil: funis.some((f) => f.pinos && f.pinos.length),
  };
  return dados.preparo;
}
function vincularCelulasAdiadas(sim, preparo) {
  sim.completarCelulas = (pausar) => {
    if (preparo.completarCelulas && !preparo.completarCelulas(pausar)) return;
    preparo.completarCelulas = sim.completarCelulas = null;
  };
}
export function criarMundo(RAPIER, pista, { ajuste = AJUSTE_PADRAO, adiarCelulas = false } = {}) {
  const a = { ...AJUSTE_PADRAO, ...ajuste };
  const p = prepararPista(pista, adiarCelulas);
  const mundo = new RAPIER.World({ x: 0, y: 0 });
  const sim = { RAPIER, mundo, pista, ajuste: a, semente: null, passos: 0, tempo: 0, largou: false, tempoDaLargada: null,
                batalha: null,   // (BATTLE ROYALE: ver arena.js; null = corrida)
                bolinhas: [], chegaram: [], sairam: [], quedas: [], porteira: null, pecas: [],
                grade: p.grade, gradeDosPisos: p.gradeDosPisos, gradeDosTurbos: p.gradeDosTurbos, gradeDosFreios: p.gradeDosFreios,
                gradeDasParedes: p.gradeDasParedes, pontasDasParedes: p.pontasDasParedes, ladoDasParedes: p.ladoDasParedes,
                narizes: p.narizes, celulas: p.celulas, paredeDaRoleta: p.paredeDaRoleta, canhoes: p.canhoes, funis: p.funis, temPinosNoFunil: p.temPinosNoFunil,
                reboteDoBumper: BUMPER.rebote || reboteDaPista(pista) };
  if (p.completarCelulas) vincularCelulasAdiadas(sim, p);
  // Cada mundo põe as peças na MESMA ordem de antes (até os handles importam).
  // Paredes: cápsulas (pontas redondas: sem quina na emenda) e postes: círculos
  for (const parede of p.paredes) guardarParede(sim, parede);
  for (const { x, y, raio, quadrados } of p.postes) {
    // (03/12: o pino é LISO — ver ESCORREGAR_NO_PINO; "Min" para valer o 0 dele, não a média com a bolinha)
    const liso = ESCORREGAR_NO_PINO.ligado, desc = RAPIER.ColliderDesc.ball(raio).setTranslation(x, y).setRestitution(a.quiquePoste)
      .setFriction(liso ? ESCORREGAR_NO_PINO.atrito : 0.1);
    if (liso) desc.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    sim.pecas.push({ colisor: mundo.createCollider(desc), quadrados, ligada: true });
  }
  if (p.porteira) sim.porteira = criarParede(sim, p.porteira);
  // BUMPER: um círculo parado (o rebote é feito em passo, ver BUMPER)
  sim.bumpers = p.bumpers.map(({ u, x, y, raio, quadrados }, i) => {
    const colisor = mundo.createCollider(RAPIER.ColliderDesc.ball(raio).setTranslation(x, y).setRestitution(0.3).setFriction(0.05));
    sim.pecas.push({ colisor, quadrados, ligada: true });
    return { ...u, i, batida: -1e9 };
  });
  // CAIXA: um quadrado parado até alguém encostar (fora das "peças longe":
  // ela é tirada do mundo quando quebra)
  sim.caixas = p.caixas.map(({ c, x, y, meia, angulo }, i) => {
    const colisor = mundo.createCollider(RAPIER.ColliderDesc.cuboid(meia, meia).setTranslation(x, y)
      .setRotation(angulo).setRestitution(c.quique ?? 0.2).setFriction(0.1));
    return { ...c, i, colisor, quebrou: null };
  });
  sim.pedacos = [];
  // ROLETA: cada rotor é um corpo CINEMÁTICO (cubo + pás) girado a cada passo
  // (o giro só depende do passo: igual em todas as páginas)
  sim.rotores = p.rotores.map(({ r, x, y, cubo, meiaPa, meiaEspessura, pas }) => {
    const corpo = mundo.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y));
    const peca = (desc) => mundo.createCollider(desc.setFriction(0.2).setRestitution(a.quiquePoste), corpo);
    peca(RAPIER.ColliderDesc.ball(cubo));
    for (const [px, py, angulo] of pas) {
      peca(RAPIER.ColliderDesc.capsule(meiaPa, meiaEspessura).setTranslation(px, py).setRotation(angulo));
    }
    return { ...r, corpo, angulo: 0, anterior: 0 };
  });
  // BOTÃO + PORTA (07/12): a porta é um corpo CINEMÁTICO (uma cápsula da
  // grossura dela); parada até o botão do mesmo número ser apertado, depois
  // escorrega (ver PORTA e moverPortas). Só existe na pista que tem porta: as
  // outras ficam exatamente como antes.
  sim.botoes = (pista.botoes || []).map((u, i) => ({ ...u, i, apertado: null }));
  sim.portas = (pista.portas || []).map((q) => {
    const corpo = mundo.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(m(q.centro[0]), m(q.centro[1]))
      .setRotation(Math.atan2(q.eixo[1], q.eixo[0]) - Math.PI / 2));
    mundo.createCollider(RAPIER.ColliderDesc.capsule(m(Math.max(1, q.comprimento / 2 - q.espessura / 2)), m(q.espessura / 2))
      .setRestitution(a.quiqueParede).setFriction(0.1), corpo);
    return { ...q, corpo, inicio: null, deslize: 0, anterior: 0, passos: Math.max(1, Math.round(PORTA_ANDA.segundos / PASSO)) };
  });
  // BARREIRA (26/12): uma cápsula fixa atravessando o corredor que só pega quem já
  // passou (ver passarBarreiras). Só existe na pista que tem barreira: nas outras
  // grupoNormal é o de sempre e nada muda.
  sim.barreiras = p.barreiras.map(({ q, meia, x, y, angulo }, i) => {
    const colisor = mundo.createCollider(RAPIER.ColliderDesc.capsule(meia, m(BARREIRA.meia)).setTranslation(x, y)
      .setRotation(angulo).setRestitution(BARREIRA.quique).setFriction(0.05).setCollisionGroups(BARREIRA.grupo));
    return { ...q, i, colisor, batidas: [] };
  });
  sim.grupoNormal = sim.barreiras.length ? BARREIRA.livre : 0xffffffff;
  return sim;
}
// VELOCIDADE DO TESTE (26/12, feedback do editor público; só nos testes do editor):
// 1x a 8x = mais passos por quadro, os MESMOS passos. Até TEMPO_DO_TESTE ms de física por
// quadro: o aparelho que não acompanha roda menos, mas a tela e os botões respondem.
// medidor: quadro(agora, passos) → a velocidade de verdade do último segundo (null = ainda não sabe)
export const TEMPO_DO_TESTE = 25;
export function medidorDeVelocidade() {
  let desde = 0, passos = 0, real = null;
  return {
    zerar() { desde = 0; passos = 0; real = null; },
    quadro(agora, n) {
      if (!desde) { desde = agora; return real; }
      passos += n;
      if (agora - desde >= 1000) { real = (passos * PASSO * 1000) / (agora - desde); desde = agora; passos = 0; }
      return real;
    },
  };
}
// Escreve a velocidade de verdade do lado dos botões e mostra o aviso quando fica pesado
export function mostrarVelocidade(real, pedida, rotulo, aviso) {
  const devagar = real !== null && real < pedida * 0.9;
  const texto = !devagar ? "" : real < 0.05 ? "<0,1x real" : `${real.toFixed(1).replace(".0", "").replace(".", ",")}x real`;
  if (rotulo.textContent !== texto) rotulo.textContent = texto;
  rotulo.classList.toggle("devagar", devagar);
  // (o aviso só quando nem a velocidade normal cabe: a 8x o número amarelo já diz)
  const pesado = real !== null && real < Math.min(1, pedida) * 0.8;
  if (aviso.hidden === pesado) aviso.hidden = !pesado;
}
// CHECKPOINT DO TESTE (01/12, pedido do usuário: "não ter que testar TUDO desde o
// começo toda vez"): os lugares de `quantas` bolinhas no checkpoint — FILEIRAS da
// largura da pista, da bandeira para TRÁS, contra a força (numa curva as fileiras
// acompanham a curva). Só o lugar onde nascem muda: a física é a de sempre.
// (26/12, feedback do editor público: 30 bolinhas iam direto, 500 se espalham como na
// corrida. Eram até 5 por fileira e a fila morria na 1ª peça que não seguia reto; agora
// uma onda sobe a pista a partir da bandeira — entra nos dois lados da Junção, volta
// pelo Portal, pelo Canhão e pelo Funil 3D — e cada ponto livre dela começa fileiras.)
// Pode devolver menos que `quantas`: o que cabe entre a bandeira e o Começo.
export function lugaresNoCheckpoint(pista, ponto, quantas = 500) {
  const PASSO_DA_FILA = RAIO * 2.4, folga = RAIO + ESPESSURA / 2 + 2, C = 12, Q = CELULA;
  const pisos = pista.pisos || [], paredes = pista.paredes || [];
  const gradeDoChao = montarGrade(pisos.map((q) => ({ poligono: q })));
  const gradeDasParedes = montarGrade(paredes.map(([x1, y1, x2, y2]) => ({ poligono: [[x1, y1], [x2, y2]] })), folga);
  const em = (grade, x, y) => grade.get(Math.floor(x / Q) * 65536 + Math.floor(y / Q)) || [];
  const direcao = direcoesDaPista(pista);
  const noChao = (x, y) => em(gradeDoChao, x, y).some((i) => dentroDoPoligono(x, y, pisos[i]));
  const longeDasParedes = (x, y, r) => !em(gradeDasParedes, x, y).some((i) => distanciaAoSegmento(x, y, ...paredes[i]) < r);
  // o que já está na pista: ninguém nasce dentro
  const redondos = [...(pista.postes || []).map(([x, y, r]) => [x, y, r]), ...(pista.bumpers || []).map((b) => [...b.centro, b.raio]),
    ...(pista.caixas || []).map((b) => [...b.centro, b.lado * 0.71]), ...(pista.rotores || []).map((r) => [...r.centro, r.braco]),
    ...(pista.funis || []).map((f) => [...f.centro, f.buraco])];
  // (depois da linha de chegada ninguém nasce: não contaria como chegada)
  const idDoPiso = (x, y) => { const i = pisos.findIndex((q) => dentroDoPoligono(x, y, q)); return i < 0 ? null : pista.blocoDoPiso[i]; };
  const final = (pista.blocos || []).find((b) => b.tipo === "final" || b.tipo === "arco"), ch = pista.chegada;
  const passouDaLinha = (x, y) => {
    if (!final || !ch) return false;
    const cx = (ch[0] + ch[2]) / 2, cy = (ch[1] + ch[3]) / 2, c = Math.cos(final.inicio.t), s = Math.sin(final.inicio.t);
    const f = (x - cx) * c + (y - cy) * s;
    return f > -RAIO - 2 && f < 400 && Math.abs(-(x - cx) * s + (y - cy) * c) < final.inicio.W;
  };
  const zonaEm = (x, y) => { const d = direcao(x, y); return d ? d.zona.tipo : null; };
  const livre = (x, y) => noChao(x, y) && zonaEm(x, y) !== "roleta" && !passouDaLinha(x, y) && longeDasParedes(x, y, folga) && !redondos.some(([a, b, r]) => Math.hypot(a - x, b - y) < r + RAIO + 2)
    && !(pista.obstaculos || []).some((q) => dentroDoPoligono(x, y, q) || q.some(([ax, ay], i) => distanciaAoSegmento(x, y, ax, ay, ...q[(i + 1) % q.length]) < RAIO + 2))
    && !(pista.portas || []).some((q) => distanciaAoSegmento(x, y, ...q.a, ...q.b) < q.espessura / 2 + RAIO + 2);
  const lugares = [], ocupados = new Map();
  const perto = (x, y) => {
    const i = Math.floor(x / Q), j = Math.floor(y / Q);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++)
      for (const [px, py] of ocupados.get(a * 65536 + b) || []) if (Math.hypot(px - x, py - y) < RAIO * 2.2) return true;
    return false;
  };
  const porUma = (x, y) => {
    if (lugares.length >= quantas || !livre(x, y) || perto(x, y)) return;
    const k = Math.floor(x / Q) * 65536 + Math.floor(y / Q);
    if (!ocupados.has(k)) ocupados.set(k, []);
    ocupados.get(k).push([x, y]); lugares.push([x, y]);
  };
  // as fileiras: do ponto para trás, cada uma até as paredes dos dois lados. TODAS as
  // filas andam juntas, um pouco à frente da onda (visto pelo usuário, 26/12: a 1ª fila
  // ia até o fim sozinha e, na Junção, só um dos lados enchia)
  const filas = [];
  const andarFilas = (ate) => {
    for (const w of filas) while (w.anda && w.andado <= ate && lugares.length < quantas) {
      if (w.funil) {   // (FUNIL 3D: as fileiras são ANÉIS em volta do buraco, de dentro para fora)
        const n = Math.floor((2 * Math.PI * w.r) / PASSO_DA_FILA), [cx, cy] = w.funil.centro;
        for (let g = 0; g < n; g++) { const a = w.a + (g * 2 * Math.PI) / n, px = cx + Math.cos(a) * w.r, py = cy + Math.sin(a) * w.r; if (zonaEm(px, py) === "funil3d") porUma(px, py); }
        w.r += PASSO_DA_FILA; w.andado += PASSO_DA_FILA; w.anda = w.r < w.funil.raio;
        continue;
      }
      const { x, y } = w, d = direcao(x, y);
      if (!d || !noChao(x, y) || !longeDasParedes(x, y, RAIO) || (w.andado > w.de && perto(x, y))) { w.anda = false; break; }
      porUma(x, y);
      for (const lado of [1, -1]) for (let k = 1; k < 60; k++) {
        const px = x - d.uy * lado * k * PASSO_DA_FILA, py = y + d.ux * lado * k * PASSO_DA_FILA;
        const e = noChao(px, py) && longeDasParedes(px, py, RAIO) && direcao(px, py);
        if (!e || e.ux * d.ux + e.uy * d.uy < 0.5) break;   // (na Roleta a fileira é virada para o centro: não sai pela saída dela)
        porUma(px, py);
      }
      w.x -= d.ux * PASSO_DA_FILA; w.y -= d.uy * PASSO_DA_FILA; w.andado += PASSO_DA_FILA;
    }
  };
  // a onda: quadradinhos de 12 px, do mais perto da bandeira para o mais longe
  // (d em quintos de quadradinho: reto = 5, diagonal = 7)
  const [ox, oy] = ponto, ADIANTE = PASSO_DA_FILA * 2, vistos = new Set(), saltou = new Set(), anelados = new Set(), daRoleta = new Map(), ondas = [];
  const visitar = (i, j, d) => { if (!vistos.has(`${i}|${j}`)) (ondas[d] ||= []).push([i, j]); };
  const visitarLinha = ([x1, y1, x2, y2], dir, d) => {   // (os quadradinhos logo ANTES de uma linha)
    const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / C);
    for (let s = 1; s < n; s++) visitar(Math.round((x1 + ((x2 - x1) * s) / n - dir[0] * 2 * C - ox) / C), Math.round((y1 + ((y2 - y1) * s) / n - dir[1] * 2 * C - oy) / C), d);
  };
  const naFaixa = (x, y, c, dir, de, ate, lado) => { const rx = x - c[0], ry = y - c[1], f = rx * dir[0] + ry * dir[1]; return f >= de && f <= ate && Math.abs(-rx * dir[1] + ry * dir[0]) <= lado; };
  visitar(0, 0, 0);
  // (na JUNÇÃO chega gente pelos dois lados, e a ILHA divide a pista no meio: mesmo com a bandeira já dentro de um lado, a
  // fila começa de ponta a ponta da peça, na altura da bandeira — visto pelo usuário, 26/12)
  const daBandeira = idDoPiso(ox, oy), junta = (pista.blocos || []).find((b) => b.id === daBandeira && (b.tipo === "juncao" || b.tipo === "bifurcacao"));
  if (junta) {
    const t = junta.inicio.t, daPeca = pisos.filter((_, i) => pista.blocoDoPiso[i] === junta.id);
    for (let l = -60; l <= 60; l++) {
      const x = ox - Math.sin(t) * l * C, y = oy + Math.cos(t) * l * C;
      if (daPeca.some((q) => dentroDoPoligono(x, y, q))) visitar(Math.round((x - ox) / C), Math.round((y - oy) / C), 0);
    }
  }
  for (let d = 0; d < ondas.length && lugares.length < quantas && vistos.size < 400000; d++) { if (ondas[d]) andarFilas((d * C) / 5 + ADIANTE); for (const [i, j] of ondas[d] || []) {
    const chave = `${i}|${j}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const x = ox + i * C, y = oy + j * C;
    if (!noChao(x, y) || !longeDasParedes(x, y, C * 0.75)) { if (d) continue; }
    const f = direcao(x, y);
    if (!f) continue;
    if (daRoleta.has(`${i}|${j}`) && f.zona.tipo !== "roleta") { const c = daRoleta.get(`${i}|${j}`); if ((x - c[0]) * f.ux + (y - c[1]) * f.uy > 0) continue; }   // (saiu da Roleta pela SAÍDA: é para a frente)
    if (f.zona.tipo === "funil3d") {
      const q = (pista.funis || []).find((u) => u.centro[0] === f.zona.centro[0] && u.centro[1] === f.zona.centro[1]);
      if (q && !anelados.has(q)) { anelados.add(q); const andado = (d * C) / 5; filas.push({ funil: q, r: Math.max(q.buraco + RAIO * 2, f.r), a: Math.atan2(y - q.centro[1], x - q.centro[0]), andado, anda: true }); andarFilas(andado + ADIANTE); }
    } else if (livre(x, y) && !perto(x, y)) { const andado = (d * C) / 5; filas.push({ x, y, andado, de: andado, anda: true }); andarFilas(andado + ADIANTE); }
    if (lugares.length >= quantas) break;
    // sobe a pista: só para onde a força traria de volta para cá
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && (a * f.ux + b * f.uy) / Math.hypot(a, b) < 0.25) {
      visitar(i + a, j + b, d + (a && b ? 7 : 5));
      if (f.zona.tipo === "roleta") daRoleta.set(`${i + a}|${j + b}`, f.zona.centro);
    }
    // pelo ar: quem chega aqui voando veio de lá
    (pista.saidasDePortal || []).forEach((s, n) => {
      if (saltou.has(s) || !naFaixa(x, y, s.centro, s.dir, -C, 260, s.W / 2)) return;
      saltou.add(s);
      for (const p of pista.portais || []) if (p.saida === n) visitarLinha(p.linha, p.dir, d + 1);
    });
    // (o pouso do Canhão vale a partir do começo do chão dele, e não só de onde caem: a bandeira podia estar antes)
    for (const c of pista.canhoes || []) if (!saltou.has(c) && c.area && (naFaixa(x, y, c.de, c.dir, c.area.perto, c.area.longe, c.area.lado) || (naFaixa(x, y, c.de, c.dir, c.cano + C, c.area.longe, c.area.lado) && idDoPiso(x, y) === c.bloco))) { saltou.add(c); visitarLinha(c.gatilho, c.dir, d + 1); }
    for (const q of pista.funis || []) if (!saltou.has(q) && Math.hypot(x - q.boca[0], y - q.boca[1]) < q.largura / 2) {
      saltou.add(q);
      for (let g = 0; g < 24; g++) visitar(Math.round((q.centro[0] + Math.cos((g * Math.PI) / 12) * (q.buraco + 30) - ox) / C), Math.round((q.centro[1] + Math.sin((g * Math.PI) / 12) * (q.buraco + 30) - oy) / C), d + 1);
    }
  } }
  return lugares;
}
export function colocarBolinhas(sim, { quantas = 100, semente = 1, lugares: lugaresDados = null } = {}) {
  const { RAPIER, mundo, pista, ajuste: a } = sim;
  sim.semente = semente;
  // (lugares dados: o CHECKPOINT do teste; senão, a largada de sempre)
  const lugares = lugaresDados ? lugaresDados.slice(0, quantas) : lugaresDaLargada(pista, quantas, semente), n = lugares.length;
  for (let i = 0; i < n; i++) {
    const [x, y] = lugares[i], tx = 0, ty = 0;
    const corpo = mundo.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(m(x + tx), m(y + ty))
      .setCcdEnabled(true).setLinearDamping(a.atrito).setAngularDamping(a.giro));
    const colisor = mundo.createCollider(RAPIER.ColliderDesc.ball(m(RAIO * (sim.pista.tamanhoDaBolinha || 1))).setRestitution(a.quiqueBolinha).setFriction(0.05).setDensity(1), corpo);
    if (sim.barreiras.length) colisor.setCollisionGroups(sim.grupoNormal);
    sim.bolinhas.push({ id: i, corpo, colisor, massa: corpo.mass(), x: x + tx, y: y + ty, ax: x + tx, ay: y + ty, g: 0, ag: 0,
                        viva: true, chegou: false, tempo: null, parada: 0, lenta: 0, barreira: -1,
                        ccd: true });   // (ccd: já nasce aqui — campo novo no meio da corrida mudava o formato do objeto e o V8 desotimizava o passo sem parar; ver CCD_SO_NAS_RAPIDAS)
  }
  sim.faltaram = quantas - n;  // (a largada não coube: o laboratório avisa)
  return sim;
}
// PEÇAS LONGE DESLIGADAS (28/11, autorizado pelo usuário: "pode desligar; se
// der problema, a gente liga de novo" → DESLIGAR_PECAS_LONGE = false). As
// paredes e os pinos a mais de ALCANCE_DAS_PECAS quadrados de qualquer
// bolinha ficam desligados no Rapier (peça desligada não custa quase nada;
// ligada, ela pesa a cada passo mesmo longe). Medido numa pista de 30 min:
// ~6 → ~2 ms por passo. Decidido a cada PASSOS_DAS_PECAS passos só pelas
// posições das bolinhas: igual em todas as páginas. Uma bolinha anda no
// máximo ~600 px nesse tempo (o canhão na força máxima), e a folga é de pelo menos
// 2 quadrados (1.024 px): ela nunca chega perto de peça desligada. O
// resultado é outro do que com todas ligadas (a ordem interna do Rapier
// muda), mas a física é a mesma.
export const DESLIGAR_PECAS_LONGE = true;
const QUADRADO_DAS_PECAS = 512, ALCANCE_DAS_PECAS = 3, PASSOS_DAS_PECAS = 30;
const chaveDoQuadrado = (i, j) => (i + 32768) * 65536 + (j + 32768);
function quadradosDaPeca(x1, y1, x2, y2) {
  const Q = QUADRADO_DAS_PECAS, quadrados = [];
  for (let i = Math.floor(x1 / Q); i <= Math.floor(x2 / Q); i++) for (let j = Math.floor(y1 / Q); j <= Math.floor(y2 / Q); j++) quadrados.push(chaveDoQuadrado(i, j));
  return quadrados;
}
// PAREDE LONGA EM PEDAÇOS (08/12, lag numa pista da comunidade: 14 retas de
// 2.780 px, inclinadas, lado a lado): o Rapier separa quem pode bater em quem
// pela CAIXA de cada peça, alinhada aos eixos — a caixa de uma parede longa e
// inclinada cobre as retas vizinhas e cada bolinha ficava com ~14 paredes para
// conferir a cada passo (o passo da física ia de ~3 para ~15 ms). Agora a
// parede vira cápsulas de até PAREDE_EM_PEDACOS.tamanho px, uma na ponta da outra na
// MESMA linha (as pontas redondas se cobrem: a parede é a mesma, sem emenda).
// Só os colisores: o desenho, a rampa, o pulo e o mapa usam pista.paredes,
// que não muda. Uma parede = uma entrada em sim.pecas (com as partes), para os
// índices da QUEDA DE BLOCOS continuarem valendo.
export const PAREDE_EM_PEDACOS = { tamanho: 300 };   // (Infinity = uma cápsula por parede, o jeito de antes)
function guardarParede(sim, { extremos: [x1, y1, x2, y2], forma, quadrados }) {
  const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / PAREDE_EM_PEDACOS.tamanho));
  if (n === 1) {
    sim.pecas.push({ colisor: criarParede(sim, forma), quadrados, ligada: true });
    return;
  }
  const partes = [];
  for (let k = 0; k < n; k++) {
    const a = [x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n], b = [x1 + ((x2 - x1) * (k + 1)) / n, y1 + ((y2 - y1) * (k + 1)) / n];
    partes.push({
      colisor: criarParede(sim, formaDaParede(a[0], a[1], b[0], b[1])),
      quadrados: quadradosDaPeca(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])),
      ligada: true,
    });
  }
  sim.pecas.push({ partes, quadrados: [], ligada: true });
}
function ligarPecasPerto(sim) {
  const Q = QUADRADO_DAS_PECAS, A = ALCANCE_DAS_PECAS, comBolinha = new Set(), perto = new Set();
  for (const b of sim.bolinhas) if (b.viva) comBolinha.add(chaveDoQuadrado(Math.floor(b.x / Q), Math.floor(b.y / Q)));
  for (const k of comBolinha) {
    const i0 = Math.floor(k / 65536) - 32768, j0 = (k % 65536) - 32768;
    for (let i = i0 - A; i <= i0 + A; i++) for (let j = j0 - A; j <= j0 + A; j++) perto.add(chaveDoQuadrado(i, j));
  }
  for (const peca of sim.pecas) {
    if (peca.caida) continue;   // (QUEDA DE BLOCOS: desligada para sempre)
    for (const p of peca.partes || [peca]) {
    let ligada = false;
    for (const k of p.quadrados) if (perto.has(k)) { ligada = true; break; }
    if (ligada !== p.ligada) { p.colisor.setEnabled(ligada); p.ligada = ligada; }
    }
  }
}
// A largada: as bolinhas numa grade dentro da área (sem uma em cima da
// outra), na ordem sorteada pela semente, com um tremidinho também sorteado.
// Separado da física: o lobby mostra cada bolinha exatamente onde ela vai
// largar, sem criar o mundo (a corrida usa estes mesmos lugares).
// FOLGA DAS PAREDES (02/12, pedido do usuário: "com 1000 bolinhas, umas ficam
// no canto em cima da parede"): na caixa do Começo (`lg.canto` = raio dos
// cantos arredondados, ver Tartaruga.largada) nenhum lugar fica a menos de
// FOLGA_DA_LARGADA px da linha da parede — nas retas E nas curvas dos cantos
// (antes: 32 px nas retas, mas só ~12 nos cantos, e a parede desenhada tem 9
// px para dentro). A caixa cresce PARA TRÁS para caber todo mundo
// (profundidadeDaLargada), sem mexer no resto da pista.
export const FOLGA_DA_LARGADA = 45;
const RECUO_DA_AREA = 30;   // (a área da largada é a caixa menos 30 px de cada lado)
export function gradeDaLargada(lg) {
  const passo = RAIO * 2 + 2, lugares = [];
  if (!lg.canto) {   // (outras largadas: a grade de sempre)
    for (let y = lg.y1 + RAIO + 2; y <= lg.y2 - RAIO - 2; y += passo)
      for (let x = lg.x1 + RAIO + 2; x <= lg.x2 - RAIO - 2; x += passo) lugares.push([x, y]);
    return lugares;
  }
  const bx1 = lg.x1 - RECUO_DA_AREA, by1 = lg.y1 - RECUO_DA_AREA, bx2 = lg.x2 + RECUO_DA_AREA, by2 = lg.y2 + RECUO_DA_AREA;
  const m = RAIO + FOLGA_DA_LARGADA, C = lg.canto, limite = C - m;
  // (a grade fica no meio: a mesma folga dos dois lados)
  const nx = Math.floor((bx2 - bx1 - 2 * m) / passo) + 1, ny = Math.floor((by2 - by1 - 2 * m) / passo) + 1;
  if (nx < 1 || ny < 1) return lugares;
  const x0 = (bx1 + bx2) / 2 - (nx - 1) * passo / 2, y0 = (by1 + by2) / 2 - (ny - 1) * passo / 2;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * passo, y = y0 + j * passo;
    // nos cantos arredondados: perto o bastante do centro da curva
    const cx = x < bx1 + C ? bx1 + C : x > bx2 - C ? bx2 - C : null, cy = y < by1 + C ? by1 + C : y > by2 - C ? by2 - C : null;
    if (cx !== null && cy !== null && Math.hypot(x - cx, y - cy) > limite) continue;
    lugares.push([x, y]);
  }
  return lugares;
}
export function lugaresDaLargada(pista, quantas, semente) {
  const dados = dadosDaPista(pista);
  const { lugares: grade, gira } = dados.largada ?? (dados.largada = prepararLargada(pista.largada));
  const lugares = grade.slice();   // (cada semente embaralha a sua cópia)
  const sorte = sorteador(semente);
  for (let i = lugares.length - 1; i > 0; i--) { const j = Math.floor(sorte() * (i + 1)); [lugares[i], lugares[j]] = [lugares[j], lugares[i]]; }
  const n = Math.min(quantas, lugares.length), saida = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = lugares[i], tx = (sorte() - 0.5) * 1.5, ty = (sorte() - 0.5) * 1.5;
    const px = x + tx, py = y + ty;
    saida.push(gira ? [gira.x + px * gira.c - py * gira.s, gira.y + px * gira.s + py * gira.c] : [px, py]);
  }
  return saida;
}
function prepararLargada(lg) {
  const lugares = gradeDaLargada(lg);
  // (a largada do editor pode estar girada: a grade é a da caixa, girada junto)
  const gira = Number.isFinite(lg.giro) ? { c: Math.cos(lg.giro), s: Math.sin(lg.giro), x: lg.x || 0, y: lg.y || 0 } : null;
  return { lugares, gira };
}
// Quantas bolinhas cabem na largada desta pista
export function cabemNaLargada(pista) {
  return gradeDaLargada(pista.largada).length;
}
function formaDaParede(x1, y1, x2, y2) {
  const comprimento = Math.hypot(x2 - x1, y2 - y1);
  return [m(comprimento / 2), m((x1 + x2) / 2), m((y1 + y2) / 2), Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2];
}
function criarParede(sim, [meia, x, y, angulo]) {
  const { RAPIER, mundo, ajuste } = sim;
  return mundo.createCollider(RAPIER.ColliderDesc.capsule(meia, m(ESPESSURA / 2))
    .setTranslation(x, y)
    .setRotation(angulo)
    .setRestitution(ajuste.quiqueParede).setFriction(0.1));
}

// Muda o ajuste com a corrida andando (inclinação, atrito, mínimo valem na
// hora; os quiques só numa simulação nova, porque ficam nos colisores)
export function mudarAjuste(sim, novo) {
  Object.assign(sim.ajuste, novo);
  for (const b of sim.bolinhas) if (b.viva) { b.corpo.setLinearDamping(sim.ajuste.atrito); b.corpo.setAngularDamping(sim.ajuste.giro); }
}

export function largar(sim) {
  if (sim.largou) return;
  sim.largou = true;
  sim.tempoDaLargada = sim.tempo;
  if (sim.porteira) { sim.mundo.removeCollider(sim.porteira, true); sim.porteira = null; }
  for (const b of sim.bolinhas) b.corpo.wakeUp();
}

// Cruzou a linha (de (ax, ay) até (x, y) neste passo)? Devolve a fração do passo ou null
// (DESEMPENHO, 08/12: a linha é lida por índice — desmontar `[px, py, qx, qy]`
// nos parâmetros criava um objeto por chamada, e ela roda por bolinha × portal:
// ~6 MB de lixo por passo numa pista com 16 portais. Mesma conta.)
function cruzou(ax, ay, x, y, linha) {
  const px = linha[0], py = linha[1], qx = linha[2], qy = linha[3];
  const rx = x - ax, ry = y - ay, sx = qx - px, sy = qy - py;
  const d = rx * sy - ry * sx;
  if (Math.abs(d) < 1e-12) return null;
  const t = ((px - ax) * sy - (py - ay) * sx) / d, u = ((px - ax) * ry - (py - ay) * rx) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

// ---------- RAMPA nas paredes (TESTE de 28/11, pedido do usuário) ----------
// A parede deixa de ser "chão reto + parede em pé": o chão é plano e só SOBE
// junto da parede (formato "U", desenho do usuário), e a bolinha é devolvida
// para dentro da pista e a atravessa na diagonal, em vez de andar colada na
// parede. Vale para TODA parede da pista (inclusive pedras e ilhas), em todos
// os blocos, os de agora e os futuros; pinos e pás da roleta não têm. Beirada
// sem parede continua derrubando. A força cresce de 0, a `faixa` px da
// parede, até `forca` m/s² encostada nela (medido com 1.000 bolinhas, ver
// STATUS.md: a faixa 65 virava um "V" e fazia fila no meio; 25 = "U").
// AINDA EM TESTE. ligada = false desliga (para comparar).
export const RAMPA = { ligada: true, faixa: 25, forca: 20, contraMaximo: 2 };
// EMPURRÃO PARA TRÁS LIMITADO (04/12, feedback de jogadores confirmado no
// teste: no Afunilado CURTO até 40–50, a bolinha que chegava devagar encostada
// num lado PARAVA para sempre — as paredes inclinadas empurravam para trás ~6
// m/s², mais do que o chão puxa para a frente, 2,5): a parte do empurrão das
// paredes que vai CONTRA o sentido da pista fica em no máximo `contraMaximo`
// m/s² (menor que a inclinação: sozinha, ela sempre avança); o de lado fica.
// SÓ PARA A BOLINHA SOZINHA (sem outra encostada): tirando o empurrão para trás
// de todas, 100 bolinhas entupiam a boca de um corredor de 40 (na fila, o
// empurrão para trás dosa a entrada) — na fila fica como era. Infinity = como antes.
// O NARIZ DA DIVISÃO (03/12, pedido do usuário: a bolinha que vem bem no meio
// "já escorrega mais para um dos lados, sem chegar com tudo e subir no meio da
// divisão"): na faixa na frente da ponta (a zona com `nariz`, feita pela
// tartaruga), o chão empurra para o lado em que a bolinha já está — `forca`
// m/s² na ponta, sumindo até `alcance` px antes dela. Exatamente no meio: o lado
// sai do número da bolinha (sem sorteio: todas as páginas iguais).
// ligado = false: a divisão volta a ser a de antes.
export const NARIZ_DA_DIVISAO = { ligado: true, forca: 4, alcance: 160 };
const NARIZ_SEM_PULO = 60;   // px da ponta do nariz em que a parede não faz pular
// ATRITO DE LADO (TESTE de 28/11, pedido do usuário: "a aceleração da pista
// não sobrepor tanto a direção que a bolinha vai"): o atrito do chão freia
// igual em toda direção, mas só a frente é reposta pela inclinação, então o
// movimento de lado morria (metade a cada ~2,3 s) e a bolinha endireitava.
// `fator` = quanto do atrito vale DE LADO (1 = igual à frente, como antes).
// A frente nunca muda. 0,15: escolha do usuário (28/11), depois da medição.
export const ATRITO_DE_LADO = { fator: 0.15 };
const CONTATO = RAIO + ESPESSURA / 2;  // centro da bolinha encostada na parede (cápsula)
// DESEMPENHO (28/11, medido na Maratona com 1.000 bolinhas: a rampa custava
// ~0,55 ms por passo): as paredes têm uma grade própria, mais fina (cada
// bolinha olha menos pedacinhos), as pontas de cada pedacinho ficam num
// Float64Array (sem desmontar arrays), quem está claramente longe é
// descartado antes da conta da distância e nada é criado a cada chamada.
// O resultado é IDÊNTICO ao de antes (mesmas paredes, na mesma ordem).
const CELULA_DAS_PAREDES = 48;
function montarGradeDasParedes(paredes) {
  return montarGrade(paredes.map(([x1, y1, x2, y2]) => ({ poligono: [[x1, y1], [x2, y2]] })), CONTATO + RAMPA.faixa + 1, CELULA_DAS_PAREDES);
}
function pontasDasParedes(paredes) {
  const a = new Float64Array(paredes.length * 4);
  paredes.forEach(([x1, y1, x2, y2], i) => { a[i * 4] = x1; a[i * 4 + 1] = y1; a[i * 4 + 2] = x2; a[i * 4 + 3] = y2; });
  return a;
}
let ACHADOS = new Float64Array(4 * 64);
const EMPURRAO = [0, 0, Infinity];
// TRILHO (03/12, pedido do usuário: no corredor de 1 bolinha "as bolinhas
// ficarem indo de um lado pro outro, queria que fosse bem retinha, como se
// tivesse travadinha dos lados para ir certinho pra frente só"): com as DUAS
// paredes a menos de `largura` px uma da outra (centro das paredes, passando
// pela bolinha: corredor de 40 = ~50), a rampa das paredes sai (no corredor
// fino ela era uma mola: empurrava de um lado ao outro) e o movimento DE LADO
// (em relação ao sentido da pista) perde `freio` a cada passo. A frente não
// muda; nas curvas ela acompanha o sentido da pista. ligado = false: como antes.
export const TRILHO = { ligado: true, largura: 60, freio: 0.3, paralelas: 0.85 };   // (paralelas: cosseno; 0,85 = até ~32° — o Afunilado curto de 160 a 40 tem ~23°; os cantos das oficiais ficam de fora: assinatura idêntica)
// O empurrão das paredes perto (m/s², [ax, ay] — o MESMO array a cada
// chamada: usar na hora) ou null. As paredes são feitas de muitos
// pedacinhos: somar todos perto daria força dobrada nas emendas. Vale o
// pedaço que empurra mais e, se houver, o mais forte do lado OPOSTO
// (corredor estreito: as duas paredes empurram, e no meio se anulam).
// SÓ DO LADO DE DENTRO DO BLOCO (30/11, decisão do usuário): uma parede com
// lado (sim.ladoDasParedes ≠ 0) não empurra quem está do outro lado dela (a
// ponte colada ao lado de um caminho com paredes não tem rampa).
function empurraoDasParedes(sim, x, y) {
  const lista = sim.gradeDasParedes.get(Math.floor(x / CELULA_DAS_PAREDES) * 65536 + Math.floor(y / CELULA_DAS_PAREDES));
  if (!lista) return null;
  const P = sim.pontasDasParedes, L = sim.ladoDasParedes, alcance = CONTATO + RAMPA.faixa;
  if (ACHADOS.length < lista.length * 4) ACHADOS = new Float64Array(lista.length * 4);
  let f1 = 0, x1 = 0, y1 = 0, f2 = 0, x2 = 0, y2 = 0, n3 = 0, d1 = 0;
  for (let q = 0; q < lista.length; q++) {
    const i = lista[q] * 4, ax = P[i], ay = P[i + 1], bx = P[i + 2], by = P[i + 3];
    // (longe da caixa do pedacinho: longe dele — o teste de baixo daria "continue")
    if (x < (ax < bx ? ax : bx) - alcance || x > (ax > bx ? ax : bx) + alcance || y < (ay < by ? ay : by) - alcance || y > (ay > by ? ay : by) + alcance) continue;
    const dx = bx - ax, dy = by - ay, n = dx * dx + dy * dy || 1;
    const lado = L[lista[q]];
    if (lado === 2) continue;   // (sem chão de verdade junto dela: sem rampa)
    if (lado !== 0 && (dx * (y - ay) - dy * (x - ax)) * lado <= 0) continue;   // (do outro lado: sem rampa)
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / n));
    const rx = x - ax - t * dx, ry = y - ay - t * dy, d = Math.hypot(rx, ry);
    const livre = d - CONTATO;
    if (livre >= RAMPA.faixa || d < 1e-6) continue;
    const f = RAMPA.forca * Math.min(1, 1 - livre / RAMPA.faixa);
    ACHADOS[n3] = f; ACHADOS[n3 + 1] = rx / d; ACHADOS[n3 + 2] = ry / d; ACHADOS[n3 + 3] = d; n3 += 4;
    if (f > f1) { f1 = f; x1 = rx / d; y1 = ry / d; d1 = d; }
  }
  if (!f1) return null;
  let d2 = 0;
  for (let k = 0; k < n3; k += 4) {
    if (ACHADOS[k] > f2 && ACHADOS[k + 1] * x1 + ACHADOS[k + 2] * y1 < 0) { f2 = ACHADOS[k]; x2 = ACHADOS[k + 1]; y2 = ACHADOS[k + 2]; d2 = ACHADOS[k + 3]; }
  }
  EMPURRAO[0] = x1 * f1 + x2 * f2; EMPURRAO[1] = y1 * f1 + y2 * f2;
  // (as duas paredes QUASE PARALELAS — corredor, não canto: a distância de uma à outra passando pela bolinha)
  EMPURRAO[2] = f2 && x1 * x2 + y1 * y2 < -TRILHO.paralelas ? d1 + d2 : Infinity;
  return EMPURRAO;
}

// Alguma bolinha encostada nesta? (pergunta ao Rapier só por quem está perto
// dela — só é chamada quando o empurrão para trás passa do limite: raro)
const ENCOSTA = (2 * RAIO + 2) / ESCALA;
function temOutraEncostada(sim, b) {
  if (!sim.colisoresDasBolinhas) sim.colisoresDasBolinhas = new Set(sim.bolinhas.map((o) => o.colisor.handle));
  const meu = b.corpo.translation(), S = sim.colisoresDasBolinhas;
  let achou = false;
  sim.mundo.contactPairsWith(b.colisor, (outro) => {
    if (achou || !S.has(outro.handle)) return;
    const t = outro.translation();
    if ((t.x - meu.x) ** 2 + (t.y - meu.y) ** 2 < ENCOSTA * ENCOSTA) achou = true;
  });
  return achou;
}

// ---------- Um passo ----------
// 1) forças das zonas (na ordem das bolinhas), 2) o passo do motor, 3) quem
// cruzou a chegada ou saiu dos limites. Devolve nada; o estado fica em sim.
const PARADA = 0.15;  // m/s: abaixo disso conta como "parada" (só para as medidas)
const DESVIO = (70 * Math.PI) / 180;  // o quanto o anti-travamento vira para contornar
// ROLETA: em quantos segundos dentro do tambor o puxão para a saída fica todo
// (28/11, medido com 1.000 bolinhas: com 6 s a roleta passava ~22 por segundo
// e a parede eliminava as do fim da fila; com 3 s, ver STATUS.md)
const SEGUNDOS_DA_ROLETA = 3;
// ROLETA SEM PUXÃO PARA A SAÍDA (29/11, pedido do usuário: "sem a força padrão
// que empurra pra frente", "sem o empuxo que sai automaticamente, para que
// fiquem presas um pouquinho mais", sem desacelerar): dentro do tambor a força
// só acompanha o giro (a tangente, como as pás) e NÃO vira mais para a boca de
// saída com o tempo; elas saem quando o giro as leva pela boca. Testado antes
// e recusado: sem força nenhuma (entravam embaladas e atravessavam direto) e
// com freio dentro do tambor ("estão até parando quando entram").
// true = o jeito antigo (todo o puxão para a saída em SEGUNDOS_DA_ROLETA).
export const ROLETA_PUXA_PARA_A_SAIDA = false;
// FUNIL 3D (28/11, ideia do usuário; calibrado numa simulação sem colisões —
// AINDA SEM a medição com 1.000 bolinhas): dentro da bacia a força aponta
// para o centro, `forca` m/s² na borda, crescendo como borda ÷ distância até
// o buraco (o chão fica mais íngreme perto do meio). O giro que a bolinha
// traz se conserva e ela vai em espiral: entrando pelo meio desce direto em
// ~1 s; entrando bem de lado, ~5 voltas em ~15 s. `atritoDeLado` faz o papel
// do ATRITO_DE_LADO dentro da bacia (o "de lado" lá é o giro): com o 0,15 da
// pista seriam ~20 voltas e ~45 s. No buraco, a bolinha passa pelo cano por
// baixo (sem bater em nada) a `velocidadeNoCano` px/s e sai pela boca com
// `velocidadeDaSaida` m/s, num ponto sorteado (com semente) da largura da boca.
// CHOQUE (28/11, o usuário viu que uma bolinha girando que batia em outra
// "tendia a girar mais"; o certo é parar e descer): cada bolinha que entra de
// lado traz giro e, sem perda nas batidas, o monte inteiro virava um
// redemoinho que só acelerava. Agora quem está ENCOSTADA em outra dentro da
// bacia perde o giro: atrito de lado inteiro + `freioNoChoque` (1/s) no
// movimento de lado — sem o giro, a força do centro a faz descer.
// MEDIDO com 1.000 bolinhas (28/11, ver STATUS.md): freio 2,5 tirava quase
// todo o giro (mediana 0,1 volta); o usuário escolheu, no visor, a bacia de
// raio 600 com freio 0 (fica só o atrito de lado inteiro para quem encosta).
// `curva`: o quanto a força cresce perto do buraco (borda ÷ distância)^curva
// — 1 = o chão fica bem íngreme no meio; menor = descida mais leve (em teste).
// ESCOLHAS DO USUÁRIO (28/11, depois das medições e do visor): sem "topo"
// (testado e recusado: "fica estranho"), descida mais leve (força 3, curva
// 0,6 — era 5 e 1) e sem a regra "encostou, perde o giro" (choquePerdeGiro:
// o monte ficava parado; sem ela giram mais e ficam mais tempo na bacia).
export const FUNIL_3D = { forca: 3, curva: 0.6, choquePerdeGiro: false, atritoDeLado: 0.5, freioNoChoque: 0, velocidadeNoCano: 600, velocidadeDaSaida: 10, pinoTiraGiro: 1, pinoToque: 1.5, pinoSemGiro: 120, faixaDaSaida: 14, vagaNaSaida: 0, anguloDaSaida: 25, variacaoDaSaida: 0.2 };
// FUNIL "POÇO" (01/12, pedido do usuário: as bolinhas "descendo" o funil como
// num funil de verdade — giram cada vez mais rápido e mais perto do buraco,
// como moeda no funil de doação): a força para o centro é fraca na borda e
// forte perto do buraco, forcaNaBorda × (raio ÷ distância)^expoente m/s² (até
// maximo), e quase não há atrito de lado (giroNoPoco = quanto do atrito normal
// freia o giro): o giro se conserva e ACELERA ao descer, e o pouco atrito
// fecha a espiral aos poucos. poco: false = o Funil de antes (forca/curva/
// atritoDeLado).
export const FUNIL_POCO = { poco: true, forcaNaBorda: 1.5, expoente: 2, maximo: 60, giroNoPoco: 0.6 };
// pinoTiraGiro (01/12, pedido do usuário: batia no pino, perdia velocidade e
// continuava girando, "meio irreal"): em TODO toque num pino do meio do Funil
// (a até pinoToque px), a bolinha perde essa fração do giro em volta do
// buraco (1 = todo) por pinoSemGiro passos (2 s) e fica só com o que vai para
// dentro/fora: a força do Funil puxa direto para o buraco. 0 = pino comum.
// Quem está dentro de uma bacia encostado em outra bolinha (b.encostada).
// Grade de 2 bolinhas por célula, olhando as 9 vizinhas; só posições: igual
// em todas as páginas
const CELULA_DO_CHOQUE = 2 * RAIO + 2, PERTO_DO_CHOQUE = (2 * RAIO + 1.5) ** 2;
function marcarEncostadasNoFunil(sim) {
  const grade = new Map(), dentro = [], C = CELULA_DO_CHOQUE;
  for (const b of sim.bolinhas) {
    b.encostada = false;
    if (!b.viva || b.tubo || b.voo) continue;
    let naBacia = false;
    for (const f of sim.funis) { const dx = b.x - f.centro[0], dy = b.y - f.centro[1]; if (dx * dx + dy * dy < f.raio * f.raio) { naBacia = true; break; } }
    if (!naBacia) continue;
    dentro.push(b);
    const k = Math.floor(b.x / C) * 65536 + Math.floor(b.y / C);
    if (!grade.has(k)) grade.set(k, []);
    grade.get(k).push(b);
  }
  for (const b of dentro) {
    const i = Math.floor(b.x / C), j = Math.floor(b.y / C);
    for (let di = -1; di <= 1 && !b.encostada; di++) for (let dj = -1; dj <= 1 && !b.encostada; dj++) {
      const lista = grade.get((i + di) * 65536 + j + dj);
      if (lista) for (const o of lista) if (o !== b && (o.x - b.x) ** 2 + (o.y - b.y) ** 2 < PERTO_DO_CHOQUE) { b.encostada = true; break; }
    }
  }
}
// BUMPER (29/11, pedido do usuário): quem encosta é jogado para fora na
// direção de onde bateu (do centro do bumper para a bolinha) a `forca` m/s;
// o movimento de lado (tangente) continua. Uma bolinha só é rebatida de novo
// pelo mesmo bumper depois de BUMPER.espera passos (senão, encostada, ganharia
// o empurrão a cada passo).
// REBOTE (09/12, decisão do usuário): "lado" = o de 29/11 (empurrão só de
// lado, a frente continua) — as pistas feitas até a 2.9; "espelho" = o rebote
// DE VERDADE — sai com o mesmo ângulo com que chegou, espelhada na linha do
// centro do bumper até ela, no mínimo a `forca` m/s — as pistas feitas depois.
// Quem decide é a versão da pista (`reboteDaPista` em versao.js, guardado em
// sim.reboteDoBumper); `rebote` aqui = forçar um dos dois (só nos testes).
export const BUMPER = { folga: 2, espera: 8, rebote: null };
// CAIXA (29/11, pedido do usuário): encostou (folga px), quebra. Os pedaços
// (polígonos de 5 a 7 lados, `tamanho` × o lado da caixa) VOAM sem bater em
// nada por `voo` s até um ponto sorteado (semente + caixa) a até `area` px do
// centro, aí caem: corpos pesados (`densidade` × a da bolinha) e bem freados
// (`freio`), que trancam a passagem. Caiu fora do piso = some (cai da pista).
// Depois de `tempo` s (da quebra) saem da física e o desenho faz o fade.
// A PAREDE (29/11, pedido do usuário: a 1ª bolinha fica presa, mas "não só em
// volta dela: uma parede à frente dela, mais aberta, para que outras se
// prendam também"; antes era uma roda em volta): `parede` dos pedaços caem
// lado a lado, ATRAVESSANDO a pista logo à frente de quem quebrou a caixa
// (no lugar onde ela vai estar, voo curto de `vooDaParede` s), num arco raso
// com as pontas um pouco para trás (`curva`); "frente" = a direção da força
// da pista ali (senão, a de quem bateu). Os outros caem na área da caixa.
export const CAIXA = { folga: 1.5, voo: 0.4, vooDaParede: 0.12, parede: 7, curva: 0.0015, imoveis: true, densidade: 60, freio: 6, tamanho: [0.3, 0.45] };
function quebrarCaixa(sim, c, quem) {
  const { RAPIER, mundo } = sim;
  c.quebrou = sim.passos;
  c.quem = quem ? quem.id : null;
  mundo.removeCollider(c.colisor, false);
  c.colisor = null;
  const sorte = sorteador(((sim.semente || 1) ^ Math.imul(c.i + 1, 0x2545f491)) >>> 0), n = c.pedacos;
  // os formatos primeiro (a parede precisa do tamanho de cada pedaço)
  const pecas = [];
  for (let k = 0; k < n; k++) {
    const lados = 5 + Math.floor(sorte() * 3), s = c.lado * (CAIXA.tamanho[0] + sorte() * (CAIXA.tamanho[1] - CAIXA.tamanho[0])) / 2, forma = [];
    for (let j = 0; j < lados; j++) { const a = ((j + sorte() * 0.6) / lados) * Math.PI * 2, r = s * (0.7 + sorte() * 0.3); forma.push([Math.cos(a) * r, Math.sin(a) * r]); }
    pecas.push({ s, forma });
  }
  // a parede: na frente de quem bateu, atravessada, do meio para as pontas
  const naParede = quem ? Math.min(n, CAIXA.parede) : 0, vooDaParede = Math.max(1, Math.round(CAIXA.vooDaParede / PASSO)), lugares = [];
  if (naParede) {
    const vq = quem.corpo.linvel(), onde = [quem.x + vq.x * ESCALA * CAIXA.vooDaParede, quem.y + vq.y * ESCALA * CAIXA.vooDaParede];
    const dz = direcaoNoPonto(sim, quem.x, quem.y);
    let ux = dz ? dz.ux : vq.x, uy = dz ? dz.uy : vq.y;
    if (Math.hypot(ux, uy) < 1e-6) { ux = c.centro[0] - quem.x; uy = c.centro[1] - quem.y; }
    const nu = Math.hypot(ux, uy) || 1; ux /= nu; uy /= nu;
    const px = -uy, py = ux, larguras = pecas.slice(0, naParede).map((p) => p.s * 1.7);
    let lat = -larguras.reduce((a, b) => a + b, 0) / 2;
    for (let k = 0; k < naParede; k++) {
      const meio = lat + larguras[k] / 2, frente = RAIO + 2 + pecas[k].s * 0.85 - CAIXA.curva * meio * meio;
      lugares.push([onde[0] + ux * frente + px * meio, onde[1] + uy * frente + py * meio]);
      lat += larguras[k];
    }
  }
  for (let k = 0; k < n; k++) {
    const { s, forma } = pecas[k];
    // de onde sai (dentro da caixa) e onde cai: na parede ou num ponto da área
    const ang = sorte() * Math.PI * 2, longe = c.area * Math.sqrt(sorte()), naFrente = k < naParede;
    const de = [c.centro[0] + Math.cos(ang) * c.lado * 0.2, c.centro[1] + Math.sin(ang) * c.lado * 0.2];
    const para = naFrente ? lugares[k] : [c.centro[0] + Math.cos(ang) * longe, c.centro[1] + Math.sin(ang) * longe];
    const voo = naFrente ? vooDaParede : Math.max(1, Math.round(CAIXA.voo / PASSO));
    const giro = (sorte() * 2 - 1) * 8;
    const corpo = mundo.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(m(de[0]), m(de[1])).setRotation(sorte() * Math.PI * 2)
      .setLinvel(m(para[0] - de[0]) / (voo * PASSO), m(para[1] - de[1]) / (voo * PASSO)).setAngvel(giro).setLinearDamping(0).setAngularDamping(0).setCcdEnabled(true));
    const pontos = new Float32Array(forma.flatMap(([x, y]) => [m(x), m(y)]));
    const colisor = mundo.createCollider((RAPIER.ColliderDesc.convexHull(pontos) || RAPIER.ColliderDesc.ball(m(s))).setDensity(CAIXA.densidade).setFriction(0.6).setRestitution(0.05), corpo);
    colisor.setCollisionGroups(0);
    sim.pedacos.push({ caixa: c.i, corpo, colisor, forma, x: de[0], y: de[1], g: corpo.rotation(), ax: de[0], ay: de[1], ag: corpo.rotation(),
                       inicio: sim.passos, cai: sim.passos + voo, fim: c.quebrou + Math.round(c.tempo / PASSO), caiu: null, sumiu: null });
  }
}
function andarPedacos(sim) {
  for (const p of sim.pedacos) {
    if (!p.corpo) continue;
    const t = p.corpo.translation();
    p.ax = p.x; p.ay = p.y; p.ag = p.g;
    p.x = t.x * ESCALA; p.y = t.y * ESCALA; p.g = p.corpo.rotation();
    if (sim.passos === p.cai) {
      // pousou: fora do piso cai da pista; no piso vira um peso que tranca
      if (!emCimaDoPiso(sim, p.x, p.y)) { p.caiu = sim.passos; sim.mundo.removeRigidBody(p.corpo); p.corpo = null; continue; }
      p.corpo.setLinvel({ x: 0, y: 0 }, true); p.corpo.setAngvel(0, true);
      // IMÓVEIS (29/11: com corpo pesado que desliza, a multidão empurrava os
      // pedaços e a bolinha presa escapava em 2 de 6 casos medidos)
      if (CAIXA.imoveis) p.corpo.setBodyType(sim.RAPIER.RigidBodyType.Fixed, true);
      else { p.corpo.setLinearDamping(CAIXA.freio); p.corpo.setAngularDamping(CAIXA.freio); }
      p.colisor.setCollisionGroups(0xffffffff);
    }
    if (sim.passos >= p.fim) { p.sumiu = sim.passos; sim.mundo.removeRigidBody(p.corpo); p.corpo = null; }
  }
}
// DESEMPENHO (03/12): PEÇAS PERTO. Para cada quadrado da grade (CELULA), a
// lista — em ordem — das peças (bumpers, caixas, canhões, funis com pinos)
// cuja área de toque encosta nele; a bolinha só confere as da lista dela, na
// mesma ordem de antes: as outras nunca davam toque (resultado IDÊNTICO; a
// assinatura confere). Antes, cada bolinha passava por todas as peças da
// pista a cada passo.
const VAZIA = [];
function pecasPerto(lista, caixa) {
  const g = new Map();
  lista.forEach((peca, i) => {
    const c = caixa(peca);
    if (!c) return;
    for (let x = Math.floor(c[0] / CELULA); x <= Math.floor(c[2] / CELULA); x++)
      for (let y = Math.floor(c[1] / CELULA); y <= Math.floor(c[3] / CELULA); y++) {
        const k = x * 65536 + y;
        let l = g.get(k); if (!l) g.set(k, l = []);
        l.push(peca);
      }
  });
  return (x, y) => g.get(Math.floor(x / CELULA) * 65536 + Math.floor(y / CELULA)) || VAZIA;
}
function prepararPecasPerto(sim) {
  const em = (cx, cy, r) => [cx - r, cy - r, cx + r, cy + r];
  sim.bumpersPerto = pecasPerto(sim.bumpers, (u) => em(u.centro[0], u.centro[1], u.raio + RAIO + BUMPER.folga + 1));
  sim.botoesPerto = pecasPerto(sim.botoes, (u) => em(u.centro[0], u.centro[1], u.raio + RAIO + BOTAO_TOQUE + 1));
  if (sim.barreiras.length) sim.barreirasPerto = pecasPerto(sim.barreiras, (q) => em(q.centro[0], q.centro[1], q.W / 2 + BARREIRA.alcance + RAIO));
  sim.faltaApertar = sim.botoes.length;   // (todos apertados = o laço das bolinhas nem olha mais)
  // (a caixa girada: o quadrado em volta do círculo que a contém)
  sim.caixasPerto = pecasPerto(sim.caixas, (c) => em(c.centro[0], c.centro[1], (c.lado / 2 + RAIO + CAIXA.folga) * Math.SQRT2 + 1));
  sim.funisComPinosPerto = pecasPerto(sim.funis, (f) => {
    if (!f.pinos || !f.pinos.length) return null;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const [px, py, pr] of f.pinos) { const r = RAIO + pr + FUNIL_3D.pinoToque + 1; x1 = Math.min(x1, px - r); y1 = Math.min(y1, py - r); x2 = Math.max(x2, px + r); y2 = Math.max(y2, py + r); }
    return [x1, y1, x2, y2];
  });
  // (o gatilho é uma linha; quem o cruza neste passo está, no fim dele, a
  // menos que o tanto que andou num passo — `MARGEM_DO_GATILHO` folgado)
  const M = MARGEM_DO_GATILHO;
  sim.canhoesPerto = pecasPerto(sim.canhoes, (c) => { const [x1, y1, x2, y2] = c.gatilho; return [Math.min(x1, x2) - M, Math.min(y1, y2) - M, Math.max(x1, x2) + M, Math.max(y1, y2) + M]; });
  // os pinos (Salão, amortecedores, pinos do Funil): para o ESCORREGAR_NO_PINO
  const nParedes = sim.pista.paredes.length;
  sim.postesPerto = pecasPerto((sim.pista.postes || []).map(([x, y, r], j) => ({ x, y, r, peca: sim.pecas[nParedes + j] })), (q) => em(q.x, q.y, q.r + RAIO + ESCORREGAR_NO_PINO.toque + 1));
  sim.pecasPertoProntas = true;
}
// ESCORREGAR NO PINO (03/12, pedido do usuário: "os pinos serem 'circulares' o
// suficiente para a bolinha nunca travar neles, e sim deslizar sempre para os
// lados"; a força da pista continua RETA, como antes — escolha dele). No Salão
// de pinos, na parte que alarga/afina, o vão entre o pino e a parede inclinada
// fica com ~31–35 px (1,5 bolinha): duas chegando juntas travavam uma na outra.
// Duas coisas: o pino é LISO (atrito 0) e quem fica PARADA (b.parada) encostada
// num pino por `espera` passos leva um empurrão de `forca` m/s² pela tangente
// do pino, para o lado que segue a força da pista (bem na frente do pino: o
// lado sai do número da bolinha — sem sorteio, igual em todas as telas). Só
// olha quem está parada: quem anda não paga nada.
// ligado = false: o pino volta a ter atrito 0,1 e ninguém escorrega.
export const ESCORREGAR_NO_PINO = { ligado: true, espera: 18, forca: 1.5, atrito: 0, toque: 2 };
function escorregarNoPino(sim, b, d) {
  const toque = ESCORREGAR_NO_PINO.toque;
  for (const q of sim.postesPerto(b.x, b.y)) {
    if (q.peca && q.peca.caida) continue;
    const nx = b.x - q.x, ny = b.y - q.y, dist = Math.hypot(nx, ny);
    if (dist > q.r + RAIO + toque || dist < 1e-6) continue;
    const tx = -ny / dist, ty = nx / dist, lado = tx * d.ux + ty * d.uy;
    const k = ESCORREGAR_NO_PINO.forca * b.massa * PASSO * (Math.abs(lado) > 0.05 ? Math.sign(lado) : b.id % 2 ? 1 : -1);
    b.corpo.applyImpulse({ x: tx * k, y: ty * k }, true);
    return;
  }
}
const MARGEM_DO_GATILHO = 400;   // px (400 px num passo = 24.000 px/s: nada anda tanto)
// BOTÃO + PORTA (07/12, pedido do usuário): o botão aperta quando o centro da
// bolinha (no chão: voando, passa por cima) chega a `toque` px da borda dele —
// no chão, passando por cima; numa parede, encostando nela ali. Só a 1ª vez.
// A porta escorrega o PRÓPRIO comprimento para o lado escolhido num "S" suave
// (começa e termina devagar) em `segundos` (07/12, pedido do usuário: "deixar a
// porta abrir em 1,5 segundos" — de qualquer tamanho; antes a velocidade era
// fixa e a de 820 levava ~4,6 s). Ela anda pela PONTA (no comprimento dela), e
// empurra quem está na frente para o lado; a ponta mais rápida (820: ~14 px por
// passo no meio) é conferida no teste_botao (ninguém fica dentro dela). Só
// depende do passo: igual em todas as páginas.
export const BOTAO_TOQUE = 2;
export const PORTA_ANDA = { segundos: 1.5 };
function moverPortas(sim) {
  for (const q of sim.portas) {
    q.anterior = q.deslize;
    if (q.inicio === null || q.caiu || q.parou) continue;
    const u = Math.min(1, (sim.passos + 1 - q.inicio) / q.passos), s = u * u * (3 - 2 * u);
    q.deslize = s * q.comprimento * q.lado;
    q.corpo.setNextKinematicTranslation({ x: m(q.centro[0] + q.eixo[0] * q.deslize), y: m(q.centro[1] + q.eixo[1] * q.deslize) });
    if (u >= 1) q.parou = sim.passos + 1;
  }
}
function apertarBotao(sim, u) {
  u.apertado = sim.passos;
  const q = u.porta >= 0 ? sim.portas[u.porta] : null;
  if (q && !q.caiu && q.inicio === null) q.inicio = sim.passos + 1;
}
// BARREIRA (26/12, pedido do usuário): passa para a frente, não volta. O colisor
// dela fica num grupo à parte (o bit 15) que a bolinha normalmente IGNORA (`livre`):
// quem vem de trás atravessa sem tocar em nada. Passou INTEIRA (centro a `depois` px
// da linha) = a bolinha começa a enxergar o grupo e o campo vira parede para ela,
// até ela se afastar `alcance` px para a frente (menos que o comprimento mínimo da
// peça: nunca enxerga a barreira seguinte por trás). No meio da linha ainda pode
// ser empurrada de volta: nunca fica presa em cima dela. No ar não vale.
export const BARREIRA = { meia: 3, quique: 0.3, depois: 14, alcance: 45, livre: 0xffff7fff, grupo: 0x8000ffff };
function passarBarreiras(sim, b, leitura) {
  let dentro = null;
  for (const q of sim.barreirasPerto(b.x, b.y)) {
    if (q.caiu) continue;
    const ux = q.dir[0], uy = q.dir[1], rx = b.x - q.centro[0], ry = b.y - q.centro[1], s = rx * ux + ry * uy;
    if (Math.abs(ry * ux - rx * uy) > q.W / 2 + 2 || s > BARREIRA.alcance) continue;
    if (b.barreira !== q.i) { if (s >= BARREIRA.depois) dentro = q; continue; }
    dentro = q;
    // (rede de segurança: empurrada para trás através do campo num passo só = volta para a frente dele)
    if (s < 0) {
      const v = velocidadeEm(b.corpo, leitura), vn = v.x * ux + v.y * uy, vx = v.x, vy = v.y, k = vn < 0 ? (1 + BARREIRA.quique) * vn : 0, d = BARREIRA.depois - s;
      b.x += ux * d; b.y += uy * d;
      b.corpo.setTranslation({ x: m(b.x), y: m(b.y) }, true);
      b.corpo.setLinvel({ x: vx - k * ux, y: vy - k * uy }, true);
    }
    // (só para o desenho: o clarão onde bateu — vx0/vy0 = a velocidade de antes do passo)
    if (s < BARREIRA.depois + 3 && b.vx0 * ux + b.vy0 * uy < -1.5) {
      q.batidas.push({ passo: sim.passos, lado: ry * ux - rx * uy });
      if (q.batidas.length > 6) q.batidas.shift();
    }
    break;
  }
  const agora = dentro ? dentro.i : -1;
  if (agora === b.barreira) return;
  if ((agora < 0) !== (b.barreira < 0)) b.colisor.setCollisionGroups(agora < 0 ? sim.grupoNormal : 0xffffffff);
  b.barreira = agora;
}
// CCD SÓ NAS RÁPIDAS (08/12, desempenho): a conferência contínua de colisão do
// Rapier (CCD) só muda algo em quem anda mais que ~o raio num passo (~21 m/s),
// mas basta UMA bolinha com ela ligada para o Rapier fazer a conferência toda
// (medido: ~1 ms por passo com 1000). Fica ligada só acima de `minimo` m/s
// (16 = 0,27 m por passo, menos que o raio de 0,35: abaixo disso não atravessa
// parede). Conferido: assinatura IDÊNTICA nas 4 oficiais e na "Vugnaes Sreo".
// ligado = false: em todas, como antes.
export const CCD_SO_NAS_RAPIDAS = { ligado: true, minimo: 16 };
// FREIO (26/12, pedido do usuário): a poça de piche. A velocidade dela é uma % de `normal`
// (m/s: a que o chão dá numa reta comprida, inclinacao / atrito). Quem passa disso perde
// `rapidez` por segundo do que sobra + `firme` m/s² (mais que o empurrão do chão: chega ao
// limite de verdade); os dois eixos juntos, então a direção não muda. Nunca acelera.
// Dentro da poça o Turbo não vale e o anti-travamento só ajuda quem está bem abaixo do limite.
export const FREIO = { normal: 2.5 / 0.3, rapidez: 7, firme: 12 };
function freioEmbaixo(sim, b) {
  const lista = sim.gradeDosFreios.get(Math.floor(b.x / CELULA) * 65536 + Math.floor(b.y / CELULA));
  let mais = null;   // (poças uma em cima da outra: vale a mais lenta)
  if (lista) for (const i of lista) { const f = sim.pista.freios[i]; if ((!mais || f.velocidade < mais.velocidade) && dentroDoPoligono(b.x, b.y, f.poligono)) mais = f; }
  return mais;
}
function frear(b, f, leitura) {
  const v = velocidadeEm(b.corpo, leitura), n = Math.hypot(v.x, v.y), limite = (FREIO.normal * f.velocidade) / 100;
  if (n <= limite) return;
  const k = Math.max(limite, limite + (n - limite) * (1 - FREIO.rapidez * PASSO) - FREIO.firme * PASSO) / n;
  b.corpo.setLinvel({ x: v.x * k, y: v.y * k }, true);
  b.vx0 *= k; b.vy0 *= k;   // (a freada não é batida: sem pulo falso da parede)
}
// O turbo em que a bolinha está (null = nenhum)
export function turboEmbaixo(sim, b) {
  const lista = sim.gradeDosTurbos.get(Math.floor(b.x / CELULA) * 65536 + Math.floor(b.y / CELULA));
  if (lista) for (const i of lista) if (dentroDoPoligono(b.x, b.y, sim.pista.turbos[i].poligono)) return sim.pista.turbos[i];
  return null;
}
// LEITURAS SEM LIXO (14/12, PR #7 do fork raiomarco): o passo lê posição e
// velocidade num objeto SÓ (`sim.leituraDoPasso`), em vez de criar um por
// leitura. CUIDADO: a próxima leitura apaga a anterior; quem precisa guardar o
// número copia x e y (como b.vx0/b.vy0). As funções `velocidadeEm`/`posicaoEm`
// moram no fim do arquivo do Rapier; sem elas, valem as leituras de sempre.
function velocidadeEm(corpo, alvo) { return corpo.velocidadeEm?.(alvo) ?? corpo.linvel(); }
function posicaoEm(corpo, alvo) { return corpo.posicaoEm?.(alvo) ?? corpo.translation(); }
export function passo(sim) {
  const { mundo, ajuste: a, pista } = sim;
  const leitura = sim.leituraDoPasso ??= { x: 0, y: 0 };
  if (!sim.pecasPertoProntas) prepararPecasPerto(sim);
  if (sim.celulasPorRefazer) refazerCelulas(sim);
  porConfirmarNoPasso = sim.celulas?.feitas ? CELULAS_POR_PASSO : 0;
  if (DESLIGAR_PECAS_LONGE && sim.passos % PASSOS_DAS_PECAS === 0) ligarPecasPerto(sim);
  if (sim.funis.length && (FUNIL_3D.freioNoChoque > 0 || FUNIL_3D.choquePerdeGiro)) marcarEncostadasNoFunil(sim);
  for (const r of sim.rotores) { if (r.caiu) continue; r.anterior = r.angulo; r.angulo = r.omega * (sim.passos + 1) * PASSO; r.corpo.setNextKinematicRotation(r.angulo); }
  if (sim.portas.length) moverPortas(sim);
  for (const b of sim.bolinhas) {
    if (!b.viva) continue;
    b.ax = b.x; b.ay = b.y; b.ag = b.g;
    b.noFreio = null;
    if (b.voo || b.tubo) continue;  // CANHÃO voando / FUNIL 3D no cano: nada empurra
    // PULO DA PAREDE: a velocidade de antes do passo (a da batida)
    // (v0 = a velocidade deste começo de passo; vale também para o atrito de
    // lado abaixo se nada a mudou no meio — o turbo muda: `v0 = null`)
    let v0 = null;
    if (SALTO_DA_PAREDE.ligado) { v0 = velocidadeEm(b.corpo, leitura); b.vx0 = v0.x; b.vy0 = v0.y; }
    if (CCD_SO_NAS_RAPIDAS.ligado) {
      const v = v0 || velocidadeEm(b.corpo, leitura), rapida = v.x * v.x + v.y * v.y > CCD_SO_NAS_RAPIDAS.minimo * CCD_SO_NAS_RAPIDAS.minimo;
      if (rapida !== (b.ccd !== false)) { b.corpo.enableCcd(rapida); b.ccd = rapida; }
    }
    // BATTLE ROYALE (arena.js): quem empurra é a direção do alvo, não a da pista
    if (sim.batalha) { sim.batalha.empurrar(b, v0 || velocidadeEm(b.corpo, leitura)); continue; }
    // TURBO: dentro dele, um empurrão a mais (forca, m/s²) na direção dele —
    // que é a do trecho em que ele está (regra de direção). Igual ao turbo da
    // corrida original: força constante enquanto a bolinha está dentro.
    if (sim.gradeDosFreios) b.noFreio = freioEmbaixo(sim, b);
    if (sim.gradeDosTurbos && !b.noFreio) {
      const lista = sim.gradeDosTurbos.get(Math.floor(b.x / CELULA) * 65536 + Math.floor(b.y / CELULA));
      if (lista) for (const i of lista) {
        const t = pista.turbos[i];
        if (dentroDoPoligono(b.x, b.y, t.poligono)) { const kt = t.forca * b.massa * PASSO; b.corpo.applyImpulse({ x: t.dir[0] * kt, y: t.dir[1] * kt }, true); v0 = null; break; }
      }
    }
    const zi = sim.celulas ? (celula(sim.celulas, b.x, b.y, sim) >>> 1) - 1 : -1;
    const d = zi >= 0 ? direcaoDaZona(pista.zonas[zi], b.x, b.y) : direcaoNoPonto(sim, b.x, b.y);
    if (!d) continue;
    if (ESCORREGAR_NO_PINO.ligado && b.parada >= ESCORREGAR_NO_PINO.espera && sim.largou) { escorregarNoPino(sim, b, d); v0 = null; }
    // ROLETA: a força acompanha o giro e, com o tempo lá dentro, vira para a
    // boca de saída (todo o puxão em SEGUNDOS_DA_ROLETA)
    // (ROLETA_PUXA_PARA_A_SAIDA = false: fica só a tangente do giro)
    if (d.zona.tipo === "roleta" && ROLETA_PUXA_PARA_A_SAIDA) {
      b.naRoleta = (b.naRoleta || 0) + 1;
      const w = Math.min(1, b.naRoleta / (SEGUNDOS_DA_ROLETA / PASSO)), ex = d.zona.alvo[0] - b.x, ey = d.zona.alvo[1] - b.y, de = Math.hypot(ex, ey) || 1;
      const ux = d.ux * (1 - w) + (ex / de) * w * 1.6, uy = d.uy * (1 - w) + (ey / de) * w * 1.6, n = Math.hypot(ux, uy) || 1;
      d.ux = ux / n; d.uy = uy / n;
    } else b.naRoleta = 0;
    let k = a.inclinacao * b.massa * PASSO, fatorDeLado = ATRITO_DE_LADO.fator, freio = 0;
    // DESCIDA DA LARGADA (28/11, pedido do usuário: "começar com um boostzinho,
    // como se fosse uma descida inicial"): as zonas do COMEÇO puxam a mais
    if (d.zona.descida) k += d.zona.descida * b.massa * PASSO;
    // FUNIL 3D: puxa para o centro, mais forte perto do buraco; encostada em
    // outra bolinha, perde o giro (ver FUNIL_3D)
    if (d.zona.tipo === "funil3d") {
      const r = Math.max(d.r, d.zona.buraco), P = FUNIL_POCO;
      k = (P.poco ? Math.min(P.maximo, P.forcaNaBorda * Math.pow(d.zona.raio / r, P.expoente)) : FUNIL_3D.forca * Math.pow(d.zona.raio / r, FUNIL_3D.curva)) * b.massa * PASSO;
      fatorDeLado = b.encostada && FUNIL_3D.choquePerdeGiro ? 1 : P.poco ? P.giroNoPoco : FUNIL_3D.atritoDeLado;
      if (b.encostada) freio = FUNIL_3D.freioNoChoque;
    }
    let ex = 0, ey = 0;
    if (d.zona.nariz && NARIZ_DA_DIVISAO.ligado) {
      const nz = d.zona.nariz, rx = b.x - nz.p[0], ry = b.y - nz.p[1];
      const antes = -(rx * nz.u[0] + ry * nz.u[1]), lado = rx * nz.n[0] + ry * nz.n[1];
      if (antes > 0 && antes < NARIZ_DA_DIVISAO.alcance) {
        const s = Math.abs(lado) > 0.5 ? Math.sign(lado) : b.id % 2 ? 1 : -1;
        const f = NARIZ_DA_DIVISAO.forca * (1 - antes / NARIZ_DA_DIVISAO.alcance) * s * b.massa * PASSO;
        ex += nz.n[0] * f; ey += nz.n[1] * f;
      }
    }
    let noTrilho = false;
    if (RAMPA.ligada) {
      const e = empurraoDasParedes(sim, b.x, b.y);
      if (e && TRILHO.ligado && e[2] < TRILHO.largura && d.zona.tipo !== "funil3d" && d.zona.tipo !== "roleta") noTrilho = true;
      else if (e) {
        let px = e[0], py = e[1];
        const contra = px * d.ux + py * d.uy;
        if (contra < -RAMPA.contraMaximo && !temOutraEncostada(sim, b)) { const tira = contra + RAMPA.contraMaximo; px -= tira * d.ux; py -= tira * d.uy; }
        ex += px * b.massa * PASSO; ey += py * b.massa * PASSO;
      }
    }
    if (noTrilho) {
      const v = v0 || velocidadeEm(b.corpo, leitura), frente = v.x * d.ux + v.y * d.uy, lx = v.x - frente * d.ux, ly = v.y - frente * d.uy;
      ex -= lx * TRILHO.freio * b.massa; ey -= ly * TRILHO.freio * b.massa;
    } else if (fatorDeLado < 1 || freio > 0) {
      // devolve a parte do atrito que o motor tira do movimento de lado (e,
      // com freio, tira mais: FUNIL 3D encostada)
      const v = v0 || velocidadeEm(b.corpo, leitura), frente = v.x * d.ux + v.y * d.uy, lx = v.x - frente * d.ux, ly = v.y - frente * d.uy;
      const c = ((1 - fatorDeLado) * a.atrito - freio) * PASSO * b.massa;
      ex += lx * c; ey += ly * c;
    }    b.corpo.applyImpulse({ x: d.ux * k + ex, y: d.uy * k + ey }, true);
    // Anti-travamento: devagar no sentido da zona? Primeiro um empurrão a mais
    // para a frente; se continuar devagar por meio segundo (encostada atrás de
    // um pino ou de outra bolinha), o empurrão vira ~70° para um lado, para ela
    // contornar o obstáculo (o lado troca a cada 6 s; é escolhido pela
    // bolinha e pelo passo, sem sorteio: todas as páginas fazem igual)
    if (a.forcaDoMinimo > 0 && d.zona.minimo !== false && sim.largou) {
      const v = velocidadeEm(b.corpo, leitura), noSentido = v.x * d.ux + v.y * d.uy;
      const minimo = b.noFreio ? Math.min(a.minimo, (FREIO.normal * b.noFreio.velocidade) / 200) : a.minimo;
      if (noSentido < minimo) {
        b.lenta++;
        let ux = d.ux, uy = d.uy;
        if (b.lenta > 30) {
          const lado = (b.id + Math.floor(sim.passos / 360)) % 2 ? 1 : -1, c = Math.cos(DESVIO), s = Math.sin(DESVIO) * lado;
          ux = d.ux * c - d.uy * s; uy = d.ux * s + d.uy * c;
        }
        k = Math.min(a.forcaDoMinimo, (minimo - noSentido) * 4) * b.massa * PASSO;
        b.corpo.applyImpulse({ x: ux * k, y: uy * k }, true);
      } else b.lenta = 0;
    }
    if (b.noFreio) frear(b, b.noFreio, leitura);
  }
  // DESEMPENHO (28/11, medido numa pista de 30 min: ~1,6 ms por passo): o
  // world.step() do Rapier também atualiza o "query pipeline" (as consultas de
  // raio/ponto), passando por TODAS as peças da pista — a corrida não usa
  // consultas. Este é o mesmo passo da física sem essa parte (conferido:
  // posições idênticas, bit a bit).
  mundo.physicsPipeline.step(mundo.gravity, mundo.integrationParameters, mundo.islands, mundo.broadPhase, mundo.narrowPhase,
                             mundo.bodies, mundo.colliders, mundo.impulseJoints, mundo.multibodyJoints, mundo.ccdSolver, undefined, undefined);
  sim.passos++;
  sim.tempo += PASSO;
  if (PAS_RAPIDAS.ligado && sim.rotores.length) varrerPasRapidas(sim, leitura);
  if (sim.pedacos && sim.pedacos.length) andarPedacos(sim);
  const l = pista.limites, bs = sim.bolinhas, pos = sim.posicoesDoPasso === sim.passos ? sim.posicoes : null;
  for (let n = 0; n < bs.length; n++) {
    const b = bs[n];
    if (!b.viva) continue;
    if (pos && !b.voo && !b.tubo) { b.x = pos[2 * n] * ESCALA; b.y = pos[2 * n + 1] * ESCALA; }   // (o mesmo número do translation(): ver varrerPasRapidas)
    else { const p = posicaoEm(b.corpo, leitura); b.x = p.x * ESCALA; b.y = p.y * ESCALA; }
    b.g = b.corpo.anguloSemWrapper?.() ?? b.corpo.rotation();
    if (pista.chegada) {
      const t = cruzou(b.ax, b.ay, b.x, b.y, pista.chegada);
      if (t !== null && sim.largou) {
        b.tempo = sim.tempo - (1 - t) * PASSO - sim.tempoDaLargada;
        // (só para o desenho: o "fade out" de quem chegou, ver desenho.js)
        const vc = velocidadeEm(b.corpo, leitura);
        b.chegada = { passo: sim.passos, vx: vc.x * ESCALA, vy: vc.y * ESCALA };
        tirar(sim, b, true);
        continue;
      }
    }
    if (l && (b.x < l.x1 || b.x > l.x2 || b.y < l.y1 || b.y > l.y2)) { tirar(sim, b, false); continue; }
    // FUNIL 3D: no cano (por baixo da pista, sem bater em nada nem cair); no
    // fim, sai pela boca, andando na direção da saída
    if (b.tubo) {
      if (sim.passos < b.tubo.fim) continue;
      const f = b.tubo.funil;
      // O CANO ESPERA VAGA (01/12, pedido do usuário: quem saía em cima da
      // multidão era empurrado de lado contra a parede, pulava e caía; e outras
      // iam parar atrás da boca): na boca retangular, a bolinha só sai num
      // lugar livre da faixa (sorteado a cada passo); sem lugar, espera no cano.
      if (f.bocaFundo) {
        const perto = bolinhasPertoDaBoca(sim, f), folga = (2 * RAIO + FUNIL_3D.vagaNaSaida) ** 2;
        const sorte = sorteador(((sim.semente || 1) ^ Math.imul(b.id + 1, 0x2c9277b5) ^ Math.imul(sim.passos + 1, 0x7feb352d)) >>> 0);
        const ux = f.dir[0], uy = f.dir[1], lado = (sorte() * 2 - 1) * (f.bocaLargura / 2 - RAIO - 2), frente = (sorte() * 2 - 1) * FUNIL_3D.faixaDaSaida;
        const qx = f.boca[0] + ux * frente - uy * lado, qy = f.boca[1] + uy * frente + ux * lado;
        if (perto.some((o) => (o.x - qx) ** 2 + (o.y - qy) ** 2 < folga)) {
          // (espera PARADA no fim do cano, embaixo da boca: andando, passava do
          // limite do campo e saía da corrida)
          if (!b.tubo.esperando) { b.tubo.esperando = true; b.corpo.setLinvel({ x: 0, y: 0 }, true); b.corpo.setTranslation({ x: m(f.boca[0]), y: m(f.boca[1]) }, true); b.x = f.boca[0]; b.y = f.boca[1]; }
          continue;
        }
        b.tubo.para = [qx, qy];
        // SAÍDA "ORGÂNICA" (01/12, pedido do usuário: "sem ser em fileiras, pode
        // sair meio torto indo para a parede"): direção sorteada até
        // anguloDaSaida graus para cada lado e velocidade ± variacaoDaSaida
        // (torta assim ela raspa a parede e não pula: o pulo pede ≥ 65°)
        const giro = ((sorte() * 2 - 1) * FUNIL_3D.anguloDaSaida * Math.PI) / 180, vel = FUNIL_3D.velocidadeDaSaida * (1 + (sorte() * 2 - 1) * FUNIL_3D.variacaoDaSaida);
        b.tubo.saida = [(ux * Math.cos(giro) - uy * Math.sin(giro)) * vel, (uy * Math.cos(giro) + ux * Math.sin(giro)) * vel];
        perto.push(b);   // (quem saiu agora também ocupa o lugar)
      }
      const [px, py] = b.tubo.para, [svx, svy] = b.tubo.saida || [f.dir[0] * FUNIL_3D.velocidadeDaSaida, f.dir[1] * FUNIL_3D.velocidadeDaSaida];
      b.corpo.setTranslation({ x: m(px), y: m(py) }, true);
      b.corpo.setLinvel({ x: svx, y: svy }, true);
      b.corpo.setLinearDamping(a.atrito);
      b.colisor.setCollisionGroups(sim.grupoNormal); b.barreira = -1;
      b.x = px; b.y = py;
      b.saiuDoCano = sim.passos;   // (só para o desenho: a bolinha "sobe" da boca)
      b.tubo = null;
      continue;
    }
    // (30/11, pedido do usuário: o buraco só pega quem está NO CHÃO. Antes ele
    // olhava só a posição vista de cima e pegava no ar quem passava voando por
    // cima — CANHÃO, choque no ar, pulo da parede —, que mudava de direção no
    // meio do voo, rumo à saída do cano. Voando, segue o voo; pousou dentro do
    // funil, aí é puxada e cai no buraco como as outras.)
    // PINO QUE TIRA O GIRO (ver FUNIL_3D.pinoTiraGiro): bateu num pino do
    // meio = fica pinoSemGiro passos sem giro em volta do buraco (até cair
    // nele). Medido (01/12): tirar só no instante da batida não bastava — o
    // pino empurra a bolinha de lado logo depois e o giro que sobra cresce
    // descendo para o centro (ela passava do lado do buraco e ficava rodando).
    // Encostada num pino, escorrega por ele (senão quem bate do lado de fora
    // fica presa atrás dele).
    if (sim.temPinosNoFunil && !b.voo && !b.tubo && FUNIL_3D.pinoTiraGiro > 0) {
      let encostada = null;
      for (const f of sim.funisComPinosPerto(b.x, b.y)) {
        if (!f.pinos || !f.pinos.length) continue;
        for (const pino of f.pinos) {
          const [px, py, pr] = pino, dx = b.x - px, dy = b.y - py, toque = RAIO + pr + FUNIL_3D.pinoToque;
          if (dx * dx + dy * dy > toque * toque) continue;
          encostada = f;
          if (b.semGiro && b.semGiro.pino === pino) continue;   // (a mesma batida)
          b.semGiro = { funil: f, pino, ate: sim.passos + FUNIL_3D.pinoSemGiro };
          (sim.toquesNoPino || (sim.toquesNoPino = [])).push({ id: b.id, passo: sim.passos });
        }
      }
      const g = b.semGiro;
      if (g && sim.passos > g.ate) b.semGiro = null;
      else if (g && !encostada) {
        const rx = b.x - g.funil.centro[0], ry = b.y - g.funil.centro[1], d = Math.hypot(rx, ry) || 1;
        if (d > g.funil.raio) b.semGiro = null;
        else {
          const tx = -ry / d, ty = rx / d, v = velocidadeEm(b.corpo, leitura), vt = (v.x * tx + v.y * ty) * FUNIL_3D.pinoTiraGiro;
          b.corpo.setLinvel({ x: v.x - vt * tx, y: v.y - vt * ty }, true);
          if (g.pino) g.pino = null;   // (saiu do pino: outra batida no mesmo pino conta de novo)
        }
      }
    }
    if (sim.funis.length && !b.voo) {
      let entrou = false;
      for (const f of sim.funis) {
        const rx = b.x - f.centro[0], ry = b.y - f.centro[1];
        if (rx * rx + ry * ry >= f.buraco * f.buraco) continue;
        // a boca: um ponto sorteado (semente + bolinha + passo, nunca
        // Math.random) na largura dela, para não saírem uma em cima da outra
        const sorte = sorteador(((sim.semente || 1) ^ Math.imul(b.id + 1, 0x27d4eb2f) ^ Math.imul(sim.passos + 1, 0x165667b1)) >>> 0);
        // (boca retangular, 01/12: numa faixa no meio do retângulo, espalhadas
        // pela largura dele; a boca é o centro do retângulo)
        const largura = f.bocaLargura ? f.bocaLargura / 2 - RAIO - 2 : f.largura / 2 - RAIO - 14;
        const lado = (sorte() * 2 - 1) * largura, frente = f.bocaFundo ? (sorte() * 2 - 1) * FUNIL_3D.faixaDaSaida : sorte() * 30;
        const para = [f.boca[0] + f.dir[0] * frente - f.dir[1] * lado, f.boca[1] + f.dir[1] * frente + f.dir[0] * lado];
        const D = Math.hypot(para[0] - b.x, para[1] - b.y), passos = Math.max(1, Math.round(D / FUNIL_3D.velocidadeNoCano / PASSO));
        b.corpo.setLinvel({ x: m(para[0] - b.x) / (passos * PASSO), y: m(para[1] - b.y) / (passos * PASSO) }, true);
        b.corpo.setLinearDamping(0);
        b.colisor.setCollisionGroups(0);
        b.tubo = { inicio: sim.passos, fim: sim.passos + passos, de: [b.x, b.y], para, funil: f };
        entrou = true;
        break;
      }
      if (entrou) continue;
    }
    // CANHÃO: voando, não cai nem bate em nada; no fim do voo, pousa
    if (b.voo) {
      if (b.voo.livre) {
        // CHOQUE NO AR: caindo solta na direção do choque, até o chão
        const L = b.voo.livre;
        L.antes = L.h; L.h += L.vz; L.vz -= L.g;
        if (L.h > 0) continue;
        // pousou: em cima de uma parede ou num vão fechado = cai
        if (SALTO_DA_PAREDE.conferirPouso && lugarDePouso(sim, b.x, b.y) === "ruim") {
          const vq = velocidadeEm(b.corpo, leitura);
          sim.quedas.push({ id: b.id, x: b.x, y: b.y, ax: b.ax, ay: b.ay, vx: vq.x * ESCALA, vy: vq.y * ESCALA, passo: sim.passos });
          b.caiu = true;
          tirar(sim, b, false);
          continue;
        }
      } else if (sim.passos < b.voo.fim) continue;
      b.colisor.setCollisionGroups(sim.grupoNormal); b.barreira = -1;
      b.corpo.setLinearDamping(a.atrito);
      // (26/12: o PULO DA PAREDE usa a velocidade de antes do passo; quem pousa de um
      // Portal ou Canhão ainda tinha a de ANTES do voo e podia pular a parede "do nada")
      if (b.voo.portal || b.voo.canhao) { const vp = velocidadeEm(b.corpo, leitura); b.vx0 = vp.x; b.vy0 = vp.y; }
      b.voo = null;
    } else {
      // PORTAL (02/12): cruzou o portão azul andando para dentro dele (no chão:
      // aqui ela não está voando) = aparece no rosa e cai dele (ver atravessarPortal)
      if (pista.portais && pista.portais.length) {
        const a = portalDaBolinha(sim, b, pista, leitura);
        if (a) { atravessarPortal(sim, b, a, pista.saidasDePortal[a.saida], velocidadeEm(b.corpo, leitura)); continue; }
      }
      for (const c of sim.canhoesPerto(b.x, b.y)) {
        if (sim.blocosCaidos && sim.blocosCaidos.has(c.bloco)) continue;   // (QUEDA DE BLOCOS; pista.canhoes é da pista: não marcar nele)
        if (cruzou(b.ax, b.ay, b.x, b.y, c.gatilho) === null) continue;
        const v0 = velocidadeEm(b.corpo, leitura);
        if (v0.x * c.dir[0] + v0.y * c.dir[1] <= 0) continue;  // (só quem sai pela boca)
        // MIRA NUMA ÁREA (28/11): o ponto do pouso é sorteado dentro de
        // c.area (ver canhao() em tartaruga.js) com a semente, o número da
        // bolinha e o passo — nada de Math.random: igual em todas as páginas.
        // A velocidade continua a do canhão; só a direção e o tempo de voo mudam
        let dx = c.dir[0], dy = c.dir[1], passosNoAr = Math.round(c.duracao / PASSO);
        if (c.area) {
          const sorte = sorteador(((sim.semente || 1) ^ Math.imul(b.id + 1, 0x9e3779b1) ^ Math.imul(sim.passos + 1, 0x85ebca6b)) >>> 0);
          const frente = c.area.perto + sorte() * (c.area.longe - c.area.perto), lado = (sorte() * 2 - 1) * c.area.lado;
          const qx = c.de[0] + c.dir[0] * frente - c.dir[1] * lado, qy = c.de[1] + c.dir[1] * frente + c.dir[0] * lado;
          const D = Math.hypot(qx - b.x, qy - b.y);
          if (D > 1) { dx = (qx - b.x) / D; dy = (qy - b.y) / D; passosNoAr = Math.max(1, Math.round(D / (c.velocidade * ESCALA) / PASSO)); }
        }
        b.corpo.setLinvel({ x: dx * c.velocidade, y: dy * c.velocidade }, true);
        b.corpo.setLinearDamping(0);
        b.colisor.setCollisionGroups(0);
        b.voo = { inicio: sim.passos, fim: sim.passos + passosNoAr, altura: c.altura, canhao: c, de: [b.x, b.y] };   // (canhao e de — onde saiu: só para o desenho; não mudam a simulação)
        break;
      }
      if (b.voo) continue;
    }
    if (sim.barreirasPerto) passarBarreiras(sim, b, leitura);
    const v = velocidadeEm(b.corpo, leitura);
    if (sim.largou && sim.bumpers.length) {
      for (const u of sim.bumpersPerto(b.x, b.y)) {
        if (u.caiu) continue;
        const dx = b.x - u.centro[0], dy = b.y - u.centro[1], lim = u.raio + RAIO + BUMPER.folga;
        if (dx * dx + dy * dy > lim * lim) continue;
        if (b.bumper === u.i && sim.passos - b.passoDoBumper < BUMPER.espera) break;
        const d = Math.hypot(dx, dy) || 1, nx = dx / d, ny = dy / d;
        // SÓ PARA O LADO (29/11, pedido do usuário depois da medição: jogando
        // para fora, quem batia de frente voltava contra a fila e o bumper
        // virava gargalo): o empurrão é de lado em relação à direção da pista
        // ali (o lado de onde bateu); para a frente ela continua com o que tinha
        // (sem voltar). Batida bem de frente: o lado sai do número da bolinha.
        const espelho = sim.reboteDoBumper === "espelho", dz = espelho ? null : direcaoNoPonto(sim, b.x, b.y);
        if (espelho) {
          // (espelha só se vinha para dentro; a velocidade fica no mínimo a força)
          const vn = Math.min(0, v.x * nx + v.y * ny), ex = v.x - 2 * vn * nx, ey = v.y - 2 * vn * ny;
          const k = Math.max(Math.hypot(ex, ey), u.forca) / (Math.hypot(ex, ey) || 1);
          const rx = Math.hypot(ex, ey) ? ex * k : nx * u.forca, ry = Math.hypot(ex, ey) ? ey * k : ny * u.forca;
          b.corpo.setLinvel({ x: rx, y: ry }, true);
        } else if (dz) {
          const fx = dz.ux, fy = dz.uy, frente = Math.max(0, v.x * fx + v.y * fy);
          let lado = nx * -fy + ny * fx;
          if (Math.abs(lado) < 0.05) lado = b.id % 2 ? 1 : -1;
          const s = lado > 0 ? 1 : -1;
          b.corpo.setLinvel({ x: fx * frente - fy * s * u.forca, y: fy * frente + fx * s * u.forca }, true);
        } else {
          const vn = v.x * nx + v.y * ny;
          b.corpo.setLinvel({ x: v.x - vn * nx + nx * u.forca, y: v.y - vn * ny + ny * u.forca }, true);
        }
        b.bumper = u.i; b.passoDoBumper = sim.passos; u.batida = sim.passos;
        break;
      }
    }
    if (sim.largou && sim.faltaApertar) {
      for (const u of sim.botoesPerto(b.x, b.y)) {
        if (u.apertado !== null || u.caiu) continue;
        const dx = b.x - u.centro[0], dy = b.y - u.centro[1], lim = u.raio + RAIO + BOTAO_TOQUE;
        if (dx * dx + dy * dy <= lim * lim) { apertarBotao(sim, u); sim.faltaApertar--; }
      }
    }
    if (sim.largou && sim.caixas.length) {
      for (const c of sim.caixasPerto(b.x, b.y)) {
        if (c.quebrou !== null || c.caiu || c.fixa) continue;   // (fixa: o quadrado do BATTLE ROYALE, não quebra)
        const dx = b.x - c.centro[0], dy = b.y - c.centro[1], co = Math.cos(c.angulo || 0), si = Math.sin(c.angulo || 0), lim = c.lado / 2 + RAIO + CAIXA.folga;
        if (Math.abs(dx * co + dy * si) < lim && Math.abs(-dx * si + dy * co) < lim) quebrarCaixa(sim, c, b);
      }
    }
    // Passou da beirada: cai (sai da corrida). A queda fica anotada para o
    // desenho (de onde caiu e com que velocidade, em px/s)
    const noPiso = sim.celulas && (celula(sim.celulas, b.x, b.y, sim) & 1);
    if (!noPiso && !emCimaDoPiso(sim, b.x, b.y)) {
      sim.quedas.push({ id: b.id, x: b.x, y: b.y, ax: b.ax, ay: b.ay, vx: v.x * ESCALA, vy: v.y * ESCALA, passo: sim.passos });
      b.caiu = true;
      tirar(sim, b, false);
      continue;
    }
    b.parada = Math.hypot(v.x, v.y) < PARADA ? b.parada + 1 : 0;
    if (SALTO_DA_PAREDE.ligado && sim.largou) talvezPularAParede(sim, b);
  }
  if (CHOQUE_NO_AR.ligado && sim.canhoes.length > 1) choquesNoAr(sim);
  if (sim.batalha && sim.largou) sim.batalha.depois();   // (arena.js: batidas, vida e alvos)
}
// O Azul que a bolinha atravessou neste passo (ou null), na ordem de pista.portais.
// (DESEMPENHO, 08/12: era um laço dentro do `passo`; por bolinha × portal,
// lá dentro, criava ~2 MB de lixo por passo numa pista com 16 portais. Numa
// função pequena o V8 otimiza a conta. Mesma ordem e mesma conta de antes.)
function portalDaBolinha(sim, b, pista, leitura) {
  // (a posição é lida UMA vez: os campos da bolinha guardam número como objeto
  // e ler de novo a cada portal também criava lixo)
  const portais = pista.portais, caidos = sim.blocosCaidos, x0 = b.ax, y0 = b.ay, x1 = b.x, y1 = b.y;
  for (let i = 0; i < portais.length; i++) {
    const a = portais[i];
    // (QUEDA DE BLOCOS: o Azul caído ou o Rosa caído — ele cai com o bloco embaixo dele — não leva mais)
    if (a.saida < 0 || (caidos && (caidos.has(a.bloco) || caidos.has(pista.saidasDePortal[a.saida].bloco)))) continue;
    // ATRÁS DO PORTÃO (03/12, pedido do usuário: "se alguma bolinha cair
    // ATRÁS do portão, faça ser teletransportada também"): quem está no
    // chão do fundo fechado (pousou ali de um pulo, canhão ou choque no
    // ar) vai também, sem precisar cruzar a linha
    const c = a.centro, d = a.dir, rx = x1 - c[0], ry = y1 - c[1], atras = rx * d[0] + ry * d[1];
    const noFundo = atras > 0 && atras <= (a.fundo || 0) + RAIO && Math.abs(-rx * d[1] + ry * d[0]) <= a.W / 2;
    if (!noFundo) {
      // (caminho do passo longe da caixa da linha = não cruzou: o cruzamento fica dentro das duas caixas)
      const L = a.linha;
      if ((x0 < x1 ? x1 : x0) < (L[0] < L[2] ? L[0] : L[2]) || (x0 < x1 ? x0 : x1) > (L[0] < L[2] ? L[2] : L[0]) ||
          (y0 < y1 ? y1 : y0) < (L[1] < L[3] ? L[1] : L[3]) || (y0 < y1 ? y0 : y1) > (L[1] < L[3] ? L[3] : L[1])) continue;
      if (cruzou(x0, y0, x1, y1, L) === null) continue;
      const v0 = velocidadeEm(b.corpo, leitura);
      if (v0.x * d[0] + v0.y * d[1] <= 0) continue;
    }
    return a;
  }
  return null;
}
// PORTAL (02/12, pedido do usuário): a bolinha sai do ROSA com a velocidade
// que tinha (girada da direção do azul para a do rosa) vezes s.velocidade e
// do MESMO LADO (a esquerda do azul vira a esquerda do rosa), logo à frente
// do portão, e CAI dele: voo solto de s.altura px (como depois de um choque no
// ar), sem bater em nada até o chão; pousou numa parede ou fora da pista = cai.
function atravessarPortal(sim, b, a, s, v) {
  const giro = Math.atan2(s.dir[1], s.dir[0]) - Math.atan2(a.dir[1], a.dir[0]), c = Math.cos(giro), si = Math.sin(giro), k = s.velocidade;
  const lado = (b.x - a.centro[0]) * -a.dir[1] + (b.y - a.centro[1]) * a.dir[0];
  const l = Math.max(-1, Math.min(1, lado / Math.max(1, a.W / 2))) * Math.max(0, s.W / 2 - RAIO - 2), frente = s.tunel + RAIO;
  const x = s.centro[0] + s.dir[0] * frente - s.dir[1] * l, y = s.centro[1] + s.dir[1] * frente + s.dir[0] * l;
  b.corpo.setTranslation({ x: m(x), y: m(y) }, true);
  b.corpo.setLinvel({ x: (v.x * c - v.y * si) * k, y: (v.x * si + v.y * c) * k }, true);
  b.corpo.setLinearDamping(0);
  b.colisor.setCollisionGroups(0);
  b.x = x; b.y = y; b.ax = x; b.ay = y;
  // (o Rosa é um CÍRCULO no ar — 02/12: a bolinha sai do MEIO dele, a altura + meia
  // largura; a queda leva mais passos quanto mais alto, como uma queda de verdade)
  const H = s.altura + s.W / 2, D = Math.max(1, Math.round(s.quedaPassos * Math.sqrt(H / s.altura)));
  b.voo = { inicio: sim.passos, fim: sim.passos + D, altura: H, canhao: null, de: [x, y], portal: s, azul: a,
            livre: { h: H, antes: H, vz: 0, g: (2 * H) / (D * D), desde: sim.passos, f0: 1 } };
  if (sim.anotarPortais) (sim.portadas || (sim.portadas = [])).push(b.id, sim.passos, a.bloco);   // (só nos testes: quem passou, quando e por qual Azul)
}
// ---------- PÁS RÁPIDAS DA ROLETA (01/12, visto pelo usuário em câmera lenta) ----------
// Tambor grande + pás rápidas: a ponta da pá anda mais que uma bolinha por
// passo (670 / 370°/s ≈ 64 px por passo; bolinha 21, pá 12) e o Rapier não vê
// o choque — o corpo cinemático "pula" a bolinha e as pás passavam por dentro
// delas. Aqui, DEPOIS do passo, toda bolinha que a pá varreu (estava na frente
// dela antes e ficou atrás depois) vai para logo à frente da pá, na mesma
// distância do centro, e ganha pelo menos a velocidade da pá ali (para o lado
// do giro; a velocidade para fora/para dentro fica a dela). Só onde a pá anda
// mais que `fracao` do raio da bolinha por passo: as roletas devagar continuam
// EXATAMENTE como antes (o Rapier dá conta). Só depende da pista e do passo.
export const PAS_RAPIDAS = { ligado: true, fracao: 0.5 };
// DESEMPENHO (03/12): a posição de cada bolinha é pedida ao Rapier UMA vez
// por passo (`sim.posicoes`, em px — o mesmo número que o translation() dá) e
// vale para todas as roletas e para o laço depois do passo; quem é empurrada
// por uma pá fica com a posição nova arredondada como o Rapier guarda (f32).
// Antes: cada roleta pedia as 1.000 de novo (~1,5 ms/passo numa pista com
// várias roletas). Resultado IDÊNTICO (assinatura conferida).
function varrerPasRapidas(sim, leitura) {
  let pos = null;
  for (const r of sim.rotores) {
    if (r.caiu) continue;
    const giro = r.angulo - r.anterior, D = Math.abs(giro);
    if (!D) continue;
    const dMin = Math.max(r.cubo, (RAIO * PAS_RAPIDAS.fracao) / D), dMax = r.braco + RAIO;
    if (dMin >= dMax) continue;
    const s = giro > 0 ? 1 : -1, [cx, cy] = r.centro, entre = (Math.PI * 2) / r.pas, w = Math.abs(r.omega);
    if (!pos) pos = posicoesDoPasso(sim, leitura);
    const bs = sim.bolinhas;
    for (let n = 0; n < bs.length; n++) {
      const b = bs[n];
      if (!b.viva || b.voo || b.tubo || !b.corpo) continue;
      const px = pos[2 * n], py = pos[2 * n + 1], dx = px * ESCALA - cx, dy = py * ESCALA - cy;
      if (Math.abs(dx) > dMax || Math.abs(dy) > dMax) continue;
      const dist = Math.hypot(dx, dy);
      if (dist < dMin || dist > dMax) continue;
      const folga = (RAIO + r.espessura / 2) / dist, alfa = Math.atan2(dy, dx);
      // quanto a bolinha está À FRENTE da pá de trás dela, no sentido do giro (0..entre)
      const rel = (((s * (alfa - r.angulo)) % entre) + entre) % entre;
      const atras = rel - entre;   // (o mesmo, medido da pá da frente: negativo = atrás dela)
      let desloca;
      if (rel < folga) desloca = folga - rel;                          // dentro da face da pá
      else if (atras > -(D + folga)) desloca = folga - atras;           // a pá passou por cima dela
      else continue;
      const a2 = alfa + s * desloca, ca = Math.cos(a2), sa = Math.sin(a2), nx = m(cx + ca * dist), ny = m(cy + sa * dist);
      b.corpo.setTranslation({ x: nx, y: ny }, true);
      pos[2 * n] = Math.fround(nx); pos[2 * n + 1] = Math.fround(ny);
      const v = velocidadeEm(b.corpo, leitura), tx = -sa * s, ty = ca * s;
      const radial = v.x * ca + v.y * sa, lado = Math.max(v.x * tx + v.y * ty, m(w * dist));
      b.corpo.setLinvel({ x: ca * radial + tx * lado, y: sa * radial + ty * lado }, true);
    }
  }
}
// as posições (em metros, como o Rapier dá) de todas as bolinhas vivas no chão, uma vez por passo
function posicoesDoPasso(sim, leitura) {
  const bs = sim.bolinhas;
  if (!sim.posicoes || sim.posicoes.length !== 2 * bs.length) sim.posicoes = new Float64Array(2 * bs.length);
  const pos = sim.posicoes;
  for (let n = 0; n < bs.length; n++) {
    const b = bs[n];
    if (!b.viva || b.voo || b.tubo || !b.corpo) continue;
    const p = posicaoEm(b.corpo, leitura); pos[2 * n] = p.x; pos[2 * n + 1] = p.y;
  }
  sim.posicoesDoPasso = sim.passos;
  return pos;
}
// ---------- PULO DA PAREDE (30/11, ideia e números do usuário) ----------
// Batida MUITO forte e bem de frente numa parede com rampa: a bolinha pode
// passar POR CIMA da parede (um pulinho, sem bater em nada) e, do outro lado,
// cair da pista — ou, se houver chão ali (outra pista), continuar nele.
// Medida (ver STATUS.md): a velocidade de frente contra a parede no passo em
// que a bolinha ENCOSTA nela (a do passo anterior, antes do choque).
// `limite` m/s (`limiteDaRoleta` nas paredes da roleta, onde as pás jogam a
// bolinha reta e forte o tempo todo), `angulo` = o mínimo entre a direção
// dela e a parede (90° = de frente; raspando não pula) e `chance` (sorteada
// com a semente: todas as páginas iguais). Pedra e ilha (do outro lado é o
// chão do mesmo bloco) não contam. Medido com 1.000: fora da roleta, ~1–3%
// das bolinhas caem por corrida. ligado = false desliga (a corrida volta a
// ser exatamente a de antes). conferirPouso = true: só pula se for cair fora
// do chão ou num trecho livre (sem isso, pode entalar em cima/dentro de uma
// parede ou no miolo fino da Divisão/Junção — o usuário achou ENGRAÇADO e
// quis assim, 30/11: a corrida acaba mesmo assim, ver corrida.js
// PARADAS_PARA_A_PAREDE, e a parede da morte as pega).
// 01/12, pedidos do usuário: limite 8 → 10 m/s e roleta 18 → 22 m/s; depois, com o chão
// mais lento (2,5), limite 6,5 (os pulos continuam parecidos) e roleta 18 ("que caia um
// pouco pela roleta": ~4% numa roleta padrão com 1.000)
// alcance: até quantos px além da linha da parede o pulo vai (01/12, pedido do
// usuário: era ~26); primeiro: de onde começa a procurar chão; chancePousar:
// achou a pista do lado no caminho = chance de pousar nela (senão cai no vão;
// 01/12: 1 = sempre pousa, pedido do usuário)
// 02/12, pedido do usuário ("só cair das paredes se a pessoa que fizer a pista
// QUISER": velocidade de BUMPER forte; "menos que isso ser extremamente raro",
// e mesmo acima continua 50%): limite 6,5 → 12 m/s e roleta 18 → 20 m/s; entre
// `minimoRaro` e o limite (paredes comuns, não a roleta) a chance é `chanceRara`
// 03/12, pedido do usuário ("mais difícil cair na roleta: aumente um pouco a
// velocidade para cair da parede"; depois "Deixa 23 m/s"): roleta 20 → 23 m/s. Medido (1.000, medir_pulo; com 22):
// pulos da roleta Grande Prêmio 15 → 2, Maratona 227 → 90 (24 daria 1 e 45)
export const SALTO_DA_PAREDE = { ligado: true, limite: 12, limiteDaRoleta: 23, angulo: 65, chance: 0.5, minimoRaro: 6.5, chanceRara: 0.001, encosta: 2, conferirPouso: false, alcance: 70, primeiro: 24, chancePousar: 1 };
// ---------- CHOQUE NO AR (30/11, pedido do usuário) ----------
// Bolinhas de CANHÕES DIFERENTES que se encontram no ar (perto no chão e na
// mesma altura) batem como bolas de verdade (massas iguais, `quique`) e seguem
// caindo na direção do choque até o chão: com chão embaixo (qualquer pista),
// continuam; sem chão, caem. As do mesmo canhão não batem entre si (seria
// mudar as pistas de 1 canhão). Medido: ~0,04 ms por passo com 2 canhões.
export const CHOQUE_NO_AR = { ligado: true, quique: 0.6 };
// O tiro sai da altura da boca do canhão (px; o desenho usa a mesma)
export const ELEVACAO_DO_CANHAO = 25;
// A altura de quem está no ar (px acima do chão), para o desenho e o choque.
// arco = só a parte do arco (o desenho cresce a bolinha com ela); f = quanto
// do voo já foi (0 a 1; no voo solto depois do choque, sobe até 1 em ~20 passos)
export function alturaNoAr(sim, b, fracao = 0) {
  const v = b.voo;
  if (!v) return { h: 0, arco: 0, f: 1 };
  if (v.livre) {
    const L = v.livre, h = Math.max(0, L.antes + (L.h - L.antes) * fracao);
    return { h, arco: h, f: Math.min(1, L.f0 + (1 - L.f0) * (sim.passos + fracao - L.desde) / 20) };
  }
  const f = Math.max(0, Math.min(1, (sim.passos + fracao - v.inicio) / Math.max(1, v.fim - v.inicio)));
  const arco = v.altura * 4 * f * (1 - f);
  return { h: arco + (v.canhao ? ELEVACAO_DO_CANHAO * (1 - f) : 0), arco, f };
}
// O PULINHO de quem bateu forte e a parede segurou (só desenho, px acima do chão)
export const DURACAO_DO_QUIQUE = 20;   // passos
export function alturaDoQuique(sim, b, fracao = 0) {
  const q = b.quique;
  if (!q) return 0;
  const t = (sim.passos + fracao - q.passo) / DURACAO_DO_QUIQUE;
  if (t >= 1) { b.quique = null; return 0; }
  return t <= 0 ? 0 : q.altura * 4 * t * (1 - t);
}
// A parede com rampa que a bolinha está encostando (do lado dela), ou null
function paredeEncostada(sim, x, y) {
  const lista = sim.gradeDasParedes.get(Math.floor(x / CELULA_DAS_PAREDES) * 65536 + Math.floor(y / CELULA_DAS_PAREDES));
  if (!lista) return null;
  const P = sim.pontasDasParedes, L = sim.ladoDasParedes, limite = CONTATO + SALTO_DA_PAREDE.encosta;
  let melhor = -1, md = Infinity, nx = 0, ny = 0, cx = 0, cy = 0;
  for (let q = 0; q < lista.length; q++) {
    const w = lista[q], i = w * 4, ax = P[i], ay = P[i + 1], bx = P[i + 2], by = P[i + 3];
    if (x < (ax < bx ? ax : bx) - limite || x > (ax > bx ? ax : bx) + limite || y < (ay < by ? ay : by) - limite || y > (ay > by ? ay : by) + limite) continue;
    const lado = L[w];
    if (lado === 2) continue;
    const dx = bx - ax, dy = by - ay, n = dx * dx + dy * dy || 1;
    if (lado !== 0 && (dx * (y - ay) - dy * (x - ax)) * lado <= 0) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / n));
    const rx = x - ax - t * dx, ry = y - ay - t * dy, d = Math.hypot(rx, ry);
    if (d > limite || d < 1e-6 || d >= md) continue;
    melhor = w; md = d; nx = rx / d; ny = ry / d; cx = ax + t * dx; cy = ay + t * dy;
  }
  return melhor < 0 ? null : { w: melhor, nx, ny, cx, cy };
}
// O lugar de POUSO (do pulo da parede e do choque no ar): "fora" (sem chão:
// cai), "bom" (um trecho da pista, longe de toda parede) ou "ruim" (em cima
// ou dentro de uma parede, num vão fechado, na beirada sem trecho). Achado na
// medição de 30/11: sem isso, quem pulava podia entalar dentro do miolo fino
// do nariz da Divisão ou em cima de paredes (65 paradas na Maratona)
function lugarDePouso(sim, x, y) {
  if (!emCimaDoPiso(sim, x, y)) return "fora";
  const zonas = sim.grade.get(Math.floor(x / CELULA) * 65536 + Math.floor(y / CELULA));
  if (!zonas || !zonas.some((i) => dentroDoPoligono(x, y, sim.pista.zonas[i].poligono))) return "ruim";
  const lista = sim.gradeDasParedes.get(Math.floor(x / CELULA_DAS_PAREDES) * 65536 + Math.floor(y / CELULA_DAS_PAREDES));
  if (lista) {
    const P = sim.pontasDasParedes;
    for (const w of lista) {
      const i = w * 4, ax = P[i], ay = P[i + 1], dx = P[i + 2] - ax, dy = P[i + 3] - ay, n = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / n));
      if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < CONTATO + 1) return "ruim";
    }
  }
  return "bom";
}
// Quem está perto da boca de um Funil (fora do cano) neste passo: a lista é
// feita UMA vez por passo e por Funil (quem espera vaga no cano só confere ela)
function bolinhasPertoDaBoca(sim, f) {
  const guardado = sim.pertoDaBoca || (sim.pertoDaBoca = new Map()), g = guardado.get(f);
  if (g && g.passo === sim.passos) return g.lista;
  const R2 = (Math.max(f.bocaFundo, f.bocaLargura) / 2 + 3 * RAIO) ** 2, lista = [];
  for (const o of sim.bolinhas) if (o.viva && !o.tubo && !o.voo && (o.x - f.boca[0]) ** 2 + (o.y - f.boca[1]) ** 2 < R2) lista.push(o);
  guardado.set(f, { passo: sim.passos, lista });
  return lista;
}
// Pula a parede? (chamado depois do passo, com a bolinha no chão)
function talvezPularAParede(sim, b) {
  const S = SALTO_DA_PAREDE, vx = b.vx0, vy = b.vy0;
  if (vx === undefined || vx * vx + vy * vy < S.minimoRaro * S.minimoRaro) return false;   // (devagar: nem procura a parede)
  const p = paredeEncostada(sim, b.x, b.y);
  if (!p) return false;
  const vn = -(vx * p.nx + vy * p.ny);   // (m/s, de frente contra a parede)
  // NA PONTA DO NARIZ DA DIVISÃO não pula (03/12, pedido do usuário: a bolinha
  // "chegar com tudo e subir no meio da divisão" — medido: batia de frente na
  // ponta a ~17 m/s, pulava para a frente e ficava presa em cima das duas
  // paredes do meio). Ali ela escorrega para um dos lados (NARIZ_DA_DIVISAO).
  if (sim.narizes) for (const q of sim.narizes) if (Math.hypot(p.cx - q[0], p.cy - q[1]) < NARIZ_SEM_PULO) return false;
  const roleta = sim.paredeDaRoleta && sim.paredeDaRoleta[p.w];
  if (vn < (roleta ? S.limiteDaRoleta : S.minimoRaro)) return false;
  if (vn < Math.hypot(vx, vy) * Math.sin((S.angulo * Math.PI) / 180)) return false;
  if (sim.batidas) sim.batidas.push(vn, roleta ? 1 : 0);   // (só nas medições: testes/medir_pulo.mjs)
  const chance = roleta || vn >= S.limite ? S.chance : S.chanceRara;   // (abaixo do limite: muito raro)
  if (chance <= 0) return false;
  // do outro lado: chão do MESMO bloco = pedra/ilha (não conta)
  const pista = sim.pista, alem = ESPESSURA / 2 + RAIO * 2 + 8, qx = p.cx - p.nx * alem, qy = p.cy - p.ny * alem;
  if (pista.blocoDaParede && pista.blocoDoPiso && sim.gradeDosPisos) {
    const lista = sim.gradeDosPisos.get(Math.floor(qx / CELULA) * 65536 + Math.floor(qy / CELULA));
    if (lista) for (const i of lista) if (pista.blocoDoPiso[i] === pista.blocoDaParede[p.w] && dentroDoPoligono(qx, qy, pista.pisos[i])) return false;
  }
  const sorte = sorteador(((sim.semente || 1) ^ Math.imul(b.id + 1, 0x2c1b3c6d) ^ Math.imul(sim.passos + 1, 0x297a2d39)) >>> 0);
  if (sorte() >= chance) {
    // (subiu a rampa e voltou: a parede segura, como sempre; o desenho faz um
    // pulinho no lugar — pedido do usuário, 30/11; b.quique é só para o desenho)
    b.quique = { passo: sim.passos, altura: Math.min(24, 6 + vn * 1.2) };
    return false;
  }
  // o pulo: segue na velocidade de antes da batida, por cima da parede.
  // PULO MAIS LONGO + PISTA DO LADO (01/12, pedido do usuário): vai até
  // S.alcance px depois da linha da parede (era ~26) e, nesse caminho, procura
  // um chão bom (lugarDePouso) — a pista do lado. Achou: chancePousar de pousar
  // nele (pousa logo depois de entrar no chão); senão cai no vão antes dele.
  // Sem chão no caminho: vai até o alcance (e cai, se ali não tiver chão).
  const rapida = Math.hypot(vx, vy), ux = vx / rapida, uy = vy / rapida, cos = vn / rapida;
  const d = Math.hypot(b.x - p.cx, b.y - p.cy);   // (o centro da bolinha até a linha da parede)
  const ate = (n) => (d + n) / cos;               // (px andados até ficar n px além da linha da parede)
  const ondeFica = (n) => lugarDePouso(sim, b.x + ux * ate(n), b.y + uy * ate(n));
  let pouso = S.alcance, vao = null, chao = null;
  for (let n = S.primeiro; n <= S.alcance; n += 4) {
    const onde = ondeFica(n);
    if (onde === "bom") { chao = n; break; }
    if (onde === "fora") vao = n;
  }
  if (chao !== null) {
    // (pista encostada, sem vão no meio: não tem onde cair, pousa)
    if (vao === null || sorte() < S.chancePousar) pouso = ondeFica(chao + 8) === "bom" ? chao + 8 : chao;   // (um pouco para dentro)
    else pouso = vao;   // (errou: cai no vão antes da pista do lado)
  }
  const passos = Math.max(2, Math.ceil(ate(pouso) / (rapida * ESCALA * PASSO)));
  // (pousaria em cima/dentro de uma parede ou num vão fechado: a parede segura)
  if (S.conferirPouso && lugarDePouso(sim, b.x + vx * ESCALA * PASSO * passos, b.y + vy * ESCALA * PASSO * passos) === "ruim") return false;
  b.corpo.setLinvel({ x: vx, y: vy }, true);
  b.corpo.setLinearDamping(0);
  b.colisor.setCollisionGroups(0);
  b.voo = { inicio: sim.passos, fim: sim.passos + passos, altura: Math.min(48, (12 + vn * 1.2) * Math.sqrt(Math.max(1, pouso / 26))), canhao: null, de: [b.x, b.y], salto: true };
  (sim.saltos || (sim.saltos = [])).push({ id: b.id, x: p.cx, y: p.cy, vn, passo: sim.passos, roleta: !!roleta, ladoAchado: chao !== null, pouso });
  return true;
}
// Choque no ar entre bolinhas de canhões diferentes (depois do passo)
const CHOQUE_GRADE = new Map();
function choquesNoAr(sim) {
  const Q = CHOQUE_NO_AR, C = RAIO * 2;
  CHOQUE_GRADE.clear();
  const ar = [];
  for (const b of sim.bolinhas) {
    if (!b.viva || !b.voo || !b.voo.canhao || b.voo.livre) continue;
    const { h } = alturaNoAr(sim, b);
    const k = Math.floor(b.x / C) * 65536 + Math.floor(b.y / C);
    const item = { b, h };
    ar.push(item);
    const l = CHOQUE_GRADE.get(k);
    if (l) l.push(item); else CHOQUE_GRADE.set(k, [item]);
  }
  if (ar.length < 2) return;
  const porPasso = ESCALA * PASSO;   // (m/s → px por passo)
  for (const a of ar) {
    if (a.b.voo.livre) continue;
    const cx = Math.floor(a.b.x / C), cy = Math.floor(a.b.y / C);
    for (let i = -1; i <= 1 && !a.b.voo.livre; i++) for (let j = -1; j <= 1 && !a.b.voo.livre; j++) {
      const l = CHOQUE_GRADE.get((cx + i) * 65536 + cy + j);
      if (!l) continue;
      for (const o of l) {
        if (o === a || o.b.voo.livre || o.b.voo.canhao === a.b.voo.canhao) continue;
        const dx = a.b.x - o.b.x, dy = a.b.y - o.b.y, dh = a.h - o.h, d = Math.hypot(dx, dy, dh);
        if (d >= C || d < 1e-6) continue;
        // velocidades em px por passo (a de subir/descer vem do arco)
        const sobe = (v) => { const D = Math.max(1, v.fim - v.inicio), f = (sim.passos - v.inicio) / D; return (v.altura * 4 * (1 - 2 * f) - ELEVACAO_DO_CANHAO) / D; };
        const la = a.b.corpo.linvel(), lo = o.b.corpo.linvel();
        const va = [la.x * porPasso, la.y * porPasso, sobe(a.b.voo)], vb = [lo.x * porPasso, lo.y * porPasso, sobe(o.b.voo)];
        const n = [dx / d, dy / d, dh / d], u = (va[0] - vb[0]) * n[0] + (va[1] - vb[1]) * n[1] + (va[2] - vb[2]) * n[2];
        if (u >= 0) continue;   // (já se afastando)
        const k = ((1 + Q.quique) / 2) * u;
        for (const [it, v, s] of [[a, va, -1], [o, vb, 1]]) {
          const nv = [v[0] + s * k * n[0], v[1] + s * k * n[1], v[2] + s * k * n[2]], voo = it.b.voo, D = Math.max(1, voo.fim - voo.inicio);
          it.b.corpo.setLinvel({ x: nv[0] / porPasso, y: nv[1] / porPasso }, true);
          voo.livre = { h: it.h, antes: it.h, vz: nv[2], g: (8 * voo.altura) / (D * D), desde: sim.passos, f0: alturaNoAr(sim, it.b).f };
        }
        (sim.choques || (sim.choques = [])).push({ x: (a.b.x + o.b.x) / 2, y: (a.b.y + o.b.y) / 2, h: (a.h + o.h) / 2, passo: sim.passos, ids: [a.b.id, o.b.id] });
        break;
      }
    }
  }
}
// ---------- QUEDA DE BLOCOS (02/12, pedido do usuário: no lugar da parede da morte) ----------
// Os blocos da pista somem um a um, do Começo ao Final (a ordem e a hora vêm de
// corrida.js; o Final nunca cai). Um bloco que cai sai das GRADES que a física
// já consulta (piso, zonas de força, turbos, paredes) e as peças dele
// (paredes, pinos, bumper, caixa, roleta, canhão) saem do mundo. Quem estava em
// cima fica sem chão e cai pela regra de sempre: nada novo a cada passo, o
// custo é só no momento da queda. Só depende do passo: igual em todas as páginas.
// (as listas da grade são compartilhadas entre corridas da mesma pista: troque a
// lista inteira, nunca altere uma por dentro com push/splice)
function tirarDaGrade(grade, forma, indices, folga, C) {
  for (const n of indices) {
    let a1 = Infinity, a2 = -Infinity, b1 = Infinity, b2 = -Infinity;
    for (const [x, y] of forma(n)) { if (x < a1) a1 = x; if (x > a2) a2 = x; if (y < b1) b1 = y; if (y > b2) b2 = y; }
    for (let i = Math.floor((a1 - folga) / C); i <= Math.floor((a2 + folga) / C); i++) for (let j = Math.floor((b1 - folga) / C); j <= Math.floor((b2 + folga) / C); j++) {
      const k = i * 65536 + j, l = grade.get(k);
      if (!l) continue;
      const fica = l.filter((x) => x !== n);
      if (fica.length) grade.set(k, fica); else grade.delete(k);
    }
  }
}
export function derrubarBlocos(sim, ids) {
  sim.completarCelulas?.();   // (a queda copia a grade: a cópia não seria mais preenchida)
  const P = sim.pista, cai = (id) => ids.has(id);
  if (!sim.blocosCaidos) {
    // A preparação serve a várias corridas. Só esta simulação perde os blocos.
    sim.grade = new Map(sim.grade);
    if (sim.gradeDosPisos) sim.gradeDosPisos = new Map(sim.gradeDosPisos);
    if (sim.gradeDosTurbos) sim.gradeDosTurbos = new Map(sim.gradeDosTurbos);
    if (sim.gradeDosFreios) sim.gradeDosFreios = new Map(sim.gradeDosFreios);
    sim.gradeDasParedes = new Map(sim.gradeDasParedes);
    if (sim.celulas) {
      // As coordenadas e os índices são só de leitura. A queda escreve nos vetores.
      const celulas = { ...sim.celulas };
      for (const campo of Object.keys(celulas)) {
        if (ArrayBuffer.isView(celulas[campo])) celulas[campo] = celulas[campo].slice();
      }
      sim.celulas = celulas;
    }
    sim.blocosCaidos = new Set();   // (por último: se uma cópia falhar, a próxima queda copia de novo)
  }
  for (const id of ids) sim.blocosCaidos.add(id);
  const indices = (lista, de) => { const r = []; lista.forEach((x, i) => { if (cai(de(x, i))) r.push(i); }); return r; };
  // o chão, as zonas e os turbos
  const pisos = indices(P.pisos, (_, i) => P.blocoDoPiso[i]);
  if (sim.gradeDosPisos) tirarDaGrade(sim.gradeDosPisos, (i) => P.pisos[i], pisos, BEIRADA + 2, CELULA);
  const zonas = indices(P.zonas || [], (z) => z.bloco);
  tirarDaGrade(sim.grade, (i) => P.zonas[i].poligono, zonas, 0, CELULA);
  const turbos = indices(P.turbos || [], (t) => t.bloco);
  if (sim.gradeDosTurbos) tirarDaGrade(sim.gradeDosTurbos, (i) => P.turbos[i].poligono, turbos, 0, CELULA);
  if (sim.gradeDosFreios) tirarDaGrade(sim.gradeDosFreios, (i) => P.freios[i].poligono, indices(P.freios || [], (f) => f.bloco), 0, CELULA);
  // as paredes (a grade do empurrão e do pulo, e o colisor) e os pinos
  const paredes = indices(P.paredes, (_, i) => P.blocoDaParede[i]);
  tirarDaGrade(sim.gradeDasParedes, (i) => {
    const [x1, y1, x2, y2] = P.paredes[i];
    return [[x1, y1], [x2, y2]];
  }, paredes, CONTATO + RAMPA.faixa + 1, CELULA_DAS_PAREDES);
  const desligar = (p) => { if (p && !p.caida) { p.caida = true; for (const q of p.partes || [p]) q.colisor.setEnabled(false); } };
  for (const i of paredes) desligar(sim.pecas[i]);
  const nParedes = P.paredes.length, nPostes = (P.postes || []).length;
  (P.blocoDoPoste || []).forEach((id, j) => { if (cai(id)) desligar(sim.pecas[nParedes + j]); });
  sim.bumpers.forEach((u, k) => { if (cai(u.bloco) && !u.caiu) { u.caiu = true; desligar(sim.pecas[nParedes + nPostes + k]); } });
  for (const c of sim.caixas) if (cai(c.bloco) && !c.caiu) { c.caiu = true; if (c.quebrou === null && c.colisor) c.colisor.setEnabled(false); }
  for (const r of sim.rotores) if (cai(r.bloco) && !r.caiu) { r.caiu = true; r.corpo.setEnabled(false); }
  // (BOTÃO + PORTA: o botão caído não aperta mais; a porta caída sai do mundo)
  for (const u of sim.botoes) if (cai(u.bloco) && !u.caiu) { u.caiu = true; if (u.apertado === null && sim.faltaApertar) sim.faltaApertar--; }
  for (const q of sim.portas) if (cai(q.bloco) && !q.caiu) { q.caiu = true; q.corpo.setEnabled(false); }
  for (const q of sim.barreiras) if (cai(q.bloco) && !q.caiu) { q.caiu = true; q.colisor.setEnabled(false); }
  // PEDAÇOS DE CAIXA (26/12): os que já pousaram e ficaram sem chão caem com ele (antes
  // ficavam no ar, e trancando, até acabar o tempo deles); os que voam conferem ao pousar
  for (const p of sim.pedacos) if (p.corpo && sim.passos >= p.cai && !emCimaDoPiso(sim, p.x, p.y)) { p.caiu = sim.passos; sim.mundo.removeRigidBody(p.corpo); p.corpo = null; }
  // as células rápidas em volta do que saiu: refeitas sem ele
  // (02/12, medido: um bloco grande levava ~60 ms — as caixas das zonas dele
  // se cobrem e cada célula era refeita até ~19 vezes. Agora cada célula uma
  // vez só, e só as que diziam "piso" ou "zona dele": as "lentas" (valor 0) já
  // perguntam às grades, que não têm mais o bloco. Sem mudar o resultado.)
  // (03/12, medido: o Começo de uma pista da comunidade ainda tinha ~7.000
  // células = 36 ms num passo só. Agora elas viram "lentas" NA HORA — a conta
  // exata de sempre, mesma resposta — e são refeitas aos poucos, até
  // CELULAS_POR_PASSO por passo (refazerCelulas, no começo do passo). Refazer
  // antes ou depois não muda nada: a célula só guarda o que a conta exata daria.)
  if (sim.celulas) {
    const c = sim.celulas, formas = [...pisos.map((i) => P.pisos[i]), ...zonas.map((i) => P.zonas[i].poligono)], M = BEIRADA + LADO;
    const dele = new Set(zonas), vista = new Set();
    for (const f of formas) {
      let a1 = Infinity, a2 = -Infinity, b1 = Infinity, b2 = -Infinity;
      for (const [x, y] of f) { if (x < a1) a1 = x; if (x > a2) a2 = x; if (y < b1) b1 = y; if (y > b2) b2 = y; }
      const i1 = Math.max(0, Math.floor((a1 - M - c.x1) / LADO)), i2 = Math.min(c.nx - 1, Math.floor((a2 + M - c.x1) / LADO));
      const j1 = Math.max(0, Math.floor((b1 - M - c.y1) / LADO)), j2 = Math.min(c.ny - 1, Math.floor((b2 + M - c.y1) / LADO));
      for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) {
        const k = indiceDaCelula(c, i, j);
        if (k < 0 || vista.has(k)) continue;
        vista.add(k);
        const valor = c.valores[k];
        if (!(valor & 1) && !dele.has((valor >>> 1) - 1)) continue;
        c.valores[k] = 0;
        (sim.celulasPorRefazer || (sim.celulasPorRefazer = [])).push(j * c.nx + i);
      }
    }
  }
}

// NINGUÉM SAI DO LUGAR (26/12): todas as vivas há PRESAS.passos sem se afastar
// PRESAS.raio px de onde estavam? Chamar a cada PRESAS.cada passos. A regra antiga
// (todas com b.parada) falhava com UMA se mexendo: o anti-travamento faz quem tem espaço
// ir e voltar ~110 px para sempre, e a corrida só acabava no "Forçar fim". Vale para
// quem espera no cano do Funil também. Só lê a física: igual em todas as páginas.
export const PRESAS = { passos: 1200, raio: 150, cada: 60 };
export function ninguemSaiDoLugar(sim) {
  let alguma = false, todas = true;
  for (const b of sim.bolinhas) {
    if (!b.viva) continue;
    alguma = true;
    if (b.presaDesde === undefined || Math.hypot(b.x - b.presaX, b.y - b.presaY) > PRESAS.raio) { b.presaX = b.x; b.presaY = b.y; b.presaDesde = sim.passos; }
    if (sim.passos - b.presaDesde < PRESAS.passos) todas = false;
  }
  return alguma && todas;
}

// A corrida tira uma bolinha por uma regra dela (ex.: a parede da morte)
// (28/11, pedido do usuário: quem a parede da morte pega fica vermelho-escuro
// e some num fade — sim.mortes guarda onde e quando, só para o desenho)
export function eliminar(sim, b) {
  if (!b.viva) return;
  (sim.mortes || (sim.mortes = [])).push({ id: b.id, x: b.x, y: b.y, g: b.g, passo: sim.passos });
  tirar(sim, b, false);
}
function tirar(sim, b, chegou) {
  b.viva = false;
  b.chegou = chegou;
  sim.mundo.removeRigidBody(b.corpo);
  b.corpo = null;
  (chegou ? sim.chegaram : sim.sairam).push(b);
}

// Um número que resume o estado (posições e velocidades exatas de todas as
// bolinhas vivas, quem chegou e o passo). Duas simulações iguais = mesmo número.
export function assinatura(sim) {
  const dados = new Float64Array(4), bytes = new Uint8Array(dados.buffer);
  let h = 2166136261 >>> 0;
  const misturar = () => { for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 16777619) >>> 0; } };
  for (const b of sim.bolinhas) {
    if (b.viva) {
      const v = b.corpo.linvel();
      dados[0] = b.x; dados[1] = b.y; dados[2] = v.x; dados[3] = v.y;
    } else {
      dados[0] = b.chegou ? 1 : -1; dados[1] = b.tempo ?? 0; dados[2] = b.id; dados[3] = 0;
    }
    misturar();
  }
  dados[0] = sim.passos; dados[1] = dados[2] = dados[3] = 0;
  misturar();
  return h.toString(16).padStart(8, "0");
}

export function liberar(sim) {
  if (sim.mundo) sim.mundo.free();
  sim.mundo = null;
}
