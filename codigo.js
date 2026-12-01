// cima/codigo.js — o CÓDIGO DE PISTA (pedido do usuário, 29/11).
//
// Uma pista inteira (nome, autor, tema e todos os blocos) vira um texto curto
// só com letras, números, "-" e "_". Quem faz a pista no editor externo (no
// GitHub) gera o código e manda pelo formulário da live; você cola na
// seleção de pistas ("Pista da comunidade") e a pista volta EXATAMENTE igual.
//
// Como fica curto (ver STATUS.md: ~86 letras para 9 blocos, ~700 para 150):
// - cada tipo de bloco é um número de uma tabela fixa (5 bits);
// - bloco ENCAIXADO não guarda a posição: só "encaixa no bloco tal", e a
//   posição é calculada de novo pelo encaixe; peça solta guarda x, y e giro;
// - cada número guarda a POSIÇÃO NA BARRA do editor (mín., máx. e passo da
//   tabela abaixo); valor no padrão = 1 bit;
// - a largura do corredor que vem de quem está antes não vai.
// No fim vão 3 letras de CONFERÊNCIA: uma letra trocada ao copiar dá "código
// com erro" (em vez de virar outra pista sem ninguém perceber).
//
// SEGURANÇA: o código é só DADOS. A leitura tira dele números e textos e põe
// cada um num campo fixo (tipo, posição, número da barra); nada vira
// programa, endereço ou arquivo. Tudo tem limite: tamanho do texto, número de
// blocos (200), posição no campo, nome (40) e autor (25) só com letras,
// números e pontuação simples (nada de emoji nem caractere invisível). Erro =
// ErroDeCodigo com um texto curto.
//
// VERSÕES (para os códigos antigos continuarem valendo): a 1ª coisa do código
// é o número do FORMATO (hoje até 3; ver abaixo). As tabelas TIPOS_1 e PARAMETROS_1 são as
// do formato 1 e NUNCA mudam — mesmo que um bloco ganhe outra barra ou outro
// limite em cima/blocos.js. Mudou o jeito de guardar? Formato 2, com as
// tabelas dele, e o leitor do 1 fica aqui para sempre. Peça nova = entra no
// fim de TIPOS_1 (e em PARAMETROS_1), sem mexer nas que já existem.

import { BLOCOS, conexoesDoBloco, conectados, emSequencia, encadear, encaixar, montarPista, normalizarGiro, parametrosDoBloco } from "./blocos.js";
import { VERSAO_DO_JOGO } from "./versao.js";

// FORMATO 2 (01/12, pinos no meio do Funil): as mesmas tabelas do 1 + a barra
// "pinos" no fim do funil3d (PARAMETROS_2). O código só sai no formato 2 quando
// a pista USA algo que o 1 não guarda (um Funil com pinos); senão continua no
// formato 1, que abre em qualquer versão. A leitura aceita os dois.
export const FORMATO = 3;   // (3: 01/12, a direção da saída do Funil)
export const MAXIMO_DE_BLOCOS = 200;
export const TAMANHO_DO_NOME = 40;
export const TAMANHO_DO_AUTOR = 25;
const TAMANHO_MAXIMO_DO_CODIGO = 20000;   // letras (200 blocos dão ~1.000; folga para valores fora da barra)
const COORDENADA_MAXIMA = 200000;         // igual a pistas_personalizadas.py

// ---------- As tabelas do FORMATO 1 (nunca mudam) ----------
const TIPOS_1 = ["comeco", "final", "reta", "curva", "zigue", "funil", "salao", "bifurcacao", "arco", "divisao", "juncao",
                 "roleta", "canhao", "funil3d", "turbo_solto", "bumper", "caixa", "turbo", "ligacao"];   // (ligacao: 01/12, peça nova no fim)
