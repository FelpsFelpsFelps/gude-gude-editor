// cima/editor.js — o EDITOR DE PISTAS da corrida vista de cima (página
// /corrida, botão "Editor de pistas" da seleção). Só esta página entra
// no editor: as outras continuam na seleção.
//
// MONTAGEM LIVRE, como o editor da corrida atual (pedido do usuário, 28/11,
// depois de testar a versão em sequência):
//  - A barra de baixo tem os blocos (imagem e nome). Arraste um para a pista:
//    ele segue o mouse e, perto de uma conexão livre, ENCAIXA sozinho (ímã:
//    gira e cola a entrada na saída do outro, ou a saída na entrada). Só
//    clique: entra encaixado no fim do percurso (ou no meio da tela).
//  - Clique num bloco: escolhe. Arrastar leva junto os encaixados DEPOIS dele
//    (Shift: só ele). Arrastar no vazio (mouse): seleção em grupo
//    (retângulo); botão direito: move a CÂMERA (toque: um dedo no vazio);
//    Ctrl+clique: mais um. ALÇAS como no Photoshop, para TODOS os números do
//    painel (28/11): os quadradinhos mudam o tamanho, o ângulo, a quantidade...
//    (o nome e o valor aparecem ao lado); a bolinha em cima gira (o bloco ou o
//    grupo); os encaixados depois acompanham. O painel só tem barras (sem
//    campo de digitar) e botões para as opções.
//  - Sem GRADE (28/11): o ímã já encaixa; os blocos andam livres.
//  - O TURBO é solto: vai em qualquer lugar e em qualquer giro (ao soltar em
//    cima de um trecho, já vem na direção da força dele).
//  - Conexão solta não é erro (para correr: um COMEÇO e um FINAL).
//  - Teclas: WASD (câmera), + e − (zoom), V/Home (pista toda), Delete, Q/E
//    (giro), setas, Ctrl+C/X/V/D, Ctrl+Z/Y, Ctrl+S.
//  - Pista nova começa VAZIA (28/11); blocos novos vêm com o giro padrão (30°).
// As pistas ficam no PROGRAMA (pistas_personalizadas.json, com modo "cima").

import { BLOCOS, GRUPOS, degrauDe, quantosDegraus, valorDoDegrau, TEMA_DE_CIMA, blocoNovo, conexoesDoBloco, dentroDoPoligono, emSequencia, encadear, encaixar,
         TAMANHO_DO_CAMPO, contornoDaPorta, contornoDaSaidaDePortal, geometriaDoBloco, montarPista, normalizarGiro, parametrosDoBloco, podeTestar, transformacao } from "./blocos.js";
import { COR_DO_PORTAL, desenharBandeira, desenharBotoesEPortasSimples, desenharCanhaoDeCima, desenharFaixasDaChegada, desenharFreiosSimples, desenharFunilSimples, desenharPistaPequena, desenharPortaisSimples, desenharSoltosSimples, paletaDoTema } from "./desenho.js";
import { TEMAS } from "./temas.js";
import { ELEVACAO_DO_CANHAO, RAIO, direcoesDaPista } from "./fisica.js";
import { VERSAO_DO_JOGO } from "./versao.js";
import { MAXIMO_DE_BLOCOS } from "./codigo.js";

const $ = (id) => document.getElementById(id);
// EDITOR EXTERNO (etapa 2, 30/11, pedido do usuário: o editor público no
// GitHub, CORRIDA/externo/): o mesmo editor, sem o programa — nada é salvo
// (nem no navegador), "Salvar" vira "Gerar código" e tem o campo do autor.
// Quem liga é o externo.js (globalThis.EDITOR_EXTERNO antes de importar este).
const EXTERNO = globalThis.EDITOR_EXTERNO === true;
let opcoesExternas = null;
const guardar = (chave, valor) => { if (EXTERNO) return; try { localStorage.setItem(chave, valor); } catch (erro) { /* tudo bem */ } };
const lembrar = (chave) => { if (EXTERNO) return null; try { return localStorage.getItem(chave); } catch (erro) { return null; } };
const icone = (nome) => { const i = document.createElement("i"); i.className = `ti ti-${nome}`; i.setAttribute("aria-hidden", "true"); return i; };
function elemento(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;  // textContent: texto nunca vira código
  return e;
}
// Singular ou plural pelo número (sem "(s)": pedido do usuário, 30/11)
const contar = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
function botao(rotulo, nomeDoIcone, classe, aoClicar) {
  const b = elemento("button", classe);
  if (nomeDoIcone) b.append(icone(nomeDoIcone));
  b.append(document.createTextNode(rotulo));
  if (aoClicar) b.addEventListener("click", aoClicar);
  return b;
}
// Botão com confirmação (como os da corrida): 1º clique fica amarelo; 2º, em até 4 s, faz
function confirmar(b, textoDeConfirmar) {
  if (b.classList.contains("confirmar")) { clearTimeout(b.voltar); b.classList.remove("confirmar"); b.lastChild.textContent = b.textoOriginal; return true; }
  b.textoOriginal = b.lastChild.textContent;
  b.lastChild.textContent = textoDeConfirmar;
  b.classList.add("confirmar");
  b.voltar = setTimeout(() => { b.classList.remove("confirmar"); b.lastChild.textContent = b.textoOriginal; }, 4000);
  return false;
}
const css = ([r, g, b], a = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;

// ---------- Estado ----------
let aoSair = null, aoTestar = null;
let aberto = false;
let lista = [];                 // as pistas de cima salvas (do programa)
let versaoDaLista = -1;
let podeEditar = true;
let erroDoArquivo = null;
let rascunho = null;            // {id, nome, tema, blocos} (+ comunidade, autor nas pistas da comunidade)
// PISTA DA COMUNIDADE (29/11, pedido do usuário): abre TRAVADA (dá para ver e
// testar, não para mexer) até "Destravar para ajustar" (2º clique); o nome e
// o autor nunca mudam, nem destravada (o programa também garante isso)
let travada = false;
let salvoComo = "";
let analise = null;             // montarPista(rascunho)
let marcados = new Set();       // ids dos blocos escolhidos
let copiados = null;
let proximoId = 1;
// (um número que nenhuma peça usa: pula os já usados — 01/12, duas peças com o
// mesmo número faziam o clique numa escolher a outra)
function novoId() {
  const usados = new Set(rascunho ? rascunho.blocos.map((b) => b.id) : []);
  while (usados.has(proximoId)) proximoId++;
  return proximoId++;
}
let espacoApertado = false;
let mouseNaTela = null;         // onde o mouse está (px da tela), para o Ctrl+V colar ali
const cam = { x: 0, y: 0, zoom: 0.2 };
let arraste = null;             // mover a câmera
let pairando = null;            // o bloco embaixo do mouse
let setas = [];                 // as setas da força (se ligadas)
let dpr = 1;

const tela = $("ed-tela");
const ctx = tela.getContext("2d");
const foto = () => JSON.stringify({ nome: rascunho.nome, tema: rascunho.tema, blocos: rascunho.blocos, autor: EXTERNO ? rascunho.autor || "" : undefined });
const mudou = () => rascunho && foto() !== salvoComo;
const podeMexer = () => podeEditar && !erroDoArquivo && !travada;
const selecionado = () => (marcados.size === 1 ? [...marcados][0] : null);

// ---------- Falar com o programa ----------
async function buscarLista() {
  if (EXTERNO) { lista = []; erroDoArquivo = null; definirPodeEditar(true, true); if (aberto && !$("ed-lista").hidden) mostrarLista(); return; }
  try {
    const r = await (await fetch("/corrida/pistas")).json();
    lista = (r.pistas || []).filter((p) => p.modo === "cima");
    versaoDaLista = r.versao;
    erroDoArquivo = r.erro || null;
    definirPodeEditar(r.pode_editar, true);
    if (aberto && !$("ed-lista").hidden) mostrarLista();
  } catch (erro) {
    recado("O programa não respondeu (está aberto?).", "erro");
  }
}
async function enviar(pedido) {
  if (EXTERNO) return { ok: false, erro: "O editor externo não salva nada." };
  try {
    const r = await fetch("/corrida/pistas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pedido) });
    return await r.json();
  } catch (erro) {
    return { ok: false, erro: "O programa não respondeu (está aberto?)." };
  }
}
// A corrida chama 2x por segundo com o estado do programa
export function estadoDoPrograma(estado) {
  if (!aberto) return;
  definirPodeEditar(!estado.ligada || estado.fase === "escolhendo");
  if (estado.pistas_versao !== versaoDaLista) buscarLista();
}
function definirPodeEditar(valor, forcar = false) {
  valor = !!valor;
  if (valor === podeEditar && !forcar && $("ed-bloqueio").dataset.pronto) return;
  podeEditar = valor;
  $("ed-bloqueio").dataset.pronto = "1";
  const texto = erroDoArquivo ? erroDoArquivo : podeEditar ? "" : "Corrida aberta: o editor fica travado até voltar à seleção de pistas.";
  for (const id of ["ed-bloqueio", "ed-bloqueio-construcao"]) { $(id).hidden = !texto; $(id).textContent = texto; }
  if (aberto) { if (!$("ed-lista").hidden) mostrarLista(); else { mostrarPainel(); mostrarSituacao(); } }
}

// ---------- Abrir e fechar ----------
export function abrirEditor(opcoes) {
  aoSair = opcoes.aoSair;
  aoTestar = opcoes.aoTestar;
  opcoesExternas = EXTERNO ? opcoes : null;
  if (EXTERNO) {
    $("ed-voltar-selecao").hidden = true;   // (não há seleção de pistas)
    $("ed-versao").hidden = true;           // (a versão fica embaixo, com o FELPS: uma vez só)
    $("ed-sair").lastChild.textContent = "Início";   // (não há "Minhas pistas": nada fica salvo)
    $("ed-sair").setAttribute("aria-label", "Início");
    $("ed-salvar").lastChild.textContent = "Gerar código";
    $("ed-nome").hidden = true;   // (o nome é pedido no Gerar código: pedido do usuário, 30/11)
    $("ed-salvar").title = "Gera o código da pista (Ctrl+S): copie e guarde; nada fica salvo aqui";
    // (o nome do autor é pedido no "Gerar código", junto com o nome da pista:
    // pedido do usuário, 30/11 — o campo da barra fica escondido)
    $("ed-nao-salvo").textContent = "código não gerado";
  }
  aberto = true;
  dpr = Math.min(2, window.devicePixelRatio || 1);   // (no máximo 2x: desempenho no celular)
  $("ed-versao").textContent = `v${VERSAO_DO_JOGO}`;
  $("editor").hidden = false;
  mostrarLista();
  buscarLista();
}
function fecharEditor() {
  aberto = false;
  $("editor").hidden = true;
  rascunho = null;
  if (aoSair) aoSair();
}

// ---------- Minhas pistas ----------
function mostrarLista() {
  travada = false;
  $("ed-lista").hidden = false;
  if (EXTERNO) {
    // (o começo do editor externo: Nova pista, Abrir um código e o aviso)
    $("ed-construcao").hidden = true;
    $("ed-nova").hidden = true;
    opcoesExternas.aoMostrarInicio($("ed-cartoes"), { nova: novaPista, abrir: abrirDefinicao });
    return;
  }
  $("ed-construcao").hidden = true;
  const cartoes = $("ed-cartoes");
  cartoes.replaceChildren();
  $("ed-nova").disabled = !podeMexer();
  // (as oficiais não aparecem aqui: pedido do usuário, 28/11)
  if (!lista.length) cartoes.append(elemento("p", "ed-vazio", "Nenhuma pista de cima ainda. Comece uma nova."));
  for (const p of lista) cartoes.append(cartaoDaPista(p, false));
}
function cartaoDaPista(p, oficial) {
  const a = montarPista(p, { quantas: 300 });
  const cartao = elemento("div", "ed-cartao cartao");
  const previa = elemento("canvas", "ed-previa-pista");
  previa.setAttribute("aria-hidden", "true");
  const titulo = elemento("div", "ed-cartao-nome", p.nome);
  const info = elemento("div", "ed-cartao-info", oficial ? `Oficial · ${p.blocos.length} blocos`
    : p.comunidade ? `por ${p.autor} · ${p.blocos.length} blocos · comunidade` : `${p.blocos.length} blocos · alterada em ${p.alterada || "?"}`);
  const estado = elemento("div", a.ok ? "ed-cartao-ok" : "ed-cartao-erro");
  estado.append(icone(a.ok ? "circle-check" : "alert-triangle"),
                document.createTextNode(a.ok ? (oficial ? " Oficial (não muda pelo editor)" : " Pronta para correr") : ` ${contar(a.erros.length, "problema", "problemas")}: abra para consertar`));
  const acoes = elemento("div", "ed-cartao-acoes");
  if (!oficial) {
    const editar = botao("Editar", "pencil", "", () => editarPista(p));
    const copiar = botao("Copiar", "copy", "", async () => {
      const r = await enviar({ acao: "copiar", id: p.id });
      recado(r.ok ? `Cópia criada: ${r.pista.nome}` : r.erro, r.ok ? "ok" : "erro");
      buscarLista();
    });
    const excluir = botao("Excluir", "trash", "perigo", async () => {
      if (!confirmar(excluir, "Confirmar exclusão")) return;
      const r = await enviar({ acao: "excluir", id: p.id });
      recado(r.ok ? `Pista "${p.nome}" excluída.` : r.erro, r.ok ? "ok" : "erro");
      buscarLista();
    });
    editar.disabled = copiar.disabled = excluir.disabled = !podeMexer();
    // (pista da comunidade não se copia: o nome e o autor não mudam)
    if (p.comunidade) { copiar.disabled = true; copiar.title = "Pista da comunidade não pode ser copiada"; }
    acoes.append(editar, copiar, excluir);
  } else {
    const copiar = botao("Copiar para editar", "copy", "", () => {
      rascunho = JSON.parse(JSON.stringify({ id: null, nome: `${p.nome} (cópia)`.slice(0, 40), tema: p.tema, blocos: p.blocos, jogo: p.jogo || null }));   // (jogo: a cópia fica com a versão da original — o rebote do BUMPER, 09/12)
      paraMontagemLivre();
      salvoComo = "";
      abrirConstrucao();
    });
    copiar.disabled = !podeMexer();
    acoes.append(copiar);
  }
  cartao.append(previa, titulo, info, estado, acoes);
  requestAnimationFrame(() => {
    const w = Math.round(previa.clientWidth * dpr), h = Math.round(previa.clientHeight * dpr);
    if (!w || !h || !a.pista) return;
    previa.width = w; previa.height = h;
    desenharPistaPequena(previa.getContext("2d"), a.pista, w, h, 10 * dpr);
  });
  return cartao;
}
function editarPista(p) {
  rascunho = JSON.parse(JSON.stringify({ id: p.id, nome: p.nome, tema: TEMAS[p.tema] ? p.tema : TEMA_DE_CIMA, blocos: p.blocos,
                                         comunidade: !!p.comunidade, autor: p.autor || "", jogo: p.jogo || null }));
  paraMontagemLivre();
  salvoComo = foto();
  abrirConstrucao();
}
// Pista salva em sequência (sem giro): ganha a posição e o giro de cada bloco
function paraMontagemLivre() {
  if (emSequencia(rascunho.blocos)) rascunho.blocos = encadear(rascunho.blocos);
  for (const b of rascunho.blocos) b.params = { ...parametrosDoBloco(b.tipo, b.params), giro: normalizarGiro(Number(b.params && b.params.giro) || 0) };
}
// (editor externo) abrir uma pista vinda de um código (decodificar em codigo.js)
function abrirDefinicao(def) {
  rascunho = { id: null, nome: def.nome, tema: TEMAS[def.tema] ? def.tema : TEMA_DE_CIMA, blocos: JSON.parse(JSON.stringify(def.blocos)), autor: def.autor || "", jogo: def.jogo || null };
  paraMontagemLivre();
  salvoComo = foto();
  abrirConstrucao();
}
// O tema das PISTAS NOVAS (02/12, pedido do usuário: o Natal; as oficiais, as
// salvas e as abertas por código continuam com o delas). Indisponível (o Natal, desde 26/12) = Clássico.
const TEMA_DAS_PISTAS_NOVAS = "natal";
function novaPista() {
  // VAZIA (pedido do usuário, 28/11): o COMEÇO e o FINAL vêm da barra de baixo
  const tema = TEMAS[TEMA_DAS_PISTAS_NOVAS] && !TEMAS[TEMA_DAS_PISTAS_NOVAS].indisponivel ? TEMA_DAS_PISTAS_NOVAS : TEMA_DE_CIMA;
  rascunho = { id: null, nome: "", tema, blocos: [], jogo: VERSAO_DO_JOGO };   // (sem nome: pedido do usuário, 30/11; jogo: a versão em que foi feita — o rebote do BUMPER, 09/12)
  salvoComo = "";
  abrirConstrucao();
}
$("ed-nova").addEventListener("click", () => { if (podeMexer()) novaPista(); });
$("ed-voltar-selecao").addEventListener("click", fecharEditor);

// ---------- Construção ----------
function abrirConstrucao() {
  $("ed-lista").hidden = true;
  $("ed-construcao").hidden = false;
  proximoId = Math.max(0, ...rascunho.blocos.map((b) => b.id)) + 1;
  marcados = new Set();
  historico = []; refeitos = []; fotoAtual = null;
  $("ed-nome").value = rascunho.nome;
  if (EXTERNO) $("ed-autor-campo").value = rascunho.autor || "";
  prepararEngrenagem();
  // pista da comunidade: nome e autor fixos; blocos travados até destravar
  travada = !!rascunho.comunidade;
  $("ed-nome").readOnly = !!rascunho.comunidade;
  $("ed-nome").title = rascunho.comunidade ? "Pista da comunidade: o nome não muda" : "";
  $("ed-autor").hidden = !rascunho.comunidade;
  $("ed-autor").textContent = rascunho.comunidade ? `por ${rascunho.autor}` : "";
  mostrarTravada();
  mostrarTema();
  ajustarTela();
  centroDoCampo = null;
  reanalisar();
  verTudo();
  // o CENTRO do campo: o meio da pista toda (pista nova: o meio da tela) — fixo até sair
  const c = analise && analise.pista && analise.pista.blocos.length ? analise.pista.caixa : null;
  centroDoCampo = c ? [Math.round((c.x1 + c.x2) / 2), Math.round((c.y1 + c.y2) / 2)] : [Math.round(cam.x), Math.round(cam.y)];
  conferirCampo(analise);
  mostrarSituacao();
  mostrarPainel();
  desenharBiblioteca();
  requestAnimationFrame(quadro);
}
// O selo TRAVADA e o botão Destravar (só nas pistas da comunidade)
function mostrarTravada() {
  const daComunidade = !!(rascunho && rascunho.comunidade);
  $("ed-travada").hidden = !daComunidade || !travada;
  $("ed-destravar").hidden = !daComunidade || !travada;
  $("ed-tema").disabled = travada;
}
$("ed-destravar").addEventListener("click", () => {
  if (!travada || !confirmar($("ed-destravar"), "Clique de novo para destravar")) return;
  travada = false;
  mostrarTravada();
  mostrarPainel();
  mostrarSituacao();
  recado("Destravada: os blocos podem ser ajustados (o nome e o autor continuam fixos).", "ok");
});
function sairDaConstrucao() {
  fecharTemas();
  if (mudou() && !confirmar($("ed-sair"), EXTERNO ? "Sair sem gerar o código?" : "Sair sem salvar?")) return;
  rascunho = null;
  mostrarLista();
  buscarLista();
}
$("ed-sair").addEventListener("click", sairDaConstrucao);
$("ed-nome").addEventListener("input", () => { if (rascunho && !rascunho.comunidade) { rascunho.nome = $("ed-nome").value; mostrarSituacao(); } });
$("ed-autor-campo").addEventListener("input", () => { if (rascunho) { rascunho.autor = $("ed-autor-campo").value; mostrarSituacao(); } });
$("ed-salvar").addEventListener("click", salvar);
$("ed-testar").addEventListener("click", () => testar());
$("ed-setas").addEventListener("change", () => { prepararSetas(); });

// CHECKPOINTS DO TESTE (01/12, pedidos do usuário: "um botão para arrastar um
// CHECK POINT, para não ter que testar tudo desde o começo"; "você arrasta a
// bandeira para um bloco, então roda a partir dali"; "pode ter 3"): até
// MAXIMO_DE_CHECKPOINTS bandeiras, cada uma PRESA na peça em que foi solta
// (rascunho.checkpoints = [{bloco, x, y}] no jeito da peça: a peça anda ou gira,
// ela vai junto; a peça some, ela some). Só o editor: NÃO vai no código de
// pista nem é salva com a pista. Arrastar pelo botão da barra do Ímã (com 3,
// ele fica desabilitado) ou a própria bandeira no mapa (pelo ponto em que foi
// pega); soltar FORA da pista tira; a lixeira embaixo dela tira. No Testar, as
// bandeiras Início e Checkpoint 1–3 escolhem onde as bolinhas nascem.
const MAXIMO_DE_CHECKPOINTS = 3;
let arrasteDaBandeira = null;   // {sx, sy, qual} (na tela) enquanto ela é arrastada (qual: o índice; -1 = nova, do botão)
// (01/12, pedido do usuário: "aparecer a lixeira só se clicar na bandeira"):
// clicar (sem arrastar) numa bandeira a escolhe e mostra a lixeira; clicar em
// outro lugar tira a escolha
let bandeiraEscolhida = -1;
const listaDeCheckpoints = () => (rascunho && Array.isArray(rascunho.checkpoints) ? rascunho.checkpoints : []);
function checkpointsNoMundo() {
  const saida = [];
  for (const c of listaDeCheckpoints()) { const b = blocoPorId(c.bloco); if (b) saida.push(transformacao(b).ponto([c.x, c.y])); }
  return saida;
}
function pecaComChaoEm(wx, wy) {
  const bl = analise && analise.pista ? analise.pista.blocos : [];
  for (let k = bl.length - 1; k >= 0; k--) { const b = bl[k]; if (BLOCOS[b.tipo].solto) continue; if (b.formas.some((f) => dentroDoPoligono(wx, wy, f))) return b.id; }
  return null;
}
// O lugar da bandeira numa peça: o MEIO do caminho dela (as bolinhas nascem
// dali para trás); peça sem caminho = o meio da caixa
function pontoDaBandeiraNaPeca(id) {
  const info = infoDe(id);
  if (!info) return null;
  const c = info.caminho || [];
  if (c.length >= 2) {
    let total = 0; for (let i = 1; i < c.length; i++) total += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]);
    let falta = total / 2;
    for (let i = 1; i < c.length; i++) {
      const d = Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]);
      if (d >= falta) { const f = falta / (d || 1); return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * f, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * f]; }
      falta -= d;
    }
  }
  return [(info.caixa.x1 + info.caixa.x2) / 2, (info.caixa.y1 + info.caixa.y2) / 2];
}
function tirarCheckpoint(qual) {
  bandeiraEscolhida = -1;
  rascunho.checkpoints = listaDeCheckpoints().filter((_, i) => i !== qual);
  mostrarBotaoDaBandeira(); recado("Checkpoint tirado.", "ok");
}
function soltarBandeira(sx, sy, qual = -1) {
  const [wx, wy] = paraMundo(sx, sy), id = pecaComChaoEm(wx, wy);
  // (01/12, pedido do usuário: "se arrastar o checkpoint para fora, você tira ele")
  if (id === null) { if (qual >= 0) tirarCheckpoint(qual); else recado("Solte a bandeira em cima de uma peça da pista.", "aviso"); return; }
  const T = transformacao(blocoPorId(id)), dx = wx - T.x, dy = wy - T.y, c = Math.cos(-T.angulo), s = Math.sin(-T.angulo);
  const ponto = { bloco: id, x: dx * c - dy * s, y: dx * s + dy * c }, lista = listaDeCheckpoints().filter((q) => blocoPorId(q.bloco));
  if (qual >= 0 && qual < lista.length) lista[qual] = ponto;
  else if (lista.length < MAXIMO_DE_CHECKPOINTS) lista.push(ponto);
  else { recado(`No máximo ${MAXIMO_DE_CHECKPOINTS} checkpoints.`, "aviso"); return; }
  rascunho.checkpoints = lista;
  mostrarBotaoDaBandeira();
  if (qual < 0) recado("Checkpoint marcado: no Testar, clique na bandeira dele para começar dali.", "ok");
}
// (o botão: desabilitado no lugar com 3 — botões não somem)
function mostrarBotaoDaBandeira() {
  const b = $("ed-checkpoint"); if (!b) return;
  const n = checkpointsNoMundo().length;
  b.classList.toggle("aceso", n > 0);
  b.disabled = n >= MAXIMO_DE_CHECKPOINTS || !podeMexer();
  b.title = n >= MAXIMO_DE_CHECKPOINTS ? `Já tem ${MAXIMO_DE_CHECKPOINTS} checkpoints: tire um (lixeira embaixo dele) para pôr outro` : "Checkpoint: arraste a bandeira até uma peça. No Testar, escolha começar dela (500 bolinhas em fila)";
}
// (na tela: o pé do mastro de cada uma e a lixeira embaixo)
const bandeirasNaTela = () => checkpointsNoMundo().map((p) => paraTela(p[0], p[1]));
const lixeiraDaBandeira = (q) => ({ x: q[0] + 12 - LADO_DO_BOTAO / 2, y: q[1] + 14, L: LADO_DO_BOTAO });
function bandeiraEm(sx, sy) { const l = bandeirasNaTela(); for (let i = l.length - 1; i >= 0; i--) { const q = l[i]; if (sx >= q[0] - 12 && sx <= q[0] + 36 && sy >= q[1] - 44 && sy <= q[1] + 10) return i; } return -1; }
function lixeiraEm(sx, sy) { const q = bandeirasNaTela()[bandeiraEscolhida]; if (!q) return -1; const k = lixeiraDaBandeira(q); return sx >= k.x && sx <= k.x + k.L && sy >= k.y && sy <= k.y + k.L ? bandeiraEscolhida : -1; }
// (01/12, o usuário: "você não arrasta no ponto que clicou" — pegando a bandeira
// no mapa, ela continua presa no ponto em que foi pega: guarda a diferença
// entre o PÉ DO MASTRO e o mouse; vinda do botão, o pé fica no mouse)
function comecarArrasteDaBandeira(e, qual = -1) {
  if (!podeMexer()) return;
  if (qual < 0 && checkpointsNoMundo().length >= MAXIMO_DE_CHECKPOINTS) return;
  e.preventDefault();
  const r = tela.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, pe = qual >= 0 ? bandeirasNaTela()[qual] : null;
  const ox = pe ? pe[0] - mx : 0, oy = pe ? pe[1] - my : 0;
  // ÍMÃ (01/12, pedido do usuário: "ela vai pulando de bloco em bloco até você
  // soltar"): com o pé do mastro em cima de uma peça, a bandeira PULA para o
  // meio do caminho dela; fora das peças, segue o mouse (e soltar ali tira)
  // (01/12, pedido do usuário: "não dê para colocar 2 checkpoints no mesmo bloco":
  // a peça que já tem OUTRO checkpoint não puxa a bandeira)
  const ocupada = (id) => listaDeCheckpoints().some((c, i) => i !== qual && c.bloco === id);
  const onde = (x, y) => {
    const [wx, wy] = paraMundo(x, y), id0 = pecaComChaoEm(wx, wy), jaTem = id0 !== null && ocupada(id0), id = jaTem ? null : id0;
    const q = id !== null ? pontoDaBandeiraNaPeca(id) : null;
    if (!q) return { sx: x, sy: y, qual, bloco: null, jaTem };
    const [px, py] = paraTela(q[0], q[1]);
    return { sx: px, sy: py, qual, bloco: id };
  };
  arrasteDaBandeira = onde(mx + ox, my + oy);
  const mover = (ev) => { const r2 = tela.getBoundingClientRect(); arrasteDaBandeira = onde(ev.clientX - r2.left + ox, ev.clientY - r2.top + oy); };
  const soltar = (ev) => {
    window.removeEventListener("pointermove", mover); window.removeEventListener("pointerup", soltar); window.removeEventListener("pointercancel", soltar);
    const r2 = tela.getBoundingClientRect(), fim = onde(ev.clientX - r2.left + ox, ev.clientY - r2.top + oy);
    arrasteDaBandeira = null;
    if (ev.type !== "pointerup") return;
    // (só um CLIQUE na bandeira do mapa: ela fica escolhida, com a lixeira; não muda de lugar)
    if (qual >= 0 && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) { bandeiraEscolhida = qual; return; }
    bandeiraEscolhida = -1;
    if (fim.bloco !== null) soltarBandeira(fim.sx, fim.sy, qual);
    else if (fim.jaTem) recado("Essa peça já tem um checkpoint: um por peça.", "aviso");   // (a que estava andando volta para o lugar dela)
    else if (qual >= 0) tirarCheckpoint(qual);   // (fora das peças ou da tela: tira)
    else recado("Solte a bandeira em cima de uma peça da pista.", "aviso");
  };
  window.addEventListener("pointermove", mover); window.addEventListener("pointerup", soltar); window.addEventListener("pointercancel", soltar);
}
$("ed-checkpoint").addEventListener("pointerdown", (e) => comecarArrasteDaBandeira(e, -1));
function desenharCheckpoint() {
  const lista = bandeirasNaTela();
  if (!lista.length && !arrasteDaBandeira) return;
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  lista.forEach((q, i) => {
    if (arrasteDaBandeira && arrasteDaBandeira.qual === i) return;   // (a que está andando vai no mouse)
    desenharBandeira(ctx, q[0], q[1], "#f59e0b", "", true);   // (sem nome: pedido do usuário, 01/12)
    if (!arrasteDaBandeira && podeMexer() && i === bandeiraEscolhida) {
      // a lixeira, igual à dos blocos
      const { x: x0, y: y0, L } = lixeiraDaBandeira(q), mx = x0 + L / 2;
      ctx.beginPath(); ctx.roundRect(x0, y0, L, L, 8); ctx.fillStyle = "rgba(20, 18, 34, 0.94)"; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "#f87171"; ctx.stroke();
      ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#fca5a5";
      ctx.beginPath(); ctx.moveTo(x0 + 9, y0 + 11); ctx.lineTo(x0 + L - 9, y0 + 11); ctx.moveTo(mx - 3, y0 + 8); ctx.lineTo(mx + 3, y0 + 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0 + 11, y0 + 14); ctx.lineTo(x0 + 12.5, y0 + L - 8); ctx.lineTo(x0 + L - 12.5, y0 + L - 8); ctx.lineTo(x0 + L - 11, y0 + 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx - 3, y0 + 17); ctx.lineTo(mx - 3, y0 + L - 12); ctx.moveTo(mx + 3, y0 + 17); ctx.lineTo(mx + 3, y0 + L - 12); ctx.stroke();
    }
  });
  if (arrasteDaBandeira) desenharBandeira(ctx, arrasteDaBandeira.sx, arrasteDaBandeira.sy, "#f59e0b", "", true);
  ctx.restore();
}
// TESTE: a pista como está AGORA (até sem salvar) roda nesta página, com
// bolinhas de teste, sem falar com o programa (iniciarTeste em corrida.js)
// completo (editor externo): o teste que libera o código — do Começo, sem os checkpoints
function testar(completo = false) {
  if (!rascunho || !aoTestar) return;
  rascunho.nome = $("ed-nome").value.replace(/\s+/g, " ").trim() || "Pista sem nome";
  reanalisar();
  // (sem o Final também dá: o teste de um pedaço, a partir do checkpoint — 01/12)
  const outroErro = analise.erros.find((e) => !e.semFinal);
  if (!podeTestar(analise)) { recado(`Para testar: ${outroErro ? outroErro.texto : "a pista tem um problema."}`, "erro"); return; }
  arraste = null;
  $("editor").hidden = true;
  fecharTemas();
  const copia = JSON.parse(JSON.stringify({ nome: rascunho.nome, tema: rascunho.tema, modo: "cima", blocos: rascunho.blocos, jogo: rascunho.jogo, checkpoints: completo ? [] : checkpointsNoMundo(), completo }));
  const erro = aoTestar(copia, () => {
    $("editor").hidden = false;
    ajustarTela();
    requestAnimationFrame(quadro);
    recado("Voltou do teste.", "ok");
  });
  // (recusou na hora: o próximo quadro do editor já estava marcado — pedir outro deixava dois ciclos)
  if (erro) { $("editor").hidden = false; recado(`Para testar: ${erro}`, "erro"); }
}
let salvando = false;   // (26/12: Ctrl+S repetido numa pista nova mandava dois pedidos sem id = duas pistas)
async function salvar() {
  if (!rascunho || salvando) return;
  if (EXTERNO) { gerarCodigo(); return; }
  if (!podeMexer()) { recado(erroDoArquivo || "Tem uma corrida aberta: salve na seleção de pistas.", "erro"); return; }
  rascunho.nome = $("ed-nome").value.replace(/\s+/g, " ").trim();
  $("ed-nome").value = rascunho.nome;
  if (!rascunho.nome) { recado("Dê um nome para a pista.", "erro"); $("ed-nome").focus(); return; }
  reanalisar();
  if (!analise.ok) { recado(`Não dá para salvar: ${contar(analise.erros.length, "problema", "problemas")}: clique na situação, em cima, para ver.`, "erro"); marcados.clear(); mostrarPainel(); return; }
  $("ed-salvar").disabled = true;
  // (26/12: "salvo" é o que FOI MANDADO: o que mudou enquanto gravava continua "não salvo")
  const mandado = rascunho, fotoMandada = foto();
  salvando = true;
  const r = await enviar({ acao: "salvar", pista: { id: rascunho.id, nome: rascunho.nome, tema: rascunho.tema, modo: "cima", blocos: rascunho.blocos, jogo: rascunho.jogo } });
  salvando = false;
  $("ed-salvar").disabled = false;
  if (rascunho !== mandado) { if (r.ok) buscarLista(); return; }   // (abriu outra pista enquanto gravava)
  if (r.ok) {
    rascunho.id = r.pista.id;
    salvoComo = fotoMandada;
    recado(`Pista "${r.pista.nome || rascunho.nome}" salva.`, "ok");
    buscarLista();
  } else recado(r.erro || "Não consegui salvar.", "erro");
  mostrarSituacao();
}

