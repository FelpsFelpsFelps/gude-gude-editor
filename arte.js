// cima/arte.js — a ARTE EXTERNA da corrida (04/12, Test-Branch, pedido do
// usuário: trocar a arte do jogo pela de um artista, aos poucos — o "misto").
//
// Imagens OPCIONAIS em CORRIDA/arte/<tema>/<nome>.png (ou .webp/.jpg); a pasta
// "todos" vale para os temas que não tiverem a sua. Faltou a imagem = o desenho
// de sempre (feito por código). O programa olha a pasta a cada 2 s e manda a
// lista em /corrida/estado ("arte"), como as skins: trocou o arquivo, as
// páginas carregam o novo sozinhas.
//
// ARTE: o nome do arquivo → o que ele troca (manter igual a NOMES_DA_ARTE de
// corrida.py e a NOME_DE_ARTE de tela/servidor.py). "escala": quantos px da
// pista cada px da imagem ocupa (0,5 = a imagem fica nítida com o zoom perto).
// A bolinha tem raio 10,5 px da pista; a parede, 10 de espessura.
export const ARTE = {
  // A ESTRUTURA DE TODAS AS PISTAS (texturas que se repetem)
  chao:           { escala: 0.5, oque: "o chão lá embaixo, em volta da pista" },
  piso:           { escala: 0.5, oque: "o piso da pista, onde as bolinhas correm (também a bacia do funil)" },
  parede:         { escala: 0.5, oque: "o topo das paredes e das pedras" },
  parede_lado:    { escala: 0.5, oque: "a lateral das paredes e das pedras (o jogo escurece um pouco)" },
  lateral:        { escala: 0.5, oque: "a espessura da plataforma (o jogo escurece um pouco)" },
  // PEÇAS (imagens vistas de cima, esticadas no tamanho da peça)
  pino:           { oque: "o topo dos pinos (quadrada, recortada num círculo)" },
  pino_lado:      { escala: 0.5, oque: "a lateral dos pinos (textura)" },
  caixa:          { oque: "o topo da caixa que quebra (quadrada; os pedaços usam a mesma)" },
  caixa_lado:     { escala: 0.5, oque: "a lateral da caixa e dos pedaços (textura)" },
  bumper:         { oque: "o topo do bumper (quadrada, recortada num círculo; o brilho da batida continua)" },
  bumper_lado:    { escala: 0.5, oque: "a lateral do bumper (textura)" },
  turbo:          { oque: "o turbo no chão (retângulo; a frente é o lado DIREITO da imagem)" },
  turbo_2:        { oque: "o turbo, 2º quadro da luz (opcional; o jogo troca 1 → 2 → 3)" },
  turbo_3:        { oque: "o turbo, 3º quadro da luz (opcional)" },
  portal_entrada: { oque: "a face do portal azul (a entrada): meio círculo em pé, imagem 2:1" },
  portal_saida:   { oque: "a face do portal rosa (a saída): círculo em pé, imagem quadrada" },
  canhao:         { escala: 0.5, oque: "a torre do canhão (textura do metal; o volume vem do jogo)" },
  canhao_base:    { escala: 0.5, oque: "a base e a traseira do canhão (textura)" },
  chegada:        { oque: "as faixas da linha de chegada (a altura da imagem = as 4 faixas; repete no comprimento)" },
  arco_coluna:    { escala: 0.5, oque: "as colunas do Final: Arco (textura)" },
  rotor:          { escala: 0.5, oque: "o topo das pás da roleta (textura)" },
  cano:           { escala: 0.5, oque: "o cano e a boca da saída do funil (textura)" },
  pouso:          { oque: "a marca no chão onde as bolinhas do canhão caem (PNG transparente)" },
};
const MAIOR_LADO = 2048;
const ESCURA_MAIOR = 512;   // (imagem maior é reduzida: memória da placa de vídeo)

const telas = new Map();       // "tema/nome" → canvas pronto
const pedidas = new Map();     // "tema/nome" → endereço pedido
let versao = 0;
const ouvintes = new Set();

