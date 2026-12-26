// cima/codigo.js — o CÓDIGO DE PISTA (pedido do usuário, 29/11).
//
// Uma pista inteira (nome, autor, tema e todos os blocos) vira um texto curto
// só com letras, números, "-" e "." (até 03/12 era "_" no lugar do "." — o "_"
// é markdown no Discord e estragava o código; os códigos antigos com "_" ainda
// abrem: a leitura troca "_" por "."). Quem faz a pista no editor externo (no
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
// é o número do FORMATO (hoje até 8; ver abaixo). As tabelas TIPOS_1 e PARAMETROS_1 são as
// do formato 1 e NUNCA mudam — mesmo que um bloco ganhe outra barra ou outro
// limite em cima/blocos.js. Mudou o jeito de guardar? Formato 2, com as
// tabelas dele, e o leitor do 1 fica aqui para sempre. Peça nova = entra no
// fim de TIPOS_1 (e em PARAMETROS_1), sem mexer nas que já existem.

import { BLOCOS, TAMANHO_DO_CAMPO, conexoesDoBloco, conectados, emSequencia, encadear, encaixar, montarPista, normalizarGiro, parametrosDoBloco, transformacao } from "./blocos.js";
import { VERSAO_DO_JOGO, ULTIMA_VERSAO_DO_BUMPER_DE_LADO, reboteDaPista } from "./versao.js";
// A VERSÃO QUE VAI NO CÓDIGO (09/12): a da pista — feita até a 2.9 (ou sem
// versão: as salvas de antes, as oficiais) sai como 2.9, para continuar com o
// BUMPER "de lado" em quem abrir; feita depois, a deste jogo. Posta por codificar.
let versaoNoCodigo = VERSAO_DO_JOGO;

// FORMATO 2 (01/12, pinos no meio do Funil): as mesmas tabelas do 1 + a barra
// "pinos" no fim do funil3d (PARAMETROS_2). O código só sai no formato 2 quando
// a pista USA algo que o 1 não guarda (um Funil com pinos); senão continua no
// formato 1, que abre em qualquer versão. A leitura aceita os dois.
export const FORMATO = 9;   // (9: 09/12, o 8 com 3 atalhos — ver FORMATO 9; 3: 01/12, a direção da saída do Funil; 4: 02/12, o Começo: Reto, o comprimento do Começo e corredor acima de 600; 5: 02/12, o código CURTO — ver FORMATO 5; 6: 02/12, o PORTAL — ver FORMATO 6; 7: 03/12, o corredor de 1 bolinha — ver FORMATO 7; 8: 03/12, o código ARITMÉTICO — ver FORMATO 8)
export const MAXIMO_DE_BLOCOS = 200;
export const TAMANHO_DO_NOME = 40;
export const TAMANHO_DO_AUTOR = 25;
const TAMANHO_MAXIMO_DO_CODIGO = 20000;   // letras (200 blocos dão ~1.000; folga para valores fora da barra)
const COORDENADA_MAXIMA = 200000;         // igual a pistas_personalizadas.py

// ---------- As tabelas do FORMATO 1 (nunca mudam) ----------
const TIPOS_1 = ["comeco", "final", "reta", "curva", "zigue", "funil", "salao", "bifurcacao", "arco", "divisao", "juncao",
                 "roleta", "canhao", "funil3d", "turbo_solto", "bumper", "caixa", "turbo", "ligacao", "comeco_reto", "portal", "portal_saida", "salao_pinos", "botao", "porta", "barreira", "freio"];   // (barreira: 26/12, só do 6 para cima, como o botao)   // (botao e porta: 07/12, o BOTÃO + PORTA, só do 6 para cima)   // (ligacao: 01/12, peça nova no fim; comeco_reto: 02/12; portal e portal_saida: 02/12, formato 6; salao_pinos: 04/12, o Salão de pinos novo — ver PARAMETROS_6)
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
                       portal_saida: [["canal", 1, 999, 1, 1], ["velocidade", 20, 100, 10, 50]],
                       // (04/12: o SALÃO DE PINOS NOVO, peça nova no fim — só ela; nenhum código de antes muda.
                       // Como o portal, só sai do 6 para cima: o programa de antes, com ele, diz "atualize")
                       salao_pinos: [["largura", 300, 820, 10, 560], ["comprimento", 200, 1820, 10, 1100], ["entrada", 100, 600, 10, 240], ["saida", 100, 800, 10, 260],
                                     ["corredor", 80, 600, 10, 160], ["pinos", [1, 0], 1]],
                       // (07/12: o BOTÃO + PORTA, peças novas no fim — como o Salão de pinos, só do 6 para cima)
                       botao: [["numero", 1, 999, 1, 1]],
                       porta: [["numero", 1, 999, 1, 1], ["comprimento", 60, 820, 10, 180], ["espessura", 10, 24, 2, 16], ["lado", [1, -1], 1]],
                       // (26/12: a BARREIRA, peça nova no fim — nenhum código de antes muda)
                       barreira: [["comprimento", 100, 600, 10, 200], ["corredor", 80, 600, 10, 160]],
                       // (26/12: o FREIO, idem)
                       freio: [["comprimento", 60, 1500, 10, 220], ["largura", 40, 840, 10, 120], ["velocidade", 10, 100, 10, 40]] };   // (padrão 50: 02/12, pedido do usuário — era 60; o formato 6 ainda não foi lançado)
// FORMATO 7 (03/12, o TAMANHO DE 1 BOLINHA: Reta, Curva, Ligação e Afunilado
// até 40 de largura): o 6 (o código curto, AS MESMAS TABELAS) — o valor abaixo
// da barra já é guardado inteiro (escreverParametros5, "fora da barra"). O
// número novo é só para o programa antigo, que levaria a largura de volta para
// 80/60 sem avisar, dizer "atualize o programa". Só sai no 7 a pista que usa
// corredor abaixo de 80 ou fim do Afunilado abaixo de 60 (`temCorredorFino`);
// o resto continua saindo igual (1–6).
// FORMATO 8 (03/12): os MESMOS dados e tabelas do 7, guardados com o
// codificador aritmético — ver "FORMATO 8" mais abaixo. Novidade depois (peça
// ou barra nova) = entra nas tabelas como sempre; mudar o jeito de guardar = formato 9.
const TABELAS = { 1: PARAMETROS_1, 2: PARAMETROS_2, 3: PARAMETROS_3, 4: PARAMETROS_4, 5: PARAMETROS_4, 6: PARAMETROS_6, 7: PARAMETROS_6, 8: PARAMETROS_6, 9: PARAMETROS_6 };
const temPortal = (blocos) => blocos.some((b) => b.tipo === "portal" || b.tipo === "portal_saida" || b.tipo === "salao_pinos" || b.tipo === "botao" || b.tipo === "porta" || b.tipo === "barreira" || b.tipo === "freio");   // (e o Salão novo, 04/12, e o Botão + Porta, 07/12: só nas tabelas do 6)
const CORREDOR_DO_FORMATO_6 = 80, FIM_DO_AFUNILADO_DO_FORMATO_6 = 60;
// (03/12: também o FUNIL 3D MENOR — bacia abaixo de 600, guardada inteira "fora da barra" como o corredor fino)
const temCorredorFino = (blocos) => blocos.some((b) => (b.params.corredor ?? Infinity) < CORREDOR_DO_FORMATO_6 ||
                                                       (b.tipo === "funil" && (b.params.largura ?? Infinity) < FIM_DO_AFUNILADO_DO_FORMATO_6) ||
                                                       (b.tipo === "funil3d" && (b.params.raio ?? 600) < 600));
const formatoCurto = (blocos) => (temCorredorFino(blocos) ? 7 : temPortal(blocos) ? 6 : 5);
const CORREDOR_DO_FORMATO_3 = 600;
// o menor formato que guarda a pista inteira (os blocos já com os padrões)
function formatoDaPista(blocos) {
  if (blocos.some((b) => b.tipo === "comeco_reto" || (b.tipo === "comeco" && (b.params.comprimento ?? 1500) !== 1500) ||
                         (b.params.corredor ?? 0) > CORREDOR_DO_FORMATO_3)) return 4;
  if (blocos.some((b) => b.tipo === "funil3d" && (b.params.saida || 0) !== 0)) return 3;
  return blocos.some((b) => b.tipo === "funil3d" && (b.params.pinos || 0) !== 0) ? 2 : 1;
}
const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-.";   // ("." era "_" até 03/12)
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
// opcoes.so = "antigo" (formatos 1–4), "curto" (formato 5/6/7) ou "aritmetico" (formato 8): só para os testes; sem isso, o mais curto
export function codificar(pista, autor, opcoes = {}) {
  const nome = limparTexto(pista && pista.nome, TAMANHO_DO_NOME);
  if (!nome) erro(`Nome da pista: até ${TAMANHO_DO_NOME} letras, só letras, números e pontuação simples.`);
  const quem = limparTexto(autor, TAMANHO_DO_AUTOR);
  if (!quem) erro(`Autor: até ${TAMANHO_DO_AUTOR} letras, só letras, números e pontuação simples.`);
  versaoNoCodigo = reboteDaPista(pista) === "espelho" ? VERSAO_DO_JOGO : ULTIMA_VERSAO_DO_BUMPER_DE_LADO;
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
  // (com PORTAL só o formato 6 e com corredor de 1 bolinha só o 7, os dois do jeito curto)
  const formato = formatoCurto(blocos);
  const cascas = cascasDosBlocos(blocos);
  if (opcoes.so === "formato9") { let m = null; for (const modo of modosDaOrdem(blocos)) { const c = tentar9(blocos, con, nome, quem, pista.tema, modo, cascas); if (c && (!m || c.length < m.length)) m = c; } if (!m) erro("O formato 9 não voltou igual."); return m; }
  if (opcoes.so === "aritmetico") { const c = tentar8(blocos, con, nome, quem, pista.tema); if (!c) erro("O formato 8 não voltou igual."); return c; }
  const antigo = opcoes.so === "curto" || formato > 5 ? null : escreverAntigo(blocos, con, nome, quem, pista.tema);
  const curto = opcoes.so === "antigo" && antigo ? null : escrever5(blocos, con, nome, quem, pista.tema, formato);
  const deAntes = !curto || (antigo && antigo.length <= curto.length) ? antigo : curto;
  if (opcoes.so) return deAntes;
  // (o FORMATO 8 só quando é MAIS CURTO — empate = o de antes — e voltou igual)
  const aritmetico = tentar8(blocos, con, nome, quem, pista.tema);
  let melhor = aritmetico && aritmetico.length < deAntes.length ? aritmetico : deAntes;
  // (o FORMATO 9: as ordens, se for MAIS CURTO que todos e voltar igual — ou se o
  // de antes trocaria a ordem de peças que se ENCOSTAM: aí o desenho mudaria, e
  // a mesma pista vale mais que umas letras — ver ordemDoAlvo9)
  let nove = null;
  for (const modo of modosDaOrdem(blocos)) { const c = tentar9(blocos, con, nome, quem, pista.tema, modo, cascas); if (c && (!nove || c.length < nove.length)) nove = c; }
  if (nove && (nove.length < melhor.length || !guardaAOrdem(blocos, melhor, cascas))) melhor = nove;
  return melhor;
}
// A ORDEM dos blocos no código: sempre que der, um bloco encaixado em algum que
// já foi. curto (formato 5): quando nenhum encaixa, vai o mais PERTO da última
// peça solta (as soltas guardam só a distância até a anterior)
function primeiroEncaixe(minhas, delas, i, o, modo) {
  for (let meu = 0; meu < minhas.length; meu++) {
    for (let dele = 0; dele < delas.length; dele++) {
      if (conectados(minhas[meu], delas[dele])) return { i, o, modo, meu, dele };
    }
  }
  return null;
}