const TEMAS_1 = ["classico", "vulcanico", "gelo", "floresta", "espacial", "neon", "praia"];   // (praia: 30/11)
// [id, mín., máx., passo, padrão] ou [id, [opções], padrão] — cópia de
// cima/blocos.js em 29/11 (formato 1)
const PARAMETROS_1 = {
  comeco: [["largura", 400, 1400, 20, 800], ["corredor", 80, 600, 10, 160], ["saida", [0, 1], 0]],
  final: [["corredor", 80, 600, 10, 160]],
  reta: [["comprimento", 60, 3000, 10, 400], ["corredor", 80, 600, 10, 160], ["laterais", [0, 1, 2, 3], 0]],
  curva: [["raio", 150, 1500, 10, 420], ["angulo", 45, 270, 45, 90], ["lado", [0, 1], 0], ["corredor", 80, 600, 10, 160], ["laterais", [0, 1, 2, 3], 0]],
  zigue: [["raio", 200, 1200, 10, 380], ["angulo", 15, 70, 5, 35], ["vezes", 1, 6, 1, 3], ["corredor", 80, 600, 10, 160]],
  funil: [["comprimento", 60, 2000, 10, 300], ["corredor", 80, 600, 10, 160], ["largura", 60, 600, 10, 100]],
  salao: [["largura", 300, 1400, 10, 560], ["comprimento", 200, 3000, 10, 1100], ["entrada", 100, 600, 10, 240], ["saida", 100, 800, 10, 260],
          ["desvio", -300, 300, 10, 0], ["corredor", 80, 600, 10, 160], ["pinos", [1, 0], 1], ["espaco", 70, 220, 5, 100], ["raio_pino", 8, 24, 1, 14], ["pedras", 0, 8, 1, 2]],
  bifurcacao: [["comprimento", 300, 2500, 10, 700], ["ilha", 40, 600, 10, 120], ["ramo", 60, 400, 10, 110], ["corredor", 80, 600, 10, 160]],
  arco: [["corredor", 80, 600, 10, 160]],
  divisao: [["angulo", 15, 75, 5, 35], ["forma", [0, 1], 0], ["raio", 200, 1200, 10, 450], ["abertura", 120, 800, 10, 220], ["afastamento", 0, 1500, 10, 0], ["corredor", 80, 600, 10, 160]],
  juncao: [["angulo", 15, 75, 5, 35], ["forma", [0, 1], 0], ["raio", 200, 1200, 10, 450], ["abertura", 120, 800, 10, 220], ["afastamento", 0, 1500, 10, 0], ["corredor", 80, 600, 10, 160]],
  roleta: [["raio", 180, 700, 10, 320], ["saida", -135, 135, 45, 0], ["pas", 2, 8, 1, 4], ["voltas", 20, 400, 10, 120], ["folga", 0.5, 3, 0.1, 0.9], ["sentido", [1, -1], 1], ["corredor", 80, 600, 10, 160]],
  canhao: [["distancia", 100, 1600, 10, 500], ["velocidade", 8, 40, 1, 16], ["corredor", 80, 600, 10, 160]],
  funil3d: [["mira", -100, 100, 25, 100], ["raio", 600, 600, 50, 600], ["corredor", 80, 600, 10, 160]],
  turbo_solto: [["comprimento", 60, 1500, 10, 220], ["largura", 30, 800, 5, 128], ["forca", 4, 40, 1, 12]],
  bumper: [["raio", 20, 120, 5, 40], ["forca", 6, 30, 1, 14]],
  caixa: [["lado", 40, 200, 10, 80], ["area_x", 1, 6, 0.5, 1], ["pedacos", 4, 20, 1, 10], ["tempo", 2, 20, 1, 7]],
  turbo: [["comprimento", 100, 1500, 10, 250], ["forca", 4, 40, 1, 12], ["corredor", 80, 600, 10, 160]],
  // (peça nova, 01/12: entra no fim — os códigos antigos continuam iguais)
  ligacao: [["fim_x", -3000, 3000, 1, 500], ["fim_y", -3000, 3000, 1, 0], ["fim_giro", -180, 180, 1, 0], ["corredor", 80, 600, 10, 160]],
};
// Formato 2 = o 1 + o que entrou depois (sempre no FIM da lista de cada bloco;
// nunca muda depois de lançado: novidade de novo = formato 3)
const PARAMETROS_2 = { ...PARAMETROS_1, funil3d: [...PARAMETROS_1.funil3d, ["pinos", 0, 3, 1, 0]] };
// FORMATO 3 (01/12, depois da 1.9): o 2 + "saida" (a direção da saída) no fim do
// funil3d. Só sai no 3 quando algum Funil tem a saída virada.
const PARAMETROS_3 = { ...PARAMETROS_2, funil3d: [...PARAMETROS_2.funil3d, ["saida", -135, 135, 45, 0]] };
const TABELAS = { 1: PARAMETROS_1, 2: PARAMETROS_2, 3: PARAMETROS_3 };
// o menor formato que guarda a pista inteira (os blocos já com os padrões)
function formatoDaPista(blocos) {
  if (blocos.some((b) => b.tipo === "funil3d" && (b.params.saida || 0) !== 0)) return 3;
  return blocos.some((b) => b.tipo === "funil3d" && (b.params.pinos || 0) !== 0) ? 2 : 1;
}
const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const LETRAS_DA_CONFERENCIA = 3;          // 18 bits: 1 erro em ~262 mil passa