// (editor externo) "Gerar código": o externo.js mostra o código para copiar
// e guardar; aqui só confere o que dá para conferir antes
// (30/11, pedido do usuário: o nome da pista e o do autor são pedidos numa
// janela no meio da tela ao clicar em Gerar código; OK = gera)
function gerarCodigo() {
  rascunho.nome = $("ed-nome").value.replace(/\s+/g, " ").trim();
  $("ed-nome").value = rascunho.nome;
  reanalisar();
  if (!analise.ok) { recado(`Ainda não dá: ${contar(analise.erros.length, "problema", "problemas")}: clique na situação, em cima, para ver.`, "erro"); marcados.clear(); mostrarPainel(); return; }
  // (26/12, pedido do usuário: só gera a pista testada do Começo ao Final com 300 bolinhas)
  if (opcoesExternas.faltaTestar && opcoesExternas.faltaTestar({ blocos: rascunho.blocos, jogo: rascunho.jogo }, () => testar(true))) return;
  opcoesExternas.aoPedirNomes({ nome: rascunho.nome, autor: rascunho.autor || "" }, (nome, autor) => {
    const erro = opcoesExternas.aoGerarCodigo({ nome, tema: rascunho.tema, modo: "cima", blocos: rascunho.blocos, jogo: rascunho.jogo }, autor);
    if (erro) return erro;   // (a janela mostra e continua aberta)
    rascunho.nome = nome; rascunho.autor = autor;
    $("ed-nome").value = nome; $("ed-autor-campo").value = autor;
    salvoComo = foto();
    mostrarSituacao();
    return null;
  });
}
// (editor externo) há mudança sem código gerado? (aviso ao fechar a página)
export const temMudancaSemCodigo = () => !!(rascunho && mudou());

// ---------- TEMA ----------
// O botão TEMA abre a lista: cada tema com a prévia DESTA pista nele
function mostrarTema() {
  if (!rascunho) return;
  const tema = TEMAS[rascunho.tema] || TEMAS[TEMA_DE_CIMA];
  $("ed-tema-nome").textContent = tema.nome;
  $("ed-tema-amostra").style.background = `linear-gradient(135deg, ${tema.fundo[1]} 0 50%, ${tema.parede[1]} 50% 100%)`;
  for (const b of $("ed-temas").querySelectorAll("button")) b.classList.toggle("escolhido", b.dataset.tema === rascunho.tema);
}
function abrirTemas() {
  const caixa = $("ed-temas");
  if (!caixa.dataset.pronta) {
    caixa.dataset.pronta = "1";
    for (const [id, tema] of Object.entries(TEMAS)) {
      const b = elemento("button", "ed-tema-opcao");
      b.dataset.tema = id;
      const previa = elemento("canvas", "ed-tema-previa");
      previa.setAttribute("aria-hidden", "true");
      b.append(previa, elemento("span", "", tema.nome));
      b.addEventListener("click", () => { if (!rascunho || b.disabled) return; rascunho.tema = id; reanalisar(); mostrarTema(); redesenharPrevias(); });
      caixa.append(b);
    }
  }
  caixa.hidden = false;
  mostrarTema();
  // TEMA INDISPONÍVEL (`indisponivel: true` em temas.js — 02/12, pedido do usuário:
  // o Natal é temporário): SAI DA LISTA ("desabilitado sai da lista" — exceção do
  // usuário à regra dos botões que não somem), menos na pista que já usa ele;
  // essas continuam desenhadas com ele e os códigos abrem
  for (const b of caixa.querySelectorAll("button")) {
    const fora = !!(TEMAS[b.dataset.tema] && TEMAS[b.dataset.tema].indisponivel) && b.dataset.tema !== rascunho.tema;
    b.disabled = fora; b.hidden = fora;
  }
  for (const b of caixa.querySelectorAll("button")) {
    const c = b.querySelector("canvas"), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (!w || !h || !analise || !analise.pista) continue;
    c.width = w; c.height = h;
    desenharPistaPequena(c.getContext("2d"), { ...analise.pista, tema: b.dataset.tema }, w, h, 6 * dpr);
  }
}
function fecharTemas() { $("ed-temas").hidden = true; }
$("ed-tema").addEventListener("click", () => { if (travada) return; if ($("ed-temas").hidden) abrirTemas(); else fecharTemas(); });
document.addEventListener("pointerdown", (e) => { if (!$("ed-temas").hidden && !e.target.closest("#ed-temas, #ed-tema")) fecharTemas(); });

// ---------- Desfazer (Ctrl+Z) e refazer (Ctrl+Y) ----------
// Toda mudança passa por reanalisar(): o desenho (tema + blocos) é comparado
// com o último; se mudou, o anterior vai para o histórico. Um gesto inteiro
// do mouse (arrastar uma barra) vira UM passo. O nome fica de fora.
const MAXIMO_DO_HISTORICO = 150;
let gestoDosVoos = null;
let historico = [], refeitos = [], fotoAtual = null, emGesto = false, gestoGravado = false;
const fotoDoDesenho = () => JSON.stringify({ tema: rascunho.tema, blocos: rascunho.blocos });
function anotarMudanca() {
  if (!rascunho) return;
  const f = fotoDoDesenho();
  if (fotoAtual === null) { fotoAtual = f; return; }
  if (f === fotoAtual) return;
  if (!emGesto || !gestoGravado) {
    historico.push(fotoAtual);
    if (historico.length > MAXIMO_DO_HISTORICO) historico.shift();
    refeitos = [];
    gestoGravado = emGesto;
  }
  fotoAtual = f;
}
window.addEventListener("pointerdown", () => { emGesto = true; gestoGravado = false; gestoDosVoos = null; }, true);
const fimDoGesto = () => { emGesto = false; gestoDosVoos = null; if (gestoGravado && historico.at(-1) === fotoAtual) historico.pop(); gestoGravado = false; };
window.addEventListener("pointerup", fimDoGesto, true);
window.addEventListener("pointercancel", fimDoGesto, true);
function voltarPara(f) {
  const d = JSON.parse(f);
  rascunho.tema = d.tema;
  rascunho.blocos = d.blocos;
  fotoAtual = f;
  proximoId = Math.max(proximoId, ...rascunho.blocos.map((b) => b.id + 1));
  const existe = new Set(rascunho.blocos.map((b) => b.id));
  marcados = new Set([...marcados].filter((id) => existe.has(id)));
  reanalisar();
  mostrarTema();
  mostrarPainel();
}
// (26/12: com o mouse ainda ARRASTANDO, desfazer ou apagar tirava a peça da mão e dava erro)
const arrastandoPeca = () => !!arraste && (arraste.tipo === "mover" || arraste.tipo === "alca");
function desfazer() {
  if (!podeMexer() || arrastandoPeca()) return;
  if (!historico.length) { recado("Nada para desfazer.", "aviso"); return; }
  refeitos.push(fotoAtual);
  voltarPara(historico.pop());
  recado("Desfeito (Ctrl+Y refaz).", "ok");
}
function refazer() {
  if (!podeMexer() || arrastandoPeca()) return;
  if (!refeitos.length) { recado("Nada para refazer.", "aviso"); return; }
  historico.push(fotoAtual);
  voltarPara(refeitos.pop());
  recado("Refeito.", "ok");
}

// Confere e monta a pista de novo (depois de qualquer mudança)
function reanalisar() {
  arrumarPortais();
  arrumarBotoes();
  anotarMudanca();
  analise = montarPista(rascunho, { quantas: 1000, campo: TAMANHO_DO_CAMPO });   // (campo: 02/12, o limite do campo)
  msDosEncontros = analise.pista.msDosEncontros || 0;
  conferirCampo(analise);
  avisarChoquesNoAr(analise);
  prepararSetas();
  mostrarSituacao();
}
// ---------- CHOQUE NO AR entre canhões (01/12, pedido do usuário: "se tiver 2
// canhões onde as bolinhas podem se bater, avisar no editor onde seria e como
// seria") ----------
// Cada canhão atira do gatilho para um ponto da ÁREA de pouso, num arco (a
// mesma conta da física: altura × 4f(1 − f) + a elevação da boca). Aqui saem
// TIROS_DE_AMOSTRA voos de cada canhão (pontos do gatilho × pontos da área) e,
// onde um voo de um canhão passa a menos de uma bolinha de um voo de OUTRO
// canhão contando a altura, é choque possível. A chance (alta/média/baixa) é
// quanto dos voos dos dois passa por ali; "continuam"/"caem da pista" olha se
// tem chão embaixo. Só roda quando a pista muda e só com 2 canhões ou mais.
// A área do choque como uma "GOSMA" (01/12, pedido do usuário): em volta dos
// pontos, um contorno redondo (a largura dos pontos em cada direção + uma
// folga) com uma ondulação leve e fixa (a mesma para os mesmos canhões)
function contornoDeGosma(pts, cx, cy, semente) {
  const n = 40, folga = 18, f1 = (semente % 17) * 0.37, f2 = (semente % 11) * 0.61, contorno = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, ux = Math.cos(t), uy = Math.sin(t);
    let alcance = 0;
    for (const [x, y] of pts) alcance = Math.max(alcance, (x - cx) * ux + (y - cy) * uy);
    const r = (alcance + folga) * (1 + 0.07 * Math.sin(3 * t + f1) + 0.045 * Math.sin(5 * t + f2));
    contorno.push([cx + ux * r, cy + uy * r]);
  }
  return contorno;
}
// DESEMPENHO (01/12, medido no editor: a 1ª versão levava 7 ms com 2 canhões
// cruzando e 1 s com 20 — e roda também no arrasto): cada canhão guarda os voos
// prontos (pontos num Float64Array, a caixa e a grade deles) e um par só é
// comparado se as caixas se tocam; distância sem raiz.
const CHOQUE = { gatilho: 4, frente: 3, lado: 5, pedacos: 19, celula: 2 * RAIO };
function voosDoCanhao(c) {
  const [g1x, g1y, g2x, g2y] = c.gatilho, a = c.area, n = CHOQUE.gatilho * CHOQUE.frente * CHOQUE.lado, P = CHOQUE.pedacos + 1;
  const pts = new Float64Array(n * P * 3);
  let w = 0, x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (let i = 0; i < CHOQUE.gatilho; i++) {
    const t = (i + 0.5) / CHOQUE.gatilho, lx = g1x + (g2x - g1x) * t, ly = g1y + (g2y - g1y) * t;
    for (let j = 0; j < CHOQUE.frente; j++) for (let k = 0; k < CHOQUE.lado; k++) {
      const frente = a ? a.perto + ((a.longe - a.perto) * j) / Math.max(1, CHOQUE.frente - 1) : c.velocidade * 30 * c.duracao;
      const lado = a ? -a.lado + (2 * a.lado * k) / Math.max(1, CHOQUE.lado - 1) : 0;
      const qx = c.de[0] + c.dir[0] * frente - c.dir[1] * lado, qy = c.de[1] + c.dir[1] * frente + c.dir[0] * lado;
      for (let m = 0; m < P; m++) {
        const f = m / (P - 1), x = lx + (qx - lx) * f, y = ly + (qy - ly) * f;
        pts[w++] = x; pts[w++] = y; pts[w++] = (c.altura || 120) * 4 * f * (1 - f) + ELEVACAO_DO_CANHAO * (1 - f);
        if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
      }
    }
  }
  const C = CHOQUE.celula, grade = new Map();
  for (let q = 0; q < pts.length; q += 3) { const kk = Math.floor(pts[q] / C) * 65536 + Math.floor(pts[q + 1] / C); const l = grade.get(kk); if (l) l.push(q); else grade.set(kk, [q]); }
  return { pts, P, n, caixa: [x1, y1, x2, y2], grade };
}
// Cada piso entra nas células da sua caixa. O teste de chão ainda usa o polígono.
const CELULA_PISOS_DOS_CHOQUES = 256;
function gradeDePisosDosChoques(pisos) {
  const caixas = [], C = CELULA_PISOS_DOS_CHOQUES;
  for (const piso of pisos) {
    if (!piso.length) continue;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const [x, y] of piso) {
      x1 = Math.min(x1, x); y1 = Math.min(y1, y);
      x2 = Math.max(x2, x); y2 = Math.max(y2, y);
    }
    // A folga em x cobre arredondamentos no cruzamento da borda do polígono.
    x1 = Math.floor((x1 - 1) / C); x2 = Math.floor((x2 + 1) / C);
    y1 = Math.floor(y1 / C); y2 = Math.floor(y2 / C);
    // Caixas enormes ou coordenadas fora da faixa da grade usam a busca original.
    if (!(Math.max(-x1, -y1, x2, y2) <= 2 ** 30) || (x2 - x1 + 1) * (y2 - y1 + 1) > 256) return null;
    caixas.push([piso, x1, y1, x2, y2]);
  }
  const grade = new Map();
  for (const [piso, x1, y1, x2, y2] of caixas) {
    for (let x = x1; x <= x2; x++) {
      let coluna = grade.get(x);
      if (!coluna) grade.set(x, coluna = new Map());
      for (let y = y1; y <= y2; y++) {
        const l = coluna.get(y);
        if (l) l.push(piso); else coluna.set(y, [piso]);
      }
    }
  }
  return grade;
}
function intersecaoDosVoos(A, Bv) {
  const ca = A.caixa, C = CHOQUE.celula, D2 = (2 * RAIO) ** 2;
  const deA = new Set(), deB = new Set(), pontos = new Map(), pb = Bv.pts, pa = A.pts;
  for (let q = 0; q < pb.length; q += 3) {
    const x = pb[q], y = pb[q + 1], h = pb[q + 2];
    if (x < ca[0] - C || x > ca[2] + C || y < ca[1] - C || y > ca[3] + C) continue;
    const cx = Math.floor(x / C), cy = Math.floor(y / C);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = A.grade.get((cx + i) * 65536 + cy + j);
      if (!l) continue;
      for (const o of l) {
        const dx = x - pa[o], dy = y - pa[o + 1], dh = h - pa[o + 2];
        if (dx * dx + dy * dy + dh * dh >= D2) continue;
        deA.add((o / 3 / A.P) | 0); deB.add((q / 3 / Bv.P) | 0);
        const mx = (x + pa[o]) / 2, my = (y + pa[o + 1]) / 2, km = Math.floor(mx / 12) * 65536 + Math.floor(my / 12);
        if (!pontos.has(km)) pontos.set(km, [mx, my]);
        i = j = 2; break;   // (um encontro por ponto basta: para de procurar)
      }
    }
  }
  if (!pontos.size) return null;
  return { pts: [...pontos.values()], forca: Math.sqrt((deA.size / A.n) * (deB.size / Bv.n)) };
}
// Só a última montagem do gesto. Compare os dados já transformados, inclusive
// quando é outra peça que muda o voo. O chão não faz parte da interseção.
function choquesDosCanhoes(p) {
  const gesto = gestoDosVoos;
  const canhoes = (p && p.canhoes) || [];
  const anteriores = gesto?.voos;
  if (gesto) gesto.voos = new Map();
  if (canhoes.length < 2) return [];
  const pisos = p.pisos || [];
  // Em pistas pequenas a busca direta evita o custo de montar a grade.
  const indexarPisos = canhoes.length >= 4 && pisos.length >= 48;
  let gradeDosPisos;
  const voos = canhoes.map(c => {
    if (!gesto) return voosDoCanhao(c);
    const a = c.area, chave = [...c.gatilho, ...c.de, ...c.dir, c.altura, !!a,
      ...(a ? [a.perto, a.longe, a.lado] : [c.velocidade, c.duracao])];
    const antes = anteriores?.get(c.bloco);
    const voo = antes && chave.every((v, i) => Object.is(v, antes.chave[i])) ? antes.voo : voosDoCanhao(c);
    gesto.voos.set(c.bloco, { chave, voo, pares: new Map() });
    return voo;
  });
  const C = CHOQUE.celula, lista = [];
  for (let a = 0; a < canhoes.length; a++) for (let b = a + 1; b < canhoes.length; b++) {
    const A = voos[a], Bv = voos[b], ca = A.caixa, cb = Bv.caixa;
    if (ca[2] + C < cb[0] || cb[2] + C < ca[0] || ca[3] + C < cb[1] || cb[3] + C < ca[1]) continue;   // (as faixas nem se tocam)
    const antes = anteriores?.get(canhoes[a].bloco);
    let par = antes?.voo === A ? antes.pares.get(Bv) : undefined;
    if (par === undefined) par = intersecaoDosVoos(A, Bv);
    const atual = gesto?.voos.get(canhoes[a].bloco);
    if (atual?.voo === A) atual.pares.set(Bv, par);
    if (!par) continue;
    const { pts, forca } = par;
    // Monta a grade só no primeiro choque desta análise.
    if (indexarPisos && gradeDosPisos === undefined) gradeDosPisos = gradeDePisosDosChoques(pisos);
    const celula = CELULA_PISOS_DOS_CHOQUES;
    const comChao = pts.filter(([x, y]) => {
      const candidatos = gradeDosPisos ? gradeDosPisos.get(Math.floor(x / celula))?.get(Math.floor(y / celula)) : pisos;
      return candidatos?.some((q) => dentroDoPoligono(x, y, q));
    }).length / pts.length;
    const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
    lista.push({ a: canhoes[a], b: canhoes[b], pontos: pts, centro: [cx, cy], contorno: contornoDeGosma(pts, cx, cy, canhoes[a].bloco * 7 + canhoes[b].bloco),
                 chance: forca >= 0.35 ? "alta" : forca >= 0.15 ? "média" : "baixa",
                 depois: comChao >= 0.8 ? "continuam" : comChao <= 0.2 ? "caem da pista" : "algumas caem" });
  }
  return lista;
}
// a faixa por onde o tiro voa: do gatilho até a área de pouso (o contorno dos dois)
function faixaDoVoo(c) {
  const a = c.area, [g1x, g1y, g2x, g2y] = c.gatilho, pts = [[g1x, g1y], [g2x, g2y]];
  const ponto = (frente, lado) => [c.de[0] + c.dir[0] * frente - c.dir[1] * lado, c.de[1] + c.dir[1] * frente + c.dir[0] * lado];
  if (a) for (const f of [a.perto, a.longe]) for (const l of [-a.lado - RAIO, a.lado + RAIO]) pts.push(ponto(f, l));
  else { const L = c.velocidade * 30 * c.duracao; pts.push(ponto(L, -RAIO), ponto(L, RAIO)); }
  // (o contorno: o polígono convexo em volta dos pontos)
  pts.sort((u, v) => u[0] - v[0] || u[1] - v[1]);
  const vira = (o, u, v) => (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]);
  const meia = (lista) => { const h = []; for (const q of lista) { while (h.length >= 2 && vira(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...meia(pts), ...meia(pts.slice().reverse())];
}
function desenharFaixaDoVoo(ctx, c, escolhido) {
  const pol = faixaDoVoo(c);
  ctx.fillStyle = escolhido ? "rgba(147, 197, 253, 0.22)" : "rgba(147, 197, 253, 0.07)";
  ctx.beginPath(); pol.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill();
  if (escolhido) { ctx.strokeStyle = "rgba(147, 197, 253, 0.6)"; ctx.lineWidth = 2 / cam.zoom; ctx.setLineDash([10 / cam.zoom, 8 / cam.zoom]); ctx.stroke(); ctx.setLineDash([]); }
}
function etiquetaNoMundo(ctx, x, y, texto, fundo, letra) {
  const k = 1 / cam.zoom;
  ctx.font = `600 ${12 * k}px system-ui, sans-serif`;
  const w = ctx.measureText(texto).width + 16 * k, h = 22 * k;
  ctx.fillStyle = fundo; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 6 * k); ctx.fill();
  ctx.fillStyle = letra; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(texto, x, y);
  ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
}
function desenharEncaixeDuplo(ctx, ima) {
  const k = 1 / cam.zoom;
  if (ima.ajuste) {
    const r = blocoPorId(ima.ajuste.bloco), c = r && conexoesDoBloco(r).saida;
    if (c) etiquetaNoMundo(ctx, c.p[0], c.p[1] - 34 * k, `Reta ${ima.ajuste.mudou > 0 ? "esticada" : "encolhida"} ${Math.round(Math.abs(ima.ajuste.mudou))} px`, "rgba(34, 197, 94, 0.95)", "#052e16");
  }
  if (ima.falta) {
    const { de, para } = ima.falta;
    ctx.strokeStyle = "rgba(251, 191, 36, 0.95)"; ctx.lineWidth = 3 * k; ctx.setLineDash([10 * k, 8 * k]);
    ctx.beginPath(); ctx.moveTo(...de); ctx.lineTo(...para); ctx.stroke(); ctx.setLineDash([]);
    for (const q of [de, para]) { ctx.fillStyle = "rgba(251, 191, 36, 0.95)"; ctx.beginPath(); ctx.arc(q[0], q[1], 6 * k, 0, Math.PI * 2); ctx.fill(); }
    const texto = `Falta ${Math.round(ima.falta.distancia)} px` + (ima.falta.angulo >= 1.5 ? ` · ${Math.round(ima.falta.angulo)}°` : "");
    etiquetaNoMundo(ctx, (de[0] + para[0]) / 2, (de[1] + para[1]) / 2 - 22 * k, texto, "rgba(251, 191, 36, 0.95)", "#3b2203");
  }
}
let listrasDoChoque = null;
function desenharChoquePossivel(ctx, q, z) {
  if (!listrasDoChoque) {
    const c = document.createElement("canvas"); c.width = c.height = 16;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(245, 158, 11, 0.28)"; g.fillRect(0, 0, 16, 16);
    g.strokeStyle = "rgba(245, 158, 11, 0.95)"; g.lineWidth = 4;
    g.beginPath(); for (let k = -16; k <= 32; k += 8) { g.moveTo(k, 16); g.lineTo(k + 16, 0); } g.stroke();
    listrasDoChoque = ctx.createPattern(c, "repeat");
  }
  // (listras do mesmo tamanho na tela, com qualquer zoom)
  listrasDoChoque.setTransform(new DOMMatrix().scale(dpr / z));
  // a gosma: curva macia passando pelo meio de cada lado do contorno
  const c = q.contorno, meio = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
  ctx.beginPath();
  ctx.moveTo(...meio(c[c.length - 1], c[0]));
  for (let i = 0; i < c.length; i++) { const m = meio(c[i], c[(i + 1) % c.length]); ctx.quadraticCurveTo(c[i][0], c[i][1], m[0], m[1]); }
  ctx.closePath();
  ctx.fillStyle = listrasDoChoque; ctx.fill();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.95)"; ctx.lineWidth = 2.5 / cam.zoom; ctx.stroke();
  // a ETIQUETA, em cima da gosma (letra do mesmo tamanho na tela): só "Choque no ar"
  const k = 1 / cam.zoom, cx = q.centro[0], alto = Math.min(...c.map((p) => p[1])), topo = alto - 30 * k, texto = "Choque no ar";
  ctx.font = `600 ${13 * k}px system-ui, sans-serif`;
  const w = ctx.measureText(texto).width + 20 * k, hh = 24 * k;
  ctx.strokeStyle = "rgba(245, 158, 11, 0.95)"; ctx.lineWidth = 1.5 * k;
  ctx.beginPath(); ctx.moveTo(cx, topo + hh / 2); ctx.lineTo(cx, alto); ctx.stroke();
  ctx.fillStyle = "rgba(245, 158, 11, 0.95)";
  ctx.beginPath(); ctx.roundRect(cx - w / 2, topo - hh / 2, w, hh, 6 * k); ctx.fill();
  ctx.fillStyle = "#3b2203"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(texto, cx, topo);
  ctx.textAlign = "start"; ctx.textBaseline = "alphabetic";
}
// os choques vão junto da análise (desenho) e viram avisos na lista da situação
let choquesDoArrasto = { quando: -Infinity, lista: [] };
function avisarChoquesNoAr(an, arrastando = false) {
  if (arrastando && emGesto) gestoDosVoos ??= {};
  else gestoDosVoos = null;
  if (!an) return;
  // (no ARRASTO, no máximo a cada 120 ms: entre uma conta e outra fica a de antes)
  const agora = performance.now();
  if (arrastando && agora - choquesDoArrasto.quando < 120) an.choques = choquesDoArrasto.lista;
  else { an.choques = choquesDosCanhoes(an.pista); choquesDoArrasto = { quando: arrastando ? agora : -Infinity, lista: an.choques }; }
  // (um aviso por choque, mostrado no painel dos DOIS canhões: blocos)
  for (const q of an.choques) an.avisos.push({ texto: "Choque no ar", bloco: q.a.bloco, blocos: [q.a.bloco, q.b.bloco], ir: q.centro, choque: true });
}
// O CONTADOR DE PEÇAS (01/12, pedidos do usuário): ícone de peça + "10/200",
// AO LADO DA ENGRENAGEM (#ed-gaveta: a engrenagem e ele numa linha, #ed-linha-gaveta);
// VERDE até 149, AMARELO de 150 a 189, VERMELHO de 190 (no 200 não entra mais
// nenhuma: ver cabemMais)
const AMARELO_DAS_PECAS = 150, VERMELHO_DAS_PECAS = 190;
function mostrarContadorDePecas() {
  let c = $("ed-pecas");
  if (!c) {
    c = elemento("span", "");
    c.id = "ed-pecas";
    c.append(icone("puzzle"), elemento("span", "ed-pecas-numero"));
    const linha = elemento("div", "");
    linha.id = "ed-linha-gaveta";
    const engrenagem = $("ed-botao-gaveta");
    engrenagem.replaceWith(linha);
    linha.append(engrenagem, c);
  }
  if (!rascunho) return;
  const n = rascunho.blocos.length;
  c.className = n >= VERMELHO_DAS_PECAS ? "erro" : n >= AMARELO_DAS_PECAS ? "aviso" : "ok";
  c.querySelector(".ed-pecas-numero").textContent = ` ${n}/${MAXIMO_DE_BLOCOS}`;
  c.title = n >= MAXIMO_DE_BLOCOS ? `Limite de ${MAXIMO_DE_BLOCOS} peças: não entra mais nenhuma` : `Peças na pista: ${n} de no máximo ${MAXIMO_DE_BLOCOS}`;
}
function mostrarSituacao() {
  if (!rascunho || !analise) return;
  mostrarContadorDePecas();
  const s = $("ed-situacao");
  s.replaceChildren();
  // (as conexões soltas não contam nem aparecem: peça solta pode — pedido do
  // usuário, 30/11. Pronta com aviso = AMARELO com "!"; com problema, vermelho)
  const avisos = analise.avisos.filter((a) => !a.livre).length;
  s.className = !analise.ok ? "erro" : avisos ? "aviso" : "ok";
  s.append(icone(!analise.ok ? "alert-triangle" : avisos ? "alert-circle" : "circle-check"));
  s.append(document.createTextNode(analise.ok ? " Pronta" + (avisos ? ` · ${contar(avisos, "aviso", "avisos")}` : "") : ` ${contar(analise.erros.length, "problema", "problemas")}`));
  s.title = "Clique para ver a lista";
  $("ed-nao-salvo").hidden = !mudou();
  $("ed-salvar").disabled = !podeMexer();
}
$("ed-situacao").addEventListener("click", () => { const c = $("ed-lista-situacao"); mostrarListaDaSituacao(!c || c.hidden); });

// ---------- Mexer nos blocos ----------
const blocoPorId = (id) => rascunho.blocos.find((b) => b.id === id);
const infoDe = (id) => (analise && analise.pista ? analise.pista.blocos.find((b) => b.id === id) : null);
// Os encaixes de agora: [quem sai, quem entra, saída, entrada] (a DIVISÃO
// tem 2 saídas e a JUNÇÃO 2 entradas)
function mapaDeEncaixes() { return [...((analise && analise.ligacoes) || [])]; }
// Os blocos encaixados DEPOIS destes (tudo o que vem depois, por todas as
// saídas) que vão JUNTO quando estes mudam. PRESO NO OUTRO LADO (01/12, pedido
// do usuário: espelhar/mover a Curva de um dos caminhos levava a Junção, que
// também está encaixada no OUTRO caminho): um bloco que também tem entrada
// encaixada em algo que NÃO vai junto fica parado (e o que vem depois dele).
function quemVaiJunto(ids, ligacoes) {
  const presos = new Set();
  for (;;) {
    const vai = new Set(), fila = [...ids], base = new Set(ids);
    while (fila.length) {
      const id = fila.shift();
      for (const [a, b] of ligacoes) if (a === id && !base.has(b) && !vai.has(b) && !presos.has(b)) { vai.add(b); fila.push(b); }
    }
    let novo = false;
    for (const b of vai) if (ligacoes.some(([a, x]) => x === b && !base.has(a) && !vai.has(a))) { presos.add(b); novo = true; }
    if (!novo) return vai;
  }
}
// PEÇAS SOLTAS ENCAIXADAS ENTRE SI (01/12, pedido do usuário): um grupo de peças
// encaixadas umas nas outras que NÃO chega ao Começo nem à chegada anda inteiro,
// de qualquer peça que se pegar (para separar: o X da junta; Shift: só ela)
function ilhaDe(ids) {
  const ligacoes = mapaDeEncaixes(), grupo = new Set(ids), fila = [...ids];
  while (fila.length) { const x = fila.shift(); for (const [a, b] of ligacoes) for (const [u, v] of [[a, b], [b, a]]) if (u === x && !grupo.has(v)) { grupo.add(v); fila.push(v); } }
  const presoNaPista = [...grupo].some((id) => { const b = blocoPorId(id), d = b && BLOCOS[b.tipo]; return d && (d.unico === "comeco" || d.unico === "final" || d.final); });
  return presoNaPista ? [] : [...grupo];
}
function seguintes(ids) { return [...quemVaiJunto(ids, mapaDeEncaixes())]; }
// Depois de mudar um bloco (tamanho, giro), os encaixados depois dele vão
// junto: cada um volta a encaixar na saída do anterior (encaixes de ANTES)
function manterEncaixes(ids, ligacoes) {
  const fila = [...ids], vistos = new Set(ids), vai = quemVaiJunto(ids, ligacoes);
  while (fila.length) {
    const id = fila.shift(), pai = blocoPorId(id);
    if (!pai) continue;
    for (const [a, b, i, j] of ligacoes) {
      if (a !== id || vistos.has(b) || !vai.has(b)) continue;   // (preso no outro lado: fica)
      const filho = blocoPorId(b), k = conexoesDoBloco(pai).saidas[i];
      if (!filho || !k) continue;
      encaixar(filho, "entrada", j, k);
      vistos.add(b);
      fila.push(b);
    }
  }
}
const naGrade = (v) => Math.round(v);   // (sem grade desde 28/11: só arredonda)
// Só um de cada: o COMEÇO; e uma chegada (o FINAL ou o FINAL: ARCO)
const jaTem = (tipo) => { const u = BLOCOS[tipo].unico; return !!u && rascunho.blocos.some((b) => BLOCOS[b.tipo] && BLOCOS[b.tipo].unico === u); };
const nomeDoUnico = (tipo) => (BLOCOS[tipo].unico === "final" ? "uma chegada (Final)" : BLOCOS[tipo].unico === "comeco" ? "um Começo" : `um ${BLOCOS[tipo].nome}`);