function ordemDosBlocos(blocos, con, curto) {
  const lista = [], posto = new Set(), encaixes = [];
  let ultimo = [0, 0];
  while (lista.length < blocos.length) {
    const i = blocos.findIndex((_, k) => !posto.has(k) && encaixes[k]);
    let achou = i < 0 ? null : encaixes[i];
    if (!achou && curto && lista.length) {
      let m = Infinity, q = -1;
      blocos.forEach((b, k) => { if (posto.has(k)) return; const d = Math.hypot(b.x - ultimo[0], b.y - ultimo[1]); if (d < m) { m = d; q = k; } });
      achou = { i: q, solto: true };
    }
    if (!achou) achou = { i: blocos.findIndex((_, k) => !posto.has(k)), solto: true };
    if (achou.solto && Number.isInteger(blocos[achou.i].x) && Number.isInteger(blocos[achou.i].y)) ultimo = [blocos[achou.i].x, blocos[achou.i].y];
    lista.push(achou); posto.add(achou.i);
    // (03/12) Guarda o primeiro encaixe de cada peça. Antes, cada volta
    // refazia as comparações com todas as peças que já estavam no código
    // (200 peças soltas: de 267 para 25 ms).
    const o = lista.length - 1, vizinho = con[achou.i];
    for (let k = 0; k < blocos.length; k++) {
      if (posto.has(k) || encaixes[k]) continue;
      const atual = con[k];
      encaixes[k] = primeiroEncaixe(atual.entradas, vizinho.saidas, k, o, "entrada") ??
        primeiroEncaixe(atual.saidas, vizinho.entradas, k, o, "saida");
    }
  }
  return lista;
}
// Formatos 1–4 (o jeito de sempre)
function escreverAntigo(blocos, con, nome, quem, tema) {
  const formato = formatoDaPista(blocos), tabela = TABELAS[formato];
  const e = new Escritor();
  e.num(formato, 6);
  const [maior, menor] = versaoNoCodigo.split(".").map((x) => Number(x) || 0);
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
  const [maior, menor] = versaoNoCodigo.split(".").map((x) => Number(x) || 0);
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

// ---------- FORMATO 8: o código ARITMÉTICO (03/12) ----------
// Pedido do usuário: "reduzir significativamente o tamanho dos códigos ...
// mantendo absolutamente todas as informações", sem link/servidor. Medido no
// protótipo (testes/codigo-compacto/, ver STATUS.md): ~24% menor nas pistas de
// verdade, nenhuma informação perdida, robusto a códigos falsos.
// Os MESMOS dados e as MESMAS tabelas do 7 (`TABELAS[8]`), na MESMA ordem do
// formato 5 — só que cada bit vai com um RÓTULO (o que ele guarda: "tipo depois
// de reta", "comprimento da reta, bit tal"...) num codificador aritmético
// binário ADAPTATIVO (o princípio do LZMA): cada rótulo conta os 0 e 1 que já
// passaram e o que quase sempre é igual custa bem menos que 1 bit. A leitura
// conta igual, na mesma ordem. Tudo conta INTEIRA (igual em todo navegador).
// Regras (não mudar sem formato novo — um bit fora do lugar embaralha o resto):
//  - os bytes: [8 << 2] + o fluxo aritmético; letras e as 3 de conferência como
//    sempre (o programa antigo lê o 8 e diz "atualize o programa");
//  - FIM EXATO: a leitura tem de usar todos os bytes, nem um a mais nem a menos
//    (cortado ou com lixo no fim = "Código com erro", mesmo com a conferência certa);
//  - POSIÇÃO EXATA do encaixado: a escrita refaz o encaixe como a leitura e, se
//    a conta der diferente do salvo (achado: 1 milésimo em ~0,7% das pistas),
//    guarda a correção (quase sempre "não": ~0 bits);
//  - a escrita LÊ DE VOLTA e confere a pista INTEIRA; não voltou igual = fica o
//    código de antes (`tentar8`). Só sai no 8 quando é o MAIS CURTO.
// O "jeito típico" (começar com contagens aprendidas: −32%) fica PARA DEPOIS
// (decisão do usuário, 03/12): seria outro formato, com a tabela congelada.
export const FORMATO_ARITMETICO = 8;
const BITS_DA_CHANCE = 11, TOTAL_DA_CHANCE = 1 << BITS_DA_CHANCE, TOPO_DO_INTERVALO = 2 ** 24;
// a chance do 0 no rótulo r: (zeros + ½) / (total + 1), em 11 bits (KT)
function chanceDoZero(contas, r) {
  let c = contas.get(r);
  if (!c) contas.set(r, (c = [0, 0]));
  const p = Math.floor(((2 * c[0] + 1) * TOTAL_DA_CHANCE) / (2 * (c[0] + c[1]) + 2));
  return [c, Math.max(16, Math.min(TOTAL_DA_CHANCE - 16, p))];
}
class Escritor8 {
  constructor() { this.contas = new Map(); this.low = 0; this.range = 0xffffffff; this.cache = 0; this.cacheSize = 1; this.out = []; }
  passarBaixo() {
    if (this.low < 0xff000000 || this.low >= 2 ** 32) {
      const vaiUm = this.low >= 2 ** 32 ? 1 : 0;
      let t = this.cache;
      do { this.out.push((t + vaiUm) & 0xff); t = 0xff; } while (--this.cacheSize !== 0);
      this.cache = Math.floor(this.low / 2 ** 24) & 0xff;
    }
    this.cacheSize++;
    this.low = (this.low % 2 ** 24) * 256;
  }
  bit(b, r) {
    const [c, p] = chanceDoZero(this.contas, r), limite = Math.floor(this.range / TOTAL_DA_CHANCE) * p;
    if (!b) this.range = limite; else { this.low += limite; this.range -= limite; }
    c[b ? 1 : 0]++;
    while (this.range < TOPO_DO_INTERVALO) { this.range = (this.range * 256) >>> 0; this.passarBaixo(); }
  }
  num(v, bits, r) { for (let i = bits - 1; i >= 0; i--) this.bit((v >> i) & 1, `${r}#${bits - 1 - i}`); }
  // número da barra em ÁRVORE: cada bit sabe os de cima
  arvore(v, bits, r) { let pre = 1; for (let i = bits - 1; i >= 0; i--) { const b = (v >> i) & 1; this.bit(b, `${r}#${pre}`); pre = pre * 2 + b; } }
  var(v, r) { let k = 0; do { const g = v % 16; v = Math.floor(v / 16); this.num(g, 4, `${r}v${k}`); this.bit(v > 0, `${r}m${k++}`); } while (v > 0); }
  tam(v, r) { const z = v >= 0 ? v * 2 : -v * 2 - 1, n = z ? Math.floor(Math.log2(z)) + 1 : 0; this.num(n, 5, `${r}n`); for (let i = n - 1; i >= 0; i--) this.bit(Math.floor(z / 2 ** i) % 2, `${r}t${n}.${i}`); }
  real5(v, r) { if (Number.isInteger(v)) { this.bit(0, `${r}q`); this.tam(v, r); } else { this.bit(1, `${r}q`); this.tam(Math.round(v * 1000), `${r}f`); } }
  texto6(s, r) { const letras = [...s]; this.num(letras.length, 6, `${r}len`); for (const c of letras) { const i = LETRAS_5.indexOf(c); if (i >= 0) this.num(i, 6, "letra"); else for (const x of new TextEncoder().encode(c)) { this.num(63, 6, "letra"); this.num(x, 8, "byte"); } } }
  fim() { for (let i = 0; i < 5; i++) this.passarBaixo(); return this.out.slice(1); }   // (o 1º byte é sempre 0)
}
class Leitor8 {
  constructor(bytes) { this.b = bytes; this.i = 0; this.contas = new Map(); this.range = 0xffffffff; this.code = 0; for (let k = 0; k < 4; k++) this.code = (this.code * 256 + this.byte()) >>> 0; }
  byte() { const v = this.i < this.b.length ? this.b[this.i] : 0; this.i++; return v; }
  bit(r) {
    if (this.i > this.b.length) erro("Código cortado: copie de novo.");
    const [c, p] = chanceDoZero(this.contas, r), limite = Math.floor(this.range / TOTAL_DA_CHANCE) * p;
    let b;
    if (this.code < limite) { this.range = limite; b = 0; } else { this.code -= limite; this.range -= limite; b = 1; }
    c[b]++;
    while (this.range < TOPO_DO_INTERVALO) { this.range = (this.range * 256) >>> 0; this.code = (this.code * 256 + this.byte()) >>> 0; }
    return b;
  }
  num(bits, r) { let v = 0; for (let k = 0; k < bits; k++) v = v * 2 + this.bit(`${r}#${k}`); return v; }
  arvore(bits, r) { let pre = 1; for (let i = 0; i < bits; i++) pre = pre * 2 + this.bit(`${r}#${pre}`); return pre - (1 << bits); }
  var(r) { let v = 0, m = 1; for (let k = 0; ; k++) { if (k > 8) erro("Código com erro."); v += this.num(4, `${r}v${k}`) * m; m *= 16; if (!this.bit(`${r}m${k}`)) return v; } }
  tam(r) { const n = this.num(5, `${r}n`); let z = 0; for (let i = n - 1; i >= 0; i--) z = z * 2 + this.bit(`${r}t${n}.${i}`); return z % 2 ? -(z + 1) / 2 : z / 2; }
  real5(r) { return this.bit(`${r}q`) ? this.tam(`${r}f`) / 1000 : this.tam(r); }
  texto6(r) {
    const n = this.num(6, `${r}len`), a = [];
    for (let k = 0; k < n; k++) {
      const i = this.num(6, "letra");
      if (i < 63) { a.push(...new TextEncoder().encode(LETRAS_5[i])); continue; }
      const x = this.num(8, "byte"), mais = x >= 0xf0 ? 3 : x >= 0xe0 ? 2 : x >= 0xc0 ? 1 : 0;
      a.push(x);
      for (let j = 0; j < mais; j++) { if (this.num(6, "letra") !== 63) erro("Código com erro."); a.push(this.num(8, "byte")); }
    }
    try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(a)); } catch (e) { return erro("Código com erro."); }
  }
}
const milesimos = (v) => Math.round(v * 1000);
const pula8 = (pular, id) => (Array.isArray(pular) ? pular.includes(id) : id === pular);
function escreverParametros8(e, tipo, p, pular, ultimos, tabela, extra = null) {
  const degraus = extra && extra.degraus;
  const lista = tabela[tipo].filter((c) => !pula8(pular, c[0])), valor = (c) => (p[c[0]] === undefined ? padraoDe(c) : p[c[0]]);
  const chave = `${tipo}/${pular}`, este = JSON.stringify(lista.map(valor)), antes = ultimos.get(chave);
  ultimos.set(chave, este);
  if (antes !== undefined) { e.bit(antes === este, `repete/${tipo}`); if (antes === este) return; }
  const todos = lista.every((c) => valor(c) === padraoDe(c));
  if (lista.length > 1) { e.bit(!todos, `mudou/${tipo}`); if (todos) return; }
  for (const c of lista) {
    const v = valor(c), opcoes = Array.isArray(c[1]) ? c[1] : null, r = `p/${tipo}.${c[0]}`;
    if (v === padraoDe(c)) { e.bit(0, `${r}/d`); continue; }
    e.bit(1, `${r}/d`);
    if (extra && UNICOS_9.has(`${tipo}.${c[0]}`)) { const livre = v === menorLivre(extra.usados, tipo, c[0]); e.bit(livre, `${r}/livre`); if (livre) continue; }
    if (opcoes) { e.num(Math.max(0, opcoes.indexOf(v)), bitsPara(opcoes.length), `${r}/o`); continue; }
    const dg = degraus && degraus[tipo] && degraus[tipo][c[0]];
    if (dg) { const ig = dg.indexOf(v); e.bit(ig < 0, `${r}/foraDoDegrau`); if (ig >= 0) { e.arvore(ig, bitsPara(dg.length), `${r}/g`); continue; } }
    const passos = larguraDaBarra(c), k = (v - c[1]) / c[3], kr = Math.round(k);
    if (Math.abs(k - kr) < 1e-9 && kr >= 0 && kr <= passos) { e.bit(0, `${r}/fora`); e.arvore(kr, bitsPara(passos + 1), `${r}/k`); }
    else { e.bit(1, `${r}/fora`); e.real5(v, `${r}/x`); }
  }
}
function lerParametros8(l, tipo, pular, ultimos, tabela, extra = null) {
  const degraus = extra && extra.degraus;
  const lista = tabela[tipo].filter((c) => !pula8(pular, c[0])), chave = `${tipo}/${pular}`, antes = ultimos.get(chave);
  if (antes && l.bit(`repete/${tipo}`)) return { ...antes };
  const p = {};
  if (lista.length > 1 && !l.bit(`mudou/${tipo}`)) for (const c of lista) p[c[0]] = padraoDe(c);
  else for (const c of lista) {
    const [id] = c, opcoes = Array.isArray(c[1]) ? c[1] : null, r = `p/${tipo}.${id}`;
    if (!l.bit(`${r}/d`)) { p[id] = padraoDe(c); continue; }
    if (extra && UNICOS_9.has(`${tipo}.${id}`) && l.bit(`${r}/livre`)) { p[id] = menorLivre(extra.usados, tipo, id); continue; }
    if (opcoes) { const i = l.num(bitsPara(opcoes.length), `${r}/o`); if (i >= opcoes.length) erro("Código com erro."); p[id] = opcoes[i]; continue; }
    const dg = degraus && degraus[tipo] && degraus[tipo][id];
    if (dg && !l.bit(`${r}/foraDoDegrau`)) { const ig = l.arvore(bitsPara(dg.length), `${r}/g`); if (ig >= dg.length) erro("Código com erro."); p[id] = dg[ig]; continue; }
    const passos = larguraDaBarra(c);
    if (l.bit(`${r}/fora`)) p[id] = l.real5(`${r}/x`);
    else { const k = l.arvore(bitsPara(passos + 1), `${r}/k`); if (k > passos) erro("Código com erro."); p[id] = Number((c[1] + k * c[3]).toFixed(6)); }
    if (!Number.isFinite(p[id]) || Math.abs(p[id]) > 100000) erro("Código com erro.");
  }
  ultimos.set(chave, p);
  return { ...p };
}
function escrever8(blocos, con, nome, quem, tema) {
  const e = new Escritor8(), ultimos = new Map(), tabela = TABELAS[FORMATO_ARITMETICO];
  const [maior, menor] = versaoNoCodigo.split(".").map((x) => Number(x) || 0);
  e.var(maior, "versao"); e.var(menor, "versao");
  e.num(Math.max(0, TEMAS_1.indexOf(tema)), 4, "tema");
  e.texto6(nome, "nome"); e.texto6(quem, "autor");
  e.var(blocos.length, "quantos");
  let ultimo = [0, 0], antes = "nada";
  const ordem = ordemDosBlocos(blocos, con, true);
  ordem.forEach((achou, n) => {
    const b = blocos[achou.i];
    // tipo: os 3 comuns em 2 bits; os outros 2 + 5; o rótulo sabe o tipo de antes
    const rt = `tipo/${antes}`, c = COMUNS_5.indexOf(b.tipo), t = TIPOS_1.indexOf(b.tipo);
    if (c >= 0) e.arvore(c, 2, rt); else { e.arvore(3, 2, rt); e.arvore(t, 5, `${rt}/raro`); }
    antes = b.tipo;
    const simples = !achou.solto && achou.o === n - 1 && achou.modo === "entrada" && achou.meu === 0 && achou.dele === 0;
    e.bit(simples, `simples/${b.tipo}`);
    let pular = null, onde = null;
    if (achou.solto) {
      e.bit(0, `encaixa/${b.tipo}`);
      if (Number.isInteger(b.x) && Number.isInteger(b.y)) { e.bit(0, "inteiro"); e.tam(b.x - ultimo[0], "dx"); e.tam(b.y - ultimo[1], "dy"); ultimo = [b.x, b.y]; }
      else { e.bit(1, "inteiro"); e.real5(b.x, "x"); e.real5(b.y, "y"); }
      const g = b.params.giro || 0;
      if (Number.isInteger(g / 45)) { e.bit(0, `giro45/${b.tipo}`); e.arvore((((g / 45) % 8) + 8) % 8, 3, `giro/${b.tipo}`); }
      else if (Number.isInteger(g) && g > -180 && g <= 180) { e.bit(1, `giro45/${b.tipo}`); e.bit(0, "girograu"); e.num(g + 179, 9, "grau"); }
      else { e.bit(1, `giro45/${b.tipo}`); e.bit(1, "girograu"); e.real5(g, "giroq"); }
    } else {
      const deles = con[ordem[achou.o].i][achou.modo === "entrada" ? "saidas" : "entradas"];
      onde = { modo: achou.modo, meu: achou.meu, k: deles[achou.dele] };
      if (!simples) {
        e.bit(1, `encaixa/${b.tipo}`);
        e.var(n - 1 - achou.o, "quem");
        e.bit(achou.modo === "saida", "modo");
        const meus = con[achou.i][achou.modo === "entrada" ? "entradas" : "saidas"];
        if (meus.length > 1) e.bit(achou.meu, "meu");
        if (deles.length > 1) e.bit(achou.dele, "dele");
      }
      if (achou.modo === "entrada" && achou.meu === 0 && "corredor" in b.params && !BLOCOS[b.tipo].larguraFixa) {
        const igual = Math.abs(b.params.corredor - deles[achou.dele].W) < 1e-9;
        e.bit(igual, `herda/${b.tipo}`);
        if (igual) pular = "corredor";
      }
    }
    escreverParametros8(e, b.tipo, b.params, pular, ultimos, tabela);
    // a POSIÇÃO EXATA do encaixado (ver acima)
    if (onde) {
      const prov = { ...b, params: { ...b.params } };
      encaixar(prov, onde.modo, onde.meu, onde.k);
      const d = [milesimos(b.x) - milesimos(prov.x), milesimos(b.y) - milesimos(prov.y), milesimos(b.params.giro || 0) - milesimos(prov.params.giro || 0)];
      const corrige = d.some((v) => v !== 0);
      e.bit(corrige, "corrige");
      if (corrige) d.forEach((v, q) => e.tam(v, `corr${q}`));
    }
  });
  const bytes = [FORMATO_ARITMETICO << 2, ...e.fim()];
  return paraTexto(bytes) + conferencia(bytes);
}
// A MESMA pista: nome, autor, tema e os MESMOS blocos (tipo, x, y, giro e cada número, exatos; a ordem não conta)
function mesmaPista(blocos, nome, quem, tema, lida, ordem = null) {
  const chave = (b) => JSON.stringify([b.tipo, b.x, b.y, Object.entries({ ...parametrosDoBloco(b.tipo, b.params), giro: normalizarGiro(b.params.giro || 0) }).sort()]);
  if (lida.nome !== nome || lida.autor !== quem || lida.tema !== (TEMAS_1[Math.max(0, TEMAS_1.indexOf(tema))]) || lida.blocos.length !== blocos.length) return false;
  if (ordem) { const a = ordem.map((q) => chave(blocos[q.i])), b = lida.blocos.map(chave); return a.every((x, i) => x === b[i]) && lida.blocos.every((q, i) => q.id === i + 1); }
  const a = blocos.map(chave).sort(), b = lida.blocos.map(chave).sort();
  return a.every((x, i) => x === b[i]);
}
// o 8, só se ele voltar IGUAL (senão null: fica o de antes)
function tentar8(blocos, con, nome, quem, tema) {
  try {
    const codigo = escrever8(blocos, con, nome, quem, tema);
    return mesmaPista(blocos, nome, quem, tema, decodificar(codigo)) ? codigo : null;
  } catch (e) { return null; }
}