export class ErroDeCodigo extends Error {}
const erro = (texto) => { throw new ErroDeCodigo(texto); };
const bitsPara = (n) => Math.max(1, Math.ceil(Math.log2(n)));
const larguraDaBarra = (c) => Math.round((c[2] - c[1]) / c[3]);

// ---------- Nome e autor: só letras, números e pontuação simples ----------
// (nada de emoji, caractere invisível ou acento "empilhado": é com eles que se
// disfarça palavra ou se embaralha a ordem do texto na tela)
const PERMITIDOS = /^[\p{L}\p{N} .,!?'"()\-_&:;#+/@*]+$/u;
// Devolve o texto limpo (espaços juntados) ou null se não pode
export function limparTexto(texto, maximo) {
  if (typeof texto !== "string") return null;
  const t = texto.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!t || [...t].length > maximo || !PERMITIDOS.test(t)) return null;
  return t;
}

// ---------- Bits ----------
class Escritor {
  constructor() { this.bytes = []; this.atual = 0; this.n = 0; }
  bit(b) { this.atual = (this.atual << 1) | (b ? 1 : 0); if (++this.n === 8) { this.bytes.push(this.atual); this.atual = 0; this.n = 0; } }
  num(v, bits) { for (let i = bits - 1; i >= 0; i--) this.bit((v >> i) & 1); }
  // número de qualquer tamanho: grupos de 4 bits + "tem mais"
  var(v) { do { const g = v % 16; v = Math.floor(v / 16); this.num(g, 4); this.bit(v > 0); } while (v > 0); }
  sinal(v) { this.var(v >= 0 ? v * 2 : -v * 2 - 1); }
  texto(s) { const b = new TextEncoder().encode(s); this.num(b.length, 7); for (const x of b) this.num(x, 8); }
  real(v) { if (Number.isInteger(v)) { this.bit(0); this.sinal(v); } else { this.bit(1); this.sinal(Math.round(v * 1000)); } }
  fim() { while (this.n) this.bit(0); return Uint8Array.from(this.bytes); }
}
class Leitor {
  constructor(bytes) { this.b = bytes; this.i = 0; }
  bit() { if (this.i >= this.b.length * 8) erro("Código cortado: copie de novo."); const v = (this.b[this.i >> 3] >> (7 - (this.i & 7))) & 1; this.i++; return v; }
  num(bits) { let v = 0; for (let k = 0; k < bits; k++) v = v * 2 + this.bit(); return v; }
  var() { let v = 0, m = 1; for (let k = 0; ; k++) { if (k > 8) erro("Código com erro."); v += this.num(4) * m; m *= 16; if (!this.bit()) return v; } }
  sinal() { const z = this.var(); return z % 2 ? -(z + 1) / 2 : z / 2; }
  texto() { const n = this.num(7), a = []; for (let k = 0; k < n; k++) a.push(this.num(8)); try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(a)); } catch (e) { return erro("Código com erro."); } }
  real() { return this.bit() ? this.sinal() / 1000 : this.sinal(); }
}
// A conferência: FNV-1a dos bytes, 18 bits
function conferencia(bytes) {
  let h = 0x811c9dc5;
  for (const x of bytes) h = Math.imul(h ^ x, 0x01000193) >>> 0;
  let s = "";
  for (let i = 0; i < LETRAS_DA_CONFERENCIA; i++) s += ALFABETO[(h >>> (6 * i)) & 63];
  return s;
}
function paraTexto(bytes) {
  let s = "", acc = 0, n = 0;
  for (const x of bytes) { acc = (acc << 8) | x; n += 8; while (n >= 6) { n -= 6; s += ALFABETO[(acc >> n) & 63]; } acc &= (1 << n) - 1; }
  if (n) s += ALFABETO[(acc << (6 - n)) & 63];
  return s;
}
function deTexto(s) {
  const out = []; let acc = 0, n = 0;
  for (const c of s) {
    const v = ALFABETO.indexOf(c);
    if (v < 0) erro("O código tem uma letra que não pode: copie de novo.");
    acc = (acc << 6) | v; n += 6;
    if (n >= 8) { n -= 8; out.push((acc >> n) & 255); }
    acc &= (1 << n) - 1;
  }
  return Uint8Array.from(out);
}