// LIMITE DE PEÇAS (01/12, pedido do usuário): o mesmo do código de pista
// (MAXIMO_DE_BLOCOS, 200); chegou nele = não entra mais nenhuma
const cabemMais = (n = 1) => rascunho.blocos.length + n <= MAXIMO_DE_BLOCOS;
const avisarLimite = () => recado(`A pista chegou no limite de ${MAXIMO_DE_BLOCOS} peças: apague alguma para pôr outra.`, "erro");
// ---------- PORTAL (02/12, pedido do usuário) ----------
// O Azul (a entrada, encaixa na saída de um bloco) e o Rosa (a saída, solto, no
// ar) andam em PAR pelo canal: Azul novo = Rosa novo ao lado; Rosa sem Azul
// some; Azul sem Rosa não existe (ganha um). Vários Azuis no mesmo Rosa = o
// mesmo canal (arrastar um Rosa em cima de outro junta; tirar o número de um
// Rosa separa). O número do Azul é único (o menor livre).
const ehAzul = (b) => !!b && b.tipo === "portal", ehRosa = (b) => !!b && b.tipo === "portal_saida";
function canalLivre(tambem = new Set()) {
  const usados = new Set([...tambem, ...rascunho.blocos.filter((b) => ehAzul(b) || ehRosa(b)).map((b) => b.params.canal)]);
  let c = 1; while (usados.has(c)) c++; return c;
}
function numeroLivre() {
  const usados = new Set(rascunho.blocos.filter(ehAzul).map((b) => b.params.numero));
  let n = 1; while (usados.has(n)) n++; return n;
}
// (Azul que acabou de entrar: número e canal só dele)
function prepararPortalNovo(b) { if (!ehAzul(b)) return; b.params.numero = numeroLivre(); b.params.canal = canalLivre(); }
// O portão do Azul no mundo (centro e direção), pela geometria do bloco
function portaoDoAzul(b) {
  const g = geometriaDoBloco(b.tipo, parametrosDoBloco(b.tipo, b.params)), T = transformacao(b);
  return g.portal ? { centro: T.ponto(g.portal.centro), dir: T.dir(g.portal.dir) } : null;
}
// Um Rosa novo para o canal do Azul: 500 px à frente do portão, virado para o mesmo lado
function rosaAoLado(a, canal) {
  const q = portaoDoAzul(a), dir = q ? q.dir : [1, 0], c = q ? q.centro : [a.x, a.y];
  const r = blocoNovo("portal_saida", novoId(), Math.round(c[0] + dir[0] * 500), Math.round(c[1] + dir[1] * 500), normalizarGiro(Math.round((Math.atan2(dir[1], dir[0]) * 180) / Math.PI)));
  r.params.canal = canal;
  return r;
}
function arrumarPortais() {
  if (!rascunho) return;
  const bl = rascunho.blocos, azuis = bl.filter(ehAzul);
  if (!azuis.length && !bl.some(ehRosa)) return;
  // números únicos (o 1º fica; o repetido ganha o menor livre que ninguém usa)
  const todos = new Set(azuis.map((a) => a.params.numero)), nums = new Set();
  for (const a of azuis) {
    let n = Math.round(Number(a.params.numero)) || 0;
    if (n < 1 || nums.has(n)) { n = 1; while (nums.has(n) || todos.has(n)) n++; }
    a.params.numero = n; nums.add(n); todos.add(n);
  }
  // um Rosa por canal; Rosa sem Azul sai
  const comAzul = new Set(azuis.map((a) => a.params.canal)), porCanal = new Map(), tirar = new Set();
  for (const r of bl.filter(ehRosa)) { const c = r.params.canal; if (porCanal.has(c) || !comAzul.has(c)) tirar.add(r); else porCanal.set(c, r); }
  if (tirar.size) rascunho.blocos = bl.filter((b) => !tirar.has(b));
  // Azul sem Rosa: ganha um
  for (const a of azuis) if (!porCanal.has(a.params.canal)) { const r = rosaAoLado(a, a.params.canal); rascunho.blocos.push(r); porCanal.set(a.params.canal, r); }
  if (tirar.size) { const existe = new Set(rascunho.blocos.map((b) => b.id)); marcados = new Set([...marcados].filter((id) => existe.has(id))); }
}
// Juntar: os Azuis do Rosa `de` passam para o Rosa `para` (e `de` some)
function juntarRosas(de, para) {
  const a = blocoPorId(de), b = blocoPorId(para);
  if (!ehRosa(a) || !ehRosa(b) || a === b) return false;
  for (const x of rascunho.blocos) if (ehAzul(x) && x.params.canal === a.params.canal) x.params.canal = b.params.canal;
  rascunho.blocos = rascunho.blocos.filter((x) => x !== a);
  marcados = new Set([b.id]);
  return true;
}
// O Rosa embaixo do ponto (menos os de `menos`)
function rosaEm(wx, wy, menos = new Set()) {
  if (!analise || !analise.pista) return null;
  for (const s of analise.pista.saidasDePortal || []) if (!menos.has(s.bloco) && dentroDoPoligono(wx, wy, contornoDaSaidaDePortal(s, s.W))) return s.bloco;
  return null;
}
// OS NÚMEROS (só no editor, na tela): o do Azul no meio do bloco; o Rosa tem um
// por Azul dele, lado a lado, de 2 em 2 na linha. Clicar leva a câmera ao par.
const CHIP = 22;
function numerosNaTela() {
  const lista = [];
  if (!analise || !analise.pista) return lista;
  const p = analise.pista, info = new Map(p.blocos.map((b) => [b.id, b]));
  for (const a of p.portais || []) {
    const r = info.get(a.bloco); if (!r) continue;
    const [sx, sy] = paraTela((r.caixa.x1 + r.caixa.x2) / 2, (r.caixa.y1 + r.caixa.y2) / 2);
    const s = a.saida >= 0 ? p.saidasDePortal[a.saida] : null;
    lista.push({ x: sx - CHIP / 2, y: sy - CHIP / 2, L: CHIP, numero: a.numero, azul: a.bloco, rosa: s ? s.bloco : null, noRosa: false });
  }
  // (BOTÃO + PORTA: um número em cada, em âmbar; clicar leva ao outro)
  // (o número do BOTÃO só com ele escolhido — 07/12, pedido do usuário: o botão é pequeno e o número cobria ele)
  for (const u of p.botoes || []) {
    if (!marcados.has(u.bloco)) continue;
    const q = u.porta >= 0 ? p.portas[u.porta] : null, [sx, sy] = paraTela(...u.centro);
    // (07/12, visto no celular: o número no MEIO tapava o botão escolhido — fica EM CIMA dele)
    const sobe = u.raio * cam.zoom + CHIP / 2 + 4;
    lista.push({ x: sx - CHIP / 2, y: sy - sobe - CHIP / 2, L: CHIP, numero: u.numero, azul: u.bloco, rosa: q ? q.bloco : null, noRosa: false, ambar: true });
  }
  for (const q of p.portas || []) {
    const u = q.botao >= 0 ? p.botoes[q.botao] : null, [sx, sy] = paraTela(...q.centro);
    lista.push({ x: sx - CHIP / 2, y: sy - CHIP / 2, L: CHIP, numero: q.numero, azul: u ? u.bloco : null, rosa: q.bloco, noRosa: true, ambar: true });
  }
  for (const s of p.saidasDePortal || []) {
    const [sx, sy] = paraTela(...s.centro), n = s.azuis.length, lin = Math.ceil(n / 2), passo = CHIP + 4;
    s.azuis.forEach((num, i) => {
      const a = p.portais.find((q) => q.numero === num && q.canal === s.canal);
      const c = i % 2, l = Math.floor(i / 2), naLinha = l === lin - 1 && n % 2 ? 1 : Math.min(2, n);
      lista.push({ x: sx - (naLinha * passo - 4) / 2 + c * passo, y: sy - (lin * passo - 4) / 2 + l * passo, L: CHIP, numero: num, azul: a ? a.bloco : null, rosa: s.bloco, noRosa: true });
    });
  }
  return lista;
}
const numeroEm = (sx, sy) => { const l = numerosNaTela(); for (let i = l.length - 1; i >= 0; i--) { const k = l[i]; if (sx >= k.x && sx <= k.x + k.L && sy >= k.y && sy <= k.y + k.L) return k; } return null; };
function desenharNumerosDosPortais() {
  const lista = numerosNaTela();
  if (!lista.length) return;
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = "700 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const solto = arraste && arraste.tipo === "numero" && arraste.moveu ? arraste.chip : null;
  for (const k of lista) {
    let { x, y } = k;
    if (solto && k.noRosa && k.rosa === solto.rosa && k.numero === solto.numero) { x = arraste.sx - k.L / 2; y = arraste.sy - k.L / 2; }
    ctx.fillStyle = k.ambar ? (k.noRosa ? "#b45309" : "#f59e0b") : k.noRosa ? COR_DO_PORTAL.rosa : COR_DO_PORTAL.azul; ctx.strokeStyle = "rgba(255, 255, 255, 0.9)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x, y, k.L, k.L, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = k.ambar && !k.noRosa ? "#3b2600" : "#ffffff"; ctx.fillText(String(k.numero), x + k.L / 2, y + k.L / 2 + 0.5);
  }
  ctx.restore();
}
// Soltar um número tirado do Rosa: em cima de outro Rosa = vai para ele; LONGE
// do Rosa (fora dele e a mais de LONGE_DO_ROSA px na tela da borda) = um Rosa
// novo ali só para esse Azul (se o Rosa só tinha ele, o Rosa anda); perto =
// nada (volta para o lugar)
const LONGE_DO_ROSA = 40;
function soltarNumeroDoPortal(chip, wx, wy, sx, sy) {
  const a = blocoPorId(chip.azul), r = blocoPorId(chip.rosa);
  if (!a || !r) return;
  const alvo = rosaEm(wx, wy, new Set([r.id]));
  const s = analise.pista.saidasDePortal.find((q) => q.bloco === r.id);
  if (alvo === null && s) {
    const [cx, cy] = paraTela(...s.centro);
    if (Math.hypot(sx - cx, sy - cy) < (s.W / 2 + 10) * cam.zoom + LONGE_DO_ROSA) { recado("Para separar, solte o número longe do portal.", "aviso"); return; }
  }
  if (alvo !== null) { a.params.canal = blocoPorId(alvo).params.canal; marcados = new Set([alvo]); recado(`Portal ${chip.numero} agora sai neste rosa (Ctrl+Z desfaz).`, "ok"); }
  else if (rascunho.blocos.filter((x) => ehAzul(x) && x.params.canal === r.params.canal).length <= 1) { r.x = Math.round(wx); r.y = Math.round(wy); marcados = new Set([r.id]); }
  else {
    if (!cabemMais()) { avisarLimite(); return; }
    const n = blocoNovo("portal_saida", novoId(), Math.round(wx), Math.round(wy), r.params.giro || 0);
    n.params = { ...r.params, canal: canalLivre() };
    a.params.canal = n.params.canal;
    rascunho.blocos.push(n);
    marcados = new Set([n.id]);
    recado(`Portal ${chip.numero} separado: um rosa só dele (Ctrl+Z desfaz).`, "ok");
  }
  reanalisar();
  mostrarPainel();
}

// ---------- BOTÃO + PORTA (07/12, pedido do usuário) ----------
// Os dois andam em PAR pelo número, mas sem juntar (diferente do Portal): cada
// botão tem uma porta só e cada porta, um botão só. Botão novo = porta nova
// 300 px à frente, com o mesmo número; porta sem botão (ou a 2ª do mesmo
// número) some; apagar um apaga o outro; colar dá números novos (o par junto).
const ehBotao = (b) => !!b && b.tipo === "botao", ehPorta = (b) => !!b && b.tipo === "porta";
const pecaPar = (tipo) => (tipo === "portal" || tipo === "botao" ? 2 : 1);   // (quantas peças entram de uma vez)
function numeroDeBotaoLivre(tambem = new Set()) {
  const usados = new Set([...tambem, ...rascunho.blocos.filter((b) => ehBotao(b) || ehPorta(b)).map((b) => b.params.numero)]);
  let n = 1; while (usados.has(n)) n++; return n;
}
function prepararBotaoNovo(b) { if (ehBotao(b)) b.params.numero = numeroDeBotaoLivre(); }
function portaAoLado(u) {
  const q = blocoNovo("porta", novoId(), Math.round(u.x + 300), Math.round(u.y), 0);
  q.params.numero = u.params.numero;
  alinharPorta(q);   // (em cima da pista: já atravessa o corredor)
  return q;
}
function arrumarBotoes() {
  if (!rascunho) return;
  const bl = rascunho.blocos, botoes = bl.filter(ehBotao);
  if (!botoes.length && !bl.some(ehPorta)) return;
  // números únicos nos botões (o 1º fica; o repetido ganha o menor livre)
  const todos = new Set(botoes.map((u) => u.params.numero)), nums = new Set();
  for (const u of botoes) {
    let n = Math.round(Number(u.params.numero)) || 0;
    if (n < 1 || nums.has(n)) { n = 1; while (nums.has(n) || todos.has(n)) n++; }
    u.params.numero = n; nums.add(n); todos.add(n);
  }
  // uma porta por botão; porta sem botão (ou repetida) sai
  const porNumero = new Map(), tirar = new Set();
  for (const q of bl.filter(ehPorta)) { const n = q.params.numero; if (porNumero.has(n) || !nums.has(n)) tirar.add(q); else porNumero.set(n, q); }
  if (tirar.size) rascunho.blocos = bl.filter((b) => !tirar.has(b));
  for (const u of botoes) if (!porNumero.has(u.params.numero)) { const q = portaAoLado(u); rascunho.blocos.push(q); porNumero.set(u.params.numero, q); }
  if (tirar.size) { const existe = new Set(rascunho.blocos.map((b) => b.id)); marcados = new Set([...marcados].filter((id) => existe.has(id))); }
}

function adicionar(tipo, x, y, giro = GIRO_DO_EDITOR, extra = {}) {
  if (!podeMexer()) return null;
  if (!cabemMais(pecaPar(tipo))) { avisarLimite(); return null; }
  if (jaTem(tipo)) { recado(`A pista só pode ter ${nomeDoUnico(tipo)}.`, "aviso"); return null; }
  const novo = blocoNovo(tipo, novoId(), x, y, giro);
  Object.assign(novo.params, extra);
  prepararPortalNovo(novo);
  prepararBotaoNovo(novo);
  rascunho.blocos.push(novo);
  fecharOpcoesAbertas();
  return novo;
}
// (07/12, pedido do usuário: peça puxada vem SEMPRE sem menu aberto)
function fecharOpcoesAbertas() {
  opcaoAberta = null; giroDaBarra = null;
  const col = $("ed-opcoes-lado");
  if (col) col.hidden = true;
}
// Clique na biblioteca: encaixa na saída livre do bloco escolhido (ou do fim
// do percurso); sem saída livre, no meio da tela
function adicionarComClique(tipo, extra = {}) {
  const def = BLOCOS[tipo];
  const livre = (id) => { const a = ((analise && analise.avisos) || []).find((x) => x.livre && x.bloco === id && x.saida !== undefined); return a ? a.saida : null; };
  // (01/12, pedido do usuário: "clicando numa peça ela aparece no MEIO DA TELA;
  // a não ser que tenha uma peça escolhida: aí vai logo depois dela, encaixada".
  // Antes, sem nada escolhido, ia para o fim do percurso a partir do Começo.)
  // Peça escolhida sem saída livre = também no meio da tela.
  const alvo = selecionado() !== null && livre(selecionado()) !== null ? selecionado() : null;
  let novo;
  if (alvo !== null && !def.solto && !def.semEntrada) {
    novo = adicionar(tipo, 0, 0, GIRO_DO_EDITOR, extra);
    if (novo) encaixar(novo, "entrada", 0, conexoesDoBloco(blocoPorId(alvo)).saidas[livre(alvo)]);
  } else {
    const [cx, cy] = paraMundo(...centroDaArea());
    novo = adicionar(tipo, 0, 0, GIRO_DO_EDITOR, extra);
    if (novo) centralizar(novo, cx, cy);
    if (novo && def.solto) { novo.x = cx; novo.y = cy; alinharTurbo(novo); }
  }
  if (!novo) return;
  marcados = new Set([novo.id]);
  reanalisar();
  mostrarPainel();
  if (rascunho.blocos.length === 1) verTudo(true);   // (o 1º bloco numa pista vazia: enquadra, de longe)
}
// Põe o MEIO do bloco (já girado) no ponto (x, y)
function centralizar(b, x, y) {
  const c = geometriaDoBloco(b.tipo, b.params).caixa, a = ((b.params.giro || 0) * Math.PI) / 180;
  const mx = (c.x1 + c.x2) / 2, my = (c.y1 + c.y2) / 2;
  b.x = Math.round(x - (mx * Math.cos(a) - my * Math.sin(a))); b.y = Math.round(y - (mx * Math.sin(a) + my * Math.cos(a)));
}
// TURBO solto: ao soltar em cima de um trecho, já gira na direção da força
// dele (a regra de direção) e fica no meio do ponto; depois gira à vontade
function alinharTurbo(b) {
  // (BUMPER e CAIXA: a peça fica com o centro no ponto, sem alinhar)
  if (b.tipo !== "turbo_solto" && b.tipo !== "freio") { b.x = Math.round(b.x); b.y = Math.round(b.y); if (BLOCOS[b.tipo].semGiro) b.params.giro = 0; return; }
  const p = parametrosDoBloco(b.tipo, b.params), cx = b.x, cy = b.y;
  let ang = (b.params.giro * Math.PI) / 180;
  const d = analise && analise.pista ? direcaoDaPistaEm(cx, cy) : null;
  if (d) { ang = Math.atan2(d[1], d[0]); b.params.giro = normalizarGiro(Math.round((ang * 180) / Math.PI)); }
  b.x = Math.round(cx - Math.cos(ang) * p.comprimento / 2); b.y = Math.round(cy - Math.sin(ang) * p.comprimento / 2);
}
// PORTA (07/12, pedido do usuário: "encaixada no giro do bloco que está embaixo,
// para não ficar torta"): solta em cima de um trecho, ATRAVESSA o corredor (o
// usuário, 07/12: ao longo dele "alinha errado, a 90 graus" — na reta e na
// curva); dos dois jeitos de atravessar, o mais perto do giro que ela tinha
function alinharPorta(b) {
  if (!ehPorta(b) || !analise || !analise.pista) return;
  const d = direcaoDaPistaEm(b.x, b.y);
  if (!d) return;
  const base = (Math.atan2(d[1], d[0]) * 180) / Math.PI, g = b.params.giro || 0;
  const melhor = Math.abs(normalizarGiro(base + 180 - g)) < Math.abs(normalizarGiro(base - g)) ? base + 180 : base;
  b.params.giro = normalizarGiro(Math.round(melhor));
}
function direcaoDaPistaEm(x, y) {
  const zonas = analise.pista.zonas;
  for (let i = zonas.length - 1; i >= 0; i--) {
    const z = zonas[i];
    if (!dentroDoPoligono(x, y, z.poligono)) continue;
    if (z.tipo === "arco") { const rx = x - z.centro[0], ry = y - z.centro[1], d = Math.hypot(rx, ry) || 1; return [(-ry / d) * z.sentido, (rx / d) * z.sentido]; }
    return z.dir;
  }
  return null;
}
// O mouse em cima da biblioteca (embaixo): soltar a peça ali apaga ela
function emCimaDaBiblioteca(e) {
  const el = $("ed-biblioteca");
  if (!el || el.hidden) return false;
  const r = el.getBoundingClientRect();
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}
function marcarLixoDaBiblioteca(sim) {
  const el = $("ed-biblioteca");
  if (!el || el.classList.contains("ed-lixo") === sim) return;
  el.classList.toggle("ed-lixo", sim);
  el.style.outline = sim ? "3px solid #f87171" : ""; el.style.background = sim ? "rgba(127, 29, 29, 0.55)" : "";
  if (sim) recado("Solte aqui para apagar a peça.", "aviso");
}
function apagar(ids = [...marcados]) {
  if (!podeMexer() || !ids.length) return;
  // (apagar o Rosa apaga os Azuis dele: Azul sem Rosa não existe)
  for (const id of [...ids]) { const r = blocoPorId(id); if (ehRosa(r)) for (const x of rascunho.blocos) if (ehAzul(x) && x.params.canal === r.params.canal && !ids.includes(x.id)) ids.push(x.id); }
  // (BOTÃO + PORTA: apagar um apaga o outro)
  for (const id of [...ids]) { const u = blocoPorId(id); if (ehBotao(u) || ehPorta(u)) for (const x of rascunho.blocos) if ((ehBotao(u) ? ehPorta(x) : ehBotao(x)) && x.params.numero === u.params.numero && !ids.includes(x.id)) ids.push(x.id); }
  rascunho.blocos = rascunho.blocos.filter((b) => !ids.includes(b.id));
  marcados.clear();
  reanalisar();
  mostrarPainel();
  recado(ids.length > 1 ? `${ids.length} blocos apagados (Ctrl+Z desfaz).` : "Bloco apagado (Ctrl+Z desfaz).", "ok");
}
// ESPELHAR TUDO (01/12, pedido do usuário: "na seleção em grupo, um botão para
// espelhar tudo"): a escolha vira da esquerda para a direita em volta do meio
// dela. Cada peça: a posição troca de lado, o giro vira 180° − giro e as peças
// que têm LADO viram também (Curva: o lado; Reta e Turbo com chão: parede
// esquerda ↔ direita; Roleta: o sentido e a direção da saída; Funil: por onde
// entra; Salão: o desvio) — o desenho todo fica o espelho do de antes, e os
// encaixes de dentro da escolha continuam.
function espelharSelecao() {
  if (!podeMexer() || !marcados.size) return;
  const ids = [...marcados], [cx] = centroDe(ids);
  for (const id of ids) {
    const b = blocoPorId(id), def = b && BLOCOS[b.tipo];
    if (!def) continue;
    const v = parametrosDoBloco(b.tipo, b.params), n = {};
    if (b.tipo === "curva") n.lado = v.lado === 1 ? 0 : 1;
    if ("laterais" in v && b.tipo !== "curva") n.laterais = v.laterais === 1 ? 2 : v.laterais === 2 ? 1 : v.laterais;
    if (b.tipo === "roleta") { n.sentido = -(v.sentido || 1); n.saida = -(v.saida || 0); }
    if (b.tipo === "funil3d") { n.mira = -(v.mira || 0); n.saida = -(v.saida || 0); }   // (a saída também vira, 01/12)
    if (b.tipo === "salao") n.desvio = -(v.desvio || 0);
    if (b.tipo === "porta") n.lado = -(v.lado || 1);   // (a PORTA escorrega para o outro lado, 07/12)
    b.x = Math.round((2 * cx - b.x) * 1000) / 1000;
    b.params = { ...parametrosDoBloco(b.tipo, { ...b.params, ...n }), giro: def.semGiro ? b.params.giro || 0 : normalizarGiro(180 - (b.params.giro || 0)) };
  }
  reanalisar();
  mostrarPainel();
  recado(ids.length === 1 ? "1 bloco espelhado." : `${ids.length} blocos espelhados.`, "ok");
}
function girarSelecao(graus) {
  if (!podeMexer() || !marcados.size) return;
  if ([...marcados].every((id) => { const b = blocoPorId(id); return b && BLOCOS[b.tipo].semGiro; })) return;  // (só BUMPER: não gira)
  const antes = mapaDeEncaixes(), ids = [...marcados];
  const c = centroDe(ids), a = (graus * Math.PI) / 180;
  for (const id of ids) girarBloco(blocoPorId(id), c, a);
  manterEncaixes(ids, antes);
  reanalisar();
  mostrarPainel();
}
function girarBloco(b, [cx, cy], a) {
  const dx = b.x - cx, dy = b.y - cy, co = Math.cos(a), si = Math.sin(a);
  b.x = Math.round((cx + dx * co - dy * si) * 1000) / 1000; b.y = Math.round((cy + dx * si + dy * co) * 1000) / 1000;
  b.params.giro = normalizarGiro((b.params.giro || 0) + (a * 180) / Math.PI);
}
function centroDe(ids) {
  const cs = ids.map(infoDe).filter(Boolean).map((i) => i.caixa);
  if (!cs.length) return [0, 0];
  const x1 = Math.min(...cs.map((c) => c.x1)), y1 = Math.min(...cs.map((c) => c.y1)), x2 = Math.max(...cs.map((c) => c.x2)), y2 = Math.max(...cs.map((c) => c.y2));
  return [(x1 + x2) / 2, (y1 + y2) / 2];
}
function copiar(avisar = true) {
  const escolhidos = rascunho.blocos.filter((b) => marcados.has(b.id));
  if (!escolhidos.length) { if (avisar) recado("Escolha um ou mais blocos.", "aviso"); return false; }
  // (26/12: a Porta sem o Botão, ou o Rosa sem um Azul, não existe: a cópia sumia calada.
  // O par vai junto)
  for (const b of [...escolhidos]) {
    const par = ehPorta(b) ? (x) => ehBotao(x) && x.params.numero === b.params.numero : ehRosa(b) ? (x) => ehAzul(x) && x.params.canal === b.params.canal : null;
    if (!par || escolhidos.some(par)) continue;
    const x = rascunho.blocos.find(par);
    if (x) escolhidos.push(x);
  }
  copiados = JSON.parse(JSON.stringify(escolhidos));
  // (o MEIO de verdade dos blocos copiados, pela caixa deles — o x/y do bloco é a
  // entrada, na ponta: para o Colar ficar centralizado onde foi copiado)
  copiados.centro = centroDe(escolhidos.map((b) => b.id));
  if (avisar) recado(copiados.length === 1 ? "1 bloco copiado." : `${copiados.length} blocos copiados.`, "ok");
  return true;
}
function recortar() { if (copiar(false)) { const n = copiados.length; apagar(copiados.map((b) => b.id)); recado(n === 1 ? "1 bloco recortado." : `${n} blocos recortados.`, "ok"); } }
// Colar (01/12, pedido do usuário: "o Ctrl+V fica muito embaixo sempre; deveria
// ficar centralizado onde o Ctrl+C foi pego"): AO LADO de onde foi copiado (um
// pouco para a direita e para baixo, o mesmo tanto na tela com qualquer zoom);
// se esse lugar está fora da tela, no MEIO da área livre da tela. Antes ia para
// o último lugar do mouse (que muitas vezes era a barra de baixo) e pela ponta
// dos blocos. O grupo mantém o desenho; COMEÇO/FINAL repetidos ficam de fora.
function colar(deslocar = null) {
  if (!copiados || !podeMexer()) return;
  const [cx, cy] = copiados.centro || [copiados.reduce((s, b) => s + b.x, 0) / copiados.length, copiados.reduce((s, b) => s + b.y, 0) / copiados.length];
  let dx, dy;
  if (deslocar) [dx, dy] = deslocar;
  else {
    const a = areaLivre(), [x1, y1] = paraMundo(a.x1, a.y1), [x2, y2] = paraMundo(a.x2, a.y2), ao = 60 / cam.zoom;
    if (cx + ao > x1 && cx + ao < x2 && cy + ao > y1 && cy + ao < y2) { dx = ao; dy = ao; }
    else { dx = (x1 + x2) / 2 - cx; dy = (y1 + y2) / 2 - cy; }
  }
  dx = naGrade(dx); dy = naGrade(dy);
  const novos = [];
  let cheio = false, paresQueVem = 0;
  const canais = new Map(), tomados = new Set();   // (PORTAL: os colados ganham canais novos, mantendo quem ia junto)
  const numerosDeBotao = new Map(), botoesTomados = new Set();   // (BOTÃO + PORTA: números novos, o par junto)
  for (const b of copiados) {
    const def = BLOCOS[b.tipo];
    if (def.unico && rascunho.blocos.some((x) => BLOCOS[x.tipo] && BLOCOS[x.tipo].unico === def.unico)) continue;
    // (26/12: o Azul e o Botão trazem o par: sozinhos contam 2 — passava de 200)
    const comPar = (ehAzul(b) && !canais.has(b.params.canal) && !copiados.some((x) => ehRosa(x) && x.params.canal === b.params.canal))
      || (ehBotao(b) && !copiados.some((x) => ehPorta(x) && x.params.numero === b.params.numero));
    if (rascunho.blocos.length + paresQueVem + (comPar ? 2 : 1) > MAXIMO_DE_BLOCOS) { cheio = true; break; }
    if (comPar) paresQueVem++;
    const n = { ...JSON.parse(JSON.stringify(b)), id: novoId(), x: b.x + dx, y: b.y + dy };
    if (ehAzul(n) || ehRosa(n)) { if (!canais.has(n.params.canal)) { const c = canalLivre(tomados); tomados.add(c); canais.set(n.params.canal, c); } n.params.canal = canais.get(n.params.canal); }
    if (ehBotao(n) || ehPorta(n)) { if (!numerosDeBotao.has(n.params.numero)) { const c = numeroDeBotaoLivre(botoesTomados); botoesTomados.add(c); numerosDeBotao.set(n.params.numero, c); } n.params.numero = numerosDeBotao.get(n.params.numero); }
    rascunho.blocos.push(n);
    novos.push(n);
  }
  if (cheio) avisarLimite();
  else if (novos.length < copiados.length) recado("O Começo e o Final não se repetem (ficaram de fora).", "aviso");
  marcados = new Set(novos.map((b) => b.id));
  reanalisar();
  mostrarPainel();
}
function duplicar() { if (copiar(false)) colar([80, 80]); }
// (rapido: a BARRA andando — 01/12, o usuário viu "piscar muito" em qualquer
// barra: cada passinho remontava a pista inteira com o desfazer; agora monta
// como no arrasto, no máximo 1× por quadro e sem o lado da rampa, e completa
// quando a barra é solta — "change")
let giroDaBarra = null;   // {id, foto, centro, giro}: a barra do giro andando (ver mudarParametro)
function mudarParametro(id, chave, valor, rapido = false) {
  const b = blocoPorId(id);
  if (!b || !podeMexer()) return;
  const antes = mapaDeEncaixes();
  if (chave === "giro") {
    // pelo número: gira em volta do meio do bloco. (07/12: sempre a partir da FOTO
    // de quando a barra começou a andar e em volta do MESMO meio — antes cada
    // passinho girava em volta do meio já girado e a peça ia escorregando)
    if (!giroDaBarra || giroDaBarra.id !== id) giroDaBarra = { id, foto: JSON.stringify(rascunho.blocos), centro: centroDe([id]), giro: b.params.giro || 0 };
    // (ímã de ângulo: a 3° de um múltiplo de 45, vai para ele)
    const m45 = Math.round(valor / 45) * 45; if (Math.abs(valor - m45) <= 3) valor = m45;
    rascunho.blocos = JSON.parse(giroDaBarra.foto);
    const b2 = blocoPorId(id), antes2 = mapaDeEncaixes();
    girarBloco(b2, giroDaBarra.centro, ((valor - giroDaBarra.giro) * Math.PI) / 180);
    manterEncaixes([id], antes2);
    if (rapido) montagemPendente = true; else { giroDaBarra = null; reanalisar(); }
    return;
  } else b.params = { ...parametrosDoBloco(b.tipo, { ...b.params, [chave]: valor }), giro: b.params.giro || 0 };
  manterEncaixes([id], antes);
  if (rapido) montagemPendente = true; else reanalisar();
}

