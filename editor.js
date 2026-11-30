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
//    (Shift: só ele). Arrastar no vazio (ou com o botão direito) move a
//    CÂMERA; Shift + arrastar no vazio: seleção em grupo (retângulo);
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

import { BLOCOS, GIRO_PADRAO, GRUPOS, TEMA_DE_CIMA, blocoNovo, conexoesDoBloco, dentroDoPoligono, emSequencia, encadear, encaixar,
         geometriaDoBloco, montarPista, normalizarGiro, parametrosDoBloco, transformacao } from "./blocos.js";
import { desenharFunilSimples, desenharPistaPequena, desenharSoltosSimples, paletaDoTema } from "./desenho.js";
import { TEMAS } from "./temas.js";
import { VERSAO_DO_JOGO } from "./versao.js";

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
    $("ed-salvar").lastChild.textContent = "Gerar código";
    $("ed-salvar").title = "Gera o código da pista (Ctrl+S): copie e guarde; nada fica salvo aqui";
    $("ed-autor-campo").hidden = false;
    $("ed-nao-salvo").textContent = "código não gerado";
  }
  aberto = true;
  dpr = window.devicePixelRatio || 1;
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
                document.createTextNode(a.ok ? (oficial ? " Oficial (não muda pelo editor)" : " Pronta para correr") : ` ${a.erros.length} problema(s): abra para consertar`));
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
      rascunho = JSON.parse(JSON.stringify({ id: null, nome: `${p.nome} (cópia)`.slice(0, 40), tema: p.tema, blocos: p.blocos }));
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
                                         comunidade: !!p.comunidade, autor: p.autor || "" }));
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
  rascunho = { id: null, nome: def.nome, tema: TEMAS[def.tema] ? def.tema : TEMA_DE_CIMA, blocos: JSON.parse(JSON.stringify(def.blocos)), autor: def.autor || "" };
  paraMontagemLivre();
  salvoComo = foto();
  abrirConstrucao();
}
function novaPista() {
  // VAZIA (pedido do usuário, 28/11): o COMEÇO e o FINAL vêm da barra de baixo
  rascunho = { id: null, nome: "Pista nova", tema: TEMA_DE_CIMA, blocos: [] };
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
  // pista da comunidade: nome e autor fixos; blocos travados até destravar
  travada = !!rascunho.comunidade;
  $("ed-nome").readOnly = !!rascunho.comunidade;
  $("ed-nome").title = rascunho.comunidade ? "Pista da comunidade: o nome não muda" : "";
  $("ed-autor").hidden = !rascunho.comunidade;
  $("ed-autor").textContent = rascunho.comunidade ? `por ${rascunho.autor}` : "";
  mostrarTravada();
  mostrarTema();
  ajustarTela();
  reanalisar();
  verTudo();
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
  if (mudou() && !confirmar($("ed-sair"), "Sair sem salvar?")) return;
  rascunho = null;
  mostrarLista();
  buscarLista();
}
$("ed-sair").addEventListener("click", sairDaConstrucao);
$("ed-nome").addEventListener("input", () => { if (rascunho && !rascunho.comunidade) { rascunho.nome = $("ed-nome").value; mostrarSituacao(); } });
$("ed-autor-campo").addEventListener("input", () => { if (rascunho) { rascunho.autor = $("ed-autor-campo").value; mostrarSituacao(); } });
$("ed-salvar").addEventListener("click", salvar);
$("ed-testar").addEventListener("click", testar);
$("ed-setas").addEventListener("change", () => { prepararSetas(); });

// TESTE: a pista como está AGORA (até sem salvar) roda nesta página, com
// bolinhas de teste, sem falar com o programa (iniciarTeste em corrida.js)
function testar() {
  if (!rascunho || !aoTestar) return;
  rascunho.nome = $("ed-nome").value.replace(/\s+/g, " ").trim() || "Pista sem nome";
  reanalisar();
  if (!analise.ok) { recado(`Para testar: ${analise.erros[0] ? analise.erros[0].texto : "a pista tem um problema."}`, "erro"); return; }
  arraste = null;
  $("editor").hidden = true;
  fecharTemas();
  const copia = JSON.parse(JSON.stringify({ nome: rascunho.nome, tema: rascunho.tema, modo: "cima", blocos: rascunho.blocos }));
  const erro = aoTestar(copia, () => {
    $("editor").hidden = false;
    ajustarTela();
    requestAnimationFrame(quadro);
    recado("Voltou do teste.", "ok");
  });
  if (erro) { $("editor").hidden = false; recado(`Para testar: ${erro}`, "erro"); requestAnimationFrame(quadro); }
}
async function salvar() {
  if (!rascunho) return;
  if (EXTERNO) { gerarCodigo(); return; }
  if (!podeMexer()) { recado(erroDoArquivo || "Tem uma corrida aberta: salve na seleção de pistas.", "erro"); return; }
  rascunho.nome = $("ed-nome").value.replace(/\s+/g, " ").trim();
  $("ed-nome").value = rascunho.nome;
  if (!rascunho.nome) { recado("Dê um nome para a pista.", "erro"); $("ed-nome").focus(); return; }
  reanalisar();
  if (!analise.ok) { recado(`Não dá para salvar: ${analise.erros.length} problema(s): clique na situação, em cima, para ver.`, "erro"); marcados.clear(); mostrarPainel(); return; }
  $("ed-salvar").disabled = true;
  const r = await enviar({ acao: "salvar", pista: { id: rascunho.id, nome: rascunho.nome, tema: rascunho.tema, modo: "cima", blocos: rascunho.blocos } });
  $("ed-salvar").disabled = false;
  if (!rascunho) return;
  if (r.ok) {
    rascunho.id = r.pista.id;
    salvoComo = foto();
    recado(`Pista "${rascunho.nome}" salva.`, "ok");
    buscarLista();
  } else recado(r.erro || "Não consegui salvar.", "erro");
  mostrarSituacao();
}