// ---------- Os números de um bloco ----------
function escreverParametros(e, tipo, p, pular, tabela) {
  for (const c of tabela[tipo]) {
    const [id] = c;
    if (id === pular) continue;
    const opcoes = Array.isArray(c[1]) ? c[1] : null, padrao = opcoes ? c[2] : c[4];
    const v = p[id] === undefined ? padrao : p[id];
    if (v === padrao) { e.bit(0); continue; }
    e.bit(1);
    if (opcoes) {
      const i = opcoes.indexOf(v);
      // (opção que o formato 1 não conhece: fica a padrão)
      e.num(Math.max(0, i), bitsPara(opcoes.length));
      continue;
    }
    const passos = larguraDaBarra(c), k = (v - c[1]) / c[3], kr = Math.round(k);
    if (Math.abs(k - kr) < 1e-9 && kr >= 0 && kr <= passos) { e.bit(0); e.num(kr, bitsPara(passos + 1)); }
    else { e.bit(1); e.real(v); }   // (valor fora da barra, de pista antiga: vai inteiro)
  }
}
function lerParametros(l, tipo, pular, tabela) {
  const p = {};
  for (const c of tabela[tipo]) {
    const [id] = c;
    if (id === pular) continue;
    const opcoes = Array.isArray(c[1]) ? c[1] : null;
    if (!l.bit()) { p[id] = opcoes ? c[2] : c[4]; continue; }
    if (opcoes) { const i = l.num(bitsPara(opcoes.length)); if (i >= opcoes.length) erro("Código com erro."); p[id] = opcoes[i]; continue; }
    const passos = larguraDaBarra(c);
    if (l.bit()) p[id] = l.real();
    else { const k = l.num(bitsPara(passos + 1)); if (k > passos) erro("Código com erro."); p[id] = Number((c[1] + k * c[3]).toFixed(6)); }
    if (!Number.isFinite(p[id]) || Math.abs(p[id]) > 100000) erro("Código com erro.");
  }
  return p;
}

