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

import { BLOCOS, TAMANHO_DO_CAMPO, conexoesDoBloco, conectados, emSequencia, encadear, encaixar, montarPista, normalizarGiro, parametrosDoBloco } from "./blocos.js";
import { VERSAO_DO_JOGO } from "./versao.js";

// FORMATO 2 (01/12, pinos no meio do Funil): as mesmas tabelas do 1 + a barra
// "pinos" no fim do funil3d (PARAMETROS_2). O código só sai no formato 2 quando
// a pista USA algo que o 1 não guarda (um Funil com pinos); senão continua no
// formato 1, que abre em qualquer versão. A leitura aceita os dois.
export const FORMATO = 6;   // (3: 01/12, a direção da saída do Funil; 4: 02/12, o Começo: Reto, o comprimento do Começo e corredor acima de 600; 5: 02/12, o código CURTO — ver FORMATO 5; 6: 02/12, o PORTAL — ver FORMATO 6)
export const MAXIMO_DE_BLOCOS = 200;
export const TAMANHO_DO_NOME = 40;
export const TAMANHO_DO_AUTOR = 25;
const TAMANHO_MAXIMO_DO_CODIGO = 20000;   // letras (200 blocos dão ~1.000; folga para valores fora da barra)
const COORDENADA_MAXIMA = 200000;         // igual a pistas_personalizadas.py

// ---------- As tabelas do FORMATO 1 (nunca mudam) ----------
const TIPOS_1 = ["comeco", "final", "reta", "curva", "zigue", "funil", "salao", "bifurcacao", "arco", "divisao", "juncao",
                 "roleta", "canhao", "funil3d", "turbo_solto", "bumper", "caixa", "turbo", "ligacao", "comeco_reto", "portal", "portal_saida"];   // (ligacao: 01/12, peça nova no fim; comeco_reto: 02/12; portal e portal_saida: 02/12, formato 6)
const TEMAS_1 = ["classico", "vulcanico", "gelo", "floresta", "espacial", "neon", "praia", "natal"];   // (praia: 30/11; natal: 02/12 — versão antiga lê como Clássico)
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
// FORMATO 4 (02/12): o 3 + "comprimento" no fim do comeco + o bloco comeco_reto
// (o tipo entrou no fim de TIPOS_1). Sai no 4 quando a pista tem o Começo: Reto,
// o comprimento do Começo: Funil mudou ou algum corredor passou de 600 (o
// limite até a 1.95: lá a largura seria cortada em 600 sem aviso; no 4, o
// programa antigo diz "atualize").
const PARAMETROS_4 = { ...PARAMETROS_3, comeco: [...PARAMETROS_3.comeco, ["comprimento", 300, 3000, 10, 1500]],
                       comeco_reto: [["comprimento", 100, 3000, 10, 400]] };
// FORMATO 5 (02/12, pedido do usuário: "comprimir ainda mais o código", com as
// letras de sempre): os MESMOS dados do 4 (as mesmas tabelas: PARAMETROS_4 e
// TIPOS_1), guardados mais curtos — ver escrever5/ler5. O programa gera os dois
// (o 1–4 de sempre e o 5) e fica com o MAIS CURTO: nenhum código fica maior.
// Novidade depois (peça ou barra nova) = formato 6 com as tabelas dele.
// FORMATO 6 (02/12, o PORTAL): o 5 (o código curto, o mesmo jeito de guardar)
// com as tabelas do 4 + o portal azul e a saída rosa (os tipos no fim de
// TIPOS_1). Só sai no 6 quando a pista tem portal; senão continua no 5 ou
// menor (o programa antigo, com um 6, diz "atualize o programa").
const PARAMETROS_6 = { ...PARAMETROS_4, portal: [["numero", 1, 999, 1, 1], ["canal", 1, 999, 1, 1], ["corredor", 80, 600, 10, 160]],
                       portal_saida: [["canal", 1, 999, 1, 1], ["velocidade", 20, 100, 10, 50]] };   // (padrão 50: 02/12, pedido do usuário — era 60; o formato 6 ainda não foi lançado)