// (editor externo) "Gerar código": o externo.js mostra o código para copiar
// e guardar; aqui só confere o que dá para conferir antes
function gerarCodigo() {
  rascunho.nome = $("ed-nome").value.replace(/\s+/g, " ").trim();
  rascunho.autor = $("ed-autor-campo").value.replace(/\s+/g, " ").trim();
  $("ed-nome").value = rascunho.nome; $("ed-autor-campo").value = rascunho.autor;
  if (!rascunho.nome) { recado("Dê um nome para a pista.", "erro"); $("ed-nome").focus(); return; }
  if (!rascunho.autor) { recado("Escreva o seu nome no campo do autor.", "erro"); $("ed-autor-campo").focus(); return; }
  reanalisar();
  if (!analise.ok) { recado(`Ainda não dá: ${analise.erros.length} problema(s): clique na situação, em cima, para ver.`, "erro"); marcados.clear(); mostrarPainel(); return; }
  const erro = opcoesExternas.aoGerarCodigo({ nome: rascunho.nome, tema: rascunho.tema, modo: "cima", blocos: rascunho.blocos }, rascunho.autor);
  if (erro) { recado(erro, "erro"); return; }
  salvoComo = foto();
  mostrarSituacao();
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
      b.addEventListener("click", () => { if (!rascunho) return; rascunho.tema = id; reanalisar(); mostrarTema(); redesenharPrevias(); });
      caixa.append(b);
    }
  }
  caixa.hidden = false;
  mostrarTema();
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
window.addEventListener("pointerdown", () => { emGesto = true; gestoGravado = false; }, true);
const fimDoGesto = () => { emGesto = false; if (gestoGravado && historico.at(-1) === fotoAtual) historico.pop(); gestoGravado = false; };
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
function desfazer() {
  if (!podeMexer()) return;
  if (!historico.length) { recado("Nada para desfazer.", "aviso"); return; }
  refeitos.push(fotoAtual);
  voltarPara(historico.pop());
  recado("Desfeito (Ctrl+Y refaz).", "ok");
}
function refazer() {
  if (!podeMexer()) return;
  if (!refeitos.length) { recado("Nada para refazer.", "aviso"); return; }
  historico.push(fotoAtual);
  voltarPara(refeitos.pop());
  recado("Refeito.", "ok");
}