// ---------- Câmera ----------
// A área da tela que sobra entre a barra, a biblioteca, as ferramentas e o
// painel (medida: no celular a barra tem 2 linhas e o painel fica embaixo)
function areaLivre() {
  const r = tela.getBoundingClientRect();
  const caixa = (id) => { const el = $(id); return el && !el.hidden && el.getClientRects().length ? el.getBoundingClientRect() : null; };
  const barra = caixa("ed-barra"), bib = caixa("ed-biblioteca"), fer = caixa("ed-ferramentas"), painel = caixa("ed-painel");
  const y1 = barra ? barra.bottom - r.top + 10 : 66;
  let y2 = r.height - 220, x2 = r.width - 20;
  if (fer) y2 = fer.top - r.top - 10; else if (bib) y2 = bib.top - r.top - 10;
  if (painel) {
    if (painel.left > r.left + r.width / 2) x2 = painel.left - r.left - 10;   // (do lado: computador)
    else y2 = Math.min(y2, painel.top - r.top - 10);                          // (embaixo: celular)
  }
  return { x1: 20, y1, x2, y2: Math.max(y1 + 80, y2) };
}
// A câmera vai até o bloco (no meio da área livre; afasta o zoom se ele não couber) e ele fica escolhido
// (aviso de CHOQUE NO AR: a câmera vai até a área do choque)
function irAteOPonto([x, y]) {
  const a = areaLivre(), r = tela.getBoundingClientRect();
  cam.zoom = Math.max(cam.zoom, 0.35);
  cam.x = x - ((a.x1 + a.x2) / 2 - r.width / 2) / cam.zoom;
  cam.y = y - ((a.y1 + a.y2) / 2 - r.height / 2) / cam.zoom;
}
function irAteOBloco(id) {
  const info = infoDe(id);
  if (!info) return;
  marcados = new Set([id]);
  mostrarPainel();
  const c = info.caixa, a = areaLivre(), r = tela.getBoundingClientRect();
  const cabe = Math.min((a.x2 - a.x1) / (c.x2 - c.x1 + 300), (a.y2 - a.y1) / (c.y2 - c.y1 + 300));
  cam.zoom = Math.max(0.02, Math.min(cam.zoom, cabe));
  cam.x = (c.x1 + c.x2) / 2 - ((a.x1 + a.x2) / 2 - r.width / 2) / cam.zoom;
  cam.y = (c.y1 + c.y2) / 2 - ((a.y1 + a.y2) / 2 - r.height / 2) / cam.zoom;
}
function centroDaArea() { const a = areaLivre(); return [(a.x1 + a.x2) / 2, (a.y1 + a.y2) / 2]; }
function verTudo(longe = false) {
  if (!analise || !analise.pista) return;
  // pista vazia: um zoom em que os blocos novos vêm num tamanho bom (bem
  // longe: no celular o COMEÇO ocupava a tela toda — pedido do usuário, 30/11)
  if (!rascunho.blocos.length) { cam.zoom = 0.12; cam.x = 0; cam.y = 0; return; }
  const c = analise.pista.caixa, a = areaLivre(), r = tela.getBoundingClientRect();
  if (!Number.isFinite(c.x1)) return;
  cam.zoom = Math.max(0.02, Math.min(3, Math.min((a.x2 - a.x1) / (c.x2 - c.x1 + 300), (a.y2 - a.y1) / (c.y2 - c.y1 + 300))));
  if (longe) cam.zoom = Math.max(0.02, Math.min(cam.zoom * 0.3, 0.15));
  cam.x = (c.x1 + c.x2) / 2 - ((a.x1 + a.x2) / 2 - r.width / 2) / cam.zoom;
  cam.y = (c.y1 + c.y2) / 2 - ((a.y1 + a.y2) / 2 - r.height / 2) / cam.zoom;
}
function zoom(fator, sx, sy) {
  const r = tela.getBoundingClientRect();
  if (sx === undefined) [sx, sy] = centroDaArea();
  const [wx, wy] = paraMundo(sx, sy);
  cam.zoom = Math.max(0.02, Math.min(4, cam.zoom * fator));
  cam.x = wx - (sx - r.width / 2) / cam.zoom;
  cam.y = wy - (sy - r.height / 2) / cam.zoom;
}
function paraMundo(sx, sy) {
  const r = tela.getBoundingClientRect();
  return [(sx - r.width / 2) / cam.zoom + cam.x, (sy - r.height / 2) / cam.zoom + cam.y];
}
function paraTela(wx, wy) {
  const r = tela.getBoundingClientRect();
  return [(wx - cam.x) * cam.zoom + r.width / 2, (wy - cam.y) * cam.zoom + r.height / 2];
}
function ajustarTela() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = tela.getBoundingClientRect();
  tela.width = Math.max(1, Math.round(r.width * dpr)); tela.height = Math.max(1, Math.round(r.height * dpr));
}
window.addEventListener("resize", () => { if (aberto) ajustarTela(); });
for (const id of ["ed-ima"]) {
  const v = lembrar("editor-de-cima-" + id);
  if (v !== null) $(id).checked = v === "1";
  $(id).addEventListener("change", () => guardar("editor-de-cima-" + id, $(id).checked ? "1" : "0"));
}
// (Ímã desligado: aviso fixo em cima até ligar de novo)
const mostrarAvisoDoIma = () => { $("ed-aviso-ima").hidden = $("ed-ima").checked; };
$("ed-ima").addEventListener("change", mostrarAvisoDoIma);
mostrarAvisoDoIma();

// ---------- Escolher, arrastar, alças ----------
// A análise já traz o tipo de cada peça. A grade das paredes só faz
// falta no primeiro ponto que não acertou nenhum dos polígonos.
const indicesDoMouse = new WeakMap(), CELULA_DO_MOUSE = 256;
function gradeDoMouse(paredes) {
  const grade = new Map();
  paredes.forEach(([x1, y1, x2, y2], i) => {
    for (let x = Math.floor(Math.min(x1, x2) / CELULA_DO_MOUSE); x <= Math.floor(Math.max(x1, x2) / CELULA_DO_MOUSE); x++)
      for (let y = Math.floor(Math.min(y1, y2) / CELULA_DO_MOUSE); y <= Math.floor(Math.max(y1, y2) / CELULA_DO_MOUSE); y++) {
        const chave = x * 65536 + y;
        if (!grade.has(chave)) grade.set(chave, []);
        grade.get(chave).push(i);
      }
  });
  return grade;
}
// O bloco embaixo do ponto (o de cima, se dois se cruzam). Os SOLTOS (Bumper,
// Caixa, Turbo, saída do Portal) ganham da pista, seja qual for a ordem em que entraram:
// eles são desenhados em cima dela (26/12, aviso de quem usa o editor público:
// pista colocada depois do Bumper, ele não dava mais para clicar)
function blocoEm(wx, wy) {
  if (!analise || !analise.pista) return null;
  const p = analise.pista, blocos = p.blocos;
  let indice = indicesDoMouse.get(p);
  if (!indice) {
    indice = { pequenos: blocos.filter((b) => ehBotao(b) || ehPorta(b)), grade: null,
               soltos: blocos.filter((b) => BLOCOS[b.tipo].solto), daPista: blocos.filter((b) => !BLOCOS[b.tipo].solto) };
    indicesDoMouse.set(p, indice);
  }
  // (BOTÃO e PORTA são pequenos: a área de pegar é MAIOR que eles — 16 px na tela
  // além da borda — e eles ganham de quem está embaixo; 07/12, pedido do usuário)
  { const folgaP = 16 / cam.zoom; let melhor = null, dm = folgaP;
    for (let k = indice.pequenos.length - 1; k >= 0; k--) {
      const b = indice.pequenos[k];
      if (wx < b.caixa.x1 - folgaP || wx > b.caixa.x2 + folgaP || wy < b.caixa.y1 - folgaP || wy > b.caixa.y2 + folgaP) continue;
      for (const f of b.formas) {
        if (dentroDoPoligono(wx, wy, f)) return b.id;
        for (let i = 0, j = f.length - 1; i < f.length; j = i++) {
          const [x1, y1] = f[j], [x2, y2] = f[i], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((wx - x1) * dx + (wy - y1) * dy) / l2));
          const d = Math.hypot(x1 + dx * u - wx, y1 + dy * u - wy); if (d < dm) { dm = d; melhor = b.id; }
        }
      }
    }
    if (melhor !== null) return melhor; }
  for (const lista of [indice.soltos, indice.daPista]) for (let k = lista.length - 1; k >= 0; k--) {
    const b = lista[k];
    if (wx < b.caixa.x1 - 20 || wx > b.caixa.x2 + 20 || wy < b.caixa.y1 - 20 || wy > b.caixa.y2 + 20) continue;
    if (b.formas.some((f) => dentroDoPoligono(wx, wy, f))) return b.id;
  }
  // (01/12, o usuário: "às vezes clico numa peça para arrastar e começa a seleção
  // de várias": só o CHÃO contava; a PAREDE — desenhada grossa —, o VÃO do canhão
  // e os buracos eram "vazio". Agora também a parede mais perto, a até 12 px na
  // tela + a meia grossura dela, e o vão do canhão entre a boca e o pouso.)
  const folga = 12 / cam.zoom + 9, margem = folga + 1;  // sobra na busca, limite exato na distância
  if (!indice.grade) indice.grade = gradeDoMouse(p.paredes || []);
  let melhor = null, dm = folga, primeiro = -1;
  for (let x = Math.floor((wx - margem) / CELULA_DO_MOUSE); x <= Math.floor((wx + margem) / CELULA_DO_MOUSE); x++)
    for (let y = Math.floor((wy - margem) / CELULA_DO_MOUSE); y <= Math.floor((wy + margem) / CELULA_DO_MOUSE); y++) {
      const lista = indice.grade.get(x * 65536 + y);
      if (!lista) continue;
      for (const i of lista) {
        const [x1, y1, x2, y2] = p.paredes[i];
        const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((wx - x1) * dx + (wy - y1) * dy) / l2));
        const d = Math.hypot(wx - x1 - t * dx, wy - y1 - t * dy);
        // Empate: a primeira parede na pista, mesmo se visitada por último.
        if ((d < dm || (d === dm && i < primeiro)) && p.blocoDaParede[i] !== undefined) {
          dm = d; primeiro = i; melhor = p.blocoDaParede[i];
        }
      }
    }
  if (melhor !== null) return melhor;
  for (const c of p.canhoes || []) {
    if (c.bloco === undefined || !c.area) continue;
    const ax = wx - c.de[0], ay = wy - c.de[1], frente = ax * c.dir[0] + ay * c.dir[1], lado = Math.abs(-ax * c.dir[1] + ay * c.dir[0]);
    if (frente >= 0 && frente <= c.area.perto && lado <= (c.cano || 120) / 2 + 30) return c.bloco;
  }
  return null;
}
// As ALÇAS (como no Photoshop) do bloco escolhido: tamanho (quadradinhos) e
// giro (a bolinha em cima). Com vários escolhidos: só o giro do grupo
// O giro das peças é TRAVADO de 45 em 45° (pedido do usuário, 28/11: alça,
// Q/E, barra do painel e botões; sem giro livre). Conta a partir do giro que
// a peça já tem (com o giro padrão de 30°, as peças continuam alinhadas com a
// pista). Só o ímã gira para outro ângulo, para encaixar na conexão.
const PASSO_DO_GIRO = 45;
// GIRO LIVRE (07/12, pedido do usuário: "o GIRO dos blocos ser LIVRE, pode girar
// para todos os lados, 360°"): a alça e a barra do painel giram de 1 em 1° (a
// alça com Shift ainda trava de 45 em 45°); Q/E e os botões de girar continuam
// pulando 45°. E (07/12) a pista nova e as peças colocadas entram com 45°
// (GIRO_DO_EDITOR) — as oficiais continuam com o GIRO_PADRAO de 30° de blocos.js.
const GIRO_DO_EDITOR = 45;
const FOLGA_DOS_BOTOES = 30;   // px na tela: do meio da peça até a fileira de botões (peça pequena)
const ALCAS_A_PARTIR_DE = 60;   // px na tela: peça menor que isso fica sem os quadradinhos de tamanho
function alcasAgora() {
  const lista = [];
  if (!analise || !analise.pista || !marcados.size) return lista;
  const ids = [...marcados].filter((id) => infoDe(id));
  if (!ids.length) return lista;
  // (no CELULAR só a ponta da Ligação: sem ela não dá para usar a peça no toque)
  if (ehCelular()) {
    if (ids.length === 1 && blocoPorId(ids[0]).tipo === "ligacao") { const k = conexoesDoBloco(blocoPorId(ids[0])).saida; if (k) lista.push({ tipo: "ponta", p: k.p, bloco: ids[0] }); }
    return lista;
  }
  const cs = ids.map((id) => infoDe(id).caixa);
  const x1 = Math.min(...cs.map((c) => c.x1)), y1 = Math.min(...cs.map((c) => c.y1)), x2 = Math.max(...cs.map((c) => c.x2)), y2 = Math.max(...cs.map((c) => c.y2));
  if (ids.length === 1) lista.push(...portasDoBloco(blocoPorId(ids[0])));
  if (!(ids.length === 1 && BLOCOS[blocoPorId(ids[0]).tipo].semGiro)) lista.push({ tipo: "giro", p: [(x1 + x2) / 2, y1 - 70 / cam.zoom], centro: centroDe(ids) });
  // ALÇAS SÓ NOS CANTOS (01/12, pedido do usuário: "tirar os quadrados internos de
  // controles; só quadrados nos cantos, igual Photoshop, para aumentar, e o de
  // girar"; "o canto só tem em peças que aumentariam de tamanho"): os 4 cantos da
  // caixa aumentam/diminuem o TAMANHO da peça (CANTOS); o resto fica nas barras
  // do painel. (As alças antigas de cada barra — BLOCOS[tipo].alcas — não aparecem mais.)
  // IGUAL AO PHOTOSHOP (pedido do usuário): a caixa segue o giro da peça; nos
  // cantos e no MEIO DE CADA LADO (menores) um quadradinho. Frente/trás = o
  // comprimento; cima/baixo = a largura; cantos = os dois; peça redonda (tudo) =
  // qualquer um muda o tamanho. Só aparece o quadradinho que muda alguma coisa.
  // LIGAÇÃO (01/12): a PONTA do fim é uma alça redonda verde; arrastar leva o
  // fim até o mouse e, perto de uma entrada livre, encaixa nela (pontaDaLigacao)
  if (ids.length === 1 && blocoPorId(ids[0]).tipo === "ligacao") {
    const b = blocoPorId(ids[0]), k = conexoesDoBloco(b).saida;
    if (k) lista.push({ tipo: "ponta", p: k.p, bloco: b.id });
  }
  if (ids.length === 1) {
    const b = blocoPorId(ids[0]), def = BLOCOS[b.tipo], m = CANTOS[b.tipo];
    const vale = (id) => { const c = id && def.params.find((x) => x.id === id); return c && !c.fixo ? id : null; };
    if (m) {
      const comp = vale(m.comp), larg = vale(m.larg), tudo = (m.tudo || []).map(vale).filter(Boolean);
      const L = geometriaDoBloco(b.tipo, b.params).caixa, T = transformacao(b);
      const cx = (L.x1 + L.x2) / 2, cy = (L.y1 + L.y2) / 2;
      // (07/12, pedido do usuário: com o zoom muito longe os quadradinhos cobriam a
      // peça e arrastar pegava o Comprimento/Largura em vez dela: só aparecem com a
      // peça grande o bastante na tela — ALCAS_A_PARTIR_DE px no lado maior)
      if (Math.max(L.x2 - L.x1, L.y2 - L.y1) * cam.zoom < ALCAS_A_PARTIR_DE) return lista;
      // (fx, fy: onde o quadradinho fica na caixa, de 0 a 1 — para achar o mesmo
      // ponto com outro tamanho e ele seguir o mouse)
      const pontos = [
        { f: [1, 0.5], params: tudo.length ? tudo : comp ? [comp] : [], lado: true }, { f: [0, 0.5], params: tudo.length ? tudo : comp ? [comp] : [], lado: true },
        { f: [0.5, 0], params: tudo.length ? tudo : larg ? [larg] : [], lado: true }, { f: [0.5, 1], params: tudo.length ? tudo : larg ? [larg] : [], lado: true },
        ...[[0, 0], [1, 0], [0, 1], [1, 1]].map((f) => ({ f, params: tudo.length ? tudo : [comp, larg].filter(Boolean), lado: false })),
      ];
      const centro = T.ponto([cx, cy]);
      const portas = lista.filter((a) => a.tipo === "porta");
      for (const { f, params, lado } of pontos) {
        if (!params.length) continue;
        const q = [L.x1 + f[0] * (L.x2 - L.x1), L.y1 + f[1] * (L.y2 - L.y1)];
        // (o quadradinho do meio do lado que cai em cima de um LARANJA não aparece: o laranja já faz)
        if (lado && portas.some((a) => Math.hypot(a.p[0] - T.ponto(q)[0], a.p[1] - T.ponto(q)[1]) * cam.zoom < 26)) continue;
        const p = T.ponto(q), dx = p[0] - centro[0], dy = p[1] - centro[1], d = Math.hypot(dx, dy) || 1, c0 = def.params.find((x) => x.id === params[0]);
        lista.push({ tipo: "canto", lado, p, centro, f, dir: [dx / d, dy / d], dist0: d, bloco: b.id, params, param: params[0], rotulo: c0.rotulo, unidade: c0.unidade,
                     caixaLocal: L, T });
      }
    }
  }
  return lista;
}
// O retângulo da seleção encosta na peça? (a caixa primeiro; depois as formas:
// um canto da forma dentro do retângulo, um canto do retângulo dentro da forma,
// ou um lado cruzando outro)
function retanguloToca(b, x1, y1, x2, y2) {
  const c = b.caixa;
  if (!c || c.x2 < x1 || c.x1 > x2 || c.y2 < y1 || c.y1 > y2) return false;
  const formas = b.formas && b.formas.length ? b.formas : [[[c.x1, c.y1], [c.x2, c.y1], [c.x2, c.y2], [c.x1, c.y2]]];
  const R = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
  const cruza = (a, b2, p, q) => {
    const d = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
    return d(a, b2, p) * d(a, b2, q) <= 0 && d(p, q, a) * d(p, q, b2) <= 0;
  };
  for (const f of formas) {
    if (f.some(([x, y]) => x >= x1 && x <= x2 && y >= y1 && y <= y2)) return true;
    if (R.some(([x, y]) => dentroDoPoligono(x, y, f))) return true;
    for (let i = 0; i < f.length; i++) for (let j = 0; j < 4; j++) if (cruza(f[i], f[(i + 1) % f.length], R[j], R[(j + 1) % 4])) return true;
  }
  return false;
}
// O que cada quadradinho muda em cada peça: comp (frente/trás), larg (cima/baixo),
// tudo (peças redondas: qualquer um); cantos = comp + larg. As outras peças não têm.
const CANTOS = { comeco: { comp: "comprimento" }, comeco_reto: { comp: "comprimento" }, reta: { comp: "comprimento", larg: "corredor" }, curva: { tudo: ["raio"] }, barreira: { comp: "comprimento", larg: "corredor" }, funil: { comp: "comprimento" },
                 salao: { comp: "comprimento", larg: "largura" }, salao_pinos: { comp: "comprimento", larg: "largura" }, bifurcacao: { comp: "comprimento" }, roleta: { tudo: ["raio"] }, canhao: { comp: "distancia" },
                 turbo_solto: { comp: "comprimento", larg: "largura" }, freio: { comp: "comprimento", larg: "largura" }, bumper: { tudo: ["raio"] }, caixa: { tudo: ["lado"] },
                 funil3d: { tudo: ["raio"] }, porta: { larg: "comprimento" } };   // (PORTA: o comprimento, 07/12)   // (o FUNIL 3D com o tamanho da bacia: 03/12, pedido do usuário)
// QUADRADOS LARANJA NA ENTRADA E NA SAÍDA (03/12, pedido do usuário: "em todos os
// blocos que têm entrada e saída, quadrados LARANJA para mexer neles sem precisar
// configurar nos controles. Você arrasta e ele vai praquele lugar — ou o mais
// perto de acordo com os degraus"): o quadrado fica na conexão; arrastar procura,
// entre os valores das barras dele (de degrau em degrau), o que põe a conexão mais
// perto do mouse. SAÍDA: a entrada do bloco não sai do lugar (os encaixados
// depois acompanham). ENTRADA: a saída fica parada e a entrada vai até o mouse —
// se a entrada estiver encaixada, ela continua no lugar e o resto do bloco anda
// (no Funil 3D: a bacia desliza para o lado). Só os blocos da lista; peça nova
// que dá para virar a saída (ou a entrada) para outro canto = uma linha aqui.
// (03/12, correção do usuário: "retas e curvas não teriam os quadrados laranja,
// só blocos onde dá para girar a saída para outro canto" — só Roleta e Funil 3D)
const PORTAS = {
  roleta: { saida: ["saida"] }, funil3d: { entrada: ["mira"], saida: ["saida"] },
};
function entradaEncaixada(id) { return (analise && analise.ligacoes || []).some(([, b, , j]) => b === id && j === 0); }
function portasDoBloco(b) {
  const m = b && PORTAS[b.tipo], def = b && BLOCOS[b.tipo];
  if (!m) return [];
  const vale = (ids) => (ids || []).filter((id) => { const c = def.params.find((x) => x.id === id); return c && !c.fixo; });
  const con = conexoesDoBloco(b), lista = [];
  const comoRotulo = (qual, ids) => ({ param: ids[0], rotulo: qual === "entrada" ? "Entrada" : "Saída", unidade: "" });
  // (o quadrado fica ~34 px PARA DENTRO do bloco: na própria conexão fica o X de
  // soltar a junta, que tapava o laranja; "desvio" = do quadrado até a conexão,
  // somado ao mouse no arrasto)
  const dentro = (k, sinal) => { const d = (34 / cam.zoom) * sinal, p = [k.p[0] + Math.cos(k.t) * d, k.p[1] + Math.sin(k.t) * d]; return { p, desvio: [k.p[0] - p[0], k.p[1] - p[1]] }; };
  const sai = vale(m.saida);
  if (sai.length && con.saida) lista.push({ tipo: "porta", qual: "saida", ...dentro(con.saida, -1), bloco: b.id, params: sai, ...comoRotulo("saida", sai) });
  const entra = vale(m.entrada);
  if (entra.length && con.entrada && !(m.entradaSoLivre && entradaEncaixada(b.id))) lista.push({ tipo: "porta", qual: "entrada", ...dentro(con.entrada, 1), bloco: b.id, params: entra, ...comoRotulo("entrada", entra) });
  return lista;
}
// os valores que uma barra pode ter (os degraus; sem degraus, de passo em passo)
function valoresDaBarra(c) {
  if (c.valores) return c.valores.slice();
  if (c.degraus) { const n = Math.round((c.ultimo - c.inicio) / c.passo) + 1, l = []; for (let k = 1; k <= n; k++) l.push(valorDoDegrau(c, k)); return l; }
  const l = []; for (let v = c.min; v <= c.max + 1e-9; v += c.passo) l.push(Number(v.toFixed(6))); return l;
}
// (no começo do arrasto) todas as combinações dos valores e onde fica a conexão
// em cada uma, no jeito da peça (sem girar): {params, saida: {p, t}, entrada: {p, t}}
function opcoesDaPorta(b, a) {
  const def = BLOCOS[b.tipo], listas = a.params.map((id) => valoresDaBarra(def.params.find((x) => x.id === id)));
  let combos = [{}];
  a.params.forEach((id, i) => { combos = combos.flatMap((c) => listas[i].map((v) => ({ ...c, [id]: v }))); });
  return combos.slice(0, 2000).map((n) => {
    const g = geometriaDoBloco(b.tipo, parametrosDoBloco(b.tipo, { ...b.params, ...n }));
    return { params: n, saida: g.saidas[0] || null, entrada: g.entradas[0] || null };
  }).filter((o) => o.saida || o.entrada);
}
// arrastando um quadrado laranja: a combinação que leva a conexão mais perto do mouse
function arrastarPorta(b, a, wx, wy, foto) {
  if (!arraste.opcoesDaPorta) arraste.opcoesDaPorta = opcoesDaPorta(b, a);
  const T0 = transformacao(foto), s0 = foto.saida0;   // (a saída de antes, no mundo: fica parada no arrasto da entrada)
  let melhor = null, erro = Infinity;
  for (const o of arraste.opcoesDaPorta) {
    let p;
    if (a.qual === "saida") { if (!o.saida) continue; p = T0.ponto(o.saida.p); }
    else {
      if (!o.entrada || !o.saida || !s0) continue;
      // (a saída parada: o bloco gira e anda para ela ficar onde estava)
      const ang = s0.t - o.saida.t, c = Math.cos(ang), s = Math.sin(ang);
      const ox = s0.p[0] - (o.saida.p[0] * c - o.saida.p[1] * s), oy = s0.p[1] - (o.saida.p[0] * s + o.saida.p[1] * c);
      p = [ox, oy]; o.lugar = { x: ox, y: oy, giro: (ang * 180) / Math.PI };
    }
    const e = Math.hypot(p[0] - wx, p[1] - wy);
    if (e < erro - 1e-6) { erro = e; melhor = o; }
  }
  if (!melhor) return;
  b.params = { ...parametrosDoBloco(b.tipo, { ...b.params, ...melhor.params }), giro: b.params.giro || 0 };
  if (a.qual === "entrada" && !entradaEncaixada(b.id) && melhor.lugar) {
    b.x = Math.round(melhor.lugar.x * 1000) / 1000; b.y = Math.round(melhor.lugar.y * 1000) / 1000; b.params.giro = normalizarGiro(melhor.lugar.giro);
  }
}
// BOTÕES EMBAIXO DO BLOCO (regra do usuário, 28/11; começou na curva): as
// opções de ligar/desligar, lado e sentido de cada bloco (BLOCOS[tipo].botoes
// em blocos.js) aparecem como botões só com desenho, sem texto, embaixo do
// bloco escolhido. Aceso = ligado; apagado e tracejado = desligado.
// Desde 30/11 (pedido do usuário) TODO bloco também tem, depois das opções,
// GIRAR para os dois lados (de 45 em 45°, como Q/E; não no bloco redondo),
// DUPLICAR e APAGAR.
const LADO_DO_BOTAO = 36;
const ACOES_DO_BLOCO = [{ acao: "girar-esq", desenho: "girar-esq" }, { acao: "girar-dir", desenho: "girar-dir" },
                        { acao: "duplicar", desenho: "duplicar" }, { acao: "apagar", desenho: "apagar" }];
