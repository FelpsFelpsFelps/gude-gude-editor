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

import { BLOCOS, GIRO_PADRAO, GRUPOS, degrauDe, quantosDegraus, valorDoDegrau, TEMA_DE_CIMA, blocoNovo, conectados, conexoesDoBloco, dentroDoPoligono, emSequencia, encadear, encaixar,
         geometriaDoBloco, montarPista, normalizarGiro, parametrosDoBloco, transformacao } from "./blocos.js";
import { caminhoDaLigacao, ligacaoAtravessa, ligacoesPossiveis } from "./ligacao.js";
import { desenharCanhaoDeCima, desenharFunilSimples, desenharPistaPequena, desenharSoltosSimples, paletaDoTema } from "./desenho.js";
import { TEMAS } from "./temas.js";
import { direcoesDaPista } from "./fisica.js";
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
  rascunho = { id: null, nome: "", tema: TEMA_DE_CIMA, blocos: [] };   // (sem nome: pedido do usuário, 30/11)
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
  if (mudou() && !confirmar($("ed-sair"), EXTERNO ? "Sair sem gerar o código?" : "Sair sem salvar?")) return;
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
  if (!analise.ok) { recado(`Não dá para salvar: ${contar(analise.erros.length, "problema", "problemas")}: clique na situação, em cima, para ver.`, "erro"); marcados.clear(); mostrarPainel(); return; }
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
// (30/11, pedido do usuário: o nome da pista e o do autor são pedidos numa
// janela no meio da tela ao clicar em Gerar código; OK = gera)
function gerarCodigo() {
  rascunho.nome = $("ed-nome").value.replace(/\s+/g, " ").trim();
  $("ed-nome").value = rascunho.nome;
  reanalisar();
  if (!analise.ok) { recado(`Ainda não dá: ${contar(analise.erros.length, "problema", "problemas")}: clique na situação, em cima, para ver.`, "erro"); marcados.clear(); mostrarPainel(); return; }
  opcoesExternas.aoPedirNomes({ nome: rascunho.nome, autor: rascunho.autor || "" }, (nome, autor) => {
    const erro = opcoesExternas.aoGerarCodigo({ nome, tema: rascunho.tema, modo: "cima", blocos: rascunho.blocos }, autor);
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
const nomeDoUnico = (tipo) => (BLOCOS[tipo].unico === "final" ? "uma chegada (Final: Reta ou Final: Arco)" : `um ${BLOCOS[tipo].nome}`);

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
  if (avisar) recado(copiados.length === 1 ? "1 bloco copiado." : `${copiados.length} blocos copiados.`, "ok");
  return true;
}
function recortar() { if (copiar(false)) { const n = copiados.length; apagar(copiados.map((b) => b.id)); recado(n === 1 ? "1 bloco recortado." : `${n} blocos recortados.`, "ok"); } }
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
  if (novos.length < copiados.length) recado("O Começo e o Final não se repetem (ficaram de fora).", "aviso");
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
  if (!analise || !analise.pista || !marcados.size || ehCelular()) return lista;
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
// Desde 30/11 (pedido do usuário) TODO bloco também tem, depois das opções,
// GIRAR para os dois lados (de 45 em 45°, como Q/E; não no bloco redondo),
// DUPLICAR e APAGAR.
const LADO_DO_BOTAO = 36;
const ACOES_DO_BLOCO = [{ acao: "girar-esq", desenho: "girar-esq" }, { acao: "girar-dir", desenho: "girar-dir" },
                        { acao: "duplicar", desenho: "duplicar" }, { acao: "apagar", desenho: "apagar" }];
function botoesDoBloco() {
  if (!podeMexer() || marcados.size !== 1 || !analise || !analise.pista) return [];
  const id = [...marcados][0], b = blocoPorId(id), info = infoDe(id), def = b && BLOCOS[b.tipo];
  if (!def || !info) return [];
  const p = parametrosDoBloco(b.tipo, b.params), c = info.caixa, [cx, cy] = paraTela((c.x1 + c.x2) / 2, c.y2);
  const opcoes = (def.botoes || []).map((k) => ({ ...k, ligada: k.ligado(p), p, id }));
  const acoes = ACOES_DO_BLOCO.filter((a) => !(def.semGiro && a.acao.startsWith("girar"))).map((a) => ({ ...a, ligada: true, p, id }));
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
function apertarBotaoDoBloco(k) {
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
  const alcance = ultimoFoiToque ? 22 : 11;   // (o dedo é maior que o mouse)
  for (const a of alcasAgora()) { const [ax, ay] = paraTela(...a.p); if (Math.hypot(ax - sx, ay - sy) < alcance) return a; }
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
// LIGAÇÃO AUTOMÁTICA (pedido do usuário, 01/12, como os conectores do
// Lucidchart): toda SAÍDA solta ganha um "+" logo à frente; arrastar dele até
// uma ENTRADA solta de outro bloco cria, entre os dois, as Curvas e Retas na
// medida exata (ligacao.js). Ninguém sai do lugar; a mais curta que não passa
// por cima de outro bloco (sem uma assim, a mais curta, com aviso).
const DISTANCIA_DO_MAIS = 30;   // px na tela, à frente da saída
function conexoesLivres(qual) {
  if (!podeMexer() || !analise || !analise.pista) return [];
  const usadas = new Set();
  for (const [a, b, i, j] of analise.ligacoes || []) usadas.add(qual === "saidas" ? `${a}:${i}` : `${b}:${j}`);
  const lista = [];
  for (const b of analise.pista.blocos) b[qual].forEach((k, i) => { if (k && !usadas.has(`${b.id}:${i}`)) lista.push({ bloco: b.id, i, k }); });
  return lista;
}
// onde fica o "+" de uma saída (no mundo)
const pontoDoMais = (k) => [k.p[0] + (Math.cos(k.t) * DISTANCIA_DO_MAIS) / cam.zoom, k.p[1] + (Math.sin(k.t) * DISTANCIA_DO_MAIS) / cam.zoom];
function maisEm(sx, sy) {
  const alcance = ultimoFoiToque ? 22 : 12;
  for (const s of conexoesLivres("saidas")) { const [x, y] = paraTela(...pontoDoMais(s.k)); if (Math.hypot(x - sx, y - sy) < alcance) return s; }
  return null;
}
// a entrada solta (de outro bloco) mais perto do mouse
function entradaPerto(wx, wy, menos) {
  let melhor = null;
  const alcance = (ultimoFoiToque ? 90 : 60) / cam.zoom;
  for (const e of conexoesLivres("entradas")) {
    if (e.bloco === menos) continue;
    const d = Math.hypot(e.k.p[0] - wx, e.k.p[1] - wy);
    if (d < alcance && (!melhor || d < melhor.d)) melhor = { ...e, d };
  }
  return melhor;
}
const MAXIMO_DE_TENTATIVAS = 60;
function planejarLigacao(de, para, lado = 0) {
  const opcoes = ligacoesPossiveis(de.k, para.k, lado);
  if (!opcoes.length) return null;
  const outros = analise.pista.blocos.filter((b) => b.id !== de.bloco && b.id !== para.bloco && !BLOCOS[b.tipo].solto).map((b) => ({ caixa: b.caixa, formas: b.formas }));
  for (const o of opcoes.slice(0, MAXIMO_DE_TENTATIVAS)) {
    const pontos = caminhoDaLigacao(de.k, o.pecas);
    if (!ligacaoAtravessa(pontos, de.k.W, outros, dentroDoPoligono)) return { ...o, pontos, livre: true };
  }
  return { ...opcoes[0], pontos: caminhoDaLigacao(de.k, opcoes[0].pecas), livre: false };
}
function criarLigacao(de, para, plano) {
  let k = de.k;
  const novos = [];
  for (const q of plano.pecas) {
    const b = blocoNovo(q.tipo, proximoId + novos.length, 0, 0, 0);
    b.params = { ...parametrosDoBloco(q.tipo, q.params), giro: 0 };
    encaixar(b, "entrada", 0, k);
    novos.push(b);
    k = conexoesDoBloco(b).saidas[0];
  }
  // (confere de verdade, com as peças montadas, antes de pôr na pista)
  if (!k || !conectados(k, para.k)) { recado("Não consegui ligar na medida exata: tente de outra saída ou mexa um pouco os blocos.", "erro"); return; }
  proximoId += novos.length;
  rascunho.blocos.push(...novos);
  marcados = new Set(novos.map((b) => b.id));
  reanalisar();
  mostrarPainel();
  const curvas = novos.filter((b) => b.tipo === "curva").length, retas = novos.length - curvas;
  const pecas = [curvas && `${curvas} ${curvas === 1 ? "curva" : "curvas"}`, retas && `${retas} ${retas === 1 ? "reta" : "retas"}`].filter(Boolean).join(" e ");
  recado(plano.livre ? `Ligado com ${pecas}.` : `Ligado com ${pecas}, mas passa por cima de outro bloco: afaste os blocos ou desfaça (Ctrl+Z).`, plano.livre ? "ok" : "aviso");
}
function desenharLigacao() {
  if (!podeMexer()) return;
  const z = cam.zoom, r = 9 / z;
  // os "+" das saídas soltas
  if (!arraste || arraste.tipo !== "ligar") {
    const embaixo = mouseNaTela ? maisEm(...mouseNaTela) : null;
    for (const s of conexoesLivres("saidas")) {
      const [x, y] = pontoDoMais(s.k), aceso = embaixo && embaixo.bloco === s.bloco && embaixo.i === s.i;
      ctx.fillStyle = aceso ? "#fb923c" : "rgba(20, 18, 34, 0.92)"; ctx.strokeStyle = "#fb923c"; ctx.lineWidth = 2 / z;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = aceso ? "#1e1b2e" : "#fed7aa"; ctx.lineWidth = 2.2 / z; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x - r * 0.5, y); ctx.lineTo(x + r * 0.5, y); ctx.moveTo(x, y - r * 0.5); ctx.lineTo(x, y + r * 0.5); ctx.stroke();
    }
    return;
  }
  // arrastando: as entradas soltas (os alvos), o caminho que vai sair, ou a linha até o mouse
  const a = arraste;
  for (const e of conexoesLivres("entradas")) {
    if (e.bloco === a.de.bloco) continue;
    const alvo = a.para && a.para.bloco === e.bloco && a.para.i === e.i;
    ctx.strokeStyle = alvo ? "#6ee7a8" : "rgba(110, 231, 168, 0.55)"; ctx.lineWidth = (alvo ? 4 : 2) / z;
    ctx.beginPath(); ctx.arc(e.k.p[0], e.k.p[1], (alvo ? 22 : 16) / z, 0, Math.PI * 2); ctx.stroke();
  }
  if (a.plano) {
    const cor = a.plano.livre ? "110, 231, 168" : "251, 191, 36";
    ctx.lineJoin = "round"; ctx.lineCap = "butt";
    ctx.beginPath(); a.plano.pontos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = `rgba(${cor}, 0.25)`; ctx.lineWidth = a.de.k.W; ctx.stroke();
    ctx.setLineDash([14 / z, 10 / z]); ctx.strokeStyle = `rgba(${cor}, 0.95)`; ctx.lineWidth = 3 / z; ctx.stroke(); ctx.setLineDash([]);
    ctx.lineCap = "round";
  } else {
    const [x, y] = pontoDoMais(a.de.k);
    ctx.setLineDash([10 / z, 8 / z]); ctx.strokeStyle = a.para ? "rgba(248, 113, 113, 0.95)" : "rgba(251, 146, 60, 0.9)"; ctx.lineWidth = 3 / z;
    ctx.beginPath(); ctx.moveTo(...a.de.k.p); ctx.lineTo(x, y); ctx.lineTo(...a.fim); ctx.stroke(); ctx.setLineDash([]);
  }
  // o texto ao lado do mouse
  const texto = !a.para ? "Solte numa entrada solta (verde)" : !a.plano ? "Não dá para ligar estas duas" : a.plano.livre ? "Solte para ligar" : "Passa por cima de outro bloco";
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const [sx, sy] = paraTela(...a.fim);
  ctx.font = `600 ${13 * dpr}px system-ui, sans-serif`;
  const lw = ctx.measureText(texto).width + 14 * dpr, bx = sx * dpr + 16 * dpr, by = sy * dpr + 12 * dpr;
  ctx.fillStyle = "rgba(20, 18, 34, 0.92)"; ctx.strokeStyle = "rgba(196, 181, 253, 0.7)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(bx, by, lw, 22 * dpr, 6 * dpr); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#ede9fe"; ctx.textBaseline = "middle"; ctx.fillText(texto, bx + 7 * dpr, by + 11 * dpr);
  ctx.restore();
}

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
    reanalisar();
  } else if (arraste && arraste.tipo === "alca") {
    for (const [id, f] of arraste.fotos) { const b = blocoPorId(id), v = JSON.parse(f); if (b) { b.x = v.x; b.y = v.y; b.params = v.params; } }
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
  const botaoDoBloco = podeMexer() ? botaoDoBlocoEm(sx, sy) : null;
  if (botaoDoBloco) { apertarBotaoDoBloco(botaoDoBloco); return; }
  const alca = podeMexer() ? alcaEm(sx, sy) : null;
  if (alca) {
    arraste = { tipo: "alca", alca, encaixes: mapaDeEncaixes(), ids: [...marcados], fotos: new Map([...marcados].map((id) => [id, JSON.stringify(blocoPorId(id))])),
                inicio: [wx, wy], valor: alca.param ? parametrosDoBloco(blocoPorId(alca.bloco).tipo, blocoPorId(alca.bloco).params)[alca.param] : 0 };
    return;
  }
  const mais = podeMexer() ? maisEm(sx, sy) : null;
  if (mais) { arraste = { tipo: "ligar", de: mais, fim: [wx, wy], para: null, plano: null, chave: "", lado: 0 }; return; }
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
  if (dedos.has(e.pointerId)) dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinca) { if (dedos.size >= 2) andarPinca(); return; }
  const r = tela.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  mouseNaTela = [sx, sy];
  const [wx, wy] = paraMundo(sx, sy);
  if (!arraste) {
    pairando = blocoEm(wx, wy);
    tela.style.cursor = botaoDoBlocoEm(sx, sy) ? "pointer" : alcaEm(sx, sy) ? "crosshair" : maisEm(sx, sy) ? "copy" : pairando !== null ? "move" : "";
    return;
  }
  if (arraste.tipo === "ligar") {
    arraste.fim = [wx, wy];
    // O PUXÃO (01/12, bug visto pelo usuário: puxava para a direita e a curva
    // saía para a esquerda): o lado para onde o mouse saiu do "+" (à direita
    // ou à esquerda de quem anda na saída) decide a 1ª curva. Voltando até o
    // "+", decide de novo
    const k = arraste.de.k, [mx, my] = pontoDoMais(k);
    if (Math.hypot(wx - mx, wy - my) * cam.zoom < 14) arraste.lado = 0;
    else if (!arraste.lado) {
      const lateral = (wx - mx) * -Math.sin(k.t) + (wy - my) * Math.cos(k.t);
      if (Math.abs(lateral) * cam.zoom >= 20) arraste.lado = Math.sign(lateral);
    }
    const para = entradaPerto(wx, wy, arraste.de.bloco), chave = para ? `${para.bloco}:${para.i}:${arraste.lado}` : "";
    if (chave !== arraste.chave) { arraste.chave = chave; arraste.para = para; arraste.plano = para ? planejarLigacao(arraste.de, para, arraste.lado) : null; }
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
    // Ímã: perto de uma conexão livre, o grupo gira e encaixa (os encaixes
    // ocupados entre os blocos parados não mudam durante o arrasto)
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
  if (arraste && arraste.tipo === "ligar") {
    const a = arraste;
    arraste = null;
    if (a.para && a.plano) criarLigacao(a.de, a.para, a.plano);
    else if (a.para) recado("Não dá para ligar estas duas só com Curvas e Retas: aproxime ou afaste um pouco os blocos.", "aviso");
    return;
  }
  // (o arrasto terminou: a pista completa, com o histórico)
  if (arraste && ((arraste.tipo === "mover" && arraste.moveu) || arraste.tipo === "alca")) { montagemPendente = false; reanalisar(); }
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
    window.removeEventListener("pointercancel", soltar);
    document.body.classList.remove("ed-soltando");
    // (pointercancel = o dedo rolou a barra das peças: não entra bloco)
    if (ev.type === "pointercancel") { if (novo) { rascunho.blocos = rascunho.blocos.filter((b) => b !== novo); marcados.clear(); reanalisar(); mostrarPainel(); } return; }
    if (!novo) { adicionarComClique(tipo); return; }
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
$("ed-ver-tudo-toque").addEventListener("click", () => { if (rascunho) verTudo(); });
// (durante um arraste: monta a pista sem passar pelo histórico)
function reanalisarRapido() { analise = montarPista(rascunho, { quantas: 1000, lados: false }); }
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
    // (só a MINIATURA do Afunilado vem com a entrada mais larga, para a forma
    // aparecer — pedido do usuário, 30/11; a peça de verdade segue quem vem antes)
    const g = geometriaDoBloco(peca.dataset.tipo, {}, 120, peca.dataset.tipo === "funil" ? 300 : null);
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
    const g0 = (((giroNaTela(b) % PASSO_DO_GIRO) + PASSO_DO_GIRO) % PASSO_DO_GIRO);
    if (!def.semGiro) campos.append(campo(b, { id: "giro", rotulo: "Giro", min: g0 - 180, max: g0 + 180, passo: PASSO_DO_GIRO, padrao: 0, unidade: "°" }));
    painel.append(campos);
    // CELULAR: cada barra vira um botão (nome e valor); tocar abre a barra
    // dela (uma por vez; continua aberta enquanto o mesmo bloco está escolhido)
    painel.classList.toggle("celular", ehCelular());
    if (ehCelular()) {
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
  const outros = analise.avisos.filter((a) => !a.livre);   // (as conexões soltas não entram na lista)
  if (!analise.erros.length && !outros.length) ul.append(elemento("li", "ok", "Pronta: dá para testar e salvar."));
  const item = (x, classe) => {
    const li = elemento("li", classe + (x.bloco !== undefined ? " clicavel" : ""), x.texto);
    if (x.bloco !== undefined) li.addEventListener("click", () => { marcados = new Set([x.bloco]); mostrarPainel(); });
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
// O giro como aparece no painel: a partir do GIRO_PADRAO (a peça como entra = 0°),
// de −180 a 180 (o guardado no bloco não muda: pistas e códigos continuam iguais)
function giroNaTela(b) {
  let g = ((b.params.giro || 0) - GIRO_PADRAO) % 360;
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
  "Tamanho": "resize", "Tamanho do tambor": "resize", "Direção da saída": "arrow-bear-right", "Velocidade das pás": "propeller",
  "Distância das pás à parede": "spacing-horizontal", "Tamanho do vão": "space", "Por onde entra": "crosshair",
  "Força": "bolt", "Força da batida": "bolt", "Área dos pedaços": "radar",
};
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
    const v = c.degraus ? valorDoDegrau(c, Number(faixa.value)) : Number(faixa.value) + (c.id === "giro" ? GIRO_PADRAO : 0);
    mudarParametro(b.id, c.id, v);
  });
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
  // (30/11: a direção vem da MESMA regra da física — antes a roleta, o funil
  // 3D e a saída do salão mostravam uma direção fixa errada, e onde duas zonas
  // se cruzavam saíam duas setas no mesmo ponto)
  const e = 110, direcao = direcoesDaPista(analise.pista), vistos = new Set();
  for (const z of analise.pista.zonas) {
    const xs = z.poligono.map((q) => q[0]), ys = z.poligono.map((q) => q[1]);
    for (let x = Math.ceil(Math.min(...xs) / e) * e; x <= Math.max(...xs); x += e) for (let y = Math.ceil(Math.min(...ys) / e) * e; y <= Math.max(...ys); y += e) {
      const chave = x + "," + y;
      if (vistos.has(chave) || !dentroDoPoligono(x, y, z.poligono)) continue;
      vistos.add(chave);
      const d = direcao(x, y);
      if (d && Number.isFinite(d.ux) && Number.isFinite(d.uy)) setas.push([x, y, d.ux, d.uy]);
    }
  }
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
  for (const c of p.canhoes || []) { const L = c.velocidade * 30 * c.duracao; if (ve(c.de[0] + c.dir[0] * L / 2, c.de[1] + c.dir[1] * L / 2, L / 2 + 200)) return true; }
  return false;
}
function precisaDesenhar(agora) {
  const a = arraste ? `${arraste.tipo}|${arraste.fim || ""}` : "";
  const chave = `${cam.x}|${cam.y}|${cam.zoom}|${tela.width}|${tela.height}|${[...marcados].join(",")}|${pairando}|${a}|${mouseNaTela}|${rascunho.tema}|${$("ed-setas").checked}|${travada}`;
  const mudou = chave !== ultimoDesenho.chave || analise !== ultimoDesenho.analise || agora - ultimoDesenho.quando > 250 || animacaoNaTela(analise && analise.pista);
  if (mudou) ultimoDesenho = { chave, quando: agora, analise };
  return mudou;
}
function quadro(agora = performance.now()) {
  if (!aberto || !rascunho || $("ed-construcao").hidden || $("editor").hidden) return;
  andarComAsTeclas(agora);
  if (montagemPendente) { montagemPendente = false; reanalisarRapido(); prepararSetas(); }
  if (!precisaDesenhar(agora)) { requestAnimationFrame(quadro); return; }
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
    desenharLigacao();
    if (setas.length) {
      // (de longe, uma seta a cada 2, 4, 8... pontos da grade, e maior: sempre
      // ~30 px na tela entre elas — antes a pista toda virava uma mancha amarela)
      const pulo = Math.pow(2, Math.max(0, Math.ceil(Math.log2(30 / (110 * cam.zoom))))), k = pulo;
      // (com contorno PRETO para destacar — pedido do usuário, 30/11; o caminho
      // é o mesmo, desenhado 2 vezes. Por cima de tudo da pista, inclusive dos
      // pontos de conexão; só as alças e os botões do bloco vêm depois)
      const grossura = Math.max(5, 3 / cam.zoom);   // (amarelo ~3 px na tela; contorno ~1 px de cada lado)
      ctx.beginPath();
      for (const [x, y, sx, sy, sempre] of setas) {
        if (pulo > 1 && !sempre && (Math.round(x / 110) % pulo || Math.round(y / 110) % pulo)) continue;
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
            const b = blocoPorId(ativa.bloco), cDef = b ? BLOCOS[b.tipo].params.find((x) => x.id === ativa.param) : null;
            const v0 = b ? parametrosDoBloco(b.tipo, b.params)[ativa.param] : null, v = cDef && cDef.degraus && v0 !== null && v0 !== undefined ? degrauDe(cDef, v0) : v0;
            const aqui = alcasAgora().find((x) => x.param === ativa.param && x.bloco === ativa.bloco) || ativa;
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