// ---------- FORMATO 9: o 8 com 3 ATALHOS (09/12, pedido do usuário: "código menor, a mesma pista") ----------
// O MESMO codificador aritmético e as MESMAS tabelas do 8; muda só o jeito de guardar 3 coisas:
//  1. PEÇA SOLTA: a posição é SEMPRE a distância até a solta ANTERIOR, em milésimos
//     (grupo arrastado junto = o mesmo quebrado em todas = distância inteira, barata);
//     no 8 só as de posição inteira usavam a distância.
//  2. GIRO DA SOLTA: igual a um dos 4 últimos giros (de qualquer peça) = 1 bit + qual.
//  3. LIGAÇÃO com o FIM encaixado na entrada de outra peça: o fim (x, y, giro) não vai —
//     vai QUAL peça e QUAL entrada (no fim do código, com a correção em milésimos, quase
//     sempre "não"); a leitura refaz o fim pela entrada dela (a conta do apontarLigacao).
//     Vale só se nenhuma peça for encaixada na saída dela e ela não for encaixada pela saída.
// A ORDEM dos blocos tem 3 jeitos (`modo` 0 = a do 8; 1 = não encaixar peça na saída de
// Ligação, a não ser outra Ligação; 2 = nunca pela saída de Ligação): o `codificar` faz
// os 3 e fica com o mais curto — a leitura não precisa saber qual. Regras do 8 valem
// (FIM EXATO, lê de volta e confere a pista inteira, só sai quando é o MAIS CURTO).
// NUNCA mudar rótulos/ordem do 9 (jeito novo = formato 10, com o leitor do 9 mantido).
export const FORMATO_9 = 9, GIROS_LEMBRADOS = 4;
// OS DEGRAUS DAS BARRAS do editor (os de 09/12, CONGELADOS aqui: mudar os DEGRAUS de
// blocos.js NÃO muda esta tabela — senão os códigos 9 abririam diferente). Valor num
// degrau = 1 bit + qual degrau; fora de um degrau = o jeito do 8 (a barra ou o número).
// NÚMEROS SEM REPETIÇÃO (cada peça tem o seu: 1, 2, 3...): "o menor que ainda não foi usado" = 1 bit
const UNICOS_9 = new Set(["portal.numero", "portal_saida.canal", "botao.numero", "porta.numero"]);
const menorLivre = (usados, tipo, id) => { const u = usados.get(`${tipo}.${id}`); let k = 1; while (u && u.has(k)) k++; return k; };
const anotarUnicos = (usados, tipo, p) => { for (const chave of UNICOS_9) { const [t, id] = chave.split("."); if (t !== tipo) continue; if (!usados.has(chave)) usados.set(chave, new Set()); usados.get(chave).add(p[id]); } };
const DEGRAUS_9 = {
  comeco: { comprimento: [300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 2900, 3000] },
  comeco_reto: { comprimento: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 2900, 3000] },
  reta: { comprimento: [60, 400, 740, 1080, 1420, 1760, 2100, 2440, 2780], corredor: [40, 80, 100, 160, 200, 260, 320, 400, 480, 560, 640, 720, 800] },
  curva: { raio: [150, 240, 330, 420, 510, 600, 690, 780, 870, 960, 1050, 1140, 1230, 1320, 1410, 1500], corredor: [40, 80, 100, 160, 200, 260, 320, 400, 480, 560, 640, 720, 800] },
  funil: { comprimento: [60, 180, 300, 420, 540, 660, 780, 900, 1020, 1140, 1260, 1380, 1500, 1620, 1740, 1860, 1980], largura: [40, 60, 100, 140, 180, 220, 260, 300, 340, 380, 420, 460, 500, 540, 580] },
  salao: { largura: [300, 430, 560, 690, 820, 950, 1080, 1210, 1340], comprimento: [200, 380, 560, 740, 920, 1100, 1280, 1460, 1640, 1820, 2000, 2180, 2360, 2540, 2720, 2900] },
  salao_pinos: { largura: [300, 430, 560, 690, 820], comprimento: [200, 380, 560, 740, 920, 1100, 1280, 1460, 1640, 1820] },
  bifurcacao: { comprimento: [300, 500, 700, 900, 1100, 1300, 1500, 1700, 1820], ilha: [40, 80, 120, 160, 200, 240, 280, 320, 360, 400, 440, 480, 520, 540] },
  roleta: { raio: [180, 250, 320, 390, 460, 530, 600, 670], voltas: [20, 70, 120, 170, 220, 270, 320, 370], folga: [0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.7, 1.9, 2.1, 2.3, 2.5, 2.7, 2.9] },
  canhao: { distancia: [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600] },
  funil3d: { mira: [-100, -75, -50, -25, 0, 25, 50, 75, 100], raio: [300, 400, 500, 600] },
  turbo_solto: { comprimento: [60, 220, 380, 540, 700, 860, 1020, 1180, 1340, 1500], largura: [68, 128, 188, 248, 308, 368, 428, 488, 548, 608, 668, 728, 788], forca: [4, 8, 12, 16, 20, 24, 28, 32, 36, 40] },
  bumper: { raio: [20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120], forca: [6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30] },
  caixa: { lado: [40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200] },
  porta: { comprimento: [60, 100, 120, 180, 220, 280, 340, 420, 500, 580, 660, 740, 820], espessura: [10, 16, 24] },
  barreira: { comprimento: [100, 200, 300, 400, 500, 600], corredor: [40, 80, 100, 160, 200, 260, 320, 400, 480, 560, 640, 720, 800] },
  freio: { comprimento: [60, 140, 220, 300, 380, 460, 540, 620, 700, 780, 860, 940, 1020, 1100, 1180, 1260, 1340, 1420, 1500], largura: [40, 80, 120, 160, 200, 240, 280, 320, 360, 400, 440, 480, 520, 560, 600, 640, 680, 720, 760, 800, 840] }
};
const FIM_DA_LIGACAO = ["fim_x", "fim_y", "fim_giro"];
// o fim da Ligação L que cai exatamente na conexão k (a conta do apontarLigacao do editor)
function fimPeloAlvo(L, k) {
  const T = transformacao(L), c = Math.cos(-T.angulo), s = Math.sin(-T.angulo);
  const fx = (k.p[0] - T.x) * c - (k.p[1] - T.y) * s, fy = (k.p[0] - T.x) * s + (k.p[1] - T.y) * c;
  let g = normalizarGiro(((k.t - T.angulo) * 180) / Math.PI); if (g > 180) g -= 360;
  return [fx, fy, g];
}
// o giro do fim da Ligação SOLTA no editor (a conta do apontarLigacao sem alvo): sai do x e y do fim
function giroPeloFim(x, y) { let g = normalizarGiro((Math.atan2(y, Math.max(1, x)) * 2 * 180) / Math.PI); if (g > 180) g -= 360; return Math.max(-180, Math.min(180, g)); }
// as BASES da posição da solta (em milésimos): as 4 últimas soltas + a última de posição inteira
const POSICOES_LEMBRADAS = 16;
const basesDaSolta = (ultimas, inteira) => [...ultimas, inteira];
const lembrarPosicao = (ultimas, m) => { ultimas.unshift(m); if (ultimas.length > POSICOES_LEMBRADAS) ultimas.pop(); };
// as 8 últimas DISTÂNCIAS entre soltas seguidas (grupo copiado = a mesma distância de novo)
const DISTANCIAS_LEMBRADAS = 8;
const lembrarDistancia = (lista, d) => { const i = lista.findIndex((q) => q[0] === d[0] && q[1] === d[1]); if (i >= 0) lista.splice(i, 1); lista.unshift(d); if (lista.length > DISTANCIAS_LEMBRADAS) lista.pop(); };
const lembrarGiro = (lista, g) => { const i = lista.indexOf(g); if (i >= 0) lista.splice(i, 1); lista.unshift(g); if (lista.length > GIROS_LEMBRADOS) lista.pop(); };
function ordemDosBlocos9(blocos, con, modo) {
  if (modo === 0) return ordemDosBlocos(blocos, con, true);   // (a MESMA ordem do 8: guardar a ordem custa ~0)
  const lista = [], posto = new Set(), encaixes = [], pontas = [];
  let ultimo = [0, 0];
  const evita = (i, j, m) => (modo >= 1 && m === "entrada" && blocos[j].tipo === "ligacao" && (modo === 2 || blocos[i].tipo !== "ligacao")) ||
    (modo === 2 && m === "saida" && blocos[i].tipo === "ligacao") || (modo === 3 && m === "saida");
  while (lista.length < blocos.length) {
    const primeiro = blocos.findIndex((_, i) => !posto.has(i) && encaixes[i]);
    let achou = primeiro < 0 ? null : encaixes[primeiro];
    // Travou: primeiro a peça em que uma Ligação já posta termina.
    if (!achou) {
      const i = blocos.findIndex((_, k) => !posto.has(k) && pontas[k]);
      if (i >= 0) achou = { i, solto: true };
    }
    if (!achou && lista.length) {
      let m = Infinity, q = -1;
      blocos.forEach((b, k) => { if (posto.has(k)) return; const d = Math.hypot(b.x - ultimo[0], b.y - ultimo[1]); if (d < m) { m = d; q = k; } });
      achou = { i: q, solto: true };
    }
    if (!achou) achou = { i: blocos.findIndex((_, k) => !posto.has(k)), solto: true };
    if (achou.solto) ultimo = [blocos[achou.i].x, blocos[achou.i].y];
    const j = achou.i, o = lista.length;
    lista.push(achou); posto.add(j);
    // Só a peça nova pode dar o primeiro encaixe a quem ainda não tem.
    // A ponta da Ligação vale como solta mesmo quando evita recusa a entrada.
    for (let i = 0; i < blocos.length; i++) {
      if (posto.has(i) || encaixes[i]) continue;
      if (!evita(i, j, "entrada")) encaixes[i] = primeiroEncaixe(con[i].entradas, con[j].saidas, i, o, "entrada");
      if (!encaixes[i] && !evita(i, j, "saida")) encaixes[i] = primeiroEncaixe(con[i].saidas, con[j].entradas, i, o, "saida");
      if (blocos[j].tipo === "ligacao" && blocos[i].tipo !== "ligacao" &&
          con[i].entradas.some(k => conectados(k, con[j].saidas[0]))) pontas[i] = true;
    }
  }
  return lista;
}
function escrever9(blocos, con, nome, quem, tema, ordem, alvo) {
  const e = new Escritor8(), ultimos = new Map(), tabela = TABELAS[FORMATO_9];
  const [maior, menor] = versaoNoCodigo.split(".").map((x) => Number(x) || 0);
  e.var(maior, "versao"); e.var(menor, "versao");
  e.num(Math.max(0, TEMAS_1.indexOf(tema)), 4, "tema");
  e.texto6(nome, "nome"); e.texto6(quem, "autor");
  e.var(blocos.length, "quantos");
  const lugar = new Map(ordem.map((a, n) => [a.i, n]));
  // as Ligações com o fim pelo alvo (atalho 3)
  const pelaPonta = new Map();
  ordem.forEach((a, n) => {
    if (blocos[a.i].tipo !== "ligacao" || (!a.solto && a.modo === "saida")) return;
    if (ordem.some((x) => !x.solto && x.o === n && x.modo === "entrada")) return;
    const s = con[a.i].saidas[0];
    let alvo = null;
    blocos.forEach((_, j) => { if (!alvo && j !== a.i) con[j].entradas.forEach((k, m) => { if (!alvo && conectados(k, s)) alvo = { j, m }; }); });
    if (alvo) pelaPonta.set(n, { t: lugar.get(alvo.j), m: alvo.m, j: alvo.j });
  });
  const padrao = parametrosDoBloco("ligacao"), giros = [], ultimas = [], distancias = [], extra = { degraus: DEGRAUS_9, usados: new Map() };
  let inteira = [0, 0], antes = "nada";
  ordem.forEach((achou, n) => {
    const b = blocos[achou.i];
    const rt = `tipo/${antes}`, c = COMUNS_5.indexOf(b.tipo), t = TIPOS_1.indexOf(b.tipo);
    if (c >= 0) e.arvore(c, 2, rt); else { e.arvore(3, 2, rt); e.arvore(t, 5, `${rt}/raro`); }
    antes = b.tipo;
    const simples = !achou.solto && achou.o === n - 1 && achou.modo === "entrada" && achou.meu === 0 && achou.dele === 0;
    e.bit(simples, `simples/${b.tipo}`);
    let pular = [], onde = null;
    if (achou.solto) {
      e.bit(0, `encaixa/${b.tipo}`);
      const mx = milesimos(b.x), my = milesimos(b.y);
      if (mx / 1000 !== b.x || my / 1000 !== b.y) throw new Error("posição com mais de 3 casas");
      // a base que dá distância INTEIRA (a mais perto); nenhuma = a distância quebrada até a última solta
      // (bases: as 16 últimas soltas + a última inteira; a 1ª = a última solta)
      const bases = basesDaSolta(ultimas, inteira);
      let rb = -1, rd = -1;
      for (let j = 0; j < ultimas.length && rb < 0; j++) for (let k = 0; k < distancias.length && rb < 0; k++) if (ultimas[j][0] + distancias[k][0] === mx && ultimas[j][1] + distancias[k][1] === my) { rb = j; rd = k; }
      e.bit(rb >= 0, "mesmaDist");
      let usada;
      if (rb >= 0) { e.arvore(rb, 4, "deQuem"); e.arvore(rd, 3, "qualDist"); usada = bases[rb]; }
      else {
        let qual = -1, perto = Infinity;
        bases.forEach((q, k) => { const dx = mx - q[0], dy = my - q[1], d = Math.abs(dx) + Math.abs(dy); if (dx % 1000 === 0 && dy % 1000 === 0 && d < perto) { perto = d; qual = k; } });
        if (qual >= 0) { e.bit(0, "inteiro"); e.arvore(qual, 5, "base"); e.tam((mx - bases[qual][0]) / 1000, "dx"); e.tam((my - bases[qual][1]) / 1000, "dy"); usada = bases[qual]; }
        else { usada = bases[0]; e.bit(1, "inteiro"); e.tam(mx - usada[0], "dxf"); e.tam(my - usada[1], "dyf"); }
      }
      if (ultimas.length) lembrarDistancia(distancias, [mx - usada[0], my - usada[1]]);
      lembrarPosicao(ultimas, [mx, my]);
      if (mx % 1000 === 0 && my % 1000 === 0) inteira = [mx, my];
      const g = b.params.giro || 0, r = giros.indexOf(normalizarGiro(g));
      e.bit(r >= 0, `giroRep/${b.tipo}`);
      if (r >= 0) e.arvore(r, 2, "giroQual");
      else if (!Number.isInteger(g / 45) && Number.isInteger((g - 30) / 45)) { e.bit(1, `giro30/${b.tipo}`); e.arvore(((((g - 30) / 45) % 8) + 8) % 8, 3, `giroP/${b.tipo}`); }
      else if ((e.bit(0, `giro30/${b.tipo}`), Number.isInteger(g / 45))) { e.bit(0, `giro45/${b.tipo}`); e.arvore((((g / 45) % 8) + 8) % 8, 3, `giro/${b.tipo}`); }
      else if (Number.isInteger(g) && g > -180 && g <= 180) { e.bit(1, `giro45/${b.tipo}`); e.bit(0, "girograu"); e.num(g + 179, 9, "grau"); }
      else { e.bit(1, `giro45/${b.tipo}`); e.bit(1, "girograu"); e.real5(g, "giroq"); }
    } else {
      const deles = con[ordem[achou.o].i][achou.modo === "entrada" ? "saidas" : "entradas"];
      onde = { modo: achou.modo, meu: achou.meu, k: deles[achou.dele] };
      if (!simples) {
        e.bit(1, `encaixa/${b.tipo}`);
        e.var(n - 1 - achou.o, "quem");
        e.bit(achou.modo === "saida", "modo");
        const meus = con[achou.i][achou.modo === "entrada" ? "entradas" : "saidas"];
        if (meus.length > 1) e.bit(achou.meu, "meu");
        if (deles.length > 1) e.bit(achou.dele, "dele");
      }
      if (achou.modo === "entrada" && achou.meu === 0 && "corredor" in b.params && !BLOCOS[b.tipo].larguraFixa) {
        const igual = Math.abs(b.params.corredor - deles[achou.dele].W) < 1e-9;
        e.bit(igual, `herda/${b.tipo}`);
        if (igual) pular.push("corredor");
      }
    }
    if (b.tipo === "ligacao" && (achou.solto || achou.modo === "entrada")) {
      e.bit(pelaPonta.has(n), "pelaPonta");
      if (pelaPonta.has(n)) pular.push(...FIM_DA_LIGACAO);
    }
    if (b.tipo === "ligacao" && !pelaPonta.has(n)) {
      const conta = giroPeloFim(b.params.fim_x, b.params.fim_y) === b.params.fim_giro;
      e.bit(conta, "giroPeloFim");
      if (conta) pular.push("fim_giro");
    }
    escreverParametros8(e, b.tipo, b.params, pular.length ? pular : null, ultimos, tabela, extra);
    anotarUnicos(extra.usados, b.tipo, parametrosDoBloco(b.tipo, b.params));
    if (onde) {
      const prov = { ...b, params: { ...b.params } };
      if (pelaPonta.has(n)) for (const id of FIM_DA_LIGACAO) prov.params[id] = padrao[id];
      encaixar(prov, onde.modo, onde.meu, onde.k);
      const d = [milesimos(b.x) - milesimos(prov.x), milesimos(b.y) - milesimos(prov.y), milesimos(b.params.giro || 0) - milesimos(prov.params.giro || 0)];
      const corrige = d.some((v) => v !== 0);
      e.bit(corrige, "corrige");
      if (corrige) d.forEach((v, q) => e.tam(v, `corr${q}`));
    }
    lembrarGiro(giros, normalizarGiro(b.params.giro || 0));
  });
  // no FIM: o alvo de cada Ligação pela ponta (e a correção do fim, em milésimos)
  for (const [n, a] of pelaPonta) {
    const L = blocos[ordem[n].i];
    e.tam(a.t - n, "alvo");
    if (con[a.j].entradas.length > 1) e.var(a.m, "alvoK");
    const conta = fimPeloAlvo(L, con[a.j].entradas[a.m]);
    const d = FIM_DA_LIGACAO.map((id, q) => {
      const v = L.params[id];
      if (milesimos(v) / 1000 !== v) throw new Error("fim com mais de 3 casas");
      return milesimos(v) - milesimos(conta[q]);
    });
    const corrige = d.some((v) => v !== 0);
    e.bit(corrige, "fimCorrige");
    if (corrige) d.forEach((v, q) => e.tam(v, `fimCorr${q}`));
  }
  // a ORDEM das peças na pista lida (a ordem muda o desenho de peças sobrepostas):
  // `alvo` = a do editor entre as peças que se ENCOSTAM no desenho (ordemDoAlvo9);
  // para cada uma dela, quantas da ordem deste código ela pula (quase sempre 0)
  const restam = ordem.map((a) => a.i);
  for (const i of alvo) {
    const k = restam.indexOf(i);
    e.bit(k > 0, "ordem");
    if (k > 0) e.var(k - 1, "pulo");
    restam.splice(k, 1);
  }
  const bytes = [FORMATO_9 << 2, ...e.fim()];
  return paraTexto(bytes) + conferencia(bytes);
}
const modosDaOrdem = (blocos) => (blocos.some((b) => b.tipo === "ligacao") ? [0, 1, 2, 3] : [0]);
function tentar9(blocos, con, nome, quem, tema, modo, cascas = cascasDosBlocos(blocos)) {
  try {
    const ordem = ordemDosBlocos9(blocos, con, modo);
    const alvo = ordemDoAlvo9(blocos, ordem, cascas);
    const codigo = escrever9(blocos, con, nome, quem, tema, ordem, alvo);
    return mesmaPista(blocos, nome, quem, tema, decodificar(codigo), alvo.map((i) => ({ i }))) ? codigo : null;
  } catch (e) { return null; }
}

