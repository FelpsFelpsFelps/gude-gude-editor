// externo/externo.js — o EDITOR EXTERNO do GUDE GUDE (etapa 2, 30/11,
// pedido do usuário). É o site público, no GitHub Pages, onde o pessoal da
// live monta pistas e gera um CÓDIGO para mandar no formulário da live.
//
// Regras (decisões do usuário):
// - NADA fica salvo aqui (nem no navegador): para rever uma pista depois, só
//   com o código que a pessoa guardou. A tela inicial avisa isso.
// - O editor é o MESMO do programa (cima/editor.js no modo externo): "Salvar"
//   vira "Gerar código" e tem o campo do autor (até 25 letras; o nome da
//   pista, até 40 — os mesmos limites de cima/codigo.js).
// - TESTE com a física de verdade, com bolinhas só de cores (sem as imagens
//   das skins do streamer), e dois jeitos de ver: SIMPLES (igual ao editor:
//   sem sombra nem nada, leve) ou 3D (o desenho da corrida; avisa que pode
//   ficar pesado).
// - Segurança: a página só lê os próprios arquivos (nenhum pedido para fora,
//   nenhum dado guardado). O código é só texto, gerado aqui.
//
// Este arquivo NÃO roda no programa da live: o CORRIDA/externo/preparar.py
// junta ele, o editor e o resto numa pasta pronta para o GitHub.

import "./marca.js";   // (TEM de ser o primeiro: liga o modo externo do editor)
import { abrirEditor, desenharCanhaoSimples, temMudancaSemCodigo } from "./editor.js";
import { ErroDeCodigo, TAMANHO_DO_AUTOR, TAMANHO_DO_NOME, codificar, lerPista } from "./codigo.js";
import { VERSAO_DO_JOGO } from "./versao.js";
import { montarPista } from "./blocos.js";
import { PASSO, RAIO, criarSimulacao, largar, liberar, passo } from "./fisica.js";
import { VISUAL_PADRAO, criarDesenho, desenharFunilSimples, desenharQuadro, desenharSoltosSimples, paletaDoTema } from "./desenho.js";
import { CORES } from "./bolinhas.js";
import RAPIER from "./rapier2d-compat-0.14.0.es.js";