// ---------- Pista → código ----------
// pista: {nome, tema, blocos}; autor: texto. Devolve o código (texto).
export function codificar(pista, autor) {
  const nome = limparTexto(pista && pista.nome, TAMANHO_DO_NOME);
  if (!nome) erro(`Nome da pista: até ${TAMANHO_DO_NOME} letras, só letras, números e pontuação simples.`);
  const quem = limparTexto(autor, TAMANHO_DO_AUTOR);
  if (!quem) erro(`Autor: até ${TAMANHO_DO_AUTOR} letras, só letras, números e pontuação simples.`);
  let lista = (pista.blocos || []).filter((b) => BLOCOS[b.tipo] && PARAMETROS_1[b.tipo]);
  if (lista.length !== (pista.blocos || []).length) erro("A pista tem um bloco que o código ainda não conhece.");
  if (!lista.length) erro("A pista não tem blocos.");
  if (lista.length > MAXIMO_DE_BLOCOS) erro(`No máximo ${MAXIMO_DE_BLOCOS} blocos.`);
  if (emSequencia(lista)) lista = encadear(lista);   // (pista antiga, em sequência)
  const blocos = lista.map((b) => ({ ...b, params: parametrosDoBloco(b.tipo, b.params) }));
  // (o mesmo limite do campo que a leitura e o programa conferem)
  if (blocos.some((b) => !(Math.abs(b.x) <= COORDENADA_MAXIMA && Math.abs(b.y) <= COORDENADA_MAXIMA))) erro("A pista passou do tamanho máximo do campo.");
  const con = blocos.map((b) => conexoesDoBloco(b));
  const formato = formatoDaPista(blocos), tabela = TABELAS[formato];
  const e = new Escritor();
  e.num(formato, 6);
  const [maior, menor] = VERSAO_DO_JOGO.split(".").map((x) => Number(x) || 0);
  e.var(maior); e.var(menor);
  e.num(Math.max(0, TEMAS_1.indexOf(pista.tema)), 4);
  e.texto(nome); e.texto(quem);
  e.var(blocos.length);
  // A ordem: sempre que der, um bloco encaixado em algum que já foi
  const ordem = [], posto = new Set();
  while (ordem.length < blocos.length) {
    let achou = null;
    for (let i = 0; i < blocos.length && !achou; i++) {
      if (posto.has(i)) continue;
      for (let o = 0; o < ordem.length && !achou; o++) {
        const j = ordem[o];
        con[i].entradas.forEach((k, meu) => con[j].saidas.forEach((s, dele) => { if (!achou && conectados(k, s)) achou = { i, o, modo: "entrada", meu, dele }; }));
        con[i].saidas.forEach((k, meu) => con[j].entradas.forEach((s, dele) => { if (!achou && conectados(k, s)) achou = { i, o, modo: "saida", meu, dele }; }));
      }
    }
    if (!achou) achou = { i: blocos.findIndex((_, k) => !posto.has(k)), solto: true };
    const b = blocos[achou.i];
    e.num(TIPOS_1.indexOf(b.tipo), 5);
    let pular = null;
    if (achou.solto) {
      e.bit(0);
      e.real(b.x); e.real(b.y);
      const g = b.params.giro || 0;
      if (Number.isInteger(g / 45)) { e.bit(0); e.num((((g / 45) % 8) + 8) % 8, 3); } else { e.bit(1); e.real(g); }
    } else {
      e.bit(1);
      e.var(ordem.length - 1 - achou.o);          // em quem encaixa (contando para trás)
      e.bit(achou.modo === "saida");
      const meus = con[achou.i][achou.modo === "entrada" ? "entradas" : "saidas"];
      const deles = con[ordem[achou.o]][achou.modo === "entrada" ? "saidas" : "entradas"];
      if (meus.length > 1) e.bit(achou.meu);
      if (deles.length > 1) e.bit(achou.dele);
      // a largura que vem de quem está antes não precisa ir
      if (achou.modo === "entrada" && achou.meu === 0 && "corredor" in b.params && !BLOCOS[b.tipo].larguraFixa) {
        const igual = Math.abs(b.params.corredor - deles[achou.dele].W) < 1e-9;
        e.bit(igual);
        if (igual) pular = "corredor";
      }
    }
    escreverParametros(e, b.tipo, b.params, pular, tabela);
    ordem.push(achou.i); posto.add(achou.i);
  }
  const bytes = e.fim();
  return paraTexto(bytes) + conferencia(bytes);
}