// A ORDEM DO EDITOR SÓ ONDE ELA APARECE (09/12, pedido do usuário): a ordem dos
// blocos decide quem é pintado por cima quando dois se sobrepõem. A pista lida
// mantém a ordem do editor (a da lista) entre cada par de peças que se ENCOSTAM
// no desenho (cascas a menos de MARGEM_DA_ORDEM); entre as outras, a que custa
// menos no código (a ordem dele). Só o ESCRITOR faz essa conta: o leitor só lê
// os pulos (a conta pode mudar no futuro sem estragar nenhum código).
const MARGEM_DA_ORDEM = 80;
// a casca convexa de cada bloco no mundo (chão, paredes, postes, peças), ou null
function cascasDosBlocos(blocos) {
  let pista;
  try { pista = montarPista({ blocos: blocos.map((b, k) => ({ ...b, id: k + 1 })) }, { lados: false, encontros: false }).pista; } catch (e) { return null; }
  if (!pista || !pista.zonas) return null;
  const pts = blocos.map(() => []), por = (id) => pts[id - 1];
  const circ = (q, [x, y], r) => { if (q) q.push([x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]); };
  for (const z of pista.zonas) por(z.bloco)?.push(...z.poligono);
  pista.paredes.forEach((w, k) => por(pista.blocoDaParede[k])?.push([w[0], w[1]], [w[2], w[3]]));
  pista.postes.forEach(([x, y, r], k) => circ(por(pista.blocoDoPoste[k]), [x, y], r));
  pista.obstaculos.forEach((o, k) => por(pista.blocoDoObstaculo[k])?.push(...o));
  // Os pisos já entraram pelas zonas (pronta da Tartaruga exclui só as de força).
  for (const t of pista.turbos) por(t.bloco)?.push(...t.poligono);
  for (const f of pista.freios) por(f.bloco)?.push(...f.poligono);
  for (const u of pista.bumpers) circ(por(u.bloco), u.centro, u.raio);
  for (const c of pista.caixas) circ(por(c.bloco), c.centro, c.lado * 1.5 + 30);   // (a caixa desenhada: lado em relevo e sombra — desenharCaixas)
  for (const f of pista.funis) { circ(por(f.bloco), f.centro, f.raio); circ(por(f.bloco), f.boca, 200); }
  for (const r of pista.rotores) circ(por(r.bloco), r.centro, r.raio || 300);
  for (const c of pista.canhoes) {
    const q = por(c.bloco); if (!q) continue;
    q.push(c.de, [c.gatilho[0], c.gatilho[1]], [c.gatilho[2], c.gatilho[3]]);
    // (o voo e a MARCA DO POUSO, pintada no chão de quem está lá — desenharPouso)
    const L = (Number(c.velocidade) || 0) * 30 * (Number(c.duracao) || 0);
    if (Number.isFinite(L)) circ(q, [c.de[0] + c.dir[0] * L, c.de[1] + c.dir[1] * L], 420);
  }
  for (const s of pista.saidasDePortal) circ(por(s.bloco), s.centro, s.W);
  for (const p of pista.portais) circ(por(p.bloco), p.centro, p.W);
  for (const u of pista.botoes) circ(por(u.bloco), u.centro, u.raio);
  for (const q of pista.portas) circ(por(q.bloco), q.centro, q.comprimento);
  return pts.map((q, k) => (q.length ? casca(q) : casca([[blocos[k].x, blocos[k].y]])));
}
// casca convexa (cadeia monótona), crescida em MARGEM_DA_ORDEM / 2 pelo teste
function casca(pts) {
  let p = pts.map(([x, y]) => [Number(x) || 0, Number(y) || 0]);
  const cruz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  // Akl–Toussaint: descarte só o interior estrito do quadrilátero
  // dos extremos. Na dúvida (borda ou quase colinear), deixe para a cadeia.
  if (p.length >= 32) {
    let esq = p[0], dir = esq, baixo = esq, alto = esq;
    for (const q of p) {
      if (q[0] < esq[0]) esq = q;
      if (q[0] > dir[0]) dir = q;
      if (q[1] < baixo[1]) baixo = q;
      if (q[1] > alto[1]) alto = q;
    }
    const folga = 1e-10 * Math.max(1, dir[0] - esq[0], alto[1] - baixo[1]) ** 2;
    p = p.filter((q) => !(cruz(esq, baixo, q) > folga && cruz(baixo, dir, q) > folga &&
                         cruz(dir, alto, q) > folga && cruz(alto, esq, q) > folga));
  }
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const baixo = [], cima = [];
  for (const q of p) { while (baixo.length >= 2 && cruz(baixo.at(-2), baixo.at(-1), q) <= 0) baixo.pop(); baixo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (cima.length >= 2 && cruz(cima.at(-2), cima.at(-1), q) <= 0) cima.pop(); cima.push(q); }
  return baixo.slice(0, -1).concat(cima.slice(0, -1));
}
// Para cada normal, a projeção da própria casca vale para todos os pares.
// Prepare o eixo só quando chegar a vez dele no teste de separação.
function separa(p, outra, eixos) {
  for (let i = 0; i < p.length; i++) {
    let eixo = eixos[i];
    if (!eixo) {
      const a = p[i], b = p[(i + 1) % p.length];
      let nx = b[1] - a[1], ny = a[0] - b[0]; const m = Math.hypot(nx, ny);
      if (!m) continue;
      nx /= m; ny /= m;
      let min = Infinity, max = -Infinity;
      for (const q of p) { const v = q[0] * nx + q[1] * ny; if (v < min) min = v; if (v > max) max = v; }
      eixo = eixos[i] = { nx, ny, min, max };
    }
    let min = Infinity, max = -Infinity;
    for (const q of outra) {
      const v = q[0] * eixo.nx + q[1] * eixo.ny;
      if (v < min) min = v;
      if (v > max) max = v;
      if (min <= eixo.max + MARGEM_DA_ORDEM && eixo.min <= max + MARGEM_DA_ORDEM) break;
    }
    if (eixo.min > max + MARGEM_DA_ORDEM || min > eixo.max + MARGEM_DA_ORDEM) return true;
  }
  return false;
}
// os pares [i, j] (i antes de j na lista do editor) que se encostam no desenho
function paresQueSeEncostam(cascas) {
  const n = cascas.length, pares = [], eixos = cascas.map(() => []);
  const caixa = cascas.map((c) => { let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity; for (const [x, y] of c) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); } return [x1, y1, x2, y2]; });
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const A = caixa[i], B = caixa[j], M = MARGEM_DA_ORDEM;
    if (A[0] > B[2] + M || B[0] > A[2] + M || A[1] > B[3] + M || B[1] > A[3] + M) continue;
    if (!separa(cascas[i], cascas[j], eixos[i]) && !separa(cascas[j], cascas[i], eixos[j])) pares.push([i, j]);
  }
  return pares;
}
const paresGuardados = new WeakMap();   // (a conta é a mesma para todas as ordens tentadas)
const paresDe = (cascas) => { let p = paresGuardados.get(cascas); if (!p) { p = paresQueSeEncostam(cascas); paresGuardados.set(cascas, p); } return p; };
// o código lido mantém a ordem do editor entre as peças que se encostam?
function guardaAOrdem(blocos, codigo, cascas) {
  if (!cascas) return false;
  let lida; try { lida = decodificar(codigo); } catch (e) { return false; }
  const chave = (b) => JSON.stringify([b.tipo, b.x, b.y, Object.entries({ ...parametrosDoBloco(b.tipo, b.params), giro: normalizarGiro(b.params.giro || 0) }).sort()]);
  const onde = new Map();
  lida.blocos.forEach((b, k) => { const c = chave(b); if (!onde.has(c)) onde.set(c, []); onde.get(c).push(k); });
  const pos = blocos.map((b) => { const l = onde.get(chave(b)); return l && l.length ? l.shift() : -1; });
  if (pos.some((k) => k < 0)) return false;
  if (correntesDaOrdem(blocos).some(([i, j]) => pos[i] > pos[j])) return false;
  return paresDe(cascas).every(([i, j]) => pos[i] < pos[j] || chave(blocos[i]) === chave(blocos[j]));
}
// os grupos que ficam TODOS na ordem do editor, perto ou longe: as peças de PISTA
// (o desenho junta os caminhos delas e deixa o pincel de uma para a outra) e,
// entre as soltas, cada um dos GRUPOS_EM_ORDEM (a sombra delas é pintada junta)
const GRUPOS_EM_ORDEM = [];   // (medido 09/12: caixas +78 letras por 2 px de sombra; bumpers +90 só pela miniatura — ficaram de fora)
function correntesDaOrdem(blocos) {
  const ultimo = new Map(), pares = [];
  blocos.forEach((b, k) => {
    const def = BLOCOS[b.tipo], g = !def ? null : !def.solto ? "pista" : GRUPOS_EM_ORDEM.includes(b.tipo) ? b.tipo : null;
    if (g === null) return;
    if (ultimo.has(g)) pares.push([ultimo.get(g), k]);
    ultimo.set(g, k);
  });
  return pares;
}
// a ordem que a pista lida terá (índices da lista): a do editor entre as que se
// encostam, e a do código (ordem) no resto — sem cascas, a lista inteira
function ordemDoAlvo9(blocos, ordem, cascas) {
  const n = blocos.length;
  if (!cascas) return blocos.map((_, k) => k);
  const falta = new Array(n).fill(0), depois = blocos.map(() => []);
  for (const [i, j] of paresDe(cascas)) { depois[i].push(j); falta[j]++; }   // (i vem antes de j no editor)
  // as peças de PISTA (não soltas) todas na ordem do editor: o desenho delas
  // junta caminhos e deixa o pincel de uma para a outra (a ordem aparece mesmo longe)
  for (const [i, j] of correntesDaOrdem(blocos)) { depois[i].push(j); falta[j]++; }
  const naOrdem = ordem.map((a) => a.i), feito = new Uint8Array(n), alvo = [];
  while (alvo.length < n) {
    const i = naOrdem.find((k) => !feito[k] && falta[k] === 0);
    feito[i] = 1; alvo.push(i);
    for (const j of depois[i]) falta[j]--;
  }
  return alvo;
}