// VÁRIOS ESCOLHIDOS (01/12, pedido do usuário: "as opções da seleção, que hoje
// aparecem do lado direito, embaixo da seleção toda"): −90°, +90°, Copiar,
// Duplicar e Apagar como botões embaixo da caixa de todos (no computador)
// JUNTAR CAMINHOS (01/12, pedidos do usuário): SÓ NA JUNÇÃO (ver
// paresParaAJuncao). Na Divisão e nos vários escolhidos ele criava a Junção à
// frente das duas pontas — tirado no mesmo dia ("deixar só na Junção").
// JUNTAR NA JUNÇÃO: para cada ENTRADA LIVRE da Junção escolhida, a SAÍDA LIVRE
// mais perto (de outra peça; não as que vêm depois da própria Junção; atrás da
// entrada, até 3.000 px), sem usar a mesma duas vezes; com duas, a da esquerda
// vai na entrada da esquerda (sem cruzar). Cada par ganha uma LIGAÇÃO.
let paresGuardados = { analise: null, id: null, pares: [] };   // (LEVE: o botão pergunta a cada quadro; só refaz quando a pista muda)
function paresParaAJuncao(id) {
  if (paresGuardados.analise === analise && paresGuardados.id === id) return paresGuardados.pares;
  const pares = calcularParesParaAJuncao(id);
  paresGuardados = { analise, id, pares };
  return pares;
}
function calcularParesParaAJuncao(id) {
  if (!analise || !analise.pista) return [];
  const j = blocoPorId(id); if (!j) return [];
  const ocupE = new Set((analise.ligacoes || []).map((l) => `${l[1]}:${l[3]}`)), ocupS = new Set((analise.ligacoes || []).map((l) => `${l[0]}:${l[2]}`));
  const depois = new Set([id, ...seguintes([id])]);
  const info = infoDe(id), entradas = ((info && info.entradas) || []).map((k, i) => ({ ...k, i })).filter((k) => !ocupE.has(`${id}:${k.i}`));
  if (!entradas.length) return [];
  const saidas = [];
  for (const q of analise.pista.blocos) {   // (as conexões já montadas pela pista)
    if (depois.has(q.id)) continue;
    (q.saidas || []).forEach((k, i) => { if (!ocupS.has(`${q.id}:${i}`)) saidas.push({ ...k, bloco: q.id, i }); });
  }
  const t = entradas[0].t, ux = Math.cos(t), uy = Math.sin(t);
  const atras = saidas.filter((sq) => entradas.some((e) => (e.p[0] - sq.p[0]) * ux + (e.p[1] - sq.p[1]) * uy > 40 && Math.hypot(e.p[0] - sq.p[0], e.p[1] - sq.p[1]) < 3000));
  // as mais perto da Junção (do meio das entradas livres)
  const m = [entradas.reduce((a, e) => a + e.p[0], 0) / entradas.length, entradas.reduce((a, e) => a + e.p[1], 0) / entradas.length];
  const escolhidas = atras.sort((a, b) => Math.hypot(a.p[0] - m[0], a.p[1] - m[1]) - Math.hypot(b.p[0] - m[0], b.p[1] - m[1])).slice(0, entradas.length);
  const lado = (p) => -(p[0] - m[0]) * uy + (p[1] - m[1]) * ux;
  const es = [...entradas].sort((a, b) => lado(a.p) - lado(b.p)).slice(0, escolhidas.length), ss = [...escolhidas].sort((a, b) => lado(a.p) - lado(b.p));
  if (es.length === 1 && ss.length === 1) return [[ss[0], es[0]]];
  // (uma entrada e várias saídas: a saída mais perto daquela entrada)
  return ss.map((sq, k) => [sq, es[k]]);
}
function juntarNaJuncao(id) {
  if (!podeMexer()) return;
  const pares = paresParaAJuncao(id);
  if (!pares.length) return;
  if (!cabemMais(pares.length)) { avisarLimite(); return; }
  const novos = [];
  for (const [sq, eq] of pares) {
    const l = blocoNovo("ligacao", novoId(), 0, 0, 0);
    encaixar(l, "entrada", 0, sq);
    if (!apontarLigacao(l, eq.p, eq.t)) apontarLigacao(l, eq.p, null);
    novos.push(l); rascunho.blocos.push(l);
  }
  marcados = new Set(novos.map((b) => b.id));
  ancoraDasOpcoes = null;
  reanalisar();
  mostrarPainel();
  recado(novos.length === 1 ? "Ponta ligada na Junção." : "Caminhos ligados na Junção: arraste a ponta verde de uma Ligação para ajustar.", "ok");
}
function botoesDosVarios() {
  const cs = [...marcados].map(infoDe).filter(Boolean).map((i) => i.caixa);
  if (!cs.length) return [];
  const x1 = Math.min(...cs.map((c) => c.x1)), x2 = Math.max(...cs.map((c) => c.x2)), y2 = Math.max(...cs.map((c) => c.y2));
  const [cx, cy] = paraTela((x1 + x2) / 2, y2);
  const lista = [{ acao: "girar-esq", desenho: "girar-esq", graus: -90, nome: "Girar −90°" }, { acao: "girar-dir", desenho: "girar-dir", graus: 90, nome: "Girar +90°" },
                 { acao: "espelhar", desenho: "espelhar", nome: "Espelhar tudo" },
                 { acao: "copiar", desenho: "copiar", nome: "Copiar" }, { acao: "duplicar", desenho: "duplicar", nome: "Duplicar" }, { acao: "apagar", desenho: "apagar", nome: "Apagar" }];
  const L = LADO_DO_BOTAO, VAO = 8, W = tela.getBoundingClientRect().width, largura = lista.length * L + (lista.length - 1) * VAO;
  let x = Math.max(10, Math.min(W - 10 - largura, cx - largura / 2));
  const y = cy + 14;
  return lista.map((k) => { const o = { ...k, ligada: !k.desabilitado, varios: true, x, y, L }; x += L + VAO; return o; });
}
function botoesDoBloco() {
  // (01/12, pedido do usuário: "sumirem quando arrasta" — peça, alça ou seleção;
  // mover o mapa não esconde)
  if (arraste && arraste.tipo !== "camera") return [];
  if (podeMexer() && marcados.size > 1 && analise && analise.pista) return botoesDosVarios();   // (também no celular, desde 01/12)
  if (!podeMexer() || marcados.size !== 1 || !analise || !analise.pista) return [];
  const id = [...marcados][0], b = blocoPorId(id), info = infoDe(id), def = b && BLOCOS[b.tipo];
  if (!def || !info) return [];
  // (MAIS FIXOS, 01/12, pedido do usuário: com uma barra aberta, ficam onde
  // estavam quando ela abriu — como a coluna de opções —, não na beirada atual)
  const c = (ancoraDe(id) || { caixa: info.caixa }).caixa;
  const p = parametrosDoBloco(b.tipo, b.params), [cx, cy0] = paraTela((c.x1 + c.x2) / 2, c.y2);
  // (07/12, visto no celular: peça PEQUENA na tela — o Botão, ou qualquer uma com
  // o zoom longe — ficava embaixo dos botões; agora eles ficam a pelo menos
  // FOLGA_DOS_BOTOES px do meio dela, para a peça escolhida continuar à vista)
  const cy = Math.max(cy0, paraTela(0, (c.y1 + c.y2) / 2)[1] + FOLGA_DOS_BOTOES);
  const opcoes = (def.botoes || []).map((k) => ({ ...k, ligada: k.ligado(p), p, id }));
  const acoes = ACOES_DO_BLOCO.filter((a) => !(def.semGiro && a.acao.startsWith("girar"))).map((a) => ({ ...a, ligada: true, p, id }));
  // (na JUNÇÃO — pergunta do usuário, 01/12: "não deveria ser justamente na
  // Junção?" —: liga as entradas livres dela às pontas soltas mais perto)
  if ((info.entradas || []).length >= 2) { const n = paresParaAJuncao(id).length, pode = n > 0; acoes.push({ acao: "juntar-juncao", desenho: "juntar", nome: pode ? "Juntar caminhos: ligar as pontas soltas nesta Junção" : "Juntar caminhos (sem entrada livre ou sem ponta solta para ligar)", desabilitado: !pode, ligada: pode, p, id }); }
  // 1ª fileira: os botões padrão (girar, duplicar, apagar); 2ª: as opções do
  // bloco, embaixo (pedido do usuário, 30/11: a Curva tinha botões demais numa
  // fileira só); sempre dentro da tela
  const L = LADO_DO_BOTAO, VAO = 8, W = tela.getBoundingClientRect().width;
  const larguraDe = (n) => n * L + Math.max(0, n - 1) * VAO;
  const saida = [];
  [acoes, opcoes].filter((f) => f.length).forEach((fileira, f) => {
    const largura = larguraDe(fileira.length);
    let x = Math.max(10, Math.min(W - 10 - largura, cx - largura / 2));
    const y = cy + 14 + f * (L + VAO);
    for (const k of fileira) { saida.push({ ...k, x, y, L }); x += L + VAO; }
  });
  return saida;
}
const botaoDoBlocoEm = (sx, sy) => botoesDoBloco().find((k) => sx >= k.x && sx <= k.x + k.L && sy >= k.y && sy <= k.y + k.L) || null;
// DESCONECTAR (01/12, pedido do usuário: "um X; clicando, a peça solta e vai pro
// lado"): só ela anda para o lado (de lado em relação à direção dela, a largura
// do corredor + 120 px), saindo de todos os encaixes; as outras ficam onde estão
// O X fica NA JUNTA (pedido do usuário: "colocar o X onde a peça está junta"):
// com uma peça escolhida, um X em cada encaixe dela; clicando, ela solta e se
// afasta DAQUELA junta (para trás se a junta é a saída dela, para a frente se é
// a entrada); sem lugar livre ali, vai para um lado.
const RAIO_DO_X = 13;
function juntasDoBloco() {
  if (!podeMexer() || marcados.size !== 1 || !analise) return [];
  const id = [...marcados][0], lista = [];
  for (const [a, b, i, j] of analise.ligacoes || []) {
    if (a !== id && b !== id) continue;
    const pa = blocoPorId(a), k = pa && conexoesDoBloco(pa).saidas[i];
    if (!k) continue;
    let [sx, sy] = paraTela(k.p[0], k.p[1]);
    // (na LIGAÇÃO, o X do fim fica um pouco para trás: no lugar dele está a
    // ponta verde de arrastar — 01/12, puxar a ponta soltava a junta)
    if (a === id && pa.tipo === "ligacao") { sx -= Math.cos(k.t) * 34; sy -= Math.sin(k.t) * 34; }
    lista.push({ id, sx, sy, t: k.t, sou: a === id ? "saida" : "entrada", outro: a === id ? b : a, aresta: [a, b, i, j] });
  }
  return lista;
}
const juntaEm = (sx, sy) => juntasDoBloco().find((q) => Math.hypot(q.sx - sx, q.sy - sy) <= RAIO_DO_X + 3) || null;
function desenharJuntas() {
  for (const q of juntasDoBloco()) {
    ctx.beginPath(); ctx.arc(q.sx, q.sy, RAIO_DO_X, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(20, 18, 34, 0.94)"; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = "#fbbf24"; ctx.stroke();
    const r = 5.5; ctx.lineWidth = 2.8; ctx.lineCap = "round"; ctx.strokeStyle = "#fde68a";
    ctx.beginPath(); ctx.moveTo(q.sx - r, q.sy - r); ctx.lineTo(q.sx + r, q.sy + r); ctx.moveTo(q.sx + r, q.sy - r); ctx.lineTo(q.sx - r, q.sy + r); ctx.stroke();
  }
}
// SOLTAR SÓ AQUELA JUNTA (01/12, pedidos do usuário): só aquela junta solta; a
// PEÇA ESCOLHIDA se afasta dela levando o que está preso nela do lado dela (sem
// passar por esta junta) — continua presa nas outras juntas; o lado de lá fica.
// Se os dois lados continuam ligados por outro caminho (Divisão → … → Junção),
// não há "lado de lá": a peça escolhida se afasta sozinha (desconectar).
function soltarJunta(junta) {
  if (!podeMexer()) return;
  const ligs = (analise.ligacoes || []).filter((l) => l !== junta.aresta && !(l[0] === junta.aresta[0] && l[1] === junta.aresta[1] && l[2] === junta.aresta[2] && l[3] === junta.aresta[3]));
  const lado = new Set([junta.outro]), fila = [junta.outro];
  while (fila.length) { const x = fila.shift(); for (const [a, b] of ligs) for (const [u, v] of [[a, b], [b, a]]) if (u === x && !lado.has(v)) { lado.add(v); fila.push(v); } }
  if (lado.has(junta.id)) { desconectar(junta.id, junta); return; }
  // (pedido do usuário: quem anda é a PRÓPRIA peça escolhida — com o que está
  // preso nela do lado dela —, para longe da junta; o lado de lá fica)
  const meu = new Set([junta.id]), fila2 = [junta.id];
  while (fila2.length) { const x = fila2.shift(); for (const [a, b] of ligs) for (const [u, v] of [[a, b], [b, a]]) if (u === x && !meu.has(v)) { meu.add(v); fila2.push(v); } }
  lado.clear(); for (const x of meu) lado.add(x);
  const longe = junta.sou === "saida" ? -1 : 1, t = junta.t, blocos = [...lado].map(blocoPorId).filter(Boolean);
  const W = (conexoesDoBloco(blocoPorId(junta.id)).entrada || {}).W || 160, passo = W + 120;
  const origens = blocos.map((b) => [b.x, b.y]);
  const tentativas = [[longe * Math.cos(t), longe * Math.sin(t), 1], [longe * Math.cos(t), longe * Math.sin(t), 2.5], [-Math.sin(t), Math.cos(t), 1], [Math.sin(t), -Math.cos(t), 1]];
  let escolhida = tentativas[0];
  for (const tt of tentativas) {
    blocos.forEach((b, k) => { b.x = naGrade(origens[k][0] + tt[0] * passo * tt[2]); b.y = naGrade(origens[k][1] + tt[1] * passo * tt[2]); });
    const an = montarPista(rascunho, { quantas: 1000, lados: false });
    const solta = !(an.ligacoes || []).some(([a, b]) => (a === junta.id && b === junta.outro) || (b === junta.id && a === junta.outro));
    const livre = ![...lado, junta.outro].some((id) => an.cruzados && an.cruzados.has(id));
    if (solta && livre) { escolhida = tt; break; }
  }
  blocos.forEach((b, k) => { b.x = naGrade(origens[k][0] + escolhida[0] * passo * escolhida[2]); b.y = naGrade(origens[k][1] + escolhida[1] * passo * escolhida[2]); });
  reanalisar();
  recado(blocos.length === 1 ? "Junta solta." : `Junta solta (a peça e mais ${blocos.length - 1} presas nela se afastaram).`, "ok");
}
function desconectar(id, junta = null) {
  const b = blocoPorId(id);
  if (!b || !podeMexer()) return;
  const c = conexoesDoBloco(b), k = c.entrada || c.saida, t = junta ? junta.t : k ? k.t : ((b.params.giro || 0) * Math.PI) / 180, W = (k && k.W) || 160;
  const passo = W + 120, x0 = b.x, y0 = b.y, longe = junta && junta.sou === "saida" ? -1 : 1;
  // (para um lado LIVRE: longe da junta, um lado, o outro, e mais longe; fica
  // com o 1º sem encaixe e sem bater em outra peça)
  const tentativas = [[longe * Math.cos(t), longe * Math.sin(t), 1], [-Math.sin(t), Math.cos(t), 1], [Math.sin(t), -Math.cos(t), 1],
                      [longe * Math.cos(t), longe * Math.sin(t), 2.5], [-Math.sin(t), Math.cos(t), 2.5], [Math.sin(t), -Math.cos(t), 2.5]];
  let escolhida = tentativas[0];
  for (const tt of tentativas) {
    b.x = naGrade(x0 + tt[0] * passo * tt[2]); b.y = naGrade(y0 + tt[1] * passo * tt[2]);
    const an = montarPista(rascunho, { quantas: 1000, lados: false });
    const solta = !(an.ligacoes || []).some(([x, y]) => x === id || y === id), livre = !(an.cruzados && an.cruzados.has(id));
    if (solta && livre) { escolhida = tt; break; }
  }
  b.x = naGrade(x0 + escolhida[0] * passo * escolhida[2]); b.y = naGrade(y0 + escolhida[1] * passo * escolhida[2]);
  reanalisar();
  recado("Peça solta.", "ok");
}
function apertarBotaoDoBloco(k) {
  ancoraDasOpcoes = null;   // (girou/espelhou/duplicou: a coluna e os botões vão para o lugar novo)
  if (k.varios) {
    if (k.graus) girarSelecao(k.graus);
    else if (k.acao === "espelhar") espelharSelecao();
    else if (k.acao === "copiar") copiar();
    else if (k.acao === "duplicar") duplicar();
    else if (k.acao === "apagar") apagar();
    mostrarPainel();
    return;
  }
  if (k.acao === "juntar-juncao") { if (!k.desabilitado) juntarNaJuncao(k.id); return; }
  if (k.acao === "girar-esq" || k.acao === "girar-dir") girarSelecao(k.acao === "girar-esq" ? -PASSO_DO_GIRO : PASSO_DO_GIRO);
  else if (k.acao === "duplicar") duplicar();
  else if (k.acao === "apagar") apagar([k.id]);
  else for (const [param, valor] of Object.entries(k.clicar(k.p))) mudarParametro(k.id, param, valor);
  mostrarPainel();
}
function desenharBotoesDoBloco() {
  const lista = botoesDoBloco();
  if (!lista.length) return;
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  desenharJuntas();
  const CLARO = "#ede9fe", APAGADO = "rgba(237, 233, 254, 0.45)", FINO = "rgba(148, 163, 184, 0.35)";
  const traco = (destaque, ligada) => {
    ctx.setLineDash(destaque && !ligada ? [3, 3] : []);
    ctx.lineWidth = destaque ? 3.5 : 1.5; ctx.lineCap = "round";
    ctx.strokeStyle = destaque ? (ligada ? CLARO : APAGADO) : FINO;
  };
  for (const k of lista) {
    ctx.beginPath(); ctx.roundRect(k.x, k.y, k.L, k.L, 8);
    ctx.fillStyle = "rgba(20, 18, 34, 0.94)"; ctx.fill();
    ctx.setLineDash([]); ctx.lineWidth = 1.5; ctx.strokeStyle = k.acao === "apagar" ? "#f87171" : k.ligada ? "#a78bfa" : "rgba(148, 163, 184, 0.55)"; ctx.stroke();
    const x0 = k.x, y0 = k.y, L = k.L, mx = x0 + L / 2, my = y0 + L / 2;
    if (k.desenho === "girar-esq" || k.desenho === "girar-dir") {
      // uma volta com a seta para o lado do giro
      const dir = k.desenho === "girar-dir" ? 1 : -1, r = 9, a0 = dir > 0 ? Math.PI * 1.1 : -Math.PI * 0.1, a1 = a0 + Math.PI * 1.3 * dir;
      ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = CLARO;
      ctx.beginPath(); ctx.arc(mx, my + 1, r, a0, a1, dir < 0); ctx.stroke();
      const px = mx + Math.cos(a1) * r, py = my + 1 + Math.sin(a1) * r, tg = a1 + (Math.PI / 2) * dir;
      ctx.fillStyle = CLARO; ctx.beginPath();
      ctx.moveTo(px + Math.cos(tg) * 6, py + Math.sin(tg) * 6);
      ctx.lineTo(px + Math.cos(tg + 2.4) * 5, py + Math.sin(tg + 2.4) * 5);
      ctx.lineTo(px + Math.cos(tg - 2.4) * 5, py + Math.sin(tg - 2.4) * 5);
      ctx.closePath(); ctx.fill();
    } else if (k.desenho === "copiar") {
      // uma prancheta (o copiar)
      ctx.lineWidth = 2.2; ctx.strokeStyle = CLARO; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.roundRect(x0 + 10, y0 + 9, L - 20, L - 16, 3); ctx.stroke();
      ctx.fillStyle = CLARO; ctx.beginPath(); ctx.roundRect(mx - 5, y0 + 6, 10, 6, 2); ctx.fill();
      ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(x0 + 14, y0 + 19); ctx.lineTo(x0 + L - 14, y0 + 19); ctx.moveTo(x0 + 14, y0 + 24); ctx.lineTo(x0 + L - 16, y0 + 24); ctx.stroke();
    } else if (k.desenho === "duplicar") {
      // dois quadrados, um por cima do outro
      ctx.lineWidth = 2.2; ctx.strokeStyle = CLARO;
      ctx.beginPath(); ctx.roundRect(x0 + 8, y0 + 12, 15, 15, 3); ctx.stroke();
      ctx.fillStyle = "rgba(20, 18, 34, 0.94)"; ctx.beginPath(); ctx.roundRect(x0 + 13, y0 + 7, 15, 15, 3); ctx.fill(); ctx.stroke();
    } else if (k.desenho === "apagar") {
      // a lixeira
      ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#fca5a5";
      ctx.beginPath(); ctx.moveTo(x0 + 9, y0 + 11); ctx.lineTo(x0 + L - 9, y0 + 11); ctx.moveTo(mx - 3, y0 + 8); ctx.lineTo(mx + 3, y0 + 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0 + 11, y0 + 14); ctx.lineTo(x0 + 12.5, y0 + L - 8); ctx.lineTo(x0 + L - 12.5, y0 + L - 8); ctx.lineTo(x0 + L - 11, y0 + 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx - 3, y0 + 17); ctx.lineTo(mx - 3, y0 + L - 12); ctx.moveTo(mx + 3, y0 + 17); ctx.lineTo(mx + 3, y0 + L - 12); ctx.stroke();
    } else if (k.desenho === "curva-dentro" || k.desenho === "curva-fora") {
      // um quarto de curva com as duas paredes; a do botão grossa
      for (const [r, qual] of [[9, "curva-dentro"], [22, "curva-fora"]]) { traco(qual === k.desenho, k.ligada); ctx.beginPath(); ctx.arc(x0 + 7, y0 + L - 7, r, -Math.PI / 2, 0); ctx.stroke(); }
    } else if (k.desenho === "reta-esq" || k.desenho === "reta-dir") {
      // as duas paredes de uma reta; a do botão grossa
      for (const [yy, qual] of [[y0 + 11, "reta-esq"], [y0 + L - 11, "reta-dir"]]) { traco(qual === k.desenho, k.ligada); ctx.beginPath(); ctx.moveTo(x0 + 7, yy); ctx.lineTo(x0 + L - 7, yy); ctx.stroke(); }
    } else if (k.desenho === "juntar") {
      // dois caminhos que se juntam num só (um "Y" deitado)
      ctx.setLineDash([]); ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = k.ligada ? CLARO : APAGADO;
      ctx.beginPath(); ctx.moveTo(x0 + 7, y0 + 9); ctx.bezierCurveTo(x0 + 16, y0 + 9, x0 + 16, my, x0 + 22, my);
      ctx.moveTo(x0 + 7, y0 + L - 9); ctx.bezierCurveTo(x0 + 16, y0 + L - 9, x0 + 16, my, x0 + 22, my);
      ctx.moveTo(x0 + 22, my); ctx.lineTo(x0 + L - 7, my); ctx.stroke();
    } else if (k.desenho === "espelhar") {
      // um eixo tracejado no meio e a curva dos dois lados
      const base = y0 + L - 8;
      ctx.setLineDash([2, 3]); ctx.lineWidth = 1.2; ctx.strokeStyle = "rgba(148, 163, 184, 0.6)";
      ctx.beginPath(); ctx.moveTo(mx, y0 + 5); ctx.lineTo(mx, y0 + L - 5); ctx.stroke(); ctx.setLineDash([]);
      ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = CLARO;
      ctx.beginPath(); ctx.arc(mx - 3, base, 11, -Math.PI, -Math.PI / 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(mx + 3, base, 11, -Math.PI / 2, 0); ctx.stroke();
    } else if (k.desenho === "pinos") {
      // a grade de pinos (riscada quando é área aberta)
      ctx.fillStyle = k.ligada ? CLARO : APAGADO;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.arc(x0 + 10 + i * 8 + (j % 2) * 4, y0 + 10 + j * 8, 2.4, 0, Math.PI * 2); ctx.fill(); }
      if (!k.ligada) { ctx.setLineDash([]); ctx.lineWidth = 2; ctx.strokeStyle = CLARO; ctx.beginPath(); ctx.moveTo(x0 + 8, y0 + L - 8); ctx.lineTo(x0 + L - 8, y0 + 8); ctx.stroke(); }
    } else if (k.desenho === "porta-lado") {
      // PORTA (07/12): a porta (a barra, no giro dela) e a seta, ao lado, para onde ela escorrega
      const g = ((k.p.giro || 0) * Math.PI) / 180, d = k.p.lado >= 0 ? 1 : -1, ex = -Math.sin(g) * d, ey = Math.cos(g) * d, nx = -ey, ny = ex;
      ctx.setLineDash([]); ctx.lineCap = "butt"; ctx.lineWidth = 5; ctx.strokeStyle = "#f59e0b";
      ctx.beginPath(); ctx.moveTo(mx - nx * 5 - ex * 11, my - ny * 5 - ey * 11); ctx.lineTo(mx - nx * 5 + ex * 1, my - ny * 5 + ey * 1); ctx.stroke();
      ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = CLARO;
      ctx.beginPath(); ctx.moveTo(mx + nx * 5 - ex * 9, my + ny * 5 - ey * 9); ctx.lineTo(mx + nx * 5 + ex * 5, my + ny * 5 + ey * 5); ctx.stroke();
      const px = mx + nx * 5 + ex * 12, py = my + ny * 5 + ey * 12;
      ctx.fillStyle = CLARO; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - ex * 7 + nx * 5, py - ey * 7 + ny * 5); ctx.lineTo(px - ex * 7 - nx * 5, py - ey * 7 - ny * 5); ctx.closePath(); ctx.fill();
    } else if (k.desenho === "sentido") {
      // uma volta com a ponta da seta no sentido do giro
      const horario = k.p.sentido >= 0, r = 10, a0 = -Math.PI * 0.75, a1 = a0 + Math.PI * 1.6 * (horario ? 1 : -1);
      ctx.setLineDash([]); ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.strokeStyle = CLARO;
      ctx.beginPath(); ctx.arc(mx, my, r, a0, a1, !horario); ctx.stroke();
      const px = mx + Math.cos(a1) * r, py = my + Math.sin(a1) * r, t = a1 + (horario ? Math.PI / 2 : -Math.PI / 2);
      ctx.fillStyle = CLARO; ctx.beginPath();
      ctx.moveTo(px + Math.cos(t) * 6, py + Math.sin(t) * 6);
      ctx.lineTo(px + Math.cos(t + 2.4) * 5, py + Math.sin(t + 2.4) * 5);
      ctx.lineTo(px + Math.cos(t - 2.4) * 5, py + Math.sin(t - 2.4) * 5);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.setLineDash([]); ctx.restore();
}
// A LIGAÇÃO aponta para um ponto do mundo: o fim (fim_x/fim_y, na direção da
// entrada dela) vai até lá; com t (a direção de uma entrada), chega nessa
// direção; sem t, chega na direção da reta de lá até o ponto (curva suave)
// LIMITES (01/12, pedido do usuário: "não ficar tão ENFIADO quando deixa ele
// tão pequeno e perto do começo, mas ainda ligar retas e junções meio tortas"):
// a curva precisa de um raio de pelo menos 0,6 do corredor — o fim tem de
// estar a pelo menos 60 px, 1,2 × corredor × sen(giro/2) (a volta) e
// √(2,4 × corredor × de lado) (o "S"). Um alvo mais perto que isso não encaixa
// (devolve false); sem alvo, o fim é empurrado para fora até caber.
function distanciaMinimaDaLigacao(W, fy, g) {
  return Math.max(60, 1.2 * W * Math.abs(Math.sin((g * Math.PI) / 360)), Math.sqrt(2.4 * W * Math.abs(fy)));
}
function apontarLigacao(b, ponto, t) {
  const T = transformacao(b), c = Math.cos(-T.angulo), s = Math.sin(-T.angulo), W = Number(b.params.corredor) || 160;
  let fx = (ponto[0] - T.x) * c - (ponto[1] - T.y) * s, fy = (ponto[0] - T.x) * s + (ponto[1] - T.y) * c;
  const giroDe = (x, y) => { let g = t === null || t === undefined ? (Math.atan2(y, Math.max(1, x)) * 2 * 180) / Math.PI : ((t - T.angulo) * 180) / Math.PI; g = normalizarGiro(g); return g > 180 ? g - 360 : g; };
  let g = giroDe(fx, fy);
  if (Math.hypot(fx, fy) < distanciaMinimaDaLigacao(W, fy, g)) {
    if (t !== null && t !== undefined) return false;
    // (sem alvo: para fora, na mesma direção, até caber — e nunca para trás do começo)
    if (fx < 0 && Math.abs(fy) < W) fx = 0;
    for (let k = 0; k < 40 && Math.hypot(fx, fy) < distanciaMinimaDaLigacao(W, fy, giroDe(fx, fy)); k++) { const d = Math.hypot(fx, fy) || 1; fx = d < 1 ? 60 : fx * 1.08 + (fx / d) * 4; fy = fy * 1.08 + (fy / d) * 4; if (Math.hypot(fx, fy) < 1) fx = 60; }
    g = giroDe(fx, fy);
  }
  const lim = (v) => Math.max(-3000, Math.min(3000, v));
  b.params = { ...b.params, fim_x: lim(fx), fim_y: lim(fy), fim_giro: Math.max(-180, Math.min(180, g)) };
  return true;
}
// A entrada LIVRE mais perto do ponto (de outro bloco, a menos de 60 px na tela)
// (01/12, o usuário viu "piscando muito para conectar": a entrada em que a
// própria Ligação acabou de encaixar contava como ocupada no quadro seguinte —
// soltava, encaixava, soltava... — por isso as ligações DELA não contam)
function entradaLivrePerto(wx, wy, menos, tambem = new Set()) {
  const ocupadas = new Set((analise && analise.ligacoes || []).filter((l) => l[0] !== menos).map((l) => `${l[1]}:${l[3]}`));
  let melhor = null, dm = 60 / cam.zoom;
  for (const q of rascunho.blocos) {
    if (q.id === menos || tambem.has(q.id) || !BLOCOS[q.tipo]) continue;
    conexoesDoBloco(q).entradas.forEach((k, j) => {
      if (ocupadas.has(`${q.id}:${j}`)) return;
      const d = Math.hypot(k.p[0] - wx, k.p[1] - wy);
      if (d < dm) { dm = d; melhor = { ...k, bloco: q.id, j }; }
    });
  }
  return melhor;
}
function alcaEm(sx, sy) {
  const alcance = ultimoFoiToque ? 22 : 11;   // (o dedo é maior que o mouse)
  // (a PONTA da Ligação é maior e pega de mais longe — 01/12, pedido do usuário: "maior, mais responsiva")
  for (const a of alcasAgora()) { const [ax, ay] = paraTela(...a.p); if (Math.hypot(ax - sx, ay - sy) < (a.tipo === "ponta" ? (ultimoFoiToque ? 34 : 22) : alcance)) return a; }
  return null;
}
// O ÍMÃ: das conexões livres dos blocos que se mexem, a mais perto de uma
// conexão livre (de encaixe certo) de um bloco parado. Devolve o giro e o
// deslocamento que levam o grupo até lá
function imaPara(movendo) {
  if (!$("ed-ima").checked || !analise || !analise.pista) return null;
  const porId = new Map(), parados = [];
  for (const b of rascunho.blocos) {
    if (!porId.has(b.id)) porId.set(b.id, b);
    if (!movendo.has(b.id)) parados.push(b);
  }
  // (as conexões já ocupadas entre blocos PARADOS não servem)
  // (01/12, o usuário: "o ímã ainda está puxando a curva do meio"): as juntas ENTRE
  // peças que se mexem juntas não são pontas livres — o grupo não encaixa pelo meio
  const ocupadas = new Set(), internas = new Set();
  for (const [a, b, i, j] of analise.ligacoes || []) {
    const ma = movendo.has(a), mb = movendo.has(b);
    if (!ma && !mb) { ocupadas.add(`${a}:s${i}`); ocupadas.add(`${b}:e${j}`); }
    else if (ma && mb) { internas.add(`${a}:s${i}`); internas.add(`${b}:e${j}`); }
  }
  const grupo = [];
  let temEntrada = false, temSaida = false, mIdx = 0;
  for (const id of movendo) {
    const c = conexoesDoBloco(porId.get(id));
    const entradas = c.entradas.filter((_, j) => !internas.has(`${id}:e${j}`)), saidas = c.saidas.filter((_, i) => !internas.has(`${id}:s${i}`));
    if (entradas.length) temEntrada = true;
    if (saidas.length) temSaida = true;
    if (entradas.length || saidas.length) grupo.push({ mIdx, entradas, saidas });
    mIdx++;
  }
  if ((!temEntrada && !temSaida) || !parados.length) return null;
  let melhor = null;
  const alcance = IMA.alcance / cam.zoom;   // (px na tela)
  // PONTA JÁ TOMADA (01/12, o usuário: a reta usou o ímã numa curva já
  // conectada): uma ponta livre que tem a ponta de OUTRA peça parada encostada
  // (a menos de IMA.tomada px, mesmo sem encaixe exato) também conta como ocupada
  const chaveCelula = (cx, cy) => (cx >= -16384 && cx < 16384 && cy >= -16384 && cy < 16384 ? ((cx + 16384) << 15) | (cy + 16384) : `${cx}:${cy}`);
  const conexoesParadas = new Map();
  for (const q of parados) conexoesParadas.set(q.id, conexoesDoBloco(q));
  const saidasLivres = [], entradasLivres = [];
  for (let qi = 0; qi < parados.length; qi++) {
    const q = parados[qi], k = conexoesParadas.get(q.id);
    if (temEntrada) {
      for (let i = 0; i < k.saidas.length; i++) {
        if (!ocupadas.has(`${q.id}:s${i}`)) saidasLivres.push({ q, qi, idx: i, c: k.saidas[i], tomada: -1 });
      }
    }
    if (temSaida) {
      for (let j = 0; j < k.entradas.length; j++) {
        if (!ocupadas.has(`${q.id}:e${j}`)) entradasLivres.push({ q, qi, idx: j, c: k.entradas[j], tomada: -1 });
      }
    }
  }
  if (!saidasLivres.length && !entradasLivres.length) return null;
  const celTomada = IMA.tomada;
  let gradeTomada = null;
  const tomada = (u) => {
    if (u.tomada >= 0) return u.tomada === 1;
    const [px, py] = u.c.p;
    if (!Number.isFinite(px) || !Number.isFinite(py)) { u.tomada = 0; return false; }
    if (!gradeTomada) {
      gradeTomada = new Map();
      const guardar = (id, p) => {
        if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) return;
        const chave = chaveCelula(Math.floor(p[0] / celTomada), Math.floor(p[1] / celTomada));
        let lista = gradeTomada.get(chave);
        if (!lista) { lista = []; gradeTomada.set(chave, lista); }
        lista.push({ id, p });
      };
      for (const [id, k] of conexoesParadas) {
        for (const o of k.entradas) guardar(id, o.p);
        for (const o of k.saidas) guardar(id, o.p);
      }
    }
    const cx = Math.floor(px / celTomada), cy = Math.floor(py / celTomada), qid = u.q.id;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const lista = gradeTomada.get(chaveCelula(cx + dx, cy + dy));
        if (!lista) continue;
        for (let n = 0; n < lista.length; n++) {
          const o = lista[n];
          if (o.id !== qid && Math.hypot(o.p[0] - px, o.p[1] - py) < celTomada) { u.tomada = 1; return true; }
        }
      }
    }
    u.tomada = 0;
    return false;
  };
  const celPontas = Math.max(alcance, 128);
  const indexarPontas = (lista) => {
    if (lista.length < 16 || !Number.isFinite(celPontas) || celPontas <= 0) return null;
    const grade = new Map();
    for (let n = 0; n < lista.length; n++) {
      const u = lista[n], [x, y] = u.c.p;
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const chave = chaveCelula(Math.floor(x / celPontas), Math.floor(y / celPontas));
      let cel = grade.get(chave);
      if (!cel) { cel = []; grade.set(chave, cel); }
      cel.push(u);
    }
    return grade;
  };
  const gradeSaidas = indexarPontas(saidasLivres), gradeEntradas = indexarPontas(entradasLivres);
  const vence = (d, mIdx, qi, ordLado, mi, idx, atual) => {
    if (!atual || d < atual.d) return true;
    if (d > atual.d) return false;
    if (mIdx !== atual.mIdx) return mIdx < atual.mIdx;
    if (qi !== atual.qi) return qi < atual.qi;
    if (ordLado !== atual.ordLado) return ordLado < atual.ordLado;
    if (mi !== atual.mi) return mi < atual.mi;
    return idx < atual.idx;
  };
  const tentarPrimeira = (minha, mIdx, ordLado, mi, u) => {
    const dx = minha.p[0] - u.c.p[0], dy = minha.p[1] - u.c.p[1];
    if (Math.abs(dx) >= alcance || Math.abs(dy) >= alcance) return;
    const d = Math.hypot(dx, dy);
    if (d < alcance && vence(d, mIdx, u.qi, ordLado, mi, u.idx, melhor) && !tomada(u)) {
      melhor = { d, minha, deles: u.c, mIdx, qi: u.qi, ordLado, mi, idx: u.idx };
    }
  };
  const buscarPrimeira = (minha, mIdx, ordLado, mi, lista, grade) => {
    if (!grade) {
      for (let n = 0; n < lista.length; n++) tentarPrimeira(minha, mIdx, ordLado, mi, lista[n]);
      return;
    }
    const [px, py] = minha.p;
    if (!Number.isFinite(px) || !Number.isFinite(py)) return;
    const r = alcance * (1 + 1e-9) + 1e-9;
    const x0 = Math.floor((px - r) / celPontas), x1 = Math.floor((px + r) / celPontas);
    const y0 = Math.floor((py - r) / celPontas), y1 = Math.floor((py + r) / celPontas);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const cel = grade.get(chaveCelula(cx, cy));
        if (cel) for (let n = 0; n < cel.length; n++) tentarPrimeira(minha, mIdx, ordLado, mi, cel[n]);
      }
    }
  };
  // as entradas de quem se mexe nas saídas livres dos parados; e as saídas nas entradas
  for (let g = 0; g < grupo.length; g++) {
    const { mIdx, entradas, saidas } = grupo[g];
    for (let mi = 0; mi < entradas.length; mi++) buscarPrimeira(entradas[mi], mIdx, 0, mi, saidasLivres, gradeSaidas);
    for (let mi = 0; mi < saidas.length; mi++) buscarPrimeira(saidas[mi], mIdx, 1, mi, entradasLivres, gradeEntradas);
  }
  if (!melhor) return null;
  const resultado = { giro: melhor.deles.t - melhor.minha.t, de: melhor.minha.p, para: melhor.deles.p, W: melhor.deles.W };
  // ENCAIXE DUPLO (01/12, pedido do usuário: depois de uma Divisão, juntar os
  // dois caminhos na Junção era difícil — uma entrada encaixava e a outra
  // ficava torta ou com vão): com o encaixe de cima já feito, olha as OUTRAS
  // conexões livres de quem se mexe. A mais perto de outra conexão livre (até
  // IMA.segunda px na tela): se ela só está à frente/atrás de uma RETA na mesma
  // direção, a reta estica ou encolhe até encaixar (resultado.ajuste); se não,
  // fica a medida do que falta (resultado.falta), para o desenho mostrar.
  const a = resultado.giro, co = Math.cos(a), si = Math.sin(a), [px, py] = resultado.de;
  const leva = ([x, y]) => [resultado.para[0] + (x - px) * co - (y - py) * si, resultado.para[1] + (x - px) * si + (y - py) * co];
  const alcanceSegunda = IMA.segunda / cam.zoom;
  const nomesDoLado = ["saida", "entrada"];
  let segunda = null;
  const tentarSegunda = (minha, m, mPerto, mIdx, ordLado, mi, u) => {
    const deles = u.c;
    if (deles === melhor.deles || (mPerto && Math.hypot(deles.p[0] - melhor.deles.p[0], deles.p[1] - melhor.deles.p[1]) < 1)) return;
    const dx = m[0] - deles.p[0], dy = m[1] - deles.p[1];
    if (Math.abs(dx) >= alcanceSegunda || Math.abs(dy) >= alcanceSegunda) return;
    const d = Math.hypot(dx, dy);
    if (d < alcanceSegunda && vence(d, mIdx, u.qi, ordLado, mi, u.idx, segunda) && !tomada(u)) {
      segunda = { d, m, t: minha.t + a, deles, q: u.q, lado: nomesDoLado[ordLado], mIdx, qi: u.qi, ordLado, mi, idx: u.idx };
    }
  };
  const buscarSegunda = (minha, mIdx, ordLado, mi, lista, grade) => {
    const m = leva(minha.p), [mx, my] = m;
    const mPerto = Math.hypot(minha.p[0] - melhor.minha.p[0], minha.p[1] - melhor.minha.p[1]) < 1;
    if (!grade || !Number.isFinite(alcanceSegunda)) {
      for (let n = 0; n < lista.length; n++) tentarSegunda(minha, m, mPerto, mIdx, ordLado, mi, lista[n]);
      return;
    }
    if (!Number.isFinite(mx) || !Number.isFinite(my)) return;
    const r = alcanceSegunda * (1 + 1e-9) + 1e-9;
    const x0 = Math.floor((mx - r) / celPontas), x1 = Math.floor((mx + r) / celPontas);
    const y0 = Math.floor((my - r) / celPontas), y1 = Math.floor((my + r) / celPontas);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const cel = grade.get(chaveCelula(cx, cy));
        if (cel) for (let n = 0; n < cel.length; n++) tentarSegunda(minha, m, mPerto, mIdx, ordLado, mi, cel[n]);
      }
    }
  };
  for (let g = 0; g < grupo.length; g++) {
    const { mIdx, entradas, saidas } = grupo[g];
    for (let mi = 0; mi < entradas.length; mi++) buscarSegunda(entradas[mi], mIdx, 0, mi, saidasLivres, gradeSaidas);
    for (let mi = 0; mi < saidas.length; mi++) buscarSegunda(saidas[mi], mIdx, 1, mi, entradasLivres, gradeEntradas);
  }
  if (segunda) {
    const { m, deles, q } = segunda, dx = m[0] - deles.p[0], dy = m[1] - deles.p[1];
    const angulo = Math.abs(normalizarGiro(((segunda.t - deles.t) * 180) / Math.PI));
    const ux = Math.cos(deles.t), uy = Math.sin(deles.t), frente = dx * ux + dy * uy, lado = -dx * uy + dy * ux;
    const ajustavel = q.tipo === "reta" && segunda.lado === "saida" && angulo < 1.5 && Math.abs(lado) < 1.5;
    const novo = ajustavel ? (q.params.comprimento || 0) + frente : 0;
    if (ajustavel && novo >= 60 && novo <= 3000 && Math.abs(frente) > 0.5) resultado.ajuste = { bloco: q.id, comprimento: Math.round(novo * 1000) / 1000, mudou: frente };
    else if (segunda.d >= 1.5 || angulo >= 1.5) resultado.falta = { de: m, para: deles.p, distancia: segunda.d, angulo };
  }
  return resultado;
}
// O ímã (01/12, pedido do usuário: "um snap mais forte para a conexão"): o
// alcance do encaixe e o da 2ª conexão (encaixe duplo), em px na tela
const IMA = { alcance: 70, segunda: 260, tomada: 40 };   // (alcance: 120 em 01/12 foi forte demais para o usuário — voltou a 70)
// CELULAR (30/11): tela de toque ou estreita. Sem as alças ("Photoshop"), as
// barras do painel viram botões que abrem a barra (pedidos do usuário)
const ehCelular = () => matchMedia("(hover: none), (max-width: 760px)").matches;
// TOQUE (30/11): dois dedos = pinça (zoom) e câmera; o que um dedo estava
// fazendo (mover bloco, alça) volta como estava antes do 2º dedo
const dedos = new Map();
let pinca = null, ultimoFoiToque = false;
function comecarPinca() {
  if (arraste && arraste.tipo === "mover" && arraste.moveu) {
    for (const id of arraste.ids) { const b = blocoPorId(id), q = arraste.origens.get(id); if (b && q) { b.x = q.x; b.y = q.y; b.params.giro = q.giro; } }
    if (arraste.ajuste) { const r = blocoPorId(arraste.ajuste.bloco); if (r) r.params.comprimento = arraste.ajuste.antes; }
    reanalisar();
  } else if (arraste && arraste.tipo === "alca") {
    for (const [id, f] of arraste.fotos) { const b = blocoPorId(id), v = JSON.parse(f); if (b) { b.x = v.x; b.y = v.y; b.params = v.params; } }
    if (arraste.encaixes) manterEncaixes(arraste.ids, arraste.encaixes);   // (26/12: as encaixadas depois voltam junto)
    reanalisar();
  }
  arraste = null; tela.classList.remove("arrastando");
  const [a, b] = [...dedos.values()];
  pinca = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
}
function andarPinca() {
  const [a, b] = [...dedos.values()], r = tela.getBoundingClientRect();
  const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  zoom(d / pinca.d, cx - r.left, cy - r.top);
  cam.x -= (cx - pinca.cx) / cam.zoom; cam.y -= (cy - pinca.cy) / cam.zoom;
  pinca = { d, cx, cy };
}
function soltarDedo(e) {
  if (!dedos.delete(e.pointerId) || !pinca) return false;
  if (dedos.size < 2) { pinca = null; arraste = null; tela.classList.remove("arrastando"); }
  return true;   // (era a pinça: o resto do "soltar" não vale)
}
tela.addEventListener("pointercancel", (e) => { if (!soltarDedo(e)) { arraste = null; tela.classList.remove("arrastando"); } });
tela.addEventListener("pointerdown", (e) => {
  if (!rascunho) return;
  ultimoFoiToque = e.pointerType === "touch";
  if (ultimoFoiToque) {
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.size >= 2) { tela.setPointerCapture(e.pointerId); if (!pinca) comecarPinca(); return; }
  }
  const r = tela.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  const [wx, wy] = paraMundo(sx, sy);
  tela.setPointerCapture(e.pointerId);
  if (e.button !== 0 || espacoApertado) { arraste = { tipo: "camera", sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y }; tela.classList.add("arrastando"); return; }
  if (podeMexer() && lixeiraEm(sx, sy) >= 0) { tirarCheckpoint(lixeiraEm(sx, sy)); return; }
  if (podeMexer() && bandeiraEm(sx, sy) < 0) bandeiraEscolhida = -1;   // (clicou fora dela: a lixeira some)
  if (podeMexer() && bandeiraEm(sx, sy) >= 0) { const qual = bandeiraEm(sx, sy); if (tela.hasPointerCapture(e.pointerId)) tela.releasePointerCapture(e.pointerId); comecarArrasteDaBandeira(e, qual); return; }
  const junta = podeMexer() ? juntaEm(sx, sy) : null;
  if (junta) { soltarJunta(junta); mostrarPainel(); return; }
  const botaoDoBloco = podeMexer() ? botaoDoBlocoEm(sx, sy) : null;
  if (botaoDoBloco) { apertarBotaoDoBloco(botaoDoBloco); return; }
  // O NÚMERO DO PORTAL (02/12, pedido do usuário): só CLIQUE = a câmera vai ao
  // par; clique + arrasto = mexe a PEÇA (o Azul ou o Rosa), como clicar nela. Só
  // com o Rosa JÁ ESCOLHIDO (e com mais de um número) o arrasto tira o número
  // dele — e só separa se for solto LONGE do Rosa (ver soltarNumeroDoPortal)
  const chip = numeroEm(sx, sy);
  if (chip) {
    const s = chip.noRosa && !chip.ambar && analise.pista.saidasDePortal.find((q) => q.bloco === chip.rosa);
    const separar = !!s && s.azuis.length > 1 && marcados.size === 1 && marcados.has(chip.rosa);
    arraste = { tipo: "numero", chip, sx, sy, inicio: [sx, sy], mundo: [wx, wy], shift: e.shiftKey, separar, moveu: false };
    return;
  }
  const alca = podeMexer() ? alcaEm(sx, sy) : null;
  if (alca) {
    arraste = { tipo: "alca", alca, encaixes: mapaDeEncaixes(), ids: [...marcados], fotos: new Map([...marcados].map((id) => [id, JSON.stringify(blocoPorId(id))])),
                inicio: [wx, wy], valor: alca.param ? parametrosDoBloco(blocoPorId(alca.bloco).tipo, blocoPorId(alca.bloco).params)[alca.param] : 0 };
    return;
  }
  if (ultimoFoiToque && grupoNoToque) {   // (o botão de seleção em grupo está aceso: o dedo faz o retângulo, até em cima de peça)
    marcados.clear(); mostrarPainel();
    arraste = { tipo: "retangulo", inicio: [wx, wy], fim: [wx, wy], antes: new Set(), doToque: true };
    return;
  }
  const id = blocoEm(wx, wy);
  if (id !== null) {
    if (e.ctrlKey || e.metaKey) { if (marcados.has(id)) marcados.delete(id); else marcados.add(id); mostrarPainel(); return; }
    comecarAMover(id, wx, wy, e.shiftKey);
    return;
  }
  // No vazio (01/12, pedido do usuário): com o MOUSE, arrastar faz a SELEÇÃO EM
  // GRUPO (retângulo; Shift/Ctrl somam à escolha) e só um clique desmarca; o mapa
  // anda com o BOTÃO DIREITO (e WASD). No TOQUE continua: um dedo no vazio move a câmera.
  if (e.pointerType !== "touch" || e.shiftKey || e.ctrlKey || e.metaKey) {
    if (!(e.ctrlKey || e.metaKey || e.shiftKey)) { marcados.clear(); mostrarPainel(); }
    arraste = { tipo: "retangulo", inicio: [wx, wy], fim: [wx, wy], antes: new Set(marcados) };
    return;
  }
  arraste = { tipo: "camera", sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, desmarcar: true };
  tela.classList.add("arrastando");
});
// Clicou numa peça: escolhe e prepara o arrasto. Arrastar leva junto os blocos
// encaixados DEPOIS (Shift: só os escolhidos) (VÁRIOS escolhidos: anda só a
// escolha, soltando do resto — pedido do usuário)
function comecarAMover(id, wx, wy, shift) {
  if (!marcados.has(id)) marcados = new Set([id]);
  mostrarPainel();
  if (!podeMexer()) return;
  const ids = [...marcados], todos = shift || ids.length > 1 ? ids : [...new Set([...ids, ...seguintes(ids), ...ilhaDe(ids)])];
  arraste = { tipo: "mover", principal: id, ids: todos, inicio: [wx, wy], origens: new Map(todos.map((i) => { const b = blocoPorId(i); return [i, { x: b.x, y: b.y, giro: b.params.giro || 0 }]; })), moveu: false };
}
tela.addEventListener("pointermove", (e) => {
  if (dedos.has(e.pointerId)) dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinca) { if (dedos.size >= 2) andarPinca(); return; }
  const r = tela.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  mouseNaTela = [sx, sy];
  const [wx, wy] = paraMundo(sx, sy);
  if (arraste) mostrarDica(null);   // (arrastando: sem a dica do mouse)
  if (!arraste) {
    pairando = blocoEm(wx, wy);
    const kb = botaoDoBlocoEm(sx, sy), kj = kb ? null : juntaEm(sx, sy), kn = kb || kj ? null : numeroEm(sx, sy);
    if (kn && kn.ambar) { tela.style.cursor = "pointer"; mostrarDica(kn.noRosa ? `Ir ao Botão ${kn.numero}` : `Ir à Porta ${kn.numero}`, sx, sy); return; }
    if (kn) { tela.style.cursor = "pointer"; mostrarDica(kn.noRosa ? `Ir ao Portal ${kn.numero}${marcados.size === 1 && marcados.has(kn.rosa) && (analise.pista.saidasDePortal.find((q) => q.bloco === kn.rosa) || { azuis: [] }).azuis.length > 1 ? " (Arraste para separar)" : ""}` : `Ir à saída do Portal ${kn.numero}`, sx, sy); return; }
    tela.style.cursor = kb || kj ? "pointer" : alcaEm(sx, sy) ? "crosshair" : pairando !== null ? "move" : "";
    mostrarDica(kb ? kb.nome || NOME_DO_BOTAO[kb.desenho] || NOME_DO_BOTAO[kb.acao] || "" : kj ? "Soltar esta junta" : null, sx, sy);
    return;
  }
  if (arraste.tipo === "numero") {
    arraste.sx = sx; arraste.sy = sy;
    if (!arraste.moveu && Math.hypot(sx - arraste.inicio[0], sy - arraste.inicio[1]) >= 6 && podeMexer()) {
      if (arraste.separar) arraste.moveu = true;
      else {   // (clique + arrasto: vira o arrasto da peça, a partir de onde apertou)
        const k = arraste.chip, alvo = k.noRosa ? k.rosa : k.azul;
        if (alvo === null || !blocoPorId(alvo)) { arraste = null; return; }
        const [mx, my] = arraste.mundo;
        comecarAMover(alvo, mx, my, arraste.shift);
      }
    }
    if (arraste && arraste.tipo === "numero") { arraste.juntarCom = arraste.moveu ? rosaEm(wx, wy, new Set([arraste.chip.rosa])) : null; return; }
    if (!arraste) return;
  }
  if (arraste.tipo === "camera") { cam.x = arraste.cx - (e.clientX - arraste.sx) / cam.zoom; cam.y = arraste.cy - (e.clientY - arraste.sy) / cam.zoom; return; }
  if (arraste.tipo === "retangulo") {
    arraste.fim = [wx, wy];
    const [ax, ay] = arraste.inicio, x1 = Math.min(ax, wx), x2 = Math.max(ax, wx), y1 = Math.min(ay, wy), y2 = Math.max(ay, wy);
    marcados = new Set(arraste.antes);
    // (01/12, pedido do usuário: "só de encostar nos blocos deveria selecionar"):
    // pega a peça que o retângulo TOCA (a forma dela), não só a do meio dentro
    for (const b of analise && analise.pista ? analise.pista.blocos : []) if (retanguloToca(b, x1, y1, x2, y2)) marcados.add(b.id);
    return;
  }
  if (arraste.tipo === "mover") {
    let dx = wx - arraste.inicio[0], dy = wy - arraste.inicio[1];
    if (!arraste.moveu && Math.hypot(dx, dy) * cam.zoom < 4) return;
    arraste.moveu = true;
    marcarLixoDaBiblioteca(emCimaDaBiblioteca(e));
    const o = arraste.origens.get(arraste.principal);
    dx = naGrade(o.x + dx) - o.x; dy = naGrade(o.y + dy) - o.y;
    for (const id of arraste.ids) { const b = blocoPorId(id), q = arraste.origens.get(id); b.x = q.x + dx; b.y = q.y + dy; b.params.giro = q.giro; }
    // Ímã: perto de uma conexão livre, o grupo gira e encaixa (os encaixes
    // ocupados entre os blocos parados não mudam durante o arrasto)
    // (o ajuste de reta do encaixe duplo é refeito a cada movimento: primeiro
    // volta o comprimento de antes)
    if (arraste.ajuste) { const r = blocoPorId(arraste.ajuste.bloco); if (r) r.params.comprimento = arraste.ajuste.antes; arraste.ajuste = null; }
    const ima = imaPara(new Set(arraste.ids));
    arraste.ima = ima;
    if (ima && ima.ajuste) {
      const r = blocoPorId(ima.ajuste.bloco);
      if (r) { arraste.ajuste = { bloco: r.id, antes: r.params.comprimento }; r.params.comprimento = ima.ajuste.comprimento; }
    }
    if (ima) {
      const [px, py] = ima.de, a = ima.giro, co = Math.cos(a), si = Math.sin(a);
      for (const id of arraste.ids) {
        const b = blocoPorId(id), rx = b.x - px, ry = b.y - py;
        b.x = Math.round((ima.para[0] + rx * co - ry * si) * 1000) / 1000; b.y = Math.round((ima.para[1] + rx * si + ry * co) * 1000) / 1000;
        b.params.giro = normalizarGiro((b.params.giro || 0) + (a * 180) / Math.PI);
      }
      arraste.encaixou = true;
    } else arraste.encaixou = false;
    // (PORTAL: um Rosa sozinho em cima de outro Rosa = juntar ao soltar; o outro acende)
    arraste.juntarCom = arraste.ids.length === 1 && ehRosa(blocoPorId(arraste.principal)) ? rosaEm(wx, wy, new Set(arraste.ids)) : null;
    montagemPendente = true;
    return;
  }
  if (arraste.tipo === "alca") {
    const a = arraste.alca;
    // volta ao começo do gesto e aplica a mudança inteira (sem acumular erro)
    for (const [id, f] of arraste.fotos) { const b = blocoPorId(id), v = JSON.parse(f); b.x = v.x; b.y = v.y; b.params = v.params; }
    if (a.tipo === "giro") {
      const c = a.centro;
      let ang = Math.atan2(wy - c[1], wx - c[0]) - Math.atan2(arraste.inicio[1] - c[1], arraste.inicio[0] - c[0]);
      let graus = (ang * 180) / Math.PI;
      graus = e.shiftKey ? Math.round(graus / PASSO_DO_GIRO) * PASSO_DO_GIRO : Math.round(graus);  // (GIRO LIVRE, 07/12: de 1 em 1°; com Shift, de 45 em 45°)
      for (const id of arraste.ids) girarBloco(blocoPorId(id), c, (graus * Math.PI) / 180);
      manterEncaixes(arraste.ids, arraste.encaixes);
    } else if (a.tipo === "ponta") {
      // (quem anda junto com a ponta — os encaixados depois, soltos — não serve de alvo: ela correria atrás dele)
      if (!arraste.vaiJunto) arraste.vaiJunto = new Set(seguintes([a.bloco]));
      const b = blocoPorId(a.bloco), alvo = entradaLivrePerto(wx, wy, a.bloco, arraste.vaiJunto);
      arraste.alvo = alvo;
      if (!(alvo && apontarLigacao(b, alvo.p, alvo.t))) { arraste.alvo = null; apontarLigacao(b, [wx, wy], null); }   // (alvo perto demais: não encaixa)
      manterEncaixes([b.id], arraste.encaixes);
    } else if (a.tipo === "porta") {
      const b = blocoPorId(a.bloco), foto = JSON.parse(arraste.fotos.get(a.bloco));
      if (!foto.saida0) { const k = conexoesDoBloco(foto).saida; foto.saida0 = k ? { p: k.p, t: k.t } : null; arraste.fotos.set(a.bloco, JSON.stringify(foto)); }
      arrastarPorta(b, a, wx + (a.desvio ? a.desvio[0] : 0), wy + (a.desvio ? a.desvio[1] : 0), foto);
      manterEncaixes([b.id], arraste.encaixes);
    } else if (a.tipo === "canto") {
      // o CANTO: quanto o mouse se afastou do meio da peça (em relação a onde
      // começou) multiplica o tamanho; de degrau em degrau, dentro da barra
      const b = blocoPorId(a.bloco), def = BLOCOS[b.tipo], v0 = parametrosDoBloco(b.tipo, b.params);
      // O QUADRADINHO SEGUE O MOUSE (01/12, o usuário: na Curva "diminui muito mais
      // que o mouse" — a peça cresce a partir da ENTRADA, não do meio): procura o
      // tamanho em que esse ponto da caixa fica onde o mouse está (só na direção
      // do quadradinho: para fora aumenta, para dentro diminui, sem voltar) e
      // arredonda para o degrau mais perto.
      const alvo = (wx - a.p[0]) * a.dir[0] + (wy - a.p[1]) * a.dir[1];   // (quanto o mouse está à frente do quadradinho de antes)
      const arredonda = (c, valor) => c.degraus ? valorDoDegrau(c, degrauDe(c, valor)) : Math.max(c.min, Math.min(c.max, Number((Math.round(valor / c.passo) * c.passo).toFixed(6))));
      const comFator = (fator, redondo) => { const n = {}; for (const id of a.params) { const c = def.params.find((x) => x.id === id), v = v0[id] * fator; n[id] = redondo ? arredonda(c, v) : Math.max(c.min, Math.min(c.max, v)); } return n; };
      const quanto = (n) => {   // (quanto o quadradinho andou na direção dele com esses tamanhos)
        const L = geometriaDoBloco(b.tipo, parametrosDoBloco(b.tipo, { ...b.params, ...n })).caixa, q = a.T.ponto([L.x1 + a.f[0] * (L.x2 - L.x1), L.y1 + a.f[1] * (L.y2 - L.y1)]);
        return (q[0] - a.p[0]) * a.dir[0] + (q[1] - a.p[1]) * a.dir[1];
      };
      // (busca pelo fator: o andar do quadradinho cresce com o tamanho; se ele quase
      // não anda — é o lado da entrada, a âncora —, vale a conta pela distância)
      let fator;
      if (quanto(comFator(1.5, false)) > 0.15 * a.dist0) {
        let lo = Math.log(0.02), hi = Math.log(40);
        for (let k = 0; k < 28; k++) { const m = (lo + hi) / 2; if (quanto(comFator(Math.exp(m), false)) < alvo) lo = m; else hi = m; }
        fator = Math.exp((lo + hi) / 2);
      } else fator = Math.max(0.02, (a.dist0 + (wx - arraste.inicio[0]) * a.dir[0] + (wy - arraste.inicio[1]) * a.dir[1]) / a.dist0);
      const c0 = def.params.find((x) => x.id === a.params[0]);
      // o degrau mais perto do mouse: o arredondado e os vizinhos dele
      let melhor = comFator(fator, true), erro = Math.abs(quanto(melhor) - alvo);
      if (quanto(comFator(1.5, false)) <= 0.15 * a.dist0) erro = -1;   // (lado da âncora: fica o arredondado)
      if (c0.degraus) for (const dk of [-1, 1]) {
        const v = valorDoDegrau(c0, degrauDe(c0, melhor[a.params[0]]) + dk);
        if (!(v >= c0.min && v <= c0.max)) continue;
        const n = comFator(v / v0[a.params[0]], true); n[a.params[0]] = v;
        const e2 = Math.abs(quanto(n) - alvo); if (e2 < erro) { erro = e2; melhor = n; }
      }
      const novos = melhor;
      b.params = { ...parametrosDoBloco(b.tipo, { ...b.params, ...novos }), giro: b.params.giro || 0 };
      manterEncaixes([b.id], arraste.encaixes);
    } else {
      const b = blocoPorId(a.bloco), def = BLOCOS[b.tipo], campoDef = def.params.find((c) => c.id === a.param);
      let valor;
      if (a.tipo === "angulo") {
        // o ângulo em volta do centro, a partir da referência (a entrada da
        // curva; na ROLETA, seguir reto: com sinal)
        const c = a.centro, inicio = a.ref;
        let ang = Math.atan2(wy - c[1], wx - c[0]) - Math.atan2(inicio[1] - c[1], inicio[0] - c[0]);
        ang *= a.sentido;
        if (a.assinado) { while (ang > Math.PI) ang -= Math.PI * 2; while (ang < -Math.PI) ang += Math.PI * 2; }
        else while (ang < 0) ang += Math.PI * 2;
        valor = (ang * 180) / Math.PI;
      } else {
        const d = (wx - arraste.inicio[0]) * a.eixo[0] + (wy - arraste.inicio[1]) * a.eixo[1];
        valor = arraste.valor + d * a.fator;
      }
      valor = campoDef.degraus ? valorDoDegrau(campoDef, degrauDe(campoDef, valor))   // (de degrau em degrau)
        : Math.max(campoDef.min, Math.min(campoDef.max, Number((Math.round(valor / campoDef.passo) * campoDef.passo).toFixed(6))));
      b.params = { ...parametrosDoBloco(b.tipo, { ...b.params, [a.param]: valor }), giro: b.params.giro || 0 };
      manterEncaixes([b.id], arraste.encaixes);
    }
    montagemPendente = true;
    atualizarPainelVivo();
  }
});
tela.addEventListener("pointerup", (e) => {
  if (soltarDedo(e)) return;
  if (arraste && arraste.tipo === "numero") {
    const k = arraste.chip, r = tela.getBoundingClientRect(), [wx, wy] = paraMundo(e.clientX - r.left, e.clientY - r.top);
    if (arraste.moveu) soltarNumeroDoPortal(k, wx, wy, e.clientX - r.left, e.clientY - r.top);
    else if (k.noRosa ? k.azul !== null : k.rosa !== null) irAteOBloco(k.noRosa ? k.azul : k.rosa);   // (clique: a câmera vai até o par)
    arraste = null;
    return;
  }
  if (arraste && arraste.tipo === "mover" && arraste.moveu && arraste.juntarCom != null) {
    if (juntarRosas(arraste.principal, arraste.juntarCom)) recado("Portais juntos: saem pelo mesmo rosa (Ctrl+Z desfaz).", "ok");
  }
  // (o arrasto terminou: a pista completa, com o histórico)
  // (ARRASTAR DE VOLTA PARA AS PEÇAS = APAGAR — 07/12, pedido do usuário)
  if (arraste && arraste.tipo === "mover" && arraste.moveu) {
    marcarLixoDaBiblioteca(false);
    if (emCimaDaBiblioteca(e)) {
      // (só a ESCOLHIDA — ou as escolhidas —: quem veio junto, encaixado depois, volta para o lugar)
      const ids = marcados.has(arraste.principal) ? [...marcados] : [arraste.principal];
      for (const id of arraste.ids || []) { if (ids.includes(id)) continue; const b = blocoPorId(id), q = arraste.origens.get(id); if (b && q) { b.x = q.x; b.y = q.y; b.params.giro = q.giro; } }
      arraste = null; montagemPendente = false; apagar(ids); return;
    }
  }
  if (arraste && arraste.tipo === "mover" && arraste.moveu) for (const id of arraste.ids || []) alinharPorta(blocoPorId(id));   // (a PORTA solta: reta com a pista embaixo)
  if (arraste && ((arraste.tipo === "mover" && arraste.moveu) || arraste.tipo === "alca")) { montagemPendente = false; reanalisar(); ancoraDasOpcoes = null; }   // (a peça mudou de lugar: a coluna e os botões vão para o lugar novo)
  // (clique no vazio, sem arrastar a câmera: desmarca)
  if (arraste && arraste.tipo === "camera" && arraste.desmarcar && Math.hypot(e.clientX - arraste.sx, e.clientY - arraste.sy) < 4 && marcados.size) { marcados.clear(); mostrarPainel(); }
  if (arraste && arraste.tipo === "mover" && arraste.moveu && arraste.encaixou) recado("Encaixou.", "ok");
  if (arraste && arraste.doToque) { grupoNoToque = false; mostrarGrupoNoToque(); }   // (valeu uma vez)
  if (arraste && arraste.tipo !== "camera") mostrarPainel();
  arraste = null;
  tela.classList.remove("arrastando");
});
tela.addEventListener("pointerleave", () => { pairando = null; });
tela.addEventListener("wheel", (e) => {
  e.preventDefault();
  const r = tela.getBoundingClientRect();
  // ZOOM SUAVE (03/12, pedido do usuário: "o zoom da rodinha mais suave"): cada
  // giro soma ao ALVO (1,15× por dente, como antes; touchpad = passos pequenos) e
  // o zoom chega lá aos poucos, quadro a quadro (andarZoomSuave), no ponto do mouse
  const linhas = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1;
  const dentes = Math.max(-3, Math.min(3, -e.deltaY * linhas / 100));
  const atual = zoomSuave ? zoomSuave.alvo : cam.zoom;
  zoomSuave = { alvo: Math.max(0.02, Math.min(4, atual * Math.pow(1.15, dentes))), sx: e.clientX - r.left, sy: e.clientY - r.top, quando: performance.now() };
}, { passive: false });
// (o zoom da rodinha andando: ~90% do caminho em 0,08 s — era 0,15, o usuário
// achou com atraso (03/12); perto do alvo, para)
const ZOOM_SUAVE_MS = 35;
let zoomSuave = null;
function andarZoomSuave(agora) {
  if (!zoomSuave) return;
  const dt = Math.min(50, Math.max(0, agora - zoomSuave.quando)); zoomSuave.quando = agora;
  const falta = Math.log(zoomSuave.alvo / cam.zoom);
  if (Math.abs(falta) < 0.002) { zoom(zoomSuave.alvo / cam.zoom, zoomSuave.sx, zoomSuave.sy); zoomSuave = null; return; }
  zoom(Math.exp(falta * (1 - Math.exp(-dt / ZOOM_SUAVE_MS))), zoomSuave.sx, zoomSuave.sy);
}
tela.addEventListener("contextmenu", (e) => e.preventDefault());
// SEM BOTÃO DIREITO no editor inteiro (01/12, pedido do usuário: "não dar para dar
// botão direito"): o menu do navegador não abre na barra, na biblioteca nem nos
// painéis — também no editor público. Nas CAIXAS DE TEXTO continua (colar o código).
document.addEventListener("contextmenu", (e) => {
  if (!aberto && !EXTERNO) return;   // (no público: a página toda, também a tela do começo)
  if (e.target instanceof Element && e.target.closest("input, textarea, [contenteditable]")) return;
  e.preventDefault();
});