const TABELAS = { 1: PARAMETROS_1, 2: PARAMETROS_2, 3: PARAMETROS_3, 4: PARAMETROS_4, 5: PARAMETROS_4, 6: PARAMETROS_6 };
const temPortal = (blocos) => blocos.some((b) => b.tipo === "portal" || b.tipo === "portal_saida");
const CORREDOR_DO_FORMATO_3 = 600;
// o menor formato que guarda a pista inteira (os blocos já com os padrões)
function formatoDaPista(blocos) {
  if (blocos.some((b) => b.tipo === "comeco_reto" || (b.tipo === "comeco" && (b.params.comprimento ?? 1500) !== 1500) ||
                         (b.params.corredor ?? 0) > CORREDOR_DO_FORMATO_3)) return 4;
  if (blocos.some((b) => b.tipo === "funil3d" && (b.params.saida || 0) !== 0)) return 3;
  return blocos.some((b) => b.tipo === "funil3d" && (b.params.pinos || 0) !== 0) ? 2 : 1;
}
const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
// (formato 5) as 63 letras do nome/autor que ocupam 6 bits (o 64º valor = "vem um byte")
const LETRAS_5 = " abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
// (formato 5) os 3 tipos mais usados nas pistas de 02/12 (reta 340, bumper 278, curva 128 de 1.200 peças): 2 bits
const COMUNS_5 = ["reta", "bumper", "curva"];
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
  // (formato 5) número com sinal: 5 bits de TAMANHO + os bits dele (pequeno = curto)
  tam(v) { const z = v >= 0 ? v * 2 : -v * 2 - 1, n = z ? Math.floor(Math.log2(z)) + 1 : 0; this.num(n, 5); for (let i = n - 1; i >= 0; i--) this.bit(Math.floor(z / 2 ** i) % 2); }
  real5(v) { if (Number.isInteger(v)) { this.bit(0); this.tam(v); } else { this.bit(1); this.tam(Math.round(v * 1000)); } }
  // (formato 5) texto: 6 bits por letra comum; o resto vai byte a byte (63 + 8 bits)
  texto6(s) { const letras = [...s]; this.num(letras.length, 6); for (const c of letras) { const i = LETRAS_5.indexOf(c); if (i >= 0) this.num(i, 6); else for (const x of new TextEncoder().encode(c)) { this.num(63, 6); this.num(x, 8); } } }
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
  tam() { const n = this.num(5); let z = 0; for (let k = 0; k < n; k++) z = z * 2 + this.bit(); return z % 2 ? -(z + 1) / 2 : z / 2; }
  real5() { return this.bit() ? this.tam() / 1000 : this.tam(); }
  texto6() {
    const n = this.num(6), a = [];
    for (let k = 0; k < n; k++) {
      const i = this.num(6);
      if (i < 63) { a.push(...new TextEncoder().encode(LETRAS_5[i])); continue; }
      const x = this.num(8), mais = x >= 0xf0 ? 3 : x >= 0xe0 ? 2 : x >= 0xc0 ? 1 : 0;
      a.push(x);
      for (let j = 0; j < mais; j++) { if (this.num(6) !== 63) erro("Código com erro."); a.push(this.num(8)); }
    }
    try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(a)); } catch (e) { return erro("Código com erro."); }
  }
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
// opcoes.so = "antigo" (formatos 1–4) ou "curto" (formato 5): só para os testes; sem isso, o mais curto
export function codificar(pista, autor, opcoes = {}) {
  const nome = limparTexto(pista && pista.nome, TAMANHO_DO_NOME);
  if (!nome) erro(`Nome da pista: até ${TAMANHO_DO_NOME} letras, só letras, números e pontuação simples.`);
  const quem = limparTexto(autor, TAMANHO_DO_AUTOR);
  if (!quem) erro(`Autor: até ${TAMANHO_DO_AUTOR} letras, só letras, números e pontuação simples.`);
  let lista = (pista.blocos || []).filter((b) => BLOCOS[b.tipo] && TABELAS[FORMATO][b.tipo]);
  if (lista.length !== (pista.blocos || []).length) erro("A pista tem um bloco que o código ainda não conhece.");
  if (!lista.length) erro("A pista não tem blocos.");
  if (lista.length > MAXIMO_DE_BLOCOS) erro(`No máximo ${MAXIMO_DE_BLOCOS} blocos.`);
  if (emSequencia(lista)) lista = encadear(lista);   // (pista antiga, em sequência)
  const blocos = lista.map((b) => ({ ...b, params: parametrosDoBloco(b.tipo, b.params) }));
  // (o mesmo limite do campo que a leitura e o programa conferem)
  if (blocos.some((b) => !(Math.abs(b.x) <= COORDENADA_MAXIMA && Math.abs(b.y) <= COORDENADA_MAXIMA))) erro("A pista passou do tamanho máximo do campo.");
  const con = blocos.map((b) => conexoesDoBloco(b));
  // o CAMPO (02/12, pedido do usuário): a pista inteira cabe em TAMANHO_DO_CAMPO × TAMANHO_DO_CAMPO
  const montada = montarPista({ ...pista, blocos }, { quantas: 300, lados: false, campo: TAMANHO_DO_CAMPO });
  const doCampo = montada.erros.find((x) => x.campo);
  if (doCampo) erro(doCampo.texto);
  // (com PORTAL só o formato 6, que é do jeito curto)
  const antigo = opcoes.so === "curto" || temPortal(blocos) ? null : escreverAntigo(blocos, con, nome, quem, pista.tema);
  const curto = opcoes.so === "antigo" && antigo ? null : escrever5(blocos, con, nome, quem, pista.tema, temPortal(blocos) ? 6 : 5);
  return !curto || (antigo && antigo.length <= curto.length) ? antigo : curto;
}
// A ORDEM dos blocos no código: sempre que der, um bloco encaixado em algum que
// já foi. curto (formato 5): quando nenhum encaixa, vai o mais PERTO da última
// peça solta (as soltas guardam só a distância até a anterior)
function ordemDosBlocos(blocos, con, curto) {
  const lista = [], posto = new Set();
  let ultimo = [0, 0];
  while (lista.length < blocos.length) {
    let achou = null;
    for (let i = 0; i < blocos.length && !achou; i++) {
      if (posto.has(i)) continue;
      for (let o = 0; o < lista.length && !achou; o++) {
        const j = lista[o].i;
        con[i].entradas.forEach((k, meu) => con[j].saidas.forEach((s, dele) => { if (!achou && conectados(k, s)) achou = { i, o, modo: "entrada", meu, dele }; }));
        con[i].saidas.forEach((k, meu) => con[j].entradas.forEach((s, dele) => { if (!achou && conectados(k, s)) achou = { i, o, modo: "saida", meu, dele }; }));
      }
    }
    if (!achou && curto && lista.length) {
      let m = Infinity, q = -1;
      blocos.forEach((b, k) => { if (posto.has(k)) return; const d = Math.hypot(b.x - ultimo[0], b.y - ultimo[1]); if (d < m) { m = d; q = k; } });
      achou = { i: q, solto: true };
    }
    if (!achou) achou = { i: blocos.findIndex((_, k) => !posto.has(k)), solto: true };
    if (achou.solto && Number.isInteger(blocos[achou.i].x) && Number.isInteger(blocos[achou.i].y)) ultimo = [blocos[achou.i].x, blocos[achou.i].y];
    lista.push(achou); posto.add(achou.i);
  }
  return lista;
}
// Formatos 1–4 (o jeito de sempre)
function escreverAntigo(blocos, con, nome, quem, tema) {
  const formato = formatoDaPista(blocos), tabela = TABELAS[formato];
  const e = new Escritor();
  e.num(formato, 6);
  const [maior, menor] = VERSAO_DO_JOGO.split(".").map((x) => Number(x) || 0);
  e.var(maior); e.var(menor);
  e.num(Math.max(0, TEMAS_1.indexOf(tema)), 4);
  e.texto(nome); e.texto(quem);
  e.var(blocos.length);
  const ordem = [];
  for (const achou of ordemDosBlocos(blocos, con, false)) {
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
    ordem.push(achou.i);
  }
  const bytes = e.fim();
  return paraTexto(bytes) + conferencia(bytes);
}
// ---------- FORMATO 5: o código CURTO (02/12) ----------
// Os mesmos dados do 4, com estes atalhos (medidos com as pistas salvas: ~20%
// menor; ver STATUS.md):
//  - tipo: os 3 mais usados (COMUNS_5) em 2 bits; os outros 2 + 5 bits (31 = mais: + var);
//  - bloco encaixado no ANTERIOR (entrada 1 na saída 1): 1 bit;
//  - bloco com TODOS os números no padrão: 1 bit; IGUAL ao último do mesmo tipo: 1 bit;
//  - nome e autor: 6 bits por letra comum (LETRAS_5);
//  - peça solta: a distância até a solta anterior (as soltas vão na ordem da mais perto);
//    o giro em graus inteiros em 9 bits;
//  - número quebrado (fora da barra): tamanho + bits (tam), não grupos de 4.
function escreverTipo5(e, tipo) {
  const c = COMUNS_5.indexOf(tipo), t = TIPOS_1.indexOf(tipo);
  if (c >= 0) { e.num(c, 2); return; }
  e.num(3, 2);
  if (t < 31) e.num(t, 5); else { e.num(31, 5); e.var(t - 31); }
}
function lerTipo5(l) {
  const c = l.num(2);
  if (c < 3) return COMUNS_5[c];
  const t = l.num(5);
  return TIPOS_1[t < 31 ? t : 31 + l.var()];
}
const padraoDe = (c) => (Array.isArray(c[1]) ? c[2] : c[4]);
function escreverParametros5(e, tipo, p, pular, ultimos, tabela = TABELAS[5]) {
  const lista = tabela[tipo].filter((c) => c[0] !== pular), valor = (c) => (p[c[0]] === undefined ? padraoDe(c) : p[c[0]]);
  const chave = `${tipo}/${pular}`, este = JSON.stringify(lista.map(valor)), antes = ultimos.get(chave);
  ultimos.set(chave, este);
  if (antes !== undefined) { e.bit(antes === este); if (antes === este) return; }
  const todos = lista.every((c) => valor(c) === padraoDe(c));
  if (lista.length > 1) { e.bit(!todos); if (todos) return; }
  for (const c of lista) {
    const v = valor(c), opcoes = Array.isArray(c[1]) ? c[1] : null;
    if (v === padraoDe(c)) { e.bit(0); continue; }
    e.bit(1);
    if (opcoes) { e.num(Math.max(0, opcoes.indexOf(v)), bitsPara(opcoes.length)); continue; }
    const passos = larguraDaBarra(c), k = (v - c[1]) / c[3], kr = Math.round(k);
    if (Math.abs(k - kr) < 1e-9 && kr >= 0 && kr <= passos) { e.bit(0); e.num(kr, bitsPara(passos + 1)); }
    else { e.bit(1); e.real5(v); }
  }
}
function lerParametros5(l, tipo, pular, ultimos, tabela = TABELAS[5]) {
  const lista = tabela[tipo].filter((c) => c[0] !== pular), chave = `${tipo}/${pular}`, antes = ultimos.get(chave);
  if (antes && l.bit()) return { ...antes };
  const p = {};
  if (lista.length > 1 && !l.bit()) for (const c of lista) p[c[0]] = padraoDe(c);
  else for (const c of lista) {
    const [id] = c, opcoes = Array.isArray(c[1]) ? c[1] : null;
    if (!l.bit()) { p[id] = padraoDe(c); continue; }
    if (opcoes) { const i = l.num(bitsPara(opcoes.length)); if (i >= opcoes.length) erro("Código com erro."); p[id] = opcoes[i]; continue; }
    const passos = larguraDaBarra(c);
    if (l.bit()) p[id] = l.real5();
    else { const k = l.num(bitsPara(passos + 1)); if (k > passos) erro("Código com erro."); p[id] = Number((c[1] + k * c[3]).toFixed(6)); }
    if (!Number.isFinite(p[id]) || Math.abs(p[id]) > 100000) erro("Código com erro.");
  }
  ultimos.set(chave, p);
  return { ...p };
}
function escrever5(blocos, con, nome, quem, tema, formato = 5) {
  const e = new Escritor(), ultimos = new Map(), tabela = TABELAS[formato];
  e.num(formato, 6);
  const [maior, menor] = VERSAO_DO_JOGO.split(".").map((x) => Number(x) || 0);
  e.var(maior); e.var(menor);
  e.num(Math.max(0, TEMAS_1.indexOf(tema)), 4);
  e.texto6(nome); e.texto6(quem);
  e.var(blocos.length);
  let ultimo = [0, 0];
  const ordem = ordemDosBlocos(blocos, con, true);
  ordem.forEach((achou, n) => {
    const b = blocos[achou.i];
    escreverTipo5(e, b.tipo);
    const simples = !achou.solto && achou.o === n - 1 && achou.modo === "entrada" && achou.meu === 0 && achou.dele === 0;
    e.bit(simples);
    let pular = null;
    if (achou.solto) {
      e.bit(0);
      if (Number.isInteger(b.x) && Number.isInteger(b.y)) { e.bit(0); e.tam(b.x - ultimo[0]); e.tam(b.y - ultimo[1]); ultimo = [b.x, b.y]; }
      else { e.bit(1); e.real5(b.x); e.real5(b.y); }
      const g = b.params.giro || 0;
      if (Number.isInteger(g / 45)) { e.bit(0); e.num((((g / 45) % 8) + 8) % 8, 3); }
      else if (Number.isInteger(g) && g > -180 && g <= 180) { e.bit(1); e.bit(0); e.num(g + 179, 9); }
      else { e.bit(1); e.bit(1); e.real5(g); }
    } else {
      const deles = con[ordem[achou.o].i][achou.modo === "entrada" ? "saidas" : "entradas"];
      if (!simples) {
        e.bit(1);
        e.var(n - 1 - achou.o);
        e.bit(achou.modo === "saida");
        const meus = con[achou.i][achou.modo === "entrada" ? "entradas" : "saidas"];
        if (meus.length > 1) e.bit(achou.meu);
        if (deles.length > 1) e.bit(achou.dele);
      }
      if (achou.modo === "entrada" && achou.meu === 0 && "corredor" in b.params && !BLOCOS[b.tipo].larguraFixa) {
        const igual = Math.abs(b.params.corredor - deles[achou.dele].W) < 1e-9;
        e.bit(igual);
        if (igual) pular = "corredor";
      }
    }
    escreverParametros5(e, b.tipo, b.params, pular, ultimos, tabela);
  });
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
    return formato >= 5 ? ler5(l, versao, TABELAS[formato]) : lerOResto(l, versao, TABELAS[formato]);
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
    if (!tipo || !BLOCOS[tipo] || !tabela[tipo]) erro("Código com um bloco desconhecido.");   // (tabela: o Começo: Reto só existe no formato 4)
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

// A leitura do FORMATO 5 (o código curto; ver escrever5)
function ler5(l, versao, tabela = TABELAS[5]) {
  const tema = TEMAS_1[l.num(4)] || "classico";
  const nome = limparTexto(l.texto6(), TAMANHO_DO_NOME), autor = limparTexto(l.texto6(), TAMANHO_DO_AUTOR);
  if (!nome || !autor) erro("Nome ou autor com letras que não podem.");
  const n = l.var();
  if (n < 1) erro("A pista não tem blocos.");
  if (n > MAXIMO_DE_BLOCOS) erro(`No máximo ${MAXIMO_DE_BLOCOS} blocos.`);
  const blocos = [], ultimos = new Map();
  let ultimo = [0, 0];
  for (let id = 1; id <= n; id++) {
    const tipo = lerTipo5(l);
    if (!tipo || !BLOCOS[tipo] || !tabela[tipo]) erro("Código com um bloco desconhecido.");
    const b = { id, tipo, x: 0, y: 0, espelhado: false, params: {} };
    const simples = l.bit();
    if (!simples && !l.bit()) {
      if (!l.bit()) { b.x = ultimo[0] + l.tam(); b.y = ultimo[1] + l.tam(); ultimo = [b.x, b.y]; }
      else { b.x = l.real5(); b.y = l.real5(); }
      if (!(Math.abs(b.x) <= COORDENADA_MAXIMA && Math.abs(b.y) <= COORDENADA_MAXIMA)) erro("Bloco fora do campo.");
      const g = !l.bit() ? l.num(3) * 45 : !l.bit() ? l.num(9) - 179 : l.real5();
      if (!Number.isFinite(g) || Math.abs(g) > 100000) erro("Código com erro.");
      b.params = { ...parametrosDoBloco(tipo, lerParametros5(l, tipo, null, ultimos, tabela)), giro: normalizarGiro(g) };
    } else {
      let j = blocos.length - 1, modo = "entrada", meu = 0, dele = 0;
      if (!simples) {
        j = blocos.length - 1 - l.var();
        modo = l.bit() ? "saida" : "entrada";
      }
      if (j < 0) erro("Código com erro (encaixe).");
      if (!simples) {
        const meus = conexoesDoBloco({ ...b, params: parametrosDoBloco(tipo) })[modo === "entrada" ? "entradas" : "saidas"].length;
        const d = conexoesDoBloco(blocos[j])[modo === "entrada" ? "saidas" : "entradas"].length;
        meu = meus > 1 ? l.bit() : 0; dele = d > 1 ? l.bit() : 0;
        if (meu >= meus) erro("Código com erro (encaixe).");
      }
      const deles = conexoesDoBloco(blocos[j])[modo === "entrada" ? "saidas" : "entradas"];
      if (!deles[dele]) erro("Código com erro (encaixe).");
      let pular = null;
      if (modo === "entrada" && meu === 0 && "corredor" in parametrosDoBloco(tipo) && !BLOCOS[tipo].larguraFixa && l.bit()) pular = "corredor";
      const lidos = lerParametros5(l, tipo, pular, ultimos, tabela);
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
  const analise = montarPista(pista, { quantas: 1000, campo: TAMANHO_DO_CAMPO });
  if (!analise.ok) erro(`A pista tem um problema: ${analise.erros[0] ? analise.erros[0].texto : "não dá para correr."}`);
  return { pista, analise };
}