// ---------- Código → pista ----------
// Devolve {nome, autor, tema, modo: "cima", blocos, versao (do jogo, ex. "1.0")}
// ou levanta ErroDeCodigo. Espaços e quebras de linha (do formulário) são ignorados.
export function decodificar(texto) {
  if (typeof texto !== "string") erro("Cole um código.");
  if (texto.length > TAMANHO_MAXIMO_DO_CODIGO * 2) erro("Código grande demais.");
  // (o "_" dos códigos de antes de 03/12 vale como o "." de agora)
  const limpo = texto.replace(/\s+/g, "").replace(/_/g, ".");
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
  if (formato === FORMATO_ARITMETICO) return ler8(bytes);
  if (formato === FORMATO_9) return ler8(bytes, FORMATO_9);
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
  return { nome, autor, tema, modo: "cima", blocos, versao, jogo: versao };
}

// A leitura do FORMATO 8 (o aritmético; ver escrever8). Os MESMOS limites do 5
// e o FIM EXATO; erro depois de uma versão mais nova = "atualize o programa"
function ler8(bytes, formato = FORMATO_ARITMETICO) {
  if ((bytes[0] & 3) !== 0) erro("Código com erro.");
  const fluxo = bytes.subarray(1), l = new Leitor8(fluxo), tabela = TABELAS[formato];
  const maior = l.var("versao"), menor = l.var("versao"), versao = `${maior}.${menor}`;
  const [meuMaior, meuMenor] = VERSAO_DO_JOGO.split(".").map((x) => Number(x) || 0);
  const maisNova = maior > meuMaior || (maior === meuMaior && menor > meuMenor);
  try {
    const pista = formato === FORMATO_9 ? lerCorpo9(l, versao, tabela) : lerCorpo8(l, versao, tabela);
    if (l.i !== fluxo.length) erro("Código com erro: alguma letra não confere. Copie de novo.");   // (o FIM EXATO)
    return pista;
  } catch (e) {
    if (maisNova && e instanceof ErroDeCodigo) erro(`Pista feita na v${versao} (mais nova que esta, v${VERSAO_DO_JOGO}): atualize o programa.`);
    throw e;
  }
}
function lerCorpo8(l, versao, tabela) {
  const tema = TEMAS_1[l.num(4, "tema")] || "classico";
  const nome = limparTexto(l.texto6("nome"), TAMANHO_DO_NOME), autor = limparTexto(l.texto6("autor"), TAMANHO_DO_AUTOR);
  if (!nome || !autor) erro("Nome ou autor com letras que não podem.");
  const n = l.var("quantos");
  if (n < 1) erro("A pista não tem blocos.");
  if (n > MAXIMO_DE_BLOCOS) erro(`No máximo ${MAXIMO_DE_BLOCOS} blocos.`);
  const blocos = [], ultimos = new Map(), noCampo = (b) => { if (!(Math.abs(b.x) <= COORDENADA_MAXIMA && Math.abs(b.y) <= COORDENADA_MAXIMA)) erro("Bloco fora do campo."); };
  let ultimo = [0, 0], antes = "nada";
  for (let id = 1; id <= n; id++) {
    const rt = `tipo/${antes}`, c = l.arvore(2, rt);
    const tipo = c < 3 ? COMUNS_5[c] : TIPOS_1[l.arvore(5, `${rt}/raro`)];
    if (!tipo || !BLOCOS[tipo] || !tabela[tipo]) erro("Código com um bloco desconhecido.");
    antes = tipo;
    const b = { id, tipo, x: 0, y: 0, espelhado: false, params: {} };
    const simples = l.bit(`simples/${tipo}`);
    if (!simples && !l.bit(`encaixa/${tipo}`)) {
      if (!l.bit("inteiro")) { b.x = ultimo[0] + l.tam("dx"); b.y = ultimo[1] + l.tam("dy"); ultimo = [b.x, b.y]; }
      else { b.x = l.real5("x"); b.y = l.real5("y"); }
      noCampo(b);
      const g = !l.bit(`giro45/${tipo}`) ? l.arvore(3, `giro/${tipo}`) * 45 : !l.bit("girograu") ? l.num(9, "grau") - 179 : l.real5("giroq");
      if (!Number.isFinite(g) || Math.abs(g) > 100000) erro("Código com erro.");
      b.params = { ...parametrosDoBloco(tipo, lerParametros8(l, tipo, null, ultimos, tabela)), giro: normalizarGiro(g) };
    } else {
      let j = blocos.length - 1, modo = "entrada", meu = 0, dele = 0;
      if (!simples) { j = blocos.length - 1 - l.var("quem"); modo = l.bit("modo") ? "saida" : "entrada"; }
      if (j < 0) erro("Código com erro (encaixe).");
      if (!simples) {
        const meus = conexoesDoBloco({ ...b, params: parametrosDoBloco(tipo) })[modo === "entrada" ? "entradas" : "saidas"].length;
        const d = conexoesDoBloco(blocos[j])[modo === "entrada" ? "saidas" : "entradas"].length;
        meu = meus > 1 ? l.bit("meu") : 0; dele = d > 1 ? l.bit("dele") : 0;
        if (meu >= meus) erro("Código com erro (encaixe).");
      }
      const deles = conexoesDoBloco(blocos[j])[modo === "entrada" ? "saidas" : "entradas"];
      if (!deles[dele]) erro("Código com erro (encaixe).");
      let pular = null;
      if (modo === "entrada" && meu === 0 && "corredor" in parametrosDoBloco(tipo) && !BLOCOS[tipo].larguraFixa && l.bit(`herda/${tipo}`)) pular = "corredor";
      const lidos = lerParametros8(l, tipo, pular, ultimos, tabela);
      if (pular) lidos.corredor = deles[dele].W;
      b.params = parametrosDoBloco(tipo, lidos);
      const largura = b.params.corredor;
      encaixar(b, modo, meu, deles[dele]);
      if (largura !== undefined && !pular) b.params.corredor = largura;
      if (l.bit("corrige")) {
        const d = [0, 1, 2].map((q) => l.tam(`corr${q}`));
        b.x = (milesimos(b.x) + d[0]) / 1000; b.y = (milesimos(b.y) + d[1]) / 1000;
        b.params.giro = (milesimos(b.params.giro || 0) + d[2]) / 1000;
        if (!Number.isFinite(b.params.giro) || Math.abs(b.params.giro) > 100000) erro("Código com erro.");
      }
      noCampo(b);
    }
    blocos.push(b);
  }
  return { nome, autor, tema, modo: "cima", blocos, versao, jogo: versao };
}