// Arrastar da biblioteca: o bloco novo segue o mouse (com grade e ímã);
// solto fora da área, não entra. Só clique: entra encaixado (ver adicionarComClique)
function comecarArrasteDaBiblioteca(tipo, e, extra = {}) {
  if (!podeMexer()) return;
  if (!cabemMais(pecaPar(tipo))) { avisarLimite(); return; }
  const def = BLOCOS[tipo];
  if (jaTem(tipo)) { recado(`A pista só pode ter ${nomeDoUnico(tipo)}.`, "aviso"); return; }
  const x0 = e.clientX, y0 = e.clientY;
  let novo = null;
  document.body.classList.add("ed-soltando");
  const naArea = (ev) => { const r = tela.getBoundingClientRect(), a = areaLivre(); const sx = ev.clientX - r.left, sy = ev.clientY - r.top; return sx > a.x1 && sx < a.x2 && sy > a.y1 && sy < a.y2 + 120; };
  const mover = (ev) => {
    if (!novo && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
    const r = tela.getBoundingClientRect();
    const [wx, wy] = paraMundo(ev.clientX - r.left, ev.clientY - r.top);
    if (!novo) {
      novo = blocoNovo(tipo, novoId(), 0, 0, GIRO_DO_EDITOR);
      Object.assign(novo.params, extra);
      prepararPortalNovo(novo);
      prepararBotaoNovo(novo);
      rascunho.blocos.push(novo);
      fecharOpcoesAbertas();
      marcados = new Set([novo.id]);
      mostrarContadorDePecas();
    }
    // o mouse fica no meio do bloco (com o giro padrão, até o ímã encaixar)
    novo.params.giro = GIRO_DO_EDITOR;
    centralizar(novo, wx, wy);
    reanalisarRapido();
    const ima = def.solto ? null : imaPara(new Set([novo.id]));
    if (ima) {
      const [px, py] = ima.de, a = ima.giro, co = Math.cos(a), si = Math.sin(a), rx = novo.x - px, ry = novo.y - py;
      novo.x = ima.para[0] + rx * co - ry * si; novo.y = ima.para[1] + rx * si + ry * co;
      // (soma ao giro que o bloco já tem: antes trocava, e com o giro padrão
      // de 30° o bloco encaixava no lugar certo mas torto — visto em 28/11)
      novo.params.giro = normalizarGiro(GIRO_DO_EDITOR + (a * 180) / Math.PI);
    }
    if (def.solto) { novo.x = wx; novo.y = wy; alinharTurbo(novo); }
    reanalisarRapido();
  };
  const soltar = (ev) => {
    window.removeEventListener("pointermove", mover);
    window.removeEventListener("pointerup", soltar);
    window.removeEventListener("pointercancel", soltar);
    document.body.classList.remove("ed-soltando");
    // (pointercancel = o dedo rolou a barra das peças: não entra bloco)
    if (ev.type === "pointercancel") { if (novo) { rascunho.blocos = rascunho.blocos.filter((b) => b !== novo); marcados.clear(); reanalisar(); mostrarPainel(); } return; }
    if (!novo) { adicionarComClique(tipo, extra); return; }
    if (!naArea(ev)) { rascunho.blocos = rascunho.blocos.filter((b) => b !== novo); marcados.clear(); }
    reanalisar();
    mostrarPainel();
  };
  window.addEventListener("pointermove", mover);
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", soltar);
}
// (onde a barra de cima termina: no celular ela tem 2 ou 3 linhas, e a lista
// de temas, os avisos e a lista de problemas começam logo abaixo dela)
new ResizeObserver(() => {
  const r = $("ed-barra").getBoundingClientRect();
  if (r.height) document.documentElement.style.setProperty("--ed-abaixo-da-barra", `${Math.round(r.bottom)}px`);
}).observe($("ed-barra"));
// A ENGRENAGEM do editor (30/11, pedido do usuário): os comandos (Shift +
// arrastar para escolher vários etc.). Abre sozinha ao entrar numa pista no
// computador; no celular começa fechada e mostra os gestos de toque
$("ed-botao-gaveta").addEventListener("click", () => { $("ed-atalhos").hidden = !$("ed-atalhos").hidden; });
function prepararEngrenagem() {
  const celular = ehCelular();
  $("ed-atalhos").hidden = celular;
  $("ed-atalhos-pc").hidden = celular;
  $("ed-atalhos-toque").hidden = !celular;
}
// Botões de toque (celular): o que no computador é tecla
$("ed-desfazer-toque").addEventListener("click", () => { if (rascunho) desfazer(); });
$("ed-refazer-toque").addEventListener("click", () => { if (rascunho) refazer(); });
if ($("ed-ver-tudo-toque")) $("ed-ver-tudo-toque").addEventListener("click", () => { if (rascunho) verTudo(); });   // (o botão saiu do celular em 01/12)
// SELEÇÃO EM GRUPO NO TOQUE (01/12, pedido do usuário: no celular e no tablet,
// arrastar o dedo não escolhe vários; um botão liga a seleção em grupo, que vale
// para UMA seleção — depois volta a mover a câmera; para outra, tocar de novo)
let grupoNoToque = false;
function mostrarGrupoNoToque() { $("ed-grupo-toque").classList.toggle("aceso", grupoNoToque); }
$("ed-grupo-toque").addEventListener("click", () => { grupoNoToque = !grupoNoToque; mostrarGrupoNoToque(); });
// (durante um arraste: monta a pista sem passar pelo histórico)
// (ENCONTRO DE PISTAS, 02/12: arrastando, abre as paredes só se a última conta
// foi leve — com dezenas de peças umas por cima das outras ela passa de 8 ms e
// o arrasto ficaria lento; ao soltar, reanalisar() abre tudo)
let msDosEncontros = 0;
function reanalisarRapido() { analise = montarPista(rascunho, { quantas: 1000, lados: false, campo: TAMANHO_DO_CAMPO, encontros: msDosEncontros < 8 }); if (analise.pista.msDosEncontros) msDosEncontros = analise.pista.msDosEncontros; conferirCampo(analise); avisarChoquesNoAr(analise, true); }
// (arrasto de bloco/alça: a pista é montada no máximo uma vez por quadro, no
// começo do quadro; ao soltar, reanalisar() monta completa e anota no histórico)
let montagemPendente = false;

// ---------- Biblioteca (embaixo, na horizontal: imagem e nome) ----------
// As categorias em ABAS em cima; embaixo, as peças da aba aberta
const ABA_GUARDADA = "editor-de-cima-aba";
function desenharBiblioteca() {
  const caixa = $("ed-biblioteca");
  if (caixa.dataset.pronta) { redesenharPrevias(); return; }
  caixa.dataset.pronta = "1";
  const abas = elemento("div", "ed-abas"), pecas = elemento("div", "ed-pecas-h");
  caixa.append(abas, pecas);
  let aberta = GRUPOS[0];
  const g = lembrar(ABA_GUARDADA);
  if (GRUPOS.includes(g)) aberta = g;
  const abrir = (grupo) => {
    aberta = grupo;
    guardar(ABA_GUARDADA, grupo);
    for (const b of abas.children) b.classList.toggle("aberta", b.dataset.grupo === grupo);
    for (const x of pecas.children) x.hidden = x.dataset.grupo !== grupo;
    pecas.scrollLeft = 0;
    redesenharPrevias();
  };
  for (const grupo of GRUPOS) {
    const tipos = Object.entries(BLOCOS).filter(([, d]) => d.grupo === grupo && !d.oculto);
    if (!tipos.length) continue;
    const aba = elemento("button", "ed-aba", grupo);
    aba.dataset.grupo = grupo;
    aba.addEventListener("click", () => abrir(grupo));
    abas.append(aba);
    // (VARIANTES: o mesmo bloco com outros números, como outra peça — a sala Vazia)
    for (const [tipo, d] of tipos) for (const v of [{ nome: d.nome, params: {} }, ...(d.variantes || [])]) {
      const peca = elemento("div", "ed-peca-h");
      peca.title = v.nome;
      peca.dataset.tipo = tipo;
      peca.dataset.grupo = grupo;
      peca.dataset.params = JSON.stringify(v.params);
      const previa = elemento("canvas", "ed-previa-h");
      previa.setAttribute("aria-hidden", "true");
      peca.append(previa, elemento("span", "ed-peca-h-nome", v.nome));
      peca.addEventListener("pointerdown", (e) => { if (e.button === 0) { e.preventDefault(); comecarArrasteDaBiblioteca(tipo, e, v.params); } });
      pecas.append(peca);
    }
  }
  abrir(aberta);
}
function redesenharPrevias() {
  const tema = rascunho ? rascunho.tema : TEMA_DE_CIMA;
  for (const peca of $("ed-biblioteca").querySelectorAll(".ed-peca-h")) {
    if (peca.hidden) continue;
    const c = peca.querySelector("canvas"), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (!w || !h) continue;
    c.width = w; c.height = h;
    // (só a MINIATURA do Afunilado vem com a entrada mais larga, para a forma
    // aparecer — pedido do usuário, 30/11; a peça de verdade segue quem vem antes)
    // (e a da LIGAÇÃO vem fazendo um "S" — pedido do usuário, 01/12; a peça nova continua reta)
    const params = peca.dataset.tipo === "ligacao" ? { fim_x: 520, fim_y: 220, fim_giro: 0 } : JSON.parse(peca.dataset.params || "{}");
    let g = geometriaDoBloco(peca.dataset.tipo, params, 120, peca.dataset.tipo === "funil" ? 300 : null);
    // (o BOTÃO E PORTA: a miniatura mostra os dois, lado a lado — 07/12, pedido do usuário)
    if (peca.dataset.tipo === "botao") g = { ...g, portas: [{ centro: [62, 0], eixo: [0, 1], comprimento: 96, lado: 1, espessura: 16 }], caixa: { x1: -34, y1: -52, x2: 76, y2: 52 } };
    desenharPistaPequena(c.getContext("2d"), { ...g, tema }, w, h, 6 * dpr);
  }
}

// ---------- Painel da direita ----------
// Um bloco: os parâmetros (mudam na hora), o giro e os encaixes. Vários: o
// que dá para fazer com o grupo. Nenhum: a situação da pista e as teclas.
let barraAberta = null;   // (celular: a barra do painel que está aberta)
function mostrarPainel() {
  const painel = $("ed-painel");
  painel.replaceChildren();
  if (!rascunho) return;
  // Nada escolhido: o painel some (a área fica livre); a situação fica em cima
  painel.hidden = marcados.size === 0;
  mostrarListaDaSituacao(false);
  montarOpcoesAoLado(null, []);
  const id = selecionado(), b = id !== null ? blocoPorId(id) : null;
  if (b) {
    const def = BLOCOS[b.tipo];
    // (sem a explicação do bloco; girar, duplicar e apagar ficam nos botões
    // embaixo do bloco — pedidos do usuário, 30/11)
    const titulo = elemento("h2", "");
    titulo.append(icone(def.icone), document.createTextNode(" " + def.nome));
    painel.append(titulo);
    const campos = elemento("div", "ed-campos");
    for (const c of def.params) if (!c.fixo && !c.botao) campos.append(campo(b, c));   // (as opções de botão ficam embaixo do bloco)
    // (a barra também anda de 45 em 45°, a partir do giro que a peça já tem;
    // bloco redondo — semGiro, o BUMPER — não tem giro: pedido do usuário, 29/11)
    // (o GIRO NA TELA conta a partir do giro padrão: a peça na posição em que entra
    // mostra 0° — pedido do usuário, 30/11; o valor guardado continua o de sempre)
    // (GIRO LIVRE, 07/12: a volta inteira, de 1 em 1°)
    if (!def.semGiro) campos.append(campo(b, { id: "giro", rotulo: "Giro", min: -180, max: 180, passo: 1, padrao: 0, unidade: "°" }));
    // NO COMPUTADOR (01/12, pedido do usuário: "as opções da peça como botões AO
    // LADO da peça, com os símbolos; quando clica, abre o slider"): as barras saem
    // do painel e viram uma coluna de botões ao lado da peça (montarOpcoesAoLado);
    // o painel fica com o nome e os avisos. No celular continua a gaveta.
    // (DESDE 01/12 TAMBÉM NO CELULAR, pedido do usuário: "tirar os comandos de
    // baixo e deixar os botões flutuantes igual no PC" — a gaveta do bloco saiu)
    montarOpcoesAoLado(b, [...campos.children]);
    // CELULAR: cada barra vira um botão (nome e valor); tocar abre a barra
    // dela (uma por vez; continua aberta enquanto o mesmo bloco está escolhido)
    painel.classList.toggle("celular", ehCelular());
    if (false) {   // (a gaveta antiga do celular, guardada sem uso)
      if (barraAberta && barraAberta.bloco !== b.id) barraAberta = null;
      for (const caixa of campos.querySelectorAll(".ed-parametro")) {
        if (!caixa.querySelector("input[type=range]")) continue;
        caixa.classList.add("recolhido");
        caixa.classList.toggle("aberto", !!barraAberta && barraAberta.param === caixa.dataset.param);
        caixa.querySelector(".ed-parametro-cabeca").addEventListener("click", (ev) => {
          ev.preventDefault();
          const abrir = !caixa.classList.contains("aberto");
          for (const x of campos.querySelectorAll(".ed-parametro.aberto")) x.classList.remove("aberto");
          caixa.classList.toggle("aberto", abrir);
          barraAberta = abrir ? { bloco: b.id, param: caixa.dataset.param } : null;
          if (abrir) caixa.scrollIntoView({ block: "nearest" });   // (a gaveta é baixa: rola até a barra aberta)
        });
      }
    }
    // (sem a lista "Entrada/Saída: encaixada": pedido do usuário, 30/11)
    const avisos = [...analise.erros, ...analise.avisos].filter((x) => (x.bloco === b.id || (x.blocos && x.blocos.includes(b.id))) && !x.livre);
    if (avisos.length) { const ul = elemento("ul", "ed-problemas"); for (const a of avisos) ul.append(elemento("li", "aviso", a.texto)); painel.append(ul); }
    // (no computador, com as opções ao lado da peça, o painel com só o nome some)
    if (painel.children.length <= 1) painel.hidden = true;
    return;
  }
  if (marcados.size > 1) { painel.hidden = true; return; }   // (também no celular, desde 01/12)   // (os botões ficam embaixo da seleção: botoesDosVarios)
  if (marcados.size > 1) {
    painel.append(elemento("h2", "", `${marcados.size} blocos escolhidos`));
    const acoes = elemento("div", "ed-acoes"), linha = elemento("div", "ed-linha-botoes");
    linha.append(botao("−90°", "rotate-2", "", () => girarSelecao(-90)), botao("+90°", "rotate-clockwise-2", "", () => girarSelecao(90)));
    acoes.append(linha, botao("Copiar (Ctrl+C)", "copy", "", () => copiar()), botao("Duplicar (Ctrl+D)", "copy", "", duplicar), botao("Apagar (Delete)", "trash", "perigo", () => apagar()));
    painel.append(acoes);
  }
}
// A SITUAÇÃO fica em cima (na barra); clicar nela abre a lista dos avisos
function mostrarListaDaSituacao(abrir) {
  let caixa = $("ed-lista-situacao");
  if (!caixa) {
    caixa = elemento("div", "cartao");
    caixa.id = "ed-lista-situacao";
    caixa.hidden = true;
    $("ed-construcao").append(caixa);
    document.addEventListener("pointerdown", (e) => { if (!caixa.hidden && !e.target.closest("#ed-lista-situacao, #ed-situacao")) caixa.hidden = true; });
  }
  if (!abrir || !analise) { caixa.hidden = true; return; }
  caixa.replaceChildren();
  const ul = elemento("ul", "ed-problemas");
  const outros = analise.avisos.filter((a) => !a.livre);   // (as conexões soltas não entram na lista)
  if (!analise.erros.length && !outros.length) ul.append(elemento("li", "ok", "Pronta: dá para testar e salvar."));
  const item = (x, classe) => {
    const li = elemento("li", classe + (x.bloco !== undefined ? " clicavel" : ""), x.texto);
    if (x.bloco !== undefined) li.addEventListener("click", () => { marcados = new Set([x.bloco]); mostrarPainel(); if (x.ir) irAteOPonto(x.ir); });
    if (x.bloco !== undefined && x.localizar) {
      // (botão de IR ATÉ A PEÇA, só no FINAL não encaixado: a câmera vai até ele e ele fica escolhido — pedido do usuário, 30/11)
      const ir = botao("", "focus-2", "ed-ir-ate", (ev) => { ev.stopPropagation(); irAteOBloco(x.bloco); });
      ir.title = "Ir até a peça"; ir.setAttribute("aria-label", "Ir até a peça");
      li.append(ir);
    }
    return li;
  };
  for (const x of analise.erros) ul.append(item(x, "erro"));
  for (const x of outros) ul.append(item(x, "aviso"));
  caixa.append(ul);
  caixa.hidden = false;
}
// O giro como aparece no painel: a partir do GIRO_DO_EDITOR (a peça como entra = 0°),
// de −180 a 180 (o guardado no bloco não muda: pistas e códigos continuam iguais)
function giroNaTela(b) {
  let g = ((b.params.giro || 0) - GIRO_DO_EDITOR) % 360;
  if (g > 180) g -= 360; else if (g <= -180) g += 360;
  return g;
}
// Com uma alça andando, os números do painel acompanham
function atualizarPainelVivo() {
  const id = selecionado();
  if (id === null) return;
  const b = blocoPorId(id), p = parametrosDoBloco(b.tipo, b.params);
  for (const caixa of $("ed-painel").querySelectorAll(".ed-parametro")) {
    const chave = caixa.dataset.param, cDef = BLOCOS[b.tipo].params.find((x) => x.id === chave);
    let v = chave === "giro" ? giroNaTela(b) : p[chave];
    if (v === undefined) continue;
    if (cDef && cDef.degraus) v = degrauDe(cDef, v);
    for (const entrada of caixa.querySelectorAll("input")) if (document.activeElement !== entrada) entrada.value = v;
    const valor = caixa.querySelector(".ed-parametro-valor");
    if (valor && caixa.dataset.unidade !== undefined) valor.textContent = `${Number(v).toLocaleString("pt-BR")} ${caixa.dataset.unidade}`.trim();
  }
}
// Os controles do painel são ÍCONES, sem texto (pedido do usuário, 30/11): o
// nome fica no título (passar o mouse) e, no celular, aparece com a barra
// aberta. Controle novo no painel = um ícone aqui (Tabler, tela/icones);
// sem ícone, vai o genérico.
const ICONE_DO_PARAMETRO = {
  "Largura": "arrows-horizontal", "Largura da largada": "arrows-horizontal", "Largura do corredor": "road", "Largura no fim": "arrow-autofit-width",
  "Comprimento": "ruler", "Comprimento (parte larga)": "ruler", "Comprimento da ilha": "ruler-2", "Largura da ilha": "oval",
  "Raio": "border-radius", "Ângulo": "angle", "Pedras": "circles", "Giro": "rotate-clockwise",
  "Tamanho": "resize", "Tamanho do tambor": "resize", "Tamanho da bacia": "resize", "Direção da saída": "arrow-bear-right", "Velocidade das pás": "propeller",
  "Distância das pás à parede": "spacing-horizontal", "Tamanho do vão": "space", "Por onde entra": "crosshair",
  "Força": "bolt", "Força da batida": "bolt", "Área dos pedaços": "radar", "Pinos no meio": "circle-dot", "Velocidade na saída": "gauge",
};
// ---------- OPÇÕES AO LADO DA PEÇA + NOMES NOS SÍMBOLOS (01/12, pedidos do usuário) ----------
let ancoraDasOpcoes = null;   // (a caixa da peça quando foi escolhida: as barras em cima e os botões embaixo ficam parados nela)
// A âncora só vale enquanto a peça está NO MESMO LUGAR e no MESMO GIRO (01/12, o
// usuário: "quando arrasto uma peça para o mapa, os botões ficam lá embaixo" e
// "às vezes não aparecem os controles" — a âncora velha ficava onde a peça
// estava antes de ser solta da biblioteca, colada, solta da junta...). Mudar o
// TAMANHO pela barra não mexe no lugar (a entrada fica) e mantém a âncora.
function ancoraDe(id) {
  const b = blocoPorId(id), info = infoDe(id);
  if (!b || !info) return null;
  const a = ancoraDasOpcoes;
  // (com a barra do GIRO aberta, a coluna fica parada — 07/12: ela andava junto com
  // a peça girando, a barra saía de baixo do mouse e o giro pulava, piscando e torto)
  if (a && a.id === id && opcaoAberta && opcaoAberta.bloco === id && opcaoAberta.param === "giro") return a;
  if (a && a.id === id && a.x === b.x && a.y === b.y && a.giro === (b.params.giro || 0) && a.espelhado === !!b.espelhado) return a;
  ancoraDasOpcoes = { id, x: b.x, y: b.y, giro: b.params.giro || 0, espelhado: !!b.espelhado, caixa: { ...info.caixa } };
  return ancoraDasOpcoes;
}
let opcaoAberta = null;   // {bloco, param}: a barra aberta continua aberta enquanto o mesmo bloco está escolhido
function prepararEstiloDasOpcoes() {
  if ($("ed-estilo-opcoes")) return;
  const st = document.createElement("style"); st.id = "ed-estilo-opcoes";
  st.textContent = `
  #ed-opcoes-lado { position: absolute; z-index: 6; display: flex; flex-direction: row; gap: 6px; }
  #ed-opcoes-lado .ed-opcao-lado { position: relative; }
  #ed-opcoes-lado .ed-opcao-botao { width: 34px; height: 34px; border-radius: 8px; background: rgba(20, 18, 34, 0.94); border: 1.5px solid #a78bfa; color: #ede9fe;
    display: grid; place-items: center; font-size: 18px; cursor: pointer; padding: 0; }
  #ed-opcoes-lado .ed-opcao-botao:hover, #ed-opcoes-lado .ed-opcao-botao.aberto { background: #4c1d95; }
  #ed-opcoes-lado .ed-opcao-slider { position: absolute; left: 50%; bottom: 42px; transform: translateX(-50%); width: 220px; padding: 5px 8px 4px; z-index: 7; }
  #ed-opcoes-lado.abaixo .ed-opcao-slider { bottom: auto; top: 42px; }
  #ed-opcoes-lado .ed-opcao-slider .ed-parametro { margin: 0; gap: 2px; }   /* (rente ao nome e ao slider: pedido do usuário) */
  #ed-opcoes-lado .ed-opcao-slider .ed-parametro input[type=range] { margin: 2px 0 0; }
  #ed-dica { position: absolute; z-index: 9; pointer-events: none; background: rgba(20, 18, 34, 0.96); color: #ede9fe; border: 1px solid rgba(196, 181, 253, 0.6);
    border-radius: 6px; padding: 3px 8px; font: 600 12px system-ui, sans-serif; white-space: nowrap; }`;
  document.head.append(st);
}
function montarOpcoesAoLado(b, caixas) {
  prepararEstiloDasOpcoes();
  let col = $("ed-opcoes-lado");
  if (!col) { col = elemento("div", ""); col.id = "ed-opcoes-lado"; $("ed-construcao").append(col); }
  col.replaceChildren();
  col.hidden = !b || !caixas.length;
  if (!b) return;
  if (opcaoAberta && opcaoAberta.bloco !== b.id) opcaoAberta = null;
  for (const caixa of caixas) {
    const param = caixa.dataset.param, rotulo = caixa.title;
    const linha = elemento("div", "ed-opcao-lado"), bt = elemento("button", "ed-opcao-botao"), pop = elemento("div", "ed-opcao-slider cartao");
    bt.type = "button"; bt.append(icone(ICONE_DO_PARAMETRO[rotulo] || "adjustments-horizontal")); bt.dataset.dica = rotulo; bt.setAttribute("aria-label", rotulo);
    pop.append(caixa);
    const aberta = !!opcaoAberta && opcaoAberta.param === param;
    pop.hidden = !aberta; bt.classList.toggle("aberto", aberta);
    bt.addEventListener("click", () => {
      const abrir = pop.hidden;
      for (const l of col.children) { l.querySelector(".ed-opcao-slider").hidden = true; l.querySelector(".ed-opcao-botao").classList.remove("aberto"); }
      pop.hidden = !abrir; bt.classList.toggle("aberto", abrir);
      opcaoAberta = abrir ? { bloco: b.id, param } : null;
      if (abrir) mostrarDica(null);
    });
    linha.append(bt, pop); col.append(linha);
  }
  posicionarOpcoesAoLado();
}
// a coluna fica do lado direito da peça (ou do esquerdo, se não couber); some no arrasto
function posicionarOpcoesAoLado() {
  const col = $("ed-opcoes-lado");
  if (!col || col.hidden) return;
  const id = selecionado(), info = id !== null ? infoDe(id) : null;
  if (!info || arraste) { col.style.visibility = "hidden"; return; }
  col.style.visibility = "";
  // FIXOS (01/12, pedidos do usuário: "os controles não deviam ser de acordo com
  // o limite atual da peça", "em cima e embaixo do bloco, de modo fixo"): a
  // fileira das barras fica EM CIMA da peça (acima da alça de girar) e os
  // botões EMBAIXO, os dois na caixa que a peça tinha quando foi escolhida —
  // mudar o tamanho pela barra não os empurra; seguem só a câmera. Mover,
  // girar, espelhar ou mudar pelas alças põe no lugar novo (ancoraDasOpcoes = null).
  const caixa = $("ed-construcao").getBoundingClientRect(), r = tela.getBoundingClientRect(), c = ancoraDe(id).caixa;
  const [ax, ay] = paraTela(c.x1, c.y1), [bx] = paraTela(c.x2, c.y2), a = areaLivre();
  const w = col.offsetWidth || 40, h = 34;
  // (MAIS PERTO, 01/12, pedido do usuário: "muito longe"): logo acima da caixa
  // (CENTRALIZADA como os botões de baixo — pedido do usuário, 01/12; a bolinha
  // de girar fica logo acima dela, a 70 px da peça)
  const meio = (ax + bx) / 2;
  const x = Math.max(a.x1, Math.min(a.x2 - w, meio - w / 2));
  const y = Math.max(a.y1, Math.min(a.y2 - h, ay - 10 - h));
  col.classList.toggle("abaixo", y - 90 < a.y1);   // (sem espaço em cima: a barra abre para baixo)
  col.style.left = `${x + r.left - caixa.left}px`; col.style.top = `${y + r.top - caixa.top}px`;
}
// O NOME do símbolo embaixo do mouse: os botões ao lado (data-dica) e os
// desenhados embaixo da peça e nas juntas
const NOME_DO_BOTAO = { "girar-esq": "Girar para a esquerda", "girar-dir": "Girar para a direita", duplicar: "Duplicar", apagar: "Apagar",
  "reta-esq": "Parede da esquerda", "reta-dir": "Parede da direita", "curva-dentro": "Parede de dentro", "curva-fora": "Parede de fora",
  espelhar: "Espelhar", pinos: "Pinos", sentido: "Sentido do giro", "porta-lado": "Para que lado a porta escorrega" };
function mostrarDica(texto, sx, sy) {
  prepararEstiloDasOpcoes();
  let d = $("ed-dica");
  if (!d) { d = elemento("div", ""); d.id = "ed-dica"; d.hidden = true; $("ed-construcao").append(d); }
  if (!texto) { d.hidden = true; return; }
  const caixa = $("ed-construcao").getBoundingClientRect(), r = tela.getBoundingClientRect();
  d.textContent = texto; d.hidden = false;
  // (colado no mouse: logo acima e à direita da ponta — pedido do usuário)
  d.style.left = `${sx + r.left - caixa.left + 10}px`; d.style.top = `${sy + r.top - caixa.top - 24}px`;
}
// (02/12, pedido do usuário: começou a ARRASTAR — botão apertado —, a dica some; vale para tudo)
document.addEventListener("pointerdown", () => mostrarDica(null), true);
document.addEventListener("pointermove", (e) => {
  if (e.buttons) { mostrarDica(null); return; }
  const alvo = e.target && e.target.closest && e.target.closest("[data-dica]");
  if (!alvo || !alvo.closest("#ed-construcao")) return;
  // (com a configuração dela aberta, o nome já está na caixinha: sem o nome no mouse)
  if (alvo.classList.contains("aberto")) { mostrarDica(null); return; }
  const r = tela.getBoundingClientRect();
  mostrarDica(alvo.dataset.dica, e.clientX - r.left, e.clientY - r.top);
});
document.addEventListener("pointerout", (e) => { const alvo = e.target && e.target.closest && e.target.closest("[data-dica]"); if (alvo) mostrarDica(null); });
function campo(b, c) {
  const p = parametrosDoBloco(b.tipo, b.params), atual = c.id === "giro" ? giroNaTela(b) : p[c.id];
  const caixa = elemento(c.opcoes ? "div" : "label", "ed-parametro");
  caixa.dataset.param = c.id;
  const cabeca = elemento("div", "ed-parametro-cabeca");
  const valor = elemento("span", "ed-parametro-valor");
  const nome = elemento("span", "ed-parametro-nome");
  nome.append(icone(ICONE_DO_PARAMETRO[c.rotulo] || "adjustments-horizontal"), elemento("span", "ed-parametro-texto", c.rotulo));
  caixa.title = c.rotulo;
  nome.setAttribute("aria-label", c.rotulo);
  cabeca.append(nome, valor);
  caixa.append(cabeca);
  // (só barras e botões, sem campo de digitar: pedido do usuário, 28/11)
  if (c.opcoes) {
    const grupo = elemento("div", "ed-opcoes");
    for (const [v, texto] of c.opcoes) {
      const o = botao(texto, "", v === atual ? "escolhida" : "", () => {
        mudarParametro(b.id, c.id, v);
        for (const x of grupo.children) x.classList.toggle("escolhida", x === o);
      });
      o.disabled = !podeMexer();
      grupo.append(o);
    }
    caixa.append(grupo);
    return caixa;
  }
  // DEGRAUS (30/11): a barra vai de 1 até o último degrau, sem unidade; o valor
  // de verdade é o do degrau (ver DEGRAUS em blocos.js)
  caixa.dataset.unidade = c.degraus ? "" : c.unidade;
  const mostrar = (v) => { valor.textContent = `${Number(v).toLocaleString("pt-BR")} ${caixa.dataset.unidade}`.trim(); };
  const faixa = elemento("input");
  if (c.degraus) Object.assign(faixa, { type: "range", min: 1, max: quantosDegraus(c), step: 1, value: degrauDe(c, atual) });
  else Object.assign(faixa, { type: "range", min: c.min, max: c.max, step: c.passo, value: atual });
  faixa.disabled = !podeMexer();
  faixa.addEventListener("input", () => {
    mostrar(faixa.value);
    const v = c.degraus ? valorDoDegrau(c, Number(faixa.value)) : Number(faixa.value) + (c.id === "giro" ? GIRO_DO_EDITOR : 0);
    mudarParametro(b.id, c.id, v, true);
  });
  faixa.addEventListener("change", () => { giroDaBarra = null; if (podeMexer()) { montagemPendente = false; reanalisar(); } });
  mostrar(c.degraus ? degrauDe(c, atual) : atual);
  caixa.append(faixa);
  return caixa;
}

// ---------- Recados (avisos que somem sozinhos) ----------
function recado(texto, tipo = "ok") {
  const caixa = $("ed-recados");
  const r = elemento("div", `ed-recado ${tipo}`);
  r.append(icone(tipo === "ok" ? "circle-check" : "alert-triangle"), document.createTextNode(" " + texto));
  caixa.append(r);
  while (caixa.childElementCount > 4) caixa.firstElementChild.remove();
  setTimeout(() => r.classList.add("sumindo"), 4000);
  setTimeout(() => r.remove(), 4600);
}

// ---------- Teclas ----------
window.addEventListener("keydown", (e) => {
  if (!aberto || $("ed-construcao").hidden || $("editor").hidden || !rascunho) return;
  // (26/12: uma BARRA ou uma CAIXINHA não é campo de texto: quem mexia nelas ficava sem
  // Ctrl+Z, Delete, Q/E... até clicar no mapa. As setas, Home/End e o Espaço seguem delas)
  const botaoDeValor = e.target instanceof Element && e.target.matches("input[type=range], input[type=checkbox]");
  const noCampo = e.target instanceof Element && e.target.matches("input, select, textarea") && (!botaoDeValor || /^(Arrow|Home$|End$|Page| $)/.test(e.key));
  if (e.key === " " && !noCampo) { espacoApertado = true; e.preventDefault(); return; }
  if (noCampo) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); salvar(); } return; }
  ancoraDasOpcoes = null;   // (tecla: Q/E, setas, Ctrl+Z... a peça pode ter mudado de lugar)
  const t = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (!ctrl && !e.altKey && e.key.length === 1 && "wasd".includes(t)) { e.preventDefault(); teclasDaCamera.add(t); return; }
  if (ctrl && t === "s") { e.preventDefault(); salvar(); }
  else if (ctrl && t === "z" && !e.shiftKey) { e.preventDefault(); desfazer(); }
  else if (ctrl && (t === "y" || (t === "z" && e.shiftKey))) { e.preventDefault(); refazer(); }
  else if (ctrl && t === "c") { e.preventDefault(); copiar(); }
  else if (ctrl && t === "x") { e.preventDefault(); if (!arrastandoPeca()) recortar(); }
  else if (ctrl && t === "v") { e.preventDefault(); colar(); }
  else if (ctrl && t === "d") { e.preventDefault(); duplicar(); }
  else if (ctrl && t === "a") { e.preventDefault(); marcados = new Set(rascunho.blocos.map((b) => b.id)); mostrarPainel(); }
  else if (t === "delete" || t === "backspace") { e.preventDefault(); if (!arrastandoPeca()) apagar(); }
  else if (t === "escape") { marcados.clear(); mostrarPainel(); }
  else if (t === "q" || t === "e") { e.preventDefault(); girarSelecao(t === "q" ? -PASSO_DO_GIRO : PASSO_DO_GIRO); }
  else if (t.startsWith("arrow") && marcados.size && podeMexer()) {
    e.preventDefault();
    const passo = e.shiftKey ? 50 : 10;
    const dx = t === "arrowleft" ? -passo : t === "arrowright" ? passo : 0, dy = t === "arrowup" ? -passo : t === "arrowdown" ? passo : 0;
    for (const id of marcados) { const b = blocoPorId(id); b.x += dx; b.y += dy; }
    reanalisar();
  }
  else if (t === "home" || t === "v") verTudo();
  else if (t === "+" || t === "=") zoom(1.25);
  else if (t === "-" || t === "_") zoom(1 / 1.25);
});
window.addEventListener("keyup", (e) => { if (e.key === " ") espacoApertado = false; teclasDaCamera.delete(e.key.toLowerCase()); });
window.addEventListener("blur", () => teclasDaCamera.clear());
// WASD: a câmera anda enquanto a tecla está apertada
const teclasDaCamera = new Set();
let ultimoQuadro = 0;
function andarComAsTeclas(agora) {
  const dt = Math.min(0.1, Math.max(0, (agora - ultimoQuadro) / 1000));
  ultimoQuadro = agora;
  if (!teclasDaCamera.size) return;
  const v = (900 * dt) / cam.zoom;
  if (teclasDaCamera.has("a")) cam.x -= v;
  if (teclasDaCamera.has("d")) cam.x += v;
  if (teclasDaCamera.has("w")) cam.y -= v;
  if (teclasDaCamera.has("s")) cam.y += v;
}