// Confere e monta a pista de novo (depois de qualquer mudança)
function reanalisar() {
  anotarMudanca();
  analise = montarPista(rascunho, { quantas: 1000 });
  prepararSetas();
  mostrarSituacao();
}
function mostrarSituacao() {
  if (!rascunho || !analise) return;
  const s = $("ed-situacao");
  s.replaceChildren();
  s.className = analise.ok ? "ok" : "erro";
  s.append(icone(analise.ok ? "circle-check" : "alert-triangle"));
  const avisos = analise.avisos.filter((a) => !a.livre).length, soltas = analise.avisos.filter((a) => a.livre).length;
  s.append(document.createTextNode(analise.ok ? " Pronta" + (avisos ? ` · ${avisos} aviso(s)` : "") + (soltas ? ` · ${soltas} solta(s)` : "") : ` ${analise.erros.length} problema(s)`));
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
// Os blocos encaixados DEPOIS destes (tudo o que vem depois, por todas as saídas)
function seguintes(ids) {
  const ligacoes = mapaDeEncaixes(), lista = [], vistos = new Set(ids), fila = [...ids];
  while (fila.length) {
    const id = fila.shift();
    for (const [a, b] of ligacoes) if (a === id && !vistos.has(b)) { vistos.add(b); lista.push(b); fila.push(b); }
  }
  return lista;
}
// Depois de mudar um bloco (tamanho, giro), os encaixados depois dele vão
// junto: cada um volta a encaixar na saída do anterior (encaixes de ANTES)
function manterEncaixes(ids, ligacoes) {
  const fila = [...ids], vistos = new Set(ids);
  while (fila.length) {
    const id = fila.shift(), pai = blocoPorId(id);
    if (!pai) continue;
    for (const [a, b, i, j] of ligacoes) {
      if (a !== id || vistos.has(b)) continue;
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
const nomeDoUnico = (tipo) => (BLOCOS[tipo].unico === "final" ? "uma chegada (FINAL ou FINAL: ARCO)" : `um ${BLOCOS[tipo].nome}`);

function adicionar(tipo, x, y, giro = GIRO_PADRAO) {
  if (!podeMexer()) return null;
  if (jaTem(tipo)) { recado(`A pista só pode ter ${nomeDoUnico(tipo)}.`, "aviso"); return null; }
  const novo = blocoNovo(tipo, proximoId++, x, y, giro);
  rascunho.blocos.push(novo);
  return novo;
}
// Clique na biblioteca: encaixa na saída livre do bloco escolhido (ou do fim
// do percurso); sem saída livre, no meio da tela
function adicionarComClique(tipo) {
  const def = BLOCOS[tipo];
  const livre = (id) => { const a = ((analise && analise.avisos) || []).find((x) => x.livre && x.bloco === id && x.saida !== undefined); return a ? a.saida : null; };
  let alvo = selecionado() !== null && livre(selecionado()) !== null ? selecionado() : null;
  if (alvo === null && analise && analise.pista) {
    // o fim do percurso: o último encaixado a partir do COMEÇO (pela 1ª saída)
    const ligacoes = mapaDeEncaixes(), comeco = rascunho.blocos.find((b) => b.tipo === "comeco");
    let id = comeco ? comeco.id : null;
    const vistos = new Set();
    for (;;) {
      if (id === null || vistos.has(id)) break;
      vistos.add(id);
      const l = ligacoes.find(([a, , i]) => a === id && i === 0) || ligacoes.find(([a]) => a === id);
      if (!l) break;
      id = l[1];
    }
    if (id !== null && livre(id) !== null) alvo = id;
  }
  let novo;
  if (alvo !== null && !def.solto && !def.semEntrada) {
    novo = adicionar(tipo, 0, 0);
    if (novo) encaixar(novo, "entrada", 0, conexoesDoBloco(blocoPorId(alvo)).saidas[livre(alvo)]);
  } else {
    const [cx, cy] = paraMundo(...centroDaArea());
    novo = adicionar(tipo, 0, 0);
    if (novo) centralizar(novo, cx, cy);
    if (novo && def.solto) { novo.x = cx; novo.y = cy; alinharTurbo(novo); }
  }
  if (!novo) return;
  marcados = new Set([novo.id]);
  reanalisar();
  mostrarPainel();
  if (rascunho.blocos.length === 1) verTudo();   // (o 1º bloco numa pista vazia: enquadra)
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
  if (b.tipo !== "turbo_solto") { b.x = Math.round(b.x); b.y = Math.round(b.y); if (BLOCOS[b.tipo].semGiro) b.params.giro = 0; return; }
  const p = parametrosDoBloco(b.tipo, b.params), cx = b.x, cy = b.y;
  let ang = (b.params.giro * Math.PI) / 180;
  const d = analise && analise.pista ? direcaoDaPistaEm(cx, cy) : null;
  if (d) { ang = Math.atan2(d[1], d[0]); b.params.giro = normalizarGiro(Math.round((ang * 180) / Math.PI)); }
  b.x = Math.round(cx - Math.cos(ang) * p.comprimento / 2); b.y = Math.round(cy - Math.sin(ang) * p.comprimento / 2);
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
function apagar(ids = [...marcados]) {
  if (!podeMexer() || !ids.length) return;
  rascunho.blocos = rascunho.blocos.filter((b) => !ids.includes(b.id));
  marcados.clear();
  reanalisar();
  mostrarPainel();
  recado(ids.length > 1 ? `${ids.length} blocos apagados (Ctrl+Z desfaz).` : "Bloco apagado (Ctrl+Z desfaz).", "ok");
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
  copiados = JSON.parse(JSON.stringify(escolhidos));
  if (avisar) recado(`${copiados.length} bloco(s) copiado(s).`, "ok");
  return true;
}
function recortar() { if (copiar(false)) { const n = copiados.length; apagar(copiados.map((b) => b.id)); recado(`${n} bloco(s) recortado(s).`, "ok"); } }
// Colar: no lugar do mouse (o grupo mantém o desenho); COMEÇO/FINAL repetidos ficam de fora
function colar(deslocar = null) {
  if (!copiados || !podeMexer()) return;
  const cx = copiados.reduce((s, b) => s + b.x, 0) / copiados.length, cy = copiados.reduce((s, b) => s + b.y, 0) / copiados.length;
  let [dx, dy] = deslocar || (mouseNaTela ? paraMundo(...mouseNaTela).map((v, i) => v - (i ? cy : cx)) : [80, 80]);
  dx = naGrade(dx); dy = naGrade(dy);
  const novos = [];
  for (const b of copiados) {
    const def = BLOCOS[b.tipo];
    if (def.unico && rascunho.blocos.some((x) => BLOCOS[x.tipo] && BLOCOS[x.tipo].unico === def.unico)) continue;
    const n = { ...JSON.parse(JSON.stringify(b)), id: proximoId++, x: b.x + dx, y: b.y + dy };
    rascunho.blocos.push(n);
    novos.push(n);
  }
  if (novos.length < copiados.length) recado("O COMEÇO e o FINAL não se repetem (ficaram de fora).", "aviso");
  marcados = new Set(novos.map((b) => b.id));
  reanalisar();
  mostrarPainel();
}
function duplicar() { if (copiar(false)) colar([80, 80]); }
function mudarParametro(id, chave, valor) {
  const b = blocoPorId(id);
  if (!b || !podeMexer()) return;
  const antes = mapaDeEncaixes();
  if (chave === "giro") {
    // pelo número: gira em volta do meio do bloco
    const c = centroDe([id]);
    girarBloco(b, c, ((valor - (b.params.giro || 0)) * Math.PI) / 180);
  } else b.params = { ...parametrosDoBloco(b.tipo, { ...b.params, [chave]: valor }), giro: b.params.giro || 0 };
  manterEncaixes([id], antes);
  reanalisar();
}

// ---------- Câmera ----------
function areaLivre() {
  const r = tela.getBoundingClientRect();
  return { x1: 20, y1: 66, x2: r.width - ($("ed-painel").hidden ? 20 : 310), y2: r.height - 220 };
}
function centroDaArea() { const a = areaLivre(); return [(a.x1 + a.x2) / 2, (a.y1 + a.y2) / 2]; }
function verTudo() {
  if (!analise || !analise.pista) return;
  // pista vazia: um zoom em que os blocos novos vêm num tamanho bom
  if (!rascunho.blocos.length) { cam.zoom = 0.22; cam.x = 0; cam.y = 0; return; }
  const c = analise.pista.caixa, a = areaLivre(), r = tela.getBoundingClientRect();
  if (!Number.isFinite(c.x1)) return;
  cam.zoom = Math.max(0.02, Math.min(3, Math.min((a.x2 - a.x1) / (c.x2 - c.x1 + 300), (a.y2 - a.y1) / (c.y2 - c.y1 + 300))));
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
  dpr = window.devicePixelRatio || 1;
  const r = tela.getBoundingClientRect();
  tela.width = Math.max(1, Math.round(r.width * dpr)); tela.height = Math.max(1, Math.round(r.height * dpr));
}
window.addEventListener("resize", () => { if (aberto) ajustarTela(); });
for (const id of ["ed-ima"]) {
  const v = lembrar("editor-de-cima-" + id);
  if (v !== null) $(id).checked = v === "1";
  $(id).addEventListener("change", () => guardar("editor-de-cima-" + id, $(id).checked ? "1" : "0"));
}

// ---------- Escolher, arrastar, alças ----------
// O bloco embaixo do ponto (o de cima, se dois se cruzam)
function blocoEm(wx, wy) {
  if (!analise || !analise.pista) return null;
  const blocos = analise.pista.blocos;
  for (let k = blocos.length - 1; k >= 0; k--) {
    const b = blocos[k];
    if (wx < b.caixa.x1 - 20 || wx > b.caixa.x2 + 20 || wy < b.caixa.y1 - 20 || wy > b.caixa.y2 + 20) continue;
    if (b.formas.some((f) => dentroDoPoligono(wx, wy, f))) return b.id;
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
function alcasAgora() {
  const lista = [];
  if (!analise || !analise.pista || !marcados.size) return lista;
  const ids = [...marcados].filter((id) => infoDe(id));
  if (!ids.length) return lista;
  const cs = ids.map((id) => infoDe(id).caixa);
  const x1 = Math.min(...cs.map((c) => c.x1)), y1 = Math.min(...cs.map((c) => c.y1)), x2 = Math.max(...cs.map((c) => c.x2));
  if (!(ids.length === 1 && BLOCOS[blocoPorId(ids[0]).tipo].semGiro)) lista.push({ tipo: "giro", p: [(x1 + x2) / 2, y1 - 70 / cam.zoom], centro: centroDe(ids) });
  if (ids.length === 1) {
    const b = blocoPorId(ids[0]), def = BLOCOS[b.tipo], p = parametrosDoBloco(b.tipo, b.params), T = transformacao(b);
    const g = geometriaDoBloco(b.tipo, b.params);
    for (const a of def.alcas ? def.alcas(p, g) : []) {
      const c = def.params.find((x) => x.id === a.param);
      if (!c || c.fixo) continue;   // (os fixos não viram alça: blocos simples)
      const rotulo = c.rotulo, unidade = c.unidade;
      if (a.tipo === "angulo") lista.push({ tipo: "angulo", param: a.param, p: T.ponto(a.ponto), centro: T.ponto(a.centro), sentido: a.sentido, bloco: b.id,
                                            ref: T.ponto(a.ref || [0, 0]), assinado: !!a.assinado, rotulo, unidade });
      else lista.push({ tipo: "linear", param: a.param, p: T.ponto(a.ponto), eixo: T.dir(a.eixo), fator: a.fator, bloco: b.id, rotulo, unidade });
    }
  }
  return lista;
}
// BOTÕES EMBAIXO DO BLOCO (regra do usuário, 28/11; começou na curva): as
// opções de ligar/desligar, lado e sentido de cada bloco (BLOCOS[tipo].botoes
// em blocos.js) aparecem como botões só com desenho, sem texto, embaixo do
// bloco escolhido. Aceso = ligado; apagado e tracejado = desligado.
const LADO_DO_BOTAO = 36;
function botoesDoBloco() {
  if (!podeMexer() || marcados.size !== 1 || !analise || !analise.pista) return [];
  const id = [...marcados][0], b = blocoPorId(id), info = infoDe(id), def = b && BLOCOS[b.tipo];
  if (!def || !def.botoes || !info) return [];
  const p = parametrosDoBloco(b.tipo, b.params), c = info.caixa, [cx, cy] = paraTela((c.x1 + c.x2) / 2, c.y2);
  const L = LADO_DO_BOTAO, n = def.botoes.length, largura = n * L + (n - 1) * 8, y = cy + 14;
  return def.botoes.map((k, i) => ({ ...k, x: cx - largura / 2 + i * (L + 8), y, L, ligada: k.ligado(p), p, id }));
}
const botaoDoBlocoEm = (sx, sy) => botoesDoBloco().find((k) => sx >= k.x && sx <= k.x + k.L && sy >= k.y && sy <= k.y + k.L) || null;
function apertarBotaoDoBloco(k) {
  for (const [param, valor] of Object.entries(k.clicar(k.p))) mudarParametro(k.id, param, valor);
  mostrarPainel();
}
function desenharBotoesDoBloco() {
  const lista = botoesDoBloco();
  if (!lista.length) return;
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const CLARO = "#ede9fe", APAGADO = "rgba(237, 233, 254, 0.45)", FINO = "rgba(148, 163, 184, 0.35)";
  const traco = (destaque, ligada) => {
    ctx.setLineDash(destaque && !ligada ? [3, 3] : []);
    ctx.lineWidth = destaque ? 3.5 : 1.5; ctx.lineCap = "round";
    ctx.strokeStyle = destaque ? (ligada ? CLARO : APAGADO) : FINO;
  };
  for (const k of lista) {
    ctx.beginPath(); ctx.roundRect(k.x, k.y, k.L, k.L, 8);
    ctx.fillStyle = "rgba(20, 18, 34, 0.94)"; ctx.fill();
    ctx.setLineDash([]); ctx.lineWidth = 1.5; ctx.strokeStyle = k.ligada ? "#a78bfa" : "rgba(148, 163, 184, 0.55)"; ctx.stroke();
    const x0 = k.x, y0 = k.y, L = k.L, mx = x0 + L / 2, my = y0 + L / 2;
    if (k.desenho === "curva-dentro" || k.desenho === "curva-fora") {
      // um quarto de curva com as duas paredes; a do botão grossa
      for (const [r, qual] of [[9, "curva-dentro"], [22, "curva-fora"]]) { traco(qual === k.desenho, k.ligada); ctx.beginPath(); ctx.arc(x0 + 7, y0 + L - 7, r, -Math.PI / 2, 0); ctx.stroke(); }
    } else if (k.desenho === "reta-esq" || k.desenho === "reta-dir") {
      // as duas paredes de uma reta; a do botão grossa
      for (const [yy, qual] of [[y0 + 11, "reta-esq"], [y0 + L - 11, "reta-dir"]]) { traco(qual === k.desenho, k.ligada); ctx.beginPath(); ctx.moveTo(x0 + 7, yy); ctx.lineTo(x0 + L - 7, yy); ctx.stroke(); }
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
function alcaEm(sx, sy) {
  for (const a of alcasAgora()) { const [ax, ay] = paraTela(...a.p); if (Math.hypot(ax - sx, ay - sy) < 11) return a; }
  return null;
}
// O ÍMÃ: das conexões livres dos blocos que se mexem, a mais perto de uma
// conexão livre (de encaixe certo) de um bloco parado. Devolve o giro e o
// deslocamento que levam o grupo até lá
function imaPara(movendo) {
  if (!$("ed-ima").checked || !analise || !analise.pista) return null;
  const parados = rascunho.blocos.filter((b) => !movendo.has(b.id));
  // (as conexões já ocupadas entre blocos PARADOS não servem)
  const ocupadas = new Set();
  for (const [a, b, i, j] of analise.ligacoes || []) if (!movendo.has(a) && !movendo.has(b)) { ocupadas.add(`${a}:s${i}`); ocupadas.add(`${b}:e${j}`); }
  let melhor = null;
  const alcance = 70 / cam.zoom;   // (70 px na tela)
  for (const id of movendo) {
    const c = conexoesDoBloco(blocoPorId(id));
    for (const q of parados) {
      const k = conexoesDoBloco(q);
      // as entradas de quem se mexe nas saídas livres dos parados; e as saídas nas entradas
      const pares = [];
      for (const e of c.entradas) k.saidas.forEach((s, i) => { if (!ocupadas.has(`${q.id}:s${i}`)) pares.push([e, s]); });
      for (const s of c.saidas) k.entradas.forEach((e, j) => { if (!ocupadas.has(`${q.id}:e${j}`)) pares.push([s, e]); });
      for (const [minha, deles] of pares) {
        const d = Math.hypot(minha.p[0] - deles.p[0], minha.p[1] - deles.p[1]);
        if (d < alcance && (!melhor || d < melhor.d)) melhor = { d, minha, deles };
      }
    }
  }
  if (!melhor) return null;
  return { giro: melhor.deles.t - melhor.minha.t, de: melhor.minha.p, para: melhor.deles.p, W: melhor.deles.W };
}
tela.addEventListener("pointerdown", (e) => {
  if (!rascunho) return;
  const r = tela.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  const [wx, wy] = paraMundo(sx, sy);
  tela.setPointerCapture(e.pointerId);
  if (e.button !== 0 || espacoApertado) { arraste = { tipo: "camera", sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y }; tela.classList.add("arrastando"); return; }
  const botaoDoBloco = podeMexer() ? botaoDoBlocoEm(sx, sy) : null;
  if (botaoDoBloco) { apertarBotaoDoBloco(botaoDoBloco); return; }
  const alca = podeMexer() ? alcaEm(sx, sy) : null;
  if (alca) {
    arraste = { tipo: "alca", alca, encaixes: mapaDeEncaixes(), ids: [...marcados], fotos: new Map([...marcados].map((id) => [id, JSON.stringify(blocoPorId(id))])),
                inicio: [wx, wy], valor: alca.param ? parametrosDoBloco(blocoPorId(alca.bloco).tipo, blocoPorId(alca.bloco).params)[alca.param] : 0 };
    return;
  }
  const id = blocoEm(wx, wy);
  if (id !== null) {
    if (e.ctrlKey || e.metaKey) { if (marcados.has(id)) marcados.delete(id); else marcados.add(id); mostrarPainel(); return; }
    if (!marcados.has(id)) marcados = new Set([id]);
    mostrarPainel();
    if (!podeMexer()) return;
    // Arrastar leva junto os blocos encaixados DEPOIS (Shift: só os escolhidos)
    const ids = [...marcados], todos = e.shiftKey ? ids : [...ids, ...seguintes(ids)];
    arraste = { tipo: "mover", principal: id, ids: todos, inicio: [wx, wy], origens: new Map(todos.map((i) => { const b = blocoPorId(i); return [i, { x: b.x, y: b.y, giro: b.params.giro || 0 }]; })), moveu: false };
    return;
  }
  // No vazio: arrastar move a CÂMERA (como o botão direito); só um clique
  // desmarca. Shift (ou Ctrl) + arrastar: a seleção em grupo (retângulo)
  if (e.shiftKey || e.ctrlKey || e.metaKey) {
    if (!(e.ctrlKey || e.metaKey) && !e.shiftKey) { marcados.clear(); mostrarPainel(); }
    arraste = { tipo: "retangulo", inicio: [wx, wy], fim: [wx, wy], antes: new Set(marcados) };
    return;
  }
  arraste = { tipo: "camera", sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, desmarcar: true };
  tela.classList.add("arrastando");
});
tela.addEventListener("pointermove", (e) => {
  const r = tela.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  mouseNaTela = [sx, sy];
  const [wx, wy] = paraMundo(sx, sy);
  if (!arraste) {
    pairando = blocoEm(wx, wy);
    tela.style.cursor = botaoDoBlocoEm(sx, sy) ? "pointer" : alcaEm(sx, sy) ? "crosshair" : pairando !== null ? "move" : "";
    return;
  }
  if (arraste.tipo === "camera") { cam.x = arraste.cx - (e.clientX - arraste.sx) / cam.zoom; cam.y = arraste.cy - (e.clientY - arraste.sy) / cam.zoom; return; }
  if (arraste.tipo === "retangulo") {
    arraste.fim = [wx, wy];
    const [ax, ay] = arraste.inicio, x1 = Math.min(ax, wx), x2 = Math.max(ax, wx), y1 = Math.min(ay, wy), y2 = Math.max(ay, wy);
    marcados = new Set(arraste.antes);
    for (const b of analise && analise.pista ? analise.pista.blocos : []) {
      const c = b.caixa, mx = (c.x1 + c.x2) / 2, my = (c.y1 + c.y2) / 2;
      if (mx >= x1 && mx <= x2 && my >= y1 && my <= y2) marcados.add(b.id);
    }
    return;
  }
  if (arraste.tipo === "mover") {
    let dx = wx - arraste.inicio[0], dy = wy - arraste.inicio[1];
    if (!arraste.moveu && Math.hypot(dx, dy) * cam.zoom < 4) return;
    arraste.moveu = true;
    const o = arraste.origens.get(arraste.principal);
    dx = naGrade(o.x + dx) - o.x; dy = naGrade(o.y + dy) - o.y;
    for (const id of arraste.ids) { const b = blocoPorId(id), q = arraste.origens.get(id); b.x = q.x + dx; b.y = q.y + dy; b.params.giro = q.giro; }
    // Ímã: perto de uma conexão livre, o grupo gira e encaixa
    reanalisarRapido();
    const ima = imaPara(new Set(arraste.ids));
    if (ima) {
      const [px, py] = ima.de, a = ima.giro, co = Math.cos(a), si = Math.sin(a);
      for (const id of arraste.ids) {
        const b = blocoPorId(id), rx = b.x - px, ry = b.y - py;
        b.x = Math.round((ima.para[0] + rx * co - ry * si) * 1000) / 1000; b.y = Math.round((ima.para[1] + rx * si + ry * co) * 1000) / 1000;
        b.params.giro = normalizarGiro((b.params.giro || 0) + (a * 180) / Math.PI);
      }
      arraste.encaixou = true;
    } else arraste.encaixou = false;
    reanalisar();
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
      graus = Math.round(graus / PASSO_DO_GIRO) * PASSO_DO_GIRO;  // sempre de 45 em 45° (sem giro livre)
      for (const id of arraste.ids) girarBloco(blocoPorId(id), c, (graus * Math.PI) / 180);
      manterEncaixes(arraste.ids, arraste.encaixes);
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
      valor = Math.max(campoDef.min, Math.min(campoDef.max, Number((Math.round(valor / campoDef.passo) * campoDef.passo).toFixed(6))));
      b.params = { ...parametrosDoBloco(b.tipo, { ...b.params, [a.param]: valor }), giro: b.params.giro || 0 };
      manterEncaixes([b.id], arraste.encaixes);
    }
    reanalisar();
    atualizarPainelVivo();
  }
});
tela.addEventListener("pointerup", (e) => {
  // (clique no vazio, sem arrastar a câmera: desmarca)
  if (arraste && arraste.tipo === "camera" && arraste.desmarcar && Math.hypot(e.clientX - arraste.sx, e.clientY - arraste.sy) < 4 && marcados.size) { marcados.clear(); mostrarPainel(); }
  if (arraste && arraste.tipo === "mover" && arraste.moveu && arraste.encaixou) recado("Encaixou.", "ok");
  if (arraste && arraste.tipo !== "camera") mostrarPainel();
  arraste = null;
  tela.classList.remove("arrastando");
});
tela.addEventListener("pointerleave", () => { pairando = null; });
tela.addEventListener("wheel", (e) => {
  e.preventDefault();
  const r = tela.getBoundingClientRect();
  zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
tela.addEventListener("contextmenu", (e) => e.preventDefault());

// Arrastar da biblioteca: o bloco novo segue o mouse (com grade e ímã);
// solto fora da área, não entra. Só clique: entra encaixado (ver adicionarComClique)
function comecarArrasteDaBiblioteca(tipo, e) {
  if (!podeMexer()) return;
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
      novo = blocoNovo(tipo, proximoId++, 0, 0, GIRO_PADRAO);
      rascunho.blocos.push(novo);
      marcados = new Set([novo.id]);
    }
    // o mouse fica no meio do bloco (com o giro padrão, até o ímã encaixar)
    novo.params.giro = GIRO_PADRAO;
    centralizar(novo, wx, wy);
    reanalisarRapido();
    const ima = def.solto ? null : imaPara(new Set([novo.id]));
    if (ima) {
      const [px, py] = ima.de, a = ima.giro, co = Math.cos(a), si = Math.sin(a), rx = novo.x - px, ry = novo.y - py;
      novo.x = ima.para[0] + rx * co - ry * si; novo.y = ima.para[1] + rx * si + ry * co;
      // (soma ao giro que o bloco já tem: antes trocava, e com o giro padrão
      // de 30° o bloco encaixava no lugar certo mas torto — visto em 28/11)
      novo.params.giro = normalizarGiro(GIRO_PADRAO + (a * 180) / Math.PI);
    }
    if (def.solto) { novo.x = wx; novo.y = wy; alinharTurbo(novo); }
    reanalisarRapido();
  };
  const soltar = (ev) => {
    window.removeEventListener("pointermove", mover);
    window.removeEventListener("pointerup", soltar);
    document.body.classList.remove("ed-soltando");
    if (!novo) { adicionarComClique(tipo); return; }
    if (!naArea(ev)) { rascunho.blocos = rascunho.blocos.filter((b) => b !== novo); marcados.clear(); }
    reanalisar();
    mostrarPainel();
  };
  window.addEventListener("pointermove", mover);
  window.addEventListener("pointerup", soltar);
}
// (durante um arraste: monta a pista sem passar pelo histórico)
function reanalisarRapido() { analise = montarPista(rascunho, { quantas: 1000 }); }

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
    for (const [tipo, d] of tipos) {
      const peca = elemento("div", "ed-peca-h");
      peca.title = d.nome;
      peca.dataset.tipo = tipo;
      peca.dataset.grupo = grupo;
      const previa = elemento("canvas", "ed-previa-h");
      previa.setAttribute("aria-hidden", "true");
      peca.append(previa, elemento("span", "ed-peca-h-nome", d.nome));
      peca.addEventListener("pointerdown", (e) => { if (e.button === 0) { e.preventDefault(); comecarArrasteDaBiblioteca(tipo, e); } });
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
    const g = geometriaDoBloco(peca.dataset.tipo, {}, 120);
    desenharPistaPequena(c.getContext("2d"), { ...g, tema }, w, h, 6 * dpr);
  }
}

// ---------- Painel da direita ----------
// Um bloco: os parâmetros (mudam na hora), o giro e os encaixes. Vários: o
// que dá para fazer com o grupo. Nenhum: a situação da pista e as teclas.
function mostrarPainel() {
  const painel = $("ed-painel");
  painel.replaceChildren();
  if (!rascunho) return;
  // Nada escolhido: o painel some (a área fica livre); a situação fica em cima
  painel.hidden = marcados.size === 0;
  mostrarListaDaSituacao(false);
  const id = selecionado(), b = id !== null ? blocoPorId(id) : null;
  if (b) {
    const def = BLOCOS[b.tipo];
    const titulo = elemento("h2", "");
    titulo.append(icone(def.icone), document.createTextNode(" " + def.nome));
    painel.append(titulo, elemento("p", "ed-descricao", def.descricao));
    for (const c of def.params) if (!c.fixo && !c.botao) painel.append(campo(b, c));   // (as opções de botão ficam embaixo do bloco)
    // (a barra também anda de 45 em 45°, a partir do giro que a peça já tem;
    // bloco redondo — semGiro, o BUMPER — não tem giro: pedido do usuário, 29/11)
    const g0 = (((b.params.giro || 0) % PASSO_DO_GIRO) + PASSO_DO_GIRO) % PASSO_DO_GIRO;
    if (!def.semGiro) painel.append(campo(b, { id: "giro", rotulo: "Giro", min: g0 - 180, max: g0 + 180, passo: PASSO_DO_GIRO, padrao: 0, unidade: "°" }));
    const acoes = elemento("div", "ed-acoes");
    const linha = elemento("div", "ed-linha-botoes");
    if (!def.semGiro) linha.append(botao("−90°", "rotate-2", "", () => girarSelecao(-90)), botao("+90°", "rotate-clockwise-2", "", () => girarSelecao(90)));
    const dup = botao("Duplicar (Ctrl+D)", "copy", "", duplicar), apaga = botao("Apagar (Delete)", "trash", "perigo", () => apagar([b.id]));
    for (const x of [dup, apaga, ...linha.children]) x.disabled = !podeMexer();
    acoes.append(linha, dup, apaga);
    painel.append(acoes);
    const info = infoDe(b.id);
    if (info && !def.solto) {
      const ul = elemento("ul", "ed-conexoes"), ligs = analise.ligacoes || [];
      const nome = (lista, k) => (lista.length > 1 ? ` ${k + 1}` : "");
      info.entradas.forEach((_, jj) => { const ok = ligs.some(([, x, , e]) => x === b.id && e === jj); ul.append(elemento("li", ok ? "ok" : "livre", `Entrada${nome(info.entradas, jj)}: ${ok ? "encaixada" : "solta"}`)); });
      info.saidas.forEach((_, ii) => { const ok = ligs.some(([x, , sa]) => x === b.id && sa === ii); ul.append(elemento("li", ok ? "ok" : "livre", `Saída${nome(info.saidas, ii)}: ${ok ? "encaixada" : "solta"}`)); });
      painel.append(ul);
    }
    const avisos = [...analise.erros, ...analise.avisos].filter((x) => x.bloco === b.id && !x.livre);
    if (avisos.length) { const ul = elemento("ul", "ed-problemas"); for (const a of avisos) ul.append(elemento("li", "aviso", a.texto)); painel.append(ul); }
    return;
  }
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
  const outros = analise.avisos.filter((a) => !a.livre), soltos = analise.avisos.filter((a) => a.livre);
  if (!analise.erros.length && !outros.length) ul.append(elemento("li", "ok", "Pronta: dá para testar e salvar."));
  const item = (x, classe) => {
    const li = elemento("li", classe + (x.bloco !== undefined ? " clicavel" : ""), x.texto);
    if (x.bloco !== undefined) li.addEventListener("click", () => { marcados = new Set([x.bloco]); mostrarPainel(); });
    return li;
  };
  for (const x of analise.erros) ul.append(item(x, "erro"));
  for (const x of outros) ul.append(item(x, "aviso"));
  for (const x of soltos) ul.append(item(x, "livre"));
  caixa.append(ul);
  caixa.hidden = false;
}
// Com uma alça andando, os números do painel acompanham
function atualizarPainelVivo() {
  const id = selecionado();
  if (id === null) return;
  const b = blocoPorId(id), p = parametrosDoBloco(b.tipo, b.params);
  for (const caixa of $("ed-painel").querySelectorAll(".ed-parametro")) {
    const chave = caixa.dataset.param, v = chave === "giro" ? b.params.giro || 0 : p[chave];
    if (v === undefined) continue;
    for (const entrada of caixa.querySelectorAll("input")) if (document.activeElement !== entrada) entrada.value = v;
    const valor = caixa.querySelector(".ed-parametro-valor");
    if (valor && caixa.dataset.unidade !== undefined) valor.textContent = `${Number(v).toLocaleString("pt-BR")} ${caixa.dataset.unidade}`.trim();
  }
}
function campo(b, c) {
  const p = parametrosDoBloco(b.tipo, b.params), atual = c.id === "giro" ? b.params.giro || 0 : p[c.id];
  const caixa = elemento(c.opcoes ? "div" : "label", "ed-parametro");
  caixa.dataset.param = c.id;
  const cabeca = elemento("div", "ed-parametro-cabeca");
  const valor = elemento("span", "ed-parametro-valor");
  cabeca.append(elemento("span", "ed-parametro-nome", c.rotulo), valor);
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
  caixa.dataset.unidade = c.unidade;
  const mostrar = (v) => { valor.textContent = `${Number(v).toLocaleString("pt-BR")} ${c.unidade}`.trim(); };
  const faixa = elemento("input");
  Object.assign(faixa, { type: "range", min: c.min, max: c.max, step: c.passo, value: atual });
  faixa.disabled = !podeMexer();
  faixa.addEventListener("input", () => { mostrar(faixa.value); mudarParametro(b.id, c.id, Number(faixa.value)); });
  mostrar(atual);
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
  const noCampo = e.target instanceof Element && e.target.matches("input, select, textarea");
  if (e.key === " " && !noCampo) { espacoApertado = true; e.preventDefault(); return; }
  if (noCampo) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); salvar(); } return; }
  const t = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (!ctrl && !e.altKey && e.key.length === 1 && "wasd".includes(t)) { e.preventDefault(); teclasDaCamera.add(t); return; }
  if (ctrl && t === "s") { e.preventDefault(); salvar(); }
  else if (ctrl && t === "z" && !e.shiftKey) { e.preventDefault(); desfazer(); }
  else if (ctrl && (t === "y" || (t === "z" && e.shiftKey))) { e.preventDefault(); refazer(); }
  else if (ctrl && t === "c") { e.preventDefault(); copiar(); }
  else if (ctrl && t === "x") { e.preventDefault(); recortar(); }
  else if (ctrl && t === "v") { e.preventDefault(); colar(); }
  else if (ctrl && t === "d") { e.preventDefault(); duplicar(); }
  else if (ctrl && t === "a") { e.preventDefault(); marcados = new Set(rascunho.blocos.map((b) => b.id)); mostrarPainel(); }
  else if (t === "delete" || t === "backspace") { e.preventDefault(); apagar(); }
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
function prepararSetas() {
  setas = [];
  if (!$("ed-setas").checked || !analise || !analise.pista) return;
  const e = 110;
  for (const z of analise.pista.zonas) {
    const xs = z.poligono.map((q) => q[0]), ys = z.poligono.map((q) => q[1]);
    for (let x = Math.ceil(Math.min(...xs) / e) * e; x <= Math.max(...xs); x += e) for (let y = Math.ceil(Math.min(...ys) / e) * e; y <= Math.max(...ys); y += e) {
      if (!dentroDoPoligono(x, y, z.poligono)) continue;
      let ux, uy;
      if (z.tipo === "arco") { const rx = x - z.centro[0], ry = y - z.centro[1], d = Math.hypot(rx, ry) || 1; ux = (-ry / d) * z.sentido; uy = (rx / d) * z.sentido; }
      else [ux, uy] = z.dir;
      setas.push([x, y, ux, uy]);
    }
  }
  for (const t of analise.pista.turbos) {
    const c = t.poligono.reduce((s, v) => [s[0] + v[0] / 4, s[1] + v[1] / 4], [0, 0]);
    setas.push([c[0], c[1], t.dir[0], t.dir[1]]);
  }
}

// ---------- Desenho ----------
// A pista de cima, simples e rápida (o TESTE mostra o visual de verdade):
// piso, paredes, pedras, pinos, turbos, chegada e porteira nas cores do
// tema; os escolhidos em destaque; as conexões (soltas: vermelhas/verdes;
// encaixadas: um pontinho); as alças; a grade e o retângulo de seleção.
function quadro(agora = performance.now()) {
  if (!aberto || !rascunho || $("ed-construcao").hidden || $("editor").hidden) return;
  andarComAsTeclas(agora);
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
  }
  if (p) {
    const minimo = 1.5 / cam.zoom;
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.fillStyle = css(paleta.chao); ctx.strokeStyle = css(paleta.chao); ctx.lineWidth = 24;
    ctx.beginPath();
    for (const q of p.pisos) { ctx.moveTo(...q[0]); for (let i = 1; i < q.length; i++) ctx.lineTo(...q[i]); ctx.closePath(); }
    ctx.fill(); ctx.stroke();
    if (p.vistaDaLargada) { /* (a caixa da largada já é piso) */ }
    const destacar = (id, cor, linha) => {
      const b = p.blocos.find((x) => x.id === id);
      if (!b) return;
      ctx.beginPath();
      for (const f of b.formas) { ctx.moveTo(...f[0]); for (let k = 1; k < f.length; k++) ctx.lineTo(...f[k]); ctx.closePath(); }
      ctx.fillStyle = cor; ctx.fill();
      if (linha) { ctx.strokeStyle = linha; ctx.lineWidth = Math.max(4, 2.5 / cam.zoom); ctx.stroke(); }
    };
    for (const id of marcados) destacar(id, "rgba(167, 139, 250, 0.22)", "rgba(196, 181, 253, 0.95)");
    // um bloco dentro do outro: os dois em VERMELHO (é erro: não salva nem testa)
    for (const id of analise.cruzados || []) destacar(id, "rgba(239, 68, 68, 0.30)", "rgba(248, 113, 113, 0.95)");
    if (pairando !== null && !marcados.has(pairando)) destacar(pairando, "rgba(167, 139, 250, 0.10)", null);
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
    ctx.fillStyle = css(paleta.paredeTopo);
    for (const o of p.obstaculos) { ctx.beginPath(); o.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = css(paleta.paredeTopo); ctx.lineWidth = Math.max(10, minimo);
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of p.paredes) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    ctx.stroke();
    ctx.fillStyle = css(paleta.posteTopo);
    ctx.beginPath();
    for (const [x, y, r] of p.postes) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
    ctx.fill();
    // BUMPER e CAIXA (com a área dos pedaços tracejada)
    desenharSoltosSimples(ctx, p, paleta, cam.zoom, true);
    // ROLETA: o rotor gira (no ritmo de verdade) para ver o movimento
    for (const ro of p.rotores || []) {
      ctx.strokeStyle = css(paleta.paredeTopo); ctx.fillStyle = css(paleta.paredeTopo); ctx.lineWidth = ro.espessura;
      ctx.beginPath();
      for (let j = 0; j < ro.pas; j++) { const a = (j * Math.PI * 2) / ro.pas + ro.omega * segundos; ctx.moveTo(ro.centro[0] + Math.cos(a) * ro.cubo, ro.centro[1] + Math.sin(a) * ro.cubo); ctx.lineTo(ro.centro[0] + Math.cos(a) * ro.braco, ro.centro[1] + Math.sin(a) * ro.braco); }
      ctx.stroke(); ctx.beginPath(); ctx.arc(ro.centro[0], ro.centro[1], ro.cubo, 0, Math.PI * 2); ctx.fill();
    }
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
    if (p.chegada) {
      const [c1, c2, c3, c4] = p.chegada, l = Math.hypot(c3 - c1, c4 - c2), n = Math.max(2, Math.round(l / 16)), ux = (c3 - c1) / l, uy = (c4 - c2) / l, q = l / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 ? "#111114" : "#f4f4f5";
        const ox = c1 + ux * q * i - uy * q * (j - 1), oy = c2 + uy * q * i + ux * q * (j - 1);
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + ux * q, oy + uy * q); ctx.lineTo(ox + ux * q - uy * q, oy + uy * q + ux * q); ctx.lineTo(ox - uy * q, oy + ux * q); ctx.closePath(); ctx.fill();
      }
    }
    if (p.porteira) { ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = Math.max(12, minimo * 2); ctx.beginPath(); ctx.moveTo(p.porteira[0], p.porteira[1]); ctx.lineTo(p.porteira[2], p.porteira[3]); ctx.stroke(); }
    if (setas.length) {
      ctx.strokeStyle = "rgba(255, 196, 0, 0.95)"; ctx.lineWidth = Math.max(4, 2 / cam.zoom);
      ctx.beginPath();
      for (const [x, y, sx, sy] of setas) {
        ctx.moveTo(x - sx * 26, y - sy * 26); ctx.lineTo(x + sx * 20, y + sy * 20);
        ctx.moveTo(x + sx * 4 + sy * 12, y + sy * 4 - sx * 12); ctx.lineTo(x + sx * 20, y + sy * 20); ctx.lineTo(x + sx * 4 - sy * 12, y + sy * 4 + sx * 12);
      }
      ctx.stroke();
    }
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
    // A caixa do grupo e as alças
    if (marcados.size) {
      const cs = [...marcados].map(infoDe).filter(Boolean).map((i) => i.caixa);
      if (cs.length) {
        const x1 = Math.min(...cs.map((c) => c.x1)), y1 = Math.min(...cs.map((c) => c.y1)), x2 = Math.max(...cs.map((c) => c.x2)), y2 = Math.max(...cs.map((c) => c.y2));
        ctx.setLineDash([10 / cam.zoom, 8 / cam.zoom]); ctx.strokeStyle = "rgba(196, 181, 253, 0.7)"; ctx.lineWidth = 1.5 / cam.zoom;
        ctx.strokeRect(x1, y1, x2 - x1, y2 - y1); ctx.setLineDash([]);
        if (podeMexer()) {
          const tam = 7 / cam.zoom;
          for (const a of alcasAgora()) {
            if (a.tipo === "giro") {
              ctx.strokeStyle = "rgba(196, 181, 253, 0.7)"; ctx.lineWidth = 1.5 / cam.zoom;
              ctx.beginPath(); ctx.moveTo(a.p[0], y1); ctx.lineTo(a.p[0], a.p[1]); ctx.stroke();
              ctx.fillStyle = "#c4b5fd"; ctx.strokeStyle = "#1e1b2e"; ctx.lineWidth = 2 / cam.zoom;
              ctx.beginPath(); ctx.arc(a.p[0], a.p[1], tam * 1.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            } else {
              ctx.fillStyle = a.tipo === "angulo" ? "#fbbf24" : a.param === "corredor" || a.param === "largura" ? "#ffffff" : "#a5f3fc";
              ctx.strokeStyle = "#6d28d9"; ctx.lineWidth = 2 / cam.zoom;
              ctx.fillRect(a.p[0] - tam, a.p[1] - tam, tam * 2, tam * 2); ctx.strokeRect(a.p[0] - tam, a.p[1] - tam, tam * 2, tam * 2);
            }
          }
          // o nome e o valor da alça embaixo do mouse (ou da que está andando)
          const ativa = arraste && arraste.tipo === "alca" ? arraste.alca : mouseNaTela ? alcaEm(...mouseNaTela) : null;
          if (ativa && ativa.param) {
            const b = blocoPorId(ativa.bloco), v = b ? parametrosDoBloco(b.tipo, b.params)[ativa.param] : null;
            const aqui = alcasAgora().find((x) => x.param === ativa.param && x.bloco === ativa.bloco) || ativa;
            if (v !== null && v !== undefined) {
              const texto = `${ativa.rotulo}: ${Number(v).toLocaleString("pt-BR")} ${ativa.unidade || ""}`.trim();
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
  g.save(); g.translate(...c.de); g.rotate(a);
  g.fillStyle = css(paleta.paredeLado); g.strokeStyle = css(paleta.paredeTopo); g.lineWidth = 8;
  const r0 = (c.cano || 46) / 2 + 13, r1 = r0 + 14;
  g.beginPath(); g.moveTo(-210, -r1); g.lineTo(0, -r0); g.lineTo(0, r0); g.lineTo(-210, r1); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = css(paleta.paredeTopo); g.beginPath(); g.arc(-210, 0, r1 * 0.62, 0, Math.PI * 2); g.fill();
  g.fillRect(-22, -r0 - 10, 22, 2 * r0 + 20);
  g.restore();
}

// (para conferir pelo console)
window.editorDeCima = { get rascunho() { return rascunho; }, get analise() { return analise; }, get marcados() { return marcados; }, cam, imaPara, reanalisar, mostrarPainel };