function lerCorpo9(l, versao, tabela) {
  const tema = TEMAS_1[l.num(4, "tema")] || "classico";
  const nome = limparTexto(l.texto6("nome"), TAMANHO_DO_NOME), autor = limparTexto(l.texto6("autor"), TAMANHO_DO_AUTOR);
  if (!nome || !autor) erro("Nome ou autor com letras que não podem.");
  const n = l.var("quantos");
  if (n < 1) erro("A pista não tem blocos.");
  if (n > MAXIMO_DE_BLOCOS) erro(`No máximo ${MAXIMO_DE_BLOCOS} blocos.`);
  const blocos = [], ultimos = new Map(), giros = [], pelaPonta = [], noCampo = (b) => { if (!(Math.abs(b.x) <= COORDENADA_MAXIMA && Math.abs(b.y) <= COORDENADA_MAXIMA)) erro("Bloco fora do campo."); };
  const ultimas = [], distancias = [], extra = { degraus: DEGRAUS_9, usados: new Map() };
  let inteira = [0, 0], antes = "nada";
  for (let id = 1; id <= n; id++) {
    const rt = `tipo/${antes}`, c = l.arvore(2, rt);
    const tipo = c < 3 ? COMUNS_5[c] : TIPOS_1[l.arvore(5, `${rt}/raro`)];
    if (!tipo || !BLOCOS[tipo] || !tabela[tipo]) erro("Código com um bloco desconhecido.");
    antes = tipo;
    const b = { id, tipo, x: 0, y: 0, espelhado: false, params: {} };
    const simples = l.bit(`simples/${tipo}`);
    const lerPonta = () => { const sim = tipo === "ligacao" && l.bit("pelaPonta"); if (sim) pelaPonta.push(b); return sim; };
    if (!simples && !l.bit(`encaixa/${tipo}`)) {
      let mx, my;
      const bases = basesDaSolta(ultimas, inteira);
      let usada;
      if (l.bit("mesmaDist")) { const j = l.arvore(4, "deQuem"), q = distancias[l.arvore(3, "qualDist")]; if (!q || j >= ultimas.length) erro("Código com erro."); usada = bases[j]; mx = usada[0] + q[0]; my = usada[1] + q[1]; }
      else if (!l.bit("inteiro")) { usada = bases[l.arvore(5, "base")]; if (!usada) erro("Código com erro."); mx = usada[0] + l.tam("dx") * 1000; my = usada[1] + l.tam("dy") * 1000; }
      else { usada = bases[0]; mx = usada[0] + l.tam("dxf"); my = usada[1] + l.tam("dyf"); }
      if (ultimas.length) lembrarDistancia(distancias, [mx - usada[0], my - usada[1]]);
      lembrarPosicao(ultimas, [mx, my]);
      if (mx % 1000 === 0 && my % 1000 === 0) inteira = [mx, my];
      b.x = mx / 1000; b.y = my / 1000;
      noCampo(b);
      let g;
      if (l.bit(`giroRep/${tipo}`)) { const r = l.arvore(2, "giroQual"); if (r >= giros.length) erro("Código com erro."); g = giros[r]; }
      else if (l.bit(`giro30/${tipo}`)) g = 30 + l.arvore(3, `giroP/${tipo}`) * 45;
      else g = !l.bit(`giro45/${tipo}`) ? l.arvore(3, `giro/${tipo}`) * 45 : !l.bit("girograu") ? l.num(9, "grau") - 179 : l.real5("giroq");
      if (!Number.isFinite(g) || Math.abs(g) > 100000) erro("Código com erro.");
      const pular = lerPonta() ? [...FIM_DA_LIGACAO] : [];
      const conta = tipo === "ligacao" && !pular.length && l.bit("giroPeloFim");
      if (conta) pular.push("fim_giro");
      const lidos = lerParametros8(l, tipo, pular.length ? pular : null, ultimos, tabela, extra);
      if (conta) lidos.fim_giro = giroPeloFim(lidos.fim_x, lidos.fim_y);
      b.params = { ...parametrosDoBloco(tipo, lidos), giro: normalizarGiro(g) };
    } else {
      let j = blocos.length - 1, modo = "entrada", meu = 0, dele = 0;
      if (!simples) { j = blocos.length - 1 - l.var("quem"); modo = l.bit("modo") ? "saida" : "entrada"; }
      if (j < 0) erro("Código com erro (encaixe).");
      if (!simples) {
        const meus = conexoesDoBloco({ ...b, params: parametrosDoBloco(tipo) })[modo === "entrada" ? "entradas" : "saidas"].length;
        const d = conexoesDoBloco(blocos[j])[modo === "entrada" ? "saidas" : "entradas"].length;
        meu = meus > 1 ? l.bit("meu") : 0; dele = d > 1 ? l.bit("dele") : 0;
        if (meu >= meus) erro("Código com erro (encaixe).");
      }
      const deles = conexoesDoBloco(blocos[j])[modo === "entrada" ? "saidas" : "entradas"];
      if (!deles[dele]) erro("Código com erro (encaixe).");
      const pular = [];
      if (modo === "entrada" && meu === 0 && "corredor" in parametrosDoBloco(tipo) && !BLOCOS[tipo].larguraFixa && l.bit(`herda/${tipo}`)) pular.push("corredor");
      const ponta = modo === "entrada" && lerPonta();
      if (ponta) pular.push(...FIM_DA_LIGACAO);
      const conta = tipo === "ligacao" && !ponta && l.bit("giroPeloFim");
      if (conta) pular.push("fim_giro");
      const lidos = lerParametros8(l, tipo, pular.length ? pular : null, ultimos, tabela, extra);
      if (conta) lidos.fim_giro = giroPeloFim(lidos.fim_x, lidos.fim_y);
      if (pular.includes("corredor")) lidos.corredor = deles[dele].W;
      b.params = parametrosDoBloco(tipo, lidos);
      const largura = b.params.corredor;
      encaixar(b, modo, meu, deles[dele]);
      if (largura !== undefined && !pular.includes("corredor")) b.params.corredor = largura;
      if (l.bit("corrige")) {
        const d = [0, 1, 2].map((q) => l.tam(`corr${q}`));
        b.x = (milesimos(b.x) + d[0]) / 1000; b.y = (milesimos(b.y) + d[1]) / 1000;
        b.params.giro = (milesimos(b.params.giro || 0) + d[2]) / 1000;
        if (!Number.isFinite(b.params.giro) || Math.abs(b.params.giro) > 100000) erro("Código com erro.");
      }
      noCampo(b);
    }
    blocos.push(b);
    anotarUnicos(extra.usados, tipo, b.params);
    lembrarGiro(giros, normalizarGiro(b.params.giro || 0));
  }
  // o fim das Ligações pela ponta
  for (const L of pelaPonta) {
    const n0 = blocos.indexOf(L), t = n0 + l.tam("alvo"), T = blocos[t];
    if (!T || T === L) erro("Código com erro (ligação).");
    const ks = conexoesDoBloco(T).entradas, m = ks.length > 1 ? l.var("alvoK") : 0;
    if (!ks[m]) erro("Código com erro (ligação).");
    const conta = fimPeloAlvo(L, ks[m]);
    const d = l.bit("fimCorrige") ? [0, 1, 2].map((q) => l.tam(`fimCorr${q}`)) : [0, 0, 0];
    FIM_DA_LIGACAO.forEach((id, q) => { const v = (milesimos(conta[q]) + d[q]) / 1000; if (!Number.isFinite(v) || Math.abs(v) > 100000) erro("Código com erro."); L.params[id] = v; });
  }
  // a ordem que o escritor escolheu (ver escrever9: a do editor entre as que se encostam) e os números 1, 2, 3... nela
  const restam = blocos.slice(), naOrdem = [];
  while (restam.length) {
    const k = l.bit("ordem") ? 1 + l.var("pulo") : 0;
    if (k >= restam.length) erro("Código com erro (ordem).");
    naOrdem.push(restam.splice(k, 1)[0]);
  }
  naOrdem.forEach((b, i) => { b.id = i + 1; });
  return { nome, autor, tema, modo: "cima", blocos: naOrdem, versao, jogo: versao };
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
  return { nome, autor, tema, modo: "cima", blocos, versao, jogo: versao };
}

// Lê o código e confere se a pista corre (COMEÇO, FINAL, nada um dentro do
// outro). Devolve {pista, analise} ou levanta ErroDeCodigo.
// paraEditar (03/12, pedido do usuário: "pista que já seja MAIOR que o tamanho
// máximo atual, conseguir abrir ainda, mas ter que ajeitar para salvar um código
// novo"): o editor público abre mesmo passando do campo (as peças de fora ficam
// vermelhas lá); o código novo só sai depois de ajeitar (codificar confere).
// O resto (a seleção, colar para correr) continua recusando.
export function lerPista(texto, { paraEditar = false } = {}) {
  const pista = decodificar(texto);
  const analise = montarPista(pista, { quantas: 1000, campo: TAMANHO_DO_CAMPO });
  const impedem = paraEditar ? analise.erros.filter((e) => !e.campo) : analise.erros;
  if (!analise.ok && (impedem.length || !paraEditar)) erro(`A pista tem um problema: ${impedem[0] ? impedem[0].texto : "não dá para correr."}`);
  return { pista, analise, grande: analise.erros.some((e) => e.campo) };
}