// ---------- Setas da força (opção da barra) ----------
// DE LONGE, MENOS SETAS — POR PEDAÇO DA PISTA (01/12, o usuário: "o Sentido da
// Pista não está sendo desenhado na divisão e na reta"): antes ficavam só as da
// grade de 2, 4, 8... pontos, e um corredor estreito podia cair inteiro entre
// as linhas dela e ficar sem nenhuma. Agora cada zona afasta as SUAS setas (a
// 1ª fica sempre); guardado por nível de zoom.
let setasGuardadas = { de: null, pulo: 0, lista: [] };
function setasDoPulo(pulo) {
  if (pulo <= 1) return setas;
  if (setasGuardadas.de === setas && setasGuardadas.pulo === pulo) return setasGuardadas.lista;
  const lista = [], minimo2 = (110 * pulo * 0.95) ** 2, porZona = new Map();
  for (const sa of setas) {
    if (sa[4]) { lista.push(sa); continue; }   // (a do turbo: sempre)
    const ja = porZona.get(sa[5]) || porZona.set(sa[5], []).get(sa[5]);
    if (ja.some(([x, y]) => (x - sa[0]) ** 2 + (y - sa[1]) ** 2 < minimo2)) continue;
    ja.push(sa); lista.push(sa);
  }
  setasGuardadas = { de: setas, pulo, lista };
  return lista;
}
function prepararSetas() {
  setas = [];
  if (!$("ed-setas").checked || !analise || !analise.pista) return;
  // (30/11: a direção vem da MESMA regra da física — antes a roleta, o funil
  // 3D e a saída do salão mostravam uma direção fixa errada, e onde duas zonas
  // se cruzavam saíam duas setas no mesmo ponto)
  const e = 110, direcao = direcoesDaPista(analise.pista), vistos = new Set();
  analise.pista.zonas.forEach((z, iz) => {
    const xs = z.poligono.map((q) => q[0]), ys = z.poligono.map((q) => q[1]);
    for (let x = Math.ceil(Math.min(...xs) / e) * e; x <= Math.max(...xs); x += e) for (let y = Math.ceil(Math.min(...ys) / e) * e; y <= Math.max(...ys); y += e) {
      const chave = x + "," + y;
      if (vistos.has(chave) || !dentroDoPoligono(x, y, z.poligono)) continue;
      vistos.add(chave);
      const d = direcao(x, y);
      if (d && Number.isFinite(d.ux) && Number.isFinite(d.uy)) setas.push([x, y, d.ux, d.uy, false, iz]);
    }
  });
  for (const t of analise.pista.turbos) {
    const c = t.poligono.reduce((s, v) => [s[0] + v[0] / 4, s[1] + v[1] / 4], [0, 0]);
    setas.push([c[0], c[1], t.dir[0], t.dir[1], true]);   // (a do turbo aparece sempre, em qualquer zoom)
  }
}