// ---------- Código → pista ----------
// Devolve {nome, autor, tema, modo: "cima", blocos, versao (do jogo, ex. "1.0")}
// ou levanta ErroDeCodigo. Espaços e quebras de linha (do formulário) são ignorados.
export function decodificar(texto) {
  if (typeof texto !== "string") erro("Cole um código.");
  if (texto.length > TAMANHO_MAXIMO_DO_CODIGO * 2) erro("Código grande demais.");
  const limpo = texto.replace(/\s+/g, "");
  if (!limpo) erro("Cole um código.");
  if (limpo.length > TAMANHO_MAXIMO_DO_CODIGO) erro("Código grande demais.");
  if (limpo.length < 8) erro("Código curto demais: copie de novo.");
  const corpo = limpo.slice(0, -LETRAS_DA_CONFERENCIA), conf = limpo.slice(-LETRAS_DA_CONFERENCIA);
  const bytes = deTexto(corpo);
  if (paraTexto(bytes) !== corpo || conferencia(bytes) !== conf) erro("Código com erro: alguma letra não confere. Copie de novo.");
  const l = new Leitor(bytes);
  const formato = l.num(6);
  if (formato > FORMATO) erro("Pista de uma versão mais nova do jogo: atualize o programa.");
  if (!TABELAS[formato]) erro("Código com erro.");
  const maior = l.var(), menor = l.var(), versao = `${maior}.${menor}`;
  // Feita numa versão MAIS NOVA do jogo (mesmo formato, mas pode ter peça que
  // esta versão não conhece): se der qualquer erro daqui em diante, o aviso é
  // "atualize o programa"
  const [meuMaior, meuMenor] = VERSAO_DO_JOGO.split(".").map((x) => Number(x) || 0);
  const maisNova = maior > meuMaior || (maior === meuMaior && menor > meuMenor);
  try {
    return lerOResto(l, versao, TABELAS[formato]);
  } catch (e) {
    if (maisNova && e instanceof ErroDeCodigo) erro(`Pista feita na v${versao} (mais nova que esta, v${VERSAO_DO_JOGO}): atualize o programa.`);
    throw e;
  }
}
function lerOResto(l, versao, tabela) {
  const tema = TEMAS_1[l.num(4)] || "classico";
  const nome = limparTexto(l.texto(), TAMANHO_DO_NOME), autor = limparTexto(l.texto(), TAMANHO_DO_AUTOR);
  if (!nome || !autor) erro("Nome ou autor com letras que não podem.");
  const n = l.var();
  if (n < 1) erro("A pista não tem blocos.");
  if (n > MAXIMO_DE_BLOCOS) erro(`No máximo ${MAXIMO_DE_BLOCOS} blocos.`);
  const blocos = [];
  for (let id = 1; id <= n; id++) {
    const tipo = TIPOS_1[l.num(5)];
    if (!tipo || !BLOCOS[tipo]) erro("Código com um bloco desconhecido.");
    const b = { id, tipo, x: 0, y: 0, espelhado: false, params: {} };
    if (!l.bit()) {
      b.x = l.real(); b.y = l.real();
      if (!(Math.abs(b.x) <= COORDENADA_MAXIMA && Math.abs(b.y) <= COORDENADA_MAXIMA)) erro("Bloco fora do campo.");
      const g = l.bit() ? l.real() : l.num(3) * 45;
      if (!Number.isFinite(g) || Math.abs(g) > 100000) erro("Código com erro.");
      b.params = { ...parametrosDoBloco(tipo, lerParametros(l, tipo, null, tabela)), giro: normalizarGiro(g) };
    } else {
      const j = blocos.length - 1 - l.var();
      if (j < 0) erro("Código com erro (encaixe).");
      const modo = l.bit() ? "saida" : "entrada";
      const meus = conexoesDoBloco({ ...b, params: parametrosDoBloco(tipo) })[modo === "entrada" ? "entradas" : "saidas"].length;
      const deles = conexoesDoBloco(blocos[j])[modo === "entrada" ? "saidas" : "entradas"];
      const meu = meus > 1 ? l.bit() : 0, dele = deles.length > 1 ? l.bit() : 0;
      if (meu >= meus || !deles[dele]) erro("Código com erro (encaixe).");
      let pular = null;
      if (modo === "entrada" && meu === 0 && "corredor" in parametrosDoBloco(tipo) && !BLOCOS[tipo].larguraFixa && l.bit()) pular = "corredor";
      const lidos = lerParametros(l, tipo, pular, tabela);
      if (pular) lidos.corredor = deles[dele].W;
      b.params = parametrosDoBloco(tipo, lidos);
      const largura = b.params.corredor;
      encaixar(b, modo, meu, deles[dele]);
      if (largura !== undefined && !pular) b.params.corredor = largura;
      if (!(Math.abs(b.x) <= COORDENADA_MAXIMA && Math.abs(b.y) <= COORDENADA_MAXIMA)) erro("Bloco fora do campo.");
    }
    blocos.push(b);
  }
  return { nome, autor, tema, modo: "cima", blocos, versao };
}

// Lê o código e confere se a pista corre (COMEÇO, FINAL, nada um dentro do
// outro). Devolve {pista, analise} ou levanta ErroDeCodigo.
export function lerPista(texto) {
  const pista = decodificar(texto);
  const analise = montarPista(pista, { quantas: 1000 });
  if (!analise.ok) erro(`A pista tem um problema: ${analise.erros[0] ? analise.erros[0].texto : "não dá para correr."}`);
  return { pista, analise };
}