// A versão muda a cada imagem que chega ou sai (o desenho refaz o que guardou)
export const versaoDaArte = () => versao;
export function aoMudarArte(f) { ouvintes.add(f); return () => ouvintes.delete(f); }
function mudou() { versao++; for (const f of ouvintes) { try { f(versao); } catch (e) { console.error(e); } } }

// A imagem de um tema (ou a de "todos"), já num canvas; null = não tem
export function arteDe(tema, nome) {
  if (tradicional) return null;
  return previas.get(`${tema}/${nome}`) || telas.get(`${tema}/${nome}`) || telas.get(`todos/${nome}`) || null;
}
// A imagem TROCADA que está na pasta (sem prévia nem "todos"); null = tradicional
export const arteDaPasta = (tema, nome) => telas.get(`${tema}/${nome}`) || null;

// MENU VISUAL (04/12, pedido do usuário: ver "antes (normal) e depois" e
// experimentar uma imagem antes de trocar). Só na página que abriu o menu:
//   verTradicional(true)  = o desenho de sempre, ignorando todas as imagens
//   usarPrevia(tema, nome, canvas) = a imagem escolhida, ainda não salva
//   (salva: true = já foi para a pasta; sai sozinha quando a da pasta chegar)
let tradicional = false;
const previas = new Map(), previasSalvas = new Set();
export const vendoTradicional = () => tradicional;
export function verTradicional(sim) {
  if (!!sim === tradicional) return;
  tradicional = !!sim;
  mudou();
}
export const previaDe = (tema, nome) => previas.get(`${tema}/${nome}`) || null;
export function usarPrevia(tema, nome, c, { salva = false } = {}) {
  const chave = `${tema}/${nome}`;
  previasSalvas.delete(chave);
  if (c) { previas.set(chave, c); if (salva) previasSalvas.add(chave); }
  else if (!previas.delete(chave)) return;
  mudou();
}
export function limparPrevias() {
  previasSalvas.clear();
  if (!previas.size) return;
  previas.clear();
  mudou();
}
// Uma imagem (Image ou canvas) pronta para a arte "nome": reduzida a MAIOR_LADO
// e com a escala certa (a mesma coisa que acontece com a imagem da pasta)
export function telaDaImagem(imagem, nome) {
  const w = imagem.naturalWidth || imagem.width, h = imagem.naturalHeight || imagem.height;
  if (!(w > 0 && h > 0) || !ARTE[nome]) return null;
  const k = Math.min(1, MAIOR_LADO / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high";
  g.drawImage(imagem, 0, 0, c.width, c.height);
  c.escala = (ARTE[nome].escala || 1) / k;
  c.original = [w, h];
  return c;
}

// (26/12) A placa de vídeo caiu: as imagens guardadas voltaram vazias. Esquecendo os
// pedidos, a próxima lista do programa (2x por segundo) carrega todas de novo
export function esquecerArte() { pedidas.clear(); }
// A lista do programa: {"floresta/chao": "floresta/chao.png?v=...", ...}
export function usarArte(lista) {
  if (!lista || typeof lista !== "object") return;
  for (const chave of [...pedidas.keys()]) {
    if (typeof lista[chave] !== "string") { pedidas.delete(chave); if (telas.delete(chave)) mudou(); }
  }
  for (const [chave, arquivo] of Object.entries(lista)) {
    const [, nome] = chave.split("/");
    if (typeof arquivo !== "string" || !ARTE[nome]) continue;
    const endereco = `/corrida/arte/${arquivo}`;
    if (pedidas.get(chave) === endereco) continue;
    pedidas.set(chave, endereco);
    const imagem = new Image();
    imagem.onload = () => {
      if (pedidas.get(chave) !== endereco) return;
      const c = telaDaImagem(imagem, nome);
      if (!c) { if (telas.delete(chave)) mudou(); return; }
      telas.set(chave, c);
      // (a prévia já salva dá lugar à imagem da pasta)
      if (previasSalvas.delete(chave)) previas.delete(chave);
      mudou();
    };
    imagem.onerror = () => { if (pedidas.get(chave) === endereco && telas.delete(chave)) mudou(); };
    imagem.src = endereco;
  }
}

// VERSÕES REDUZIDAS (04/12, pedido do usuário: com a câmera longe a imagem encolhida
// "tinha pixels a mais" — serrilhado/granulado). A placa de vídeo encolhe padrões e
// imagens sem filtro bom; então cada imagem ganha cópias com 1/2, 1/4, 1/8...
// (feitas por metades com boa qualidade, uma vez, só quando aparecem) e é usada a
// mais perto do tamanho na tela.
const reduzidas = new WeakMap();
function reduzida(c, nivel) {
  if (nivel <= 0) return c;
  let lista = reduzidas.get(c);
  if (!lista) { lista = [c]; reduzidas.set(c, lista); }
  while (lista.length <= nivel) {
    const a = lista[lista.length - 1];
    if (a.width <= 4 || a.height <= 4) break;
    const r = document.createElement("canvas");
    r.width = Math.max(1, Math.round(a.width / 2)); r.height = Math.max(1, Math.round(a.height / 2));
    const g = r.getContext("2d"); g.imageSmoothingQuality = "high";
    g.drawImage(a, 0, 0, r.width, r.height);
    lista.push(r);
  }
  return lista[Math.min(nivel, lista.length - 1)];
}
// quantos px da tela 1 px da imagem ocupa (pela transformação da tela de desenho)
const escalaDaTela = (ctx) => { const T = ctx.getTransform(); return Math.hypot(T.a, T.b) || 1; };
const nivelPara = (pxDaImagemPorPxDaTela) => (pxDaImagemPorPxDaTela >= 2 ? Math.min(8, Math.floor(Math.log2(pxDaImagemPorPxDaTela))) : 0);

// Um padrão que se repete, na escala da arte, na versão certa para o tamanho na
// tela (guardado por tela de desenho e por versão)
const padroes = new WeakMap();
export function padraoDaArte(ctx, c) {
  const nivel = nivelPara(1 / (escalaDaTela(ctx) * (c.escala || 1)));
  let porTela = padroes.get(c);
  if (!porTela) { porTela = new WeakMap(); padroes.set(c, porTela); }
  let m = porTela.get(ctx);
  if (!m) { m = new Map(); porTela.set(ctx, m); }
  let p = m.get(nivel);
  if (!p) {
    const r = reduzida(c, nivel), sx = (c.escala || 1) * (c.width / r.width), sy = (c.escala || 1) * (c.height / r.height);
    p = ctx.createPattern(r, "repeat");
    if (sx !== 1 || sy !== 1) p.setTransform(new DOMMatrix().scaleSelf(sx, sy));
    m.set(nivel, p);
  }
  return p;
}
// A imagem de uma peça desenhada com largura w (nas unidades da tela de desenho
// agora): devolve a versão reduzida certa para usar no drawImage
export function arteNoTamanho(ctx, c, w) {
  return reduzida(c, nivelPara(c.width / Math.max(1e-6, w * escalaDaTela(ctx))));
}

// A mesma imagem mais escura (laterais: dá o volume), feita uma vez
const escuras = new WeakMap();
export function arteEscura(c, quanto) {
  let m = escuras.get(c);
  if (!m) { m = new Map(); escuras.set(c, m); }
  if (m.has(quanto)) return m.get(quanto);
  // (as versões escuras ficam com no máximo ESCURA_MAIOR px: são usadas em laterais
  // e peças pequenas, e cada degrau é uma cópia — memória)
  const k = Math.min(1, ESCURA_MAIOR / Math.max(c.width, c.height)), e = document.createElement("canvas");
  e.width = Math.max(1, Math.round(c.width * k)); e.height = Math.max(1, Math.round(c.height * k)); e.escala = (c.escala || 1) / k;
  const g = e.getContext("2d"); g.imageSmoothingQuality = "high";
  g.drawImage(c, 0, 0, e.width, e.height);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = `rgba(0, 0, 0, ${quanto})`; g.fillRect(0, 0, e.width, e.height);
  m.set(quanto, e);
  return e;
}