// ---------- Desenho ----------
// A pista de cima, simples e rápida (o TESTE mostra o visual de verdade):
// piso, paredes, pedras, pinos, turbos, chegada e porteira nas cores do
// tema; os escolhidos em destaque; as conexões (soltas: vermelhas/verdes;
// encaixadas: um pontinho); as alças; a grade e o retângulo de seleção.
// EDITOR PARADO (30/11, desempenho): o quadro só é desenhado de novo quando
// algo que aparece mudou (câmera, pista, escolha, mouse, arrasto, tamanho,
// tema, setas) ou quando há peça animada à vista (setas do turbo, pás da
// roleta, tiro do canhão); por garantia, pelo menos 4 vezes por segundo.
let ultimoDesenho = { chave: "", quando: 0, analise: null };
function animacaoNaTela(p) {
  if (!p) return false;
  const r = tela.getBoundingClientRect(), [x1, y1] = paraMundo(0, 0), [x2, y2] = paraMundo(r.width, r.height);
  const ve = (cx, cy, raio) => cx + raio >= x1 && cx - raio <= x2 && cy + raio >= y1 && cy - raio <= y2;
  for (const t of p.turbos || []) if (ve(t.origem[0], t.origem[1], (t.comprimento || 0) + 60)) return true;
  for (const ro of p.rotores || []) if (ve(ro.centro[0], ro.centro[1], ro.braco + 20)) return true;
  for (const o of [...(p.portais || []), ...(p.saidasDePortal || [])]) if (ve(o.centro[0], o.centro[1], o.W)) return true;
  for (const c of p.canhoes || []) { const L = c.velocidade * 30 * c.duracao; if (ve(c.de[0] + c.dir[0] * L / 2, c.de[1] + c.dir[1] * L / 2, L / 2 + 200)) return true; }
  return false;
}
function precisaDesenhar(agora) {
  const a = arraste ? `${arraste.tipo}|${arraste.fim || ""}|${arraste.sx || ""},${arraste.sy || ""}|${arraste.juntarCom ?? ""}` : "";
  const chave = `${cam.x}|${cam.y}|${cam.zoom}|${tela.width}|${tela.height}|${[...marcados].join(",")}|${pairando}|${a}|${mouseNaTela}|${rascunho.tema}|${$("ed-setas").checked}|${travada}|${JSON.stringify(rascunho.checkpoints || null)}|${bandeiraEscolhida}|${arrasteDaBandeira ? arrasteDaBandeira.sx + "," + arrasteDaBandeira.sy : ""}`;
  const mudou = chave !== ultimoDesenho.chave || analise !== ultimoDesenho.analise || agora - ultimoDesenho.quando > 250 || animacaoNaTela(analise && analise.pista);
  if (mudou) ultimoDesenho = { chave, quando: agora, analise };
  return mudou;
}
// O CAMPO (02/12, pedidos do usuário: "as delimitações visuais do limite onde
// pode construir", "mais escuro fora" e "não quero que o limite fique dinâmico:
// logo que entra no editor, ser o CENTRO da área que pode construir, e essa área
// é fixa"): um quadrado FIXO de TAMANHO_DO_CAMPO × TAMANHO_DO_CAMPO com o centro
// no meio da pista toda quando ela é aberta no editor (pista nova: o meio da
// tela ao abrir). Fica parado enquanto edita; peça fora dele = erro (não salva
// nem testa). Não vai no código nem no arquivo: ao abrir de novo, o centro é o
// meio da pista outra vez (toda pista que cabe no campo cabe no quadrado dela).
let centroDoCampo = null;
function areaDoCampo() {
  if (!centroDoCampo) return null;
  const m = TAMANHO_DO_CAMPO / 2, [x, y] = centroDoCampo;
  return { x1: x - m, y1: y - m, x2: x + m, y2: y + m };
}
// Confere o campo na análise do editor (no lugar do erro de "tamanho", que o
// código também confere): alguma parte da pista fora do quadrado = erro
function conferirCampo(an) {
  const area = areaDoCampo();
  if (!area || !an || !an.pista) return;
  an.erros = an.erros.filter((e) => !e.campo);
  // (as peças que passam da borda ficam VERMELHAS, como as sobrepostas: 02/12, pedido do usuário)
  an.foraDoCampo = new Set(an.pista.blocos.filter((b) => b.caixa && (b.caixa.x1 < area.x1 || b.caixa.y1 < area.y1 || b.caixa.x2 > area.x2 || b.caixa.y2 > area.y2)).map((b) => b.id));
  const c = an.pista.caixa;
  if (an.pista.blocos.length && (an.foraDoCampo.size || c.x1 < area.x1 || c.y1 < area.y1 || c.x2 > area.x2 || c.y2 > area.y2))
    an.erros.push({ texto: `Peça fora do campo (${TAMANHO_DO_CAMPO.toLocaleString("pt-BR")} × ${TAMANHO_DO_CAMPO.toLocaleString("pt-BR")}): traga para dentro da área clara.`, campo: true });
  an.ok = an.erros.length === 0;
}
// EDITOR LEVE (03/12, pedido do usuário: "chegar a 60 quadros" e "bem leve para
// PCs mais fracos"). Medido na Árvore de Habilidosos (174 peças, 507 pedaços de
// chão, 5.801 paredes) com a pista toda na tela: o script do quadro era só ~2,7
// ms, mas a PINTURA do chão (~4 ms montando o caminho + ~4 ms pintando) e das
// paredes (~5–8 ms) passava dos 16,7 ms — com o zoom ou o mapa andando, todo
// quadro pintava tudo de novo e caía para ~30 quadros/s. Agora:
//  (1) os CAMINHOS (Path2D) do chão, dos obstáculos, das paredes e dos postes são
//      montados UMA vez por análise (mudou a pista = monta de novo);
//  (2) de longe, o chão e as paredes viram duas IMAGENS PRONTAS da pista toda
//      (como os ladrilhos da corrida), feitas numa escala de potência de 2 um pouco
//      ACIMA da tela (fica nítido) e só esticadas enquanto o zoom/mapa anda. Só
//      com a pista parada há ESPERA_DA_CAMADA ms (arrastando peça a pista muda a
//      cada movimento: aí desenha direto, como antes) e se a imagem couber em
//      LADO_DA_CAMADA px (de perto não cabe: desenha direto — com pouca coisa na
//      tela, é barato). A ordem do desenho continua a mesma (chão, destaques,
//      turbos, paredes...).
const caminhosGuardados = new WeakMap();
export function caminhosDaPista(p) {
  let c = caminhosGuardados.get(p);
  if (c) return c;
  const pisos = new Path2D();
  // (todos no MESMO sentido — 02/12, ENCONTRO DE PISTAS: pisos de sentidos
  // contrários se sobrepondo se anulavam no preenchimento e ficava um buraco)
  for (const q of p.pisos) {
    let a = 0;
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) a += (q[j][0] - q[i][0]) * (q[j][1] + q[i][1]);
    const r = a < 0 ? [...q].reverse() : q;
    pisos.moveTo(...r[0]); for (let i = 1; i < r.length; i++) pisos.lineTo(...r[i]); pisos.closePath();
  }
  // (os obstáculos, cada um no seu caminho, como antes: um preenchimento por obstáculo)
  const obstaculos = p.obstaculos.map((o) => { const g = new Path2D(); o.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); return g; });
  const paredes = new Path2D();
  for (const [x1, y1, x2, y2] of p.paredes) { paredes.moveTo(x1, y1); paredes.lineTo(x2, y2); }
  const postes = new Path2D();
  for (const [x, y, r] of p.postes) { postes.moveTo(x + r, y); postes.arc(x, y, r, 0, Math.PI * 2); }
  c = { pisos, obstaculos, paredes, postes };
  caminhosGuardados.set(p, c);
  return c;
}
export function desenharChaoDaPista(g, c, paleta) {
  g.lineJoin = "round"; g.lineCap = "round";
  g.fillStyle = css(paleta.chao); g.strokeStyle = css(paleta.chao); g.lineWidth = 24;
  g.fill(c.pisos); g.stroke(c.pisos);
}
export function desenharParedesDaPista(g, c, paleta, minimo) {
  g.lineJoin = "round"; g.lineCap = "round";
  g.fillStyle = css(paleta.paredeTopo);
  for (const o of c.obstaculos) g.fill(o);
  g.strokeStyle = css(paleta.paredeTopo); g.lineWidth = Math.max(10, minimo);
  g.stroke(c.paredes);
  g.fillStyle = css(paleta.posteTopo);
  g.fill(c.postes);
}
const LADO_DA_CAMADA = 2048, ESPERA_DA_CAMADA = 150;
// (uma "fábrica" de camadas: cada tela tem a sua — o editor e o TESTE 2D do
// editor público, que importa daqui; 03/12)
export function fazerCamadas() {
  let feita = null, vista = { p: null, desde: 0 };
  return (p, paleta, tema, zoom, dpr, agora) => {
    if (vista.p !== p) vista = { p, desde: agora };
    const cx = p.caixa;
    if (!cx || !p.blocos || !p.blocos.length) return null;
    const escala = Math.pow(2, Math.ceil(Math.log2(zoom * dpr)));
    const margem = 60, x = cx.x1 - margem, y = cx.y1 - margem, w = cx.x2 - cx.x1 + margem * 2, h = cx.y2 - cx.y1 + margem * 2;
    const W = Math.ceil(w * escala), H = Math.ceil(h * escala);
    if (W > LADO_DA_CAMADA || H > LADO_DA_CAMADA || W < 1 || H < 1) return null;
    if (feita && feita.p === p && feita.tema === tema && feita.escala === escala) return feita;
    if (agora - vista.desde < ESPERA_DA_CAMADA) return null;   // (a pista acabou de mudar: desenha direto)
    const fazer = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); g.setTransform(escala, 0, 0, escala, -x * escala, -y * escala); return [c, g]; };
    const [chao, gc] = fazer(), [paredes, gp] = fazer();
    const caminhos = caminhosDaPista(p);
    desenharChaoDaPista(gc, caminhos, paleta);
    // (a grossura das paredes: a do meio dos zooms que usam esta escala — de
    // perto, 1,5 px na tela, como no desenho direto)
    desenharParedesDaPista(gp, caminhos, paleta, 1.5 / (escala / dpr / Math.SQRT2));
    if (feita) { feita.chao.width = feita.paredes.width = 0; }   // (libera a memória da anterior)
    feita = { p, tema, escala, chao, paredes, x, y, w, h };
    return feita;
  };
}
let camadasDoEditor = fazerCamadas();
// A PLACA DE VÍDEO CAIU (14/12): o navegador devolve as telas vazias — as
// imagens prontas da pista e as miniaturas são refeitas (antes a pista sumia até
// mexer no zoom). Outra vez 1 s depois: cada tela volta na sua hora.
tela.addEventListener("contextrestored", () => {
  const refazer = () => { camadasDoEditor = fazerCamadas(); ultimoDesenho = { chave: "", quando: 0, analise: null }; if (aberto && rascunho && !$("ed-construcao").hidden && !$("editor").hidden) redesenharPrevias(); };
  refazer(); setTimeout(refazer, 1000);
});
const camadasDaPista = (p, paleta, agora) => camadasDoEditor(p, paleta, rascunho.tema, cam.zoom, dpr, agora);
function quadro(agora = performance.now()) {
  if (!aberto || !rascunho || $("ed-construcao").hidden || $("editor").hidden) return;
  andarComAsTeclas(agora);
  andarZoomSuave(agora);
  if (montagemPendente) { montagemPendente = false; reanalisarRapido(); prepararSetas(); }
  if (!precisaDesenhar(agora)) { requestAnimationFrame(quadro); return; }
  posicionarOpcoesAoLado();
  const segundos = agora / 1000;
  const w = tela.width, h = tela.height, p = analise && analise.pista;
  const paleta = paletaDoTema(rascunho.tema), z = cam.zoom * dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = css(paleta.terreno); ctx.fillRect(0, 0, w, h);
  ctx.setTransform(z, 0, 0, z, w / 2 - cam.x * z, h / 2 - cam.y * z);
  // um quadriculado bem fraco no fundo (só referência: não há grade)
  {
    let passo = 200;
    while (passo * cam.zoom < 24) passo *= 5;
    const [x1, y1] = paraMundo(0, 0), [x2, y2] = paraMundo(w / dpr, h / dpr);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.03)"; ctx.lineWidth = 1 / cam.zoom;
    ctx.beginPath();
    for (let x = Math.floor(x1 / passo) * passo; x <= x2; x += passo) { ctx.moveTo(x, y1); ctx.lineTo(x, y2); }
    for (let y = Math.floor(y1 / passo) * passo; y <= y2; y += passo) { ctx.moveTo(x1, y); ctx.lineTo(x2, y); }
    ctx.stroke();
    const campo = areaDoCampo();
    if (campo) {   // (fora do campo: mais escuro, com a borda tracejada)
      const bx1 = Math.min(x1, campo.x1) - 10, by1 = Math.min(y1, campo.y1) - 10, bx2 = Math.max(x2, campo.x2) + 10, by2 = Math.max(y2, campo.y2) + 10;
      ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
      ctx.beginPath();
      ctx.rect(bx1, by1, bx2 - bx1, by2 - by1);
      ctx.rect(campo.x1, campo.y1, campo.x2 - campo.x1, campo.y2 - campo.y1);
      ctx.fill("evenodd");
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)"; ctx.lineWidth = 2 / cam.zoom;
      ctx.setLineDash([12 / cam.zoom, 8 / cam.zoom]);
      ctx.strokeRect(campo.x1, campo.y1, campo.x2 - campo.x1, campo.y2 - campo.y1);
      ctx.setLineDash([]);
    }
  }
  if (p) {
    const minimo = 1.5 / cam.zoom;
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    // (o chão e as paredes vêm PRONTOS — ver camadasDaPista: 03/12, editor leve)
    const camadas = camadasDaPista(p, paleta, agora);
    if (camadas) ctx.drawImage(camadas.chao, camadas.x, camadas.y, camadas.w, camadas.h);
    else desenharChaoDaPista(ctx, caminhosDaPista(p), paleta);
    if (p.vistaDaLargada) { /* (a caixa da largada já é piso) */ }
    const destacar = (id, cor, linha) => {
      const b = p.blocos.find((x) => x.id === id);
      if (!b) return;
      // (todos os pedaços no MESMO sentido: pedaços em sentidos opostos se
      // anulavam no preenchimento e só parte do bloco ficava pintada — visto na
      // Bifurcação, 30/11)
      ctx.beginPath();
      for (const f of b.formas) {
        let area = 0;
        for (let k = 0, j = f.length - 1; k < f.length; j = k++) area += f[j][0] * f[k][1] - f[k][0] * f[j][1];
        const pts = area < 0 ? [...f].reverse() : f;
        ctx.moveTo(...pts[0]); for (let k = 1; k < pts.length; k++) ctx.lineTo(...pts[k]); ctx.closePath();
      }
      ctx.fillStyle = cor; ctx.fill();
      if (linha) { ctx.strokeStyle = linha; ctx.lineWidth = Math.max(4, 2.5 / cam.zoom); ctx.stroke(); }
    };
    for (const id of marcados) destacar(id, "rgba(167, 139, 250, 0.22)", "rgba(196, 181, 253, 0.95)");
    // um bloco dentro do outro: os dois em VERMELHO (é erro: não salva nem testa)
    for (const id of analise.cruzados || []) destacar(id, "rgba(239, 68, 68, 0.30)", "rgba(248, 113, 113, 0.95)");
    for (const id of analise.foraDoCampo || []) if (!(analise.cruzados && analise.cruzados.has(id))) destacar(id, "rgba(239, 68, 68, 0.30)", "rgba(248, 113, 113, 0.95)");
    // (o bloco embaixo do mouse fica mais CLARO — 07/12, pedido do usuário: mostra qual vai ser escolhido)
    if (pairando !== null && !marcados.has(pairando)) destacar(pairando, "rgba(255, 255, 255, 0.22)", "rgba(255, 255, 255, 0.55)");
    // turbos (com as setas, no sentido em que empurram)
    for (const t of p.turbos) {
      ctx.fillStyle = "rgba(245, 158, 11, 0.40)";
      ctx.beginPath(); t.poligono.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(...t.origem); ctx.rotate(t.angulo);
      ctx.fillStyle = "rgba(245, 158, 11, 0.95)";
      // (as setas andam, como na corrida)
      const ande = (segundos * 60) % 40;
      for (let x = 14 + ande - 40; x < t.comprimento - 18; x += 40) { if (x < 6) continue; ctx.beginPath(); ctx.moveTo(x, -12); ctx.lineTo(x + 14, 0); ctx.lineTo(x, 12); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    desenharFreiosSimples(ctx, p);
    if (camadas) ctx.drawImage(camadas.paredes, camadas.x, camadas.y, camadas.w, camadas.h);
    else desenharParedesDaPista(ctx, caminhosDaPista(p), paleta, minimo);
    // BUMPER e CAIXA (com a área dos pedaços tracejada)
    desenharSoltosSimples(ctx, p, paleta, cam.zoom, true);
    desenharPortaisSimples(ctx, p, cam.zoom, segundos, arraste && arraste.juntarCom != null ? arraste.juntarCom : null);
    desenharBotoesEPortasSimples(ctx, p, cam.zoom);
    // (a PORTA aberta: tracejada onde ela vai parar, com a seta — só no editor)
    if (p.portas && p.portas.length) {
      ctx.save(); ctx.setLineDash([8 / cam.zoom, 6 / cam.zoom]); ctx.lineWidth = 2 / cam.zoom; ctx.strokeStyle = "rgba(245, 158, 11, 0.85)"; ctx.fillStyle = "rgba(245, 158, 11, 0.85)";
      for (const q of p.portas) {
        const fim = q.comprimento * q.lado, c = contornoDaPorta(q, fim);
        ctx.beginPath(); c.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
        const [ex, ey] = [q.eixo[0] * q.lado, q.eixo[1] * q.lado], a = q.comprimento * 0.55, b = q.comprimento * 0.85, ax = q.centro[0] + ex * a, ay = q.centro[1] + ey * a, bx = q.centro[0] + ex * b, by = q.centro[1] + ey * b, s = 9 / cam.zoom;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(bx + ex * s, by + ey * s); ctx.lineTo(bx - ey * s * 0.7, by + ex * s * 0.7); ctx.lineTo(bx + ey * s * 0.7, by - ex * s * 0.7); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // ROLETA: o rotor gira (no ritmo de verdade) para ver o movimento
    for (const ro of p.rotores || []) {
      ctx.strokeStyle = css(paleta.paredeTopo); ctx.fillStyle = css(paleta.paredeTopo); ctx.lineWidth = ro.espessura;
      ctx.beginPath();
      for (let j = 0; j < ro.pas; j++) { const a = (j * Math.PI * 2) / ro.pas + ro.omega * segundos; ctx.moveTo(ro.centro[0] + Math.cos(a) * ro.cubo, ro.centro[1] + Math.sin(a) * ro.cubo); ctx.lineTo(ro.centro[0] + Math.cos(a) * ro.braco, ro.centro[1] + Math.sin(a) * ro.braco); }
      ctx.stroke(); ctx.beginPath(); ctx.arc(ro.centro[0], ro.centro[1], ro.cubo, 0, Math.PI * 2); ctx.fill();
    }
    // A FAIXA DO VOO de cada canhão (01/12, pedido do usuário: sempre, bem
    // fraca; mais forte no canhão escolhido)
    for (const c of p.canhoes || []) desenharFaixaDoVoo(ctx, c, marcados.has(c.bloco));
    for (const c of p.canhoes || []) {
      const L = c.velocidade * 30 * c.duracao;
      ctx.strokeStyle = "rgba(251, 191, 36, 0.85)"; ctx.lineWidth = Math.max(4, 2 / cam.zoom); ctx.setLineDash([20 / cam.zoom, 14 / cam.zoom]);
      ctx.beginPath(); ctx.moveTo(...c.de); ctx.lineTo(c.de[0] + c.dir[0] * L, c.de[1] + c.dir[1] * L); ctx.stroke(); ctx.setLineDash([]);
      // o canhão (o cano) e o alvo do pouso
      desenharCanhaoSimples(ctx, c, paleta);
      // uma bolinha "voando" de mentira, para ver o tiro
      const f = (segundos / Math.max(0.3, c.duracao)) % 1, hh = (c.altura || 120) * 4 * f * (1 - f);
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.beginPath(); ctx.arc(c.de[0] + c.dir[0] * L * f, c.de[1] + c.dir[1] * L * f - hh * 0.9, 17, 0, Math.PI * 2); ctx.fill();
    }
    // FUNIL 3D: a bacia, o buraco e o cano por baixo (tracejado)
    for (const f of p.funis || []) desenharFunilSimples(ctx, f, paleta, cam.zoom);
    // CHOQUE NO AR possível entre dois canhões: listras laranja e a etiqueta
    // (só quando um dos dois canhões daquele choque está escolhido — pedido do usuário)
    for (const q of analise.choques || []) if (marcados.has(q.a.bloco) || marcados.has(q.b.bloco)) desenharChoquePossivel(ctx, q, z);
    // ENCAIXE DUPLO no arrasto: o que falta na 2ª conexão (tracejado + medida) ou a reta ajustada
    if (arraste && arraste.tipo === "mover" && arraste.ima) desenharEncaixeDuplo(ctx, arraste.ima);
    if (p.chegada) desenharFaixasDaChegada(ctx, p.chegada, p.chegadaAtras);
    if (p.porteira) { ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = Math.max(12, minimo * 2); ctx.beginPath(); ctx.moveTo(p.porteira[0], p.porteira[1]); ctx.lineTo(p.porteira[2], p.porteira[3]); ctx.stroke(); }
    // As conexões: soltas bem à vista (entrada verde, saída laranja, com a
    // direção); encaixadas, um pontinho
    const ocupadas = new Set();
    for (const [a, b, i, j] of analise.ligacoes || []) { ocupadas.add(`${a}:s${i}`); ocupadas.add(`${b}:e${j}`); }
    const r = 9 / cam.zoom;
    for (const b of p.blocos) {
      const todas = [...b.entradas.map((k, j) => [k, `${b.id}:e${j}`, "#6ee7a8"]), ...b.saidas.map((k, i) => [k, `${b.id}:s${i}`, "#fb923c"])];
      for (const [k, chave, cor] of todas) {
        if (!k) continue;
        const [x, y] = k.p;
        if (ocupadas.has(chave)) { if (chave.includes(":s")) { ctx.fillStyle = "rgba(110, 231, 168, 0.8)"; ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill(); } continue; }
        const nx = -Math.sin(k.t), ny = Math.cos(k.t), m = k.W / 2;
        ctx.strokeStyle = cor; ctx.lineWidth = Math.max(5, 3 / cam.zoom);
        ctx.beginPath(); ctx.moveTo(x + nx * m, y + ny * m); ctx.lineTo(x - nx * m, y - ny * m); ctx.stroke();
        ctx.fillStyle = cor;
        ctx.beginPath(); ctx.moveTo(x + Math.cos(k.t) * r * 2.2, y + Math.sin(k.t) * r * 2.2); ctx.lineTo(x + nx * r, y + ny * r); ctx.lineTo(x - nx * r, y - ny * r); ctx.closePath(); ctx.fill();
      }
    }
    if (setas.length) {
      // (de longe, uma seta a cada 2, 4, 8... pontos da grade, e maior: sempre
      // ~30 px na tela entre elas — antes a pista toda virava uma mancha amarela)
      const pulo = Math.pow(2, Math.max(0, Math.ceil(Math.log2(30 / (110 * cam.zoom))))), k = pulo;
      // (com contorno PRETO para destacar — pedido do usuário, 30/11; o caminho
      // é o mesmo, desenhado 2 vezes. Por cima de tudo da pista, inclusive dos
      // pontos de conexão; só as alças e os botões do bloco vêm depois)
      const grossura = Math.max(5, 3 / cam.zoom);   // (amarelo ~3 px na tela; contorno ~1 px de cada lado)
      ctx.beginPath();
      for (const [x, y, sx, sy] of setasDoPulo(pulo)) {
        ctx.moveTo(x - sx * 26 * k, y - sy * 26 * k); ctx.lineTo(x + sx * 20 * k, y + sy * 20 * k);
        ctx.moveTo(x + (sx * 4 + sy * 12) * k, y + (sy * 4 - sx * 12) * k); ctx.lineTo(x + sx * 20 * k, y + sy * 20 * k); ctx.lineTo(x + (sx * 4 - sy * 12) * k, y + (sy * 4 + sx * 12) * k);
      }
      ctx.strokeStyle = "rgba(0, 0, 0, 0.9)"; ctx.lineWidth = grossura + Math.max(3, 2.2 / cam.zoom); ctx.stroke();
      ctx.strokeStyle = "rgba(255, 196, 0, 1)"; ctx.lineWidth = grossura; ctx.stroke();
    }
    // A caixa do grupo e as alças
    if (marcados.size) {
      const cs = [...marcados].map(infoDe).filter(Boolean).map((i) => i.caixa);
      if (cs.length) {
        const x1 = Math.min(...cs.map((c) => c.x1)), y1 = Math.min(...cs.map((c) => c.y1)), x2 = Math.max(...cs.map((c) => c.x2)), y2 = Math.max(...cs.map((c) => c.y2));
        // QUADRADINHOS SEMPRE NA CAIXA TRACEJADA (03/12, pedido do usuário): com os
        // quadradinhos de tamanho, a caixa tracejada da seleção É a caixa girada da
        // peça (onde eles ficam); antes eram duas — a tracejada reta e a girada —, e
        // na peça girada os quadradinhos ficavam longe da tracejada. Sem
        // quadradinhos (vários escolhidos, peça sem tamanho, travada, celular): a reta.
        const todas = podeMexer() ? alcasAgora() : [];
        const canto = todas.find((a) => a.tipo === "canto");
        ctx.setLineDash([10 / cam.zoom, 8 / cam.zoom]); ctx.strokeStyle = "rgba(196, 181, 253, 0.7)"; ctx.lineWidth = 1.5 / cam.zoom;
        if (canto) {
          const L = canto.caixaLocal, q = [[L.x1, L.y1], [L.x2, L.y1], [L.x2, L.y2], [L.x1, L.y2]].map(canto.T.ponto);
          ctx.strokeStyle = "rgba(221, 214, 254, 0.9)";
          ctx.beginPath(); q.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.stroke();
        } else ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
        ctx.setLineDash([]);
        if (podeMexer()) {
          const tam = 7 / cam.zoom;
          for (const a of todas) {
            if (a.tipo === "giro") {
              ctx.strokeStyle = "rgba(196, 181, 253, 0.7)"; ctx.lineWidth = 1.5 / cam.zoom;
              ctx.beginPath(); ctx.moveTo(a.p[0], y1); ctx.lineTo(a.p[0], a.p[1]); ctx.stroke();
              ctx.fillStyle = "#c4b5fd"; ctx.strokeStyle = "#1e1b2e"; ctx.lineWidth = 2 / cam.zoom;
              ctx.beginPath(); ctx.arc(a.p[0], a.p[1], tam * 1.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            } else if (a.tipo === "ponta") {
              ctx.fillStyle = "#34d399"; ctx.strokeStyle = "#064e3b"; ctx.lineWidth = 2.5 / cam.zoom;
              const rp = (ehCelular() ? 18 : 14) / cam.zoom;   // (maior: pedido do usuário)
              ctx.beginPath(); ctx.arc(a.p[0], a.p[1], rp, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
              ctx.fillStyle = "#ecfdf5"; ctx.beginPath(); ctx.arc(a.p[0], a.p[1], rp * 0.32, 0, Math.PI * 2); ctx.fill();
              const alvo = arraste && arraste.tipo === "alca" && arraste.alca.tipo === "ponta" ? arraste.alvo : null;
              if (alvo) { ctx.strokeStyle = "#34d399"; ctx.lineWidth = 3 / cam.zoom; ctx.beginPath(); ctx.arc(alvo.p[0], alvo.p[1], 28 / cam.zoom, 0, Math.PI * 2); ctx.stroke(); }
            } else if (a.tipo === "porta") {
              // LARANJA, um pouco maior que os do tamanho
              const t2 = tam * 1.25;
              ctx.fillStyle = "#fb923c"; ctx.strokeStyle = "#7c2d12"; ctx.lineWidth = 2.2 / cam.zoom;
              ctx.fillRect(a.p[0] - t2, a.p[1] - t2, t2 * 2, t2 * 2); ctx.strokeRect(a.p[0] - t2, a.p[1] - t2, t2 * 2, t2 * 2);
            } else {
              ctx.fillStyle = a.tipo === "canto" ? "#ffffff" : a.tipo === "angulo" ? "#fbbf24" : a.param === "corredor" || a.param === "largura" ? "#ffffff" : "#a5f3fc";
              ctx.strokeStyle = "#6d28d9"; ctx.lineWidth = 2 / cam.zoom;
              const t2 = a.lado ? tam * 0.7 : tam;   // (os do meio dos lados, menores)
              ctx.fillRect(a.p[0] - t2, a.p[1] - t2, t2 * 2, t2 * 2); ctx.strokeRect(a.p[0] - t2, a.p[1] - t2, t2 * 2, t2 * 2);
            }
          }
          // o nome e o valor da alça embaixo do mouse (ou da que está andando)
          const ativa = arraste && arraste.tipo === "alca" ? arraste.alca : mouseNaTela ? alcaEm(...mouseNaTela) : null;
          if (ativa && ativa.param) {
            const b = blocoPorId(ativa.bloco), cDef = b ? BLOCOS[b.tipo].params.find((x) => x.id === ativa.param) : null;
            const v0 = b ? parametrosDoBloco(b.tipo, b.params)[ativa.param] : null, v = cDef && cDef.degraus && v0 !== null && v0 !== undefined ? degrauDe(cDef, v0) : v0;
            const aqui = ativa.tipo === "canto" ? ativa : alcasAgora().find((x) => x.param === ativa.param && x.bloco === ativa.bloco) || ativa;
            if (v !== null && v !== undefined) {
              const texto = `${ativa.rotulo}: ${Number(v).toLocaleString("pt-BR")} ${cDef && cDef.degraus ? "" : ativa.unidade || ""}`.trim();
              ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
              const [sx, sy] = paraTela(...aqui.p);
              ctx.font = `600 ${13 * dpr}px system-ui, sans-serif`;
              const lw = ctx.measureText(texto).width + 14 * dpr;
              ctx.fillStyle = "rgba(20, 18, 34, 0.92)"; ctx.strokeStyle = "rgba(196, 181, 253, 0.7)"; ctx.lineWidth = 1;
              const bx = sx * dpr + 14 * dpr, by = sy * dpr - 30 * dpr;
              ctx.beginPath(); ctx.roundRect(bx, by, lw, 22 * dpr, 6 * dpr); ctx.fill(); ctx.stroke();
              ctx.fillStyle = "#ede9fe"; ctx.textBaseline = "middle"; ctx.fillText(texto, bx + 7 * dpr, by + 11 * dpr);
              ctx.restore();
            }
          }
        }
      }
    }
  }
  desenharBotoesDoBloco();
  desenharNumerosDosPortais();
  desenharCheckpoint();
  // o retângulo da seleção
  if (arraste && arraste.tipo === "retangulo") {
    const [ax, ay] = arraste.inicio, [bx, by] = arraste.fim;
    ctx.fillStyle = "rgba(167, 139, 250, 0.10)"; ctx.strokeStyle = "rgba(196, 181, 253, 0.9)"; ctx.lineWidth = 1.5 / cam.zoom;
    ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    ctx.strokeRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
  }
  requestAnimationFrame(quadro);
}

// O CANHÃO no editor (simples, nas cores do tema): o cano por cima do fim do
// canal e o chão gasto onde as bolinhas pousam
export function desenharCanhaoSimples(g, c, paleta) {
  const [ux, uy] = c.dir, a = Math.atan2(uy, ux), L = c.velocidade * 30 * c.duracao;
  g.save(); g.translate(c.de[0] + ux * L, c.de[1] + uy * L); g.rotate(a);
  g.fillStyle = "rgba(0, 0, 0, 0.35)"; g.beginPath(); g.ellipse(-20, 0, 150, 100, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  desenharCanhaoDeCima(g, c, paleta);   // (o mesmo canhão visto de cima das miniaturas — 30/11)
}

// (para conferir pelo console)
window.editorDeCima = { get rascunho() { return rascunho; }, get analise() { return analise; }, get marcados() { return marcados; }, cam, imaPara, reanalisar, mostrarPainel };