const $ = (id) => document.getElementById(id);
const el = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; };
const icone = (nome) => { const i = document.createElement("i"); i.className = `ti ti-${nome}`; i.setAttribute("aria-hidden", "true"); return i; };
const css = ([r, g, b], a = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
document.documentElement.style.setProperty("--k", "1");

// ---------- A tela inicial (no lugar de "Minhas pistas") ----------
function mostrarInicio(caixa, { nova, abrir }) {
  caixa.replaceChildren();
  const inicio = el("div", "ext-inicio");
  inicio.append(el("p", "ext-titulo", "GUDE GUDE"), el("p", "ext-subtitulo", "Editor de pistas"));
  const aviso = el("div", "ext-aviso");
  aviso.append(icone("alert-triangle"), el("span", "", "Nada fica salvo aqui. Quando terminar, clique em Gerar código e copie o código e guarde no seu computador. Para mexer depois, abra o código de novo."));
  const botoes = el("div", "ext-botoes");
  const novaB = el("button", "principal"); novaB.append(icone("plus"), document.createTextNode(" Nova pista"));
  novaB.addEventListener("click", nova);
  botoes.append(novaB);
  const abrirCaixa = el("div", "ext-abrir");
  abrirCaixa.append(el("p", "ext-rotulo", "Abrir um código que você guardou"));
  const campo = el("textarea", "ext-campo");
  Object.assign(campo, { spellcheck: false, placeholder: "Cole o código aqui" });
  campo.setAttribute("aria-label", "Código da pista");
  const erro = el("p", "ext-erro", "");
  const abrirB = el("button", ""); abrirB.append(icone("folder-open"), document.createTextNode(" Abrir"));
  abrirB.addEventListener("click", () => {
    erro.textContent = "";
    try {
      const { pista } = lerPista(campo.value);
      abrir(pista);
    } catch (e) {
      erro.textContent = e instanceof ErroDeCodigo ? e.message : "Esse código não abriu.";
    }
  });
  abrirCaixa.append(campo, abrirB, erro);
  inicio.append(aviso, botoes, abrirCaixa, el("p", "ext-versao", `GUDE GUDE v${VERSAO_DO_JOGO} • FELPS`));
  caixa.append(inicio);
}

// ---------- Gerar código ----------
function gerarCodigo(pista, autor) {
  let codigo;
  try { codigo = codificar(pista, autor); } catch (e) { return e instanceof ErroDeCodigo ? e.message : "Não consegui gerar o código."; }
  $("codigo-texto").value = codigo;
  $("codigo-info").textContent = `${pista.blocos.length} blocos · ${codigo.length} letras`;
  $("codigo-copiado").textContent = "";
  $("codigo-externo").hidden = false;
  $("codigo-texto").select();
  return null;
}
$("codigo-copiar").addEventListener("click", async () => {
  const campo = $("codigo-texto");
  try { await navigator.clipboard.writeText(campo.value); } catch (e) { campo.select(); document.execCommand("copy"); }
  $("codigo-copiado").textContent = "Copiado!";
});
$("codigo-fechar").addEventListener("click", () => { $("codigo-externo").hidden = true; });

// ---------- TESTE (física de verdade; SIMPLES ou 3D) ----------
let rapierPronto = null;
const teste = { sim: null, pista: null, desenho: null, def: null, voltar: null, modo: "simples", acumulado: 0, ultimo: 0, cam: { x: 0, y: 0, zoom: 0.2 }, arraste: null };
const tela = $("teste-tela"), ctx = tela.getContext("2d");
window.testeDoEditor = teste;   // (para conferir nos testes: só leitura)
function aoTestar(def, aoVoltar) {
  const analise = montarPista(def, { quantas: 1000 });
  if (!analise.ok) return (analise.erros[0] && analise.erros[0].texto) || "A pista tem um problema.";
  teste.def = def; teste.pista = analise.pista; teste.voltar = aoVoltar; teste.desenho = null;
  $("teste-externo").hidden = false;
  $("teste-nome").textContent = `TESTE · ${def.nome}`;
  ajustarTela();
  verPistaToda();
  recomecar();
  return null;
}
async function recomecar() {
  rapierPronto = rapierPronto || RAPIER.init();
  await rapierPronto;
  if (teste.sim) { liberar(teste.sim); teste.sim = null; }
  const quantas = Math.max(10, Math.min(1000, Math.round(Number($("teste-quantas").value) || 200)));
  $("teste-quantas").value = quantas;
  const semente = 100000000 + Math.floor(Math.random() * 4194967295);
  const sim = criarSimulacao(RAPIER, teste.pista, { quantas, semente });
  sim.bolinhas.forEach((b, i) => { b.skin = 1 + (i % 5); });   // (só as cores: sem imagens)
  teste.sim = sim; teste.largou = false; teste.acumulado = 0; teste.ultimo = performance.now();
  $("teste-largar").disabled = false;
  if (!teste.rodando) { teste.rodando = true; requestAnimationFrame(quadro); }
}
function sairDoTeste() {
  teste.rodando = false;
  if (teste.sim) { liberar(teste.sim); teste.sim = null; }
  $("teste-externo").hidden = true;
  const voltar = teste.voltar; teste.voltar = null;
  if (voltar) voltar();
}
$("teste-largar").addEventListener("click", () => { if (teste.sim && !teste.sim.largou) { largar(teste.sim); $("teste-largar").disabled = true; } });
$("teste-recomecar").addEventListener("click", recomecar);
$("teste-voltar").addEventListener("click", sairDoTeste);
for (const b of document.querySelectorAll("[data-modo]")) {
  b.addEventListener("click", () => {
    teste.modo = b.dataset.modo;
    for (const x of document.querySelectorAll("[data-modo]")) x.classList.toggle("escolhido", x === b);
    $("teste-aviso-3d").hidden = teste.modo !== "3d";
  });
}
// a câmera: arrastar move, a rodinha aproxima, V mostra a pista toda
function ajustarTela() {
  const dpr = window.devicePixelRatio || 1;
  tela.width = Math.max(1, Math.round(innerWidth * dpr)); tela.height = Math.max(1, Math.round(innerHeight * dpr));
}
window.addEventListener("resize", () => { if (!$("teste-externo").hidden) ajustarTela(); });
function verPistaToda() {
  // (a caixa de TODO o chão da pista)
  const pts = teste.pista.pisos.flat(), w = innerWidth, h = innerHeight - 70;
  const c = { x1: Math.min(...pts.map((p) => p[0])), y1: Math.min(...pts.map((p) => p[1])), x2: Math.max(...pts.map((p) => p[0])), y2: Math.max(...pts.map((p) => p[1])) };
  teste.cam.x = (c.x1 + c.x2) / 2; teste.cam.y = (c.y1 + c.y2) / 2 - 35 / Math.max(0.01, Math.min(w / (c.x2 - c.x1 + 200), h / (c.y2 - c.y1 + 200)));
  teste.cam.zoom = Math.min(w / (c.x2 - c.x1 + 200), h / (c.y2 - c.y1 + 200));
}
tela.addEventListener("pointerdown", (e) => { teste.arraste = { sx: e.clientX, sy: e.clientY, x: teste.cam.x, y: teste.cam.y }; tela.setPointerCapture(e.pointerId); });
tela.addEventListener("pointermove", (e) => {
  if (!teste.arraste) return;
  teste.cam.x = teste.arraste.x - (e.clientX - teste.arraste.sx) / teste.cam.zoom;
  teste.cam.y = teste.arraste.y - (e.clientY - teste.arraste.sy) / teste.cam.zoom;
});
tela.addEventListener("pointerup", () => { teste.arraste = null; });
tela.addEventListener("wheel", (e) => {
  e.preventDefault();
  const f = e.deltaY < 0 ? 1.15 : 1 / 1.15, mx = e.clientX - innerWidth / 2, my = e.clientY - innerHeight / 2;
  teste.cam.x += mx / teste.cam.zoom - mx / (teste.cam.zoom * f); teste.cam.y += my / teste.cam.zoom - my / (teste.cam.zoom * f);
  teste.cam.zoom = Math.max(0.02, Math.min(4, teste.cam.zoom * f));
}, { passive: false });
window.addEventListener("keydown", (e) => {
  if ($("teste-externo").hidden) return;
  if (e.key === "v" || e.key === "V" || e.key === "Home") verPistaToda();
  else if (e.key === "Escape") sairDoTeste();
  else if (e.key === " ") { e.preventDefault(); $("teste-largar").click(); }
});
function quadro(agora) {
  if (!teste.rodando) return;
  const sim = teste.sim;
  if (sim) {
    // passo fixo (como na corrida): até 4 passos por quadro
    teste.acumulado = Math.min(teste.acumulado + (agora - teste.ultimo) / 1000, PASSO * 4);
    teste.ultimo = agora;
    while (teste.acumulado >= PASSO) { passo(sim); teste.acumulado -= PASSO; }
    const fracao = teste.acumulado / PASSO, dpr = window.devicePixelRatio || 1;
    if (teste.modo === "3d") {
      if (!teste.desenho) teste.desenho = criarDesenho(teste.pista, { ...VISUAL_PADRAO, tema: teste.pista.tema });
      desenharQuadro(teste.desenho, ctx, teste.cam, tela.width, tela.height, dpr, sim, fracao, agora);
    } else desenharSimples(sim, fracao, dpr, agora);
    const vivas = sim.bolinhas.filter((b) => b.viva).length;
    $("teste-contas").textContent = `${sim.chegaram.length} chegaram · ${sim.sairam.length} caíram · ${vivas} na pista`;
    const t = sim.largou ? Math.max(0, sim.tempo - (sim.tempoDaLargada || 0)) : 0;
    $("teste-tempo").textContent = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  }
  requestAnimationFrame(quadro);
}
// SIMPLES: o mesmo jeito do editor (sem sombra, sem relevo) + as bolinhas
function desenharSimples(sim, fracao, dpr, agora) {
  const p = teste.pista, paleta = paletaDoTema(p.tema), cam = teste.cam, z = cam.zoom * dpr, w = tela.width, h = tela.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = css(paleta.terreno); ctx.fillRect(0, 0, w, h);
  ctx.setTransform(z, 0, 0, z, w / 2 - cam.x * z, h / 2 - cam.y * z);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.fillStyle = css(paleta.chao); ctx.strokeStyle = css(paleta.chao); ctx.lineWidth = 24;
  ctx.beginPath();
  for (const q of p.pisos) { ctx.moveTo(...q[0]); for (let i = 1; i < q.length; i++) ctx.lineTo(...q[i]); ctx.closePath(); }
  ctx.fill(); ctx.stroke();
  const segundos = agora / 1000;
  for (const t of p.turbos) {
    ctx.fillStyle = "rgba(245, 158, 11, 0.40)";
    ctx.beginPath(); t.poligono.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(...t.origem); ctx.rotate(t.angulo);
    ctx.fillStyle = "rgba(245, 158, 11, 0.95)";
    const ande = (segundos * 60) % 40;
    for (let x = 14 + ande - 40; x < t.comprimento - 18; x += 40) { if (x < 6) continue; ctx.beginPath(); ctx.moveTo(x, -12); ctx.lineTo(x + 14, 0); ctx.lineTo(x, 12); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  ctx.fillStyle = css(paleta.paredeTopo);
  for (const o of p.obstaculos) { ctx.beginPath(); o.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill(); }
  ctx.strokeStyle = css(paleta.paredeTopo); ctx.lineWidth = Math.max(10, 1.5 / cam.zoom);
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of p.paredes) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
  ctx.stroke();
  ctx.fillStyle = css(paleta.posteTopo);
  ctx.beginPath();
  for (const [x, y, r] of p.postes) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
  ctx.fill();
  // BUMPER e CAIXA: a caixa só até quebrar; depois, os pedaços (como a física)
  const inteiras = (p.caixas || []).filter((_, i) => !sim.caixas || !sim.caixas[i] || sim.caixas[i].quebrou === null);
  desenharSoltosSimples(ctx, { bumpers: p.bumpers, caixas: inteiras }, paleta, cam.zoom, false);
  const agoraNaFisica = sim.passos + fracao;
  for (const pd of sim.pedacos || []) {
    if (pd.sumiu !== null || (pd.caiu !== null && agoraNaFisica - pd.caiu > 20)) continue;
    const parado = pd.corpo === null;
    const x = parado ? pd.x : pd.ax + (pd.x - pd.ax) * fracao, y = parado ? pd.y : pd.ay + (pd.y - pd.ay) * fracao;
    ctx.save(); ctx.translate(x, y); ctx.rotate(pd.g || 0);
    ctx.beginPath(); pd.forma.forEach(([fx, fy], i) => (i ? ctx.lineTo(fx, fy) : ctx.moveTo(fx, fy))); ctx.closePath();
    ctx.fillStyle = "#c08443"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#7a4f24"; ctx.stroke();
    ctx.restore();
  }
  // ROLETA: as pás no ângulo da física
  for (const ro of sim.rotores || []) {
    const ang = (ro.anterior ?? ro.angulo ?? 0) + ((ro.angulo ?? 0) - (ro.anterior ?? ro.angulo ?? 0)) * fracao;
    ctx.strokeStyle = css(paleta.paredeTopo); ctx.fillStyle = css(paleta.paredeTopo); ctx.lineWidth = ro.espessura;
    ctx.beginPath();
    for (let j = 0; j < ro.pas; j++) { const a = (j * Math.PI * 2) / ro.pas + ang; ctx.moveTo(ro.centro[0] + Math.cos(a) * ro.cubo, ro.centro[1] + Math.sin(a) * ro.cubo); ctx.lineTo(ro.centro[0] + Math.cos(a) * ro.braco, ro.centro[1] + Math.sin(a) * ro.braco); }
    ctx.stroke(); ctx.beginPath(); ctx.arc(ro.centro[0], ro.centro[1], ro.cubo, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of p.funis || []) desenharFunilSimples(ctx, f, paleta, cam.zoom);
  // CANHÃO (o mesmo desenho do editor) e as colunas do FINAL: ARCO
  for (const c of p.canhoes || []) desenharCanhaoSimples(ctx, c, paleta);
  if (p.arco) {
    ctx.fillStyle = css(paleta.paredeTopo);
    for (const [x, y] of [p.arco.a, p.arco.b]) { ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fill(); }
  }
  if (p.chegada) {
    const [c1, c2, c3, c4] = p.chegada, l = Math.hypot(c3 - c1, c4 - c2), n = Math.max(2, Math.round(l / 16)), ux = (c3 - c1) / l, uy = (c4 - c2) / l, q = l / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? "#111114" : "#f4f4f5";
      const ox = c1 + ux * q * i - uy * q * (j - 1), oy = c2 + uy * q * i + ux * q * (j - 1);
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + ux * q, oy + uy * q); ctx.lineTo(ox + ux * q - uy * q, oy + uy * q + ux * q); ctx.lineTo(ox - uy * q, oy + ux * q); ctx.closePath(); ctx.fill();
    }
  }
  if (sim.porteira && p.porteira) { ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(p.porteira[0], p.porteira[1]); ctx.lineTo(p.porteira[2], p.porteira[3]); ctx.stroke(); }
  // as bolinhas (só a cor de cada uma); as do CANHÃO, no ar, por cima de
  // tudo, um pouco maiores e com a sombra no chão
  const voando = [];
  for (const b of sim.bolinhas) {
    if (!b.viva || b.tubo) continue;
    const x = b.ax + (b.x - b.ax) * fracao, y = b.ay + (b.y - b.ay) * fracao;
    if (b.voo) { voando.push([b, x, y]); continue; }
    ctx.fillStyle = CORES[b.skin] || CORES[1];
    ctx.beginPath(); ctx.arc(x, y, RAIO, 0, Math.PI * 2); ctx.fill();
  }
  for (const [b, x, y] of voando) {
    const f = Math.max(0, Math.min(1, (sim.passos + fracao - (b.voo.inicio || 0)) / Math.max(1, (b.voo.fim || b.voo.inicio + 30) - (b.voo.inicio || 0))));
    const sobe = (b.voo.altura || 120) * 4 * f * (1 - f) * 0.9;   // (a mesma altura do canhão no editor)
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)"; ctx.beginPath(); ctx.arc(x, y, RAIO, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = CORES[b.skin] || CORES[1];
    ctx.beginPath(); ctx.arc(x, y - sobe, RAIO * (1 + 0.3 * f * (1 - f) * 4), 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- Começar ----------
// (os limites do nome e do autor são os do código)
$("ed-nome").maxLength = TAMANHO_DO_NOME;
$("ed-autor-campo").maxLength = TAMANHO_DO_AUTOR;
abrirEditor({ externo: true, aoMostrarInicio: mostrarInicio, aoGerarCodigo: gerarCodigo, aoTestar, aoSair: () => {} });
// fechar a página com mudança sem código gerado: o navegador pergunta antes
window.addEventListener("beforeunload", (e) => { if (temMudancaSemCodigo()) { e.preventDefault(); e.returnValue = ""; } });
