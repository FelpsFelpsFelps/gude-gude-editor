// externo/externo.js — o EDITOR EXTERNO do GUDE GUDE (etapa 2, 30/11,
// pedido do usuário). É o site público, no GitHub Pages, onde o pessoal da
// live monta pistas e gera um CÓDIGO para mandar no canal das pistas, no Discord.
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
import { abrirEditor, caminhosDaPista, desenharCanhaoSimples, desenharChaoDaPista, desenharParedesDaPista, fazerCamadas, temMudancaSemCodigo } from "./editor.js";
import { ErroDeCodigo, TAMANHO_DO_AUTOR, TAMANHO_DO_NOME, codificar, lerPista, limparTexto } from "./codigo.js";
import { VERSAO_DO_JOGO } from "./versao.js";
import { distanciaNoCaminho, montarPista, podeTestar } from "./blocos.js";
import { PASSO, RAIO, alturaDoQuique, alturaNoAr, criarSimulacao, largar, liberar, lugaresNoCheckpoint, medidorDeVelocidade, mostrarVelocidade, ninguemSaiDoLugar, passo, TEMPO_DO_TESTE } from "./fisica.js";
import { VISUAL_PADRAO, criarDesenho, desenharBandeira, desenharBotoesEPortasSimples, desenharFaixasDaChegada, desenharFreiosSimples, desenharFunilSimples, desenharPortaisSimples, desenharQuadro, desenharSoltosSimples, esquecerDesenhosProntos, paletaDoTema } from "./desenho.js";
import { CORES } from "./bolinhas.js";
// (a física — Rapier, ~1,5 MB — só é baixada ao abrir o TESTE: o site abre mais rápido)
let RAPIER = null;

const $ = (id) => document.getElementById(id);
const el = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; };
const icone = (nome) => { const i = document.createElement("i"); i.className = `ti ti-${nome}`; i.setAttribute("aria-hidden", "true"); return i; };
const css = ([r, g, b], a = 1) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
document.documentElement.style.setProperty("--k", "1");

// LINKS PARA FORA (14/12, pedido do usuário), sempre em nova aba, para não
// perder a pista: "Pistas" (começo) e "Envie a pista" (janela do código, em
// modelo.html) = o canal das pistas no Discord; "Feedback" = o formulário.
// Endereço novo aqui = pôr também em ENDERECOS_OK de externo/conferir.py.
const LINK_DO_FEEDBACK = "https://forms.gle/x5JL2Qr3L1VgNf8E6";
function linkDeFora(endereco, classe, dica, ...partes) {
  const a = el("a", `link-botao ${classe}`.trim());
  Object.assign(a, { href: endereco, target: "_blank", rel: "noopener noreferrer", title: dica });
  a.append(...partes);
  return a;
}

// A FAIXA DA MARCA (14/12, pedido do usuário): "GUDE GUDE v… • FELPS •
// Discord • Feedback" fininha, colada no canto de baixo à direita, no
// editor (#ed-marca, embaixo da biblioteca) e no teste (#teste-marca). No
// começo não aparece (lá já tem os links e a versão).
for (const [onde, id] of [["ed-construcao", "ed-marca"], ["teste-externo", "teste-marca"]]) {
  const faixa = el("div", "faixa-da-marca"), enviar = $("codigo-enviar"), ponto = () => el("span", "ponto", "•");
  faixa.id = id;
  const link = (endereco, dica, ...partes) => { const a = linkDeFora(endereco, "", dica, ...partes); a.className = ""; return a; };
  faixa.append(el("span", "", `GUDE GUDE v${VERSAO_DO_JOGO}`), ponto(), el("span", "", "FELPS"), ponto(),
    link(enviar.href, enviar.title, enviar.querySelector(".icone-discord").cloneNode(true), "Discord"), ponto(),
    link(LINK_DO_FEEDBACK, "Abre o formulário de feedback", "Feedback"));
  $(onde).append(faixa);
}

// ---------- A tela inicial (no lugar de "Minhas pistas") ----------
function mostrarInicio(caixa, { nova, abrir }) {
  caixa.replaceChildren();
  const inicio = el("div", "ext-inicio");
  const subtitulo = el("p", "ext-subtitulo");
  subtitulo.append(icone("pencil"), document.createTextNode(" Editor de pistas"));   // (o lápis junto: pedido do usuário, 30/11)
  inicio.append(el("p", "ext-titulo", "GUDE GUDE"), subtitulo);
  const aviso = el("div", "ext-aviso");
  aviso.append(icone("alert-triangle"), el("span", "", "O Editor de GUDE GUDE não salva. Gere o código e guarde com você."));
  const botoes = el("div", "ext-botoes");
  const novaB = el("button", "principal"); novaB.append(icone("plus"), document.createTextNode(" Nova pista"));
  novaB.addEventListener("click", nova);
  const enviar = $("codigo-enviar");   // (o mesmo endereço e o mesmo ícone do "Envie a pista")
  botoes.append(novaB, linkDeFora(enviar.href, "", enviar.title, enviar.querySelector(".icone-discord").cloneNode(true), " Pistas ", icone("external-link")));
  const abrirCaixa = el("div", "ext-abrir");
  abrirCaixa.append(el("p", "ext-rotulo", "Abra um Código:"));
  const campo = el("textarea", "ext-campo");
  Object.assign(campo, { spellcheck: false, placeholder: "Cole o código aqui" });
  campo.setAttribute("aria-label", "Código da pista");
  const erro = el("p", "ext-erro", "");
  const abrirB = el("button", ""); abrirB.append(icone("folder-open"), document.createTextNode(" Abrir"));
  abrirB.addEventListener("click", () => {
    erro.textContent = "";
    try {
      const { pista } = lerPista(campo.value, { paraEditar: true });   // (03/12: maior que o campo abre; ajeitar para gerar o código)
      abrir(pista);
    } catch (e) {
      erro.textContent = e instanceof ErroDeCodigo ? e.message : "Esse código não abriu.";
    }
  });
  abrirCaixa.append(campo, abrirB, erro);
  inicio.append(aviso, botoes, abrirCaixa, linkDeFora(LINK_DO_FEEDBACK, "ext-feedback", "Abre o formulário de feedback", "Feedback ", icone("external-link")), el("p", "ext-versao", `GUDE GUDE v${VERSAO_DO_JOGO} • FELPS`));
  caixa.append(inicio);
}

// ---------- O TESTE COMPLETO (libera o Gerar código) ----------
// (26/12, pedido do usuário: "só gerar o código CASO tenham testado a pista com 300
// bolinhas DO COMEÇO AO FIM, sem checkpoints".) Vale quando larga do Começo com
// BOLINHAS_DO_TESTE_COMPLETO ou mais, pelo menos uma chega e ninguém mais corre: todas
// chegaram, caíram ou ficaram presas (na corrida o Apocalipse leva as presas). Qualquer
// velocidade ou visual vale. Mexeu nos blocos = testar de novo (o tema e o nome não contam;
// desfazer até a pista testada volta a valer). Só nesta página: o código não guarda isso.
const BOLINHAS_DO_TESTE_COMPLETO = 300;
const pistasTestadas = new Set();
const assinaturaDaPista = (p) => JSON.stringify([p.blocos, p.jogo || null]);
let aoTestarCompleto = null;
function faltaTestar(pista, testar) {
  if (pistasTestadas.has(assinaturaDaPista(pista))) return false;
  aoTestarCompleto = testar;
  $("falta-testar").hidden = false;
  $("falta-testar-ok").focus();
  return true;
}
$("falta-testar-ok").addEventListener("click", () => { $("falta-testar").hidden = true; if (aoTestarCompleto) aoTestarCompleto(); });
$("falta-testar-voltar").addEventListener("click", () => { $("falta-testar").hidden = true; });
$("falta-testar").addEventListener("keydown", (e) => { if (e.key === "Escape") $("falta-testar").hidden = true; });
function mostrarFimDoTeste(texto, bom = false) {
  const aviso = $("teste-fim");
  aviso.textContent = texto; aviso.classList.toggle("bom", bom); aviso.hidden = !texto;
}
// (chamada a cada passo do teste; as presas, só 1 vez por segundo de corrida)
function conferirTesteCompleto(sim) {
  if (teste.acabou || !sim.largou || noCheckpoint()) return;
  if (sim.chegaram.length + sim.sairam.length < sim.bolinhas.length && (sim.passos % 60 || !ninguemSaiDoLugar(sim))) return;
  teste.acabou = true;
  if (!sim.chegaram.length) mostrarFimDoTeste("Nenhuma bolinha chegou ao Final. Para gerar o código, pelo menos uma precisa chegar.");
  else if (sim.bolinhas.length < BOLINHAS_DO_TESTE_COMPLETO) mostrarFimDoTeste(`O teste acabou. Para gerar o código, teste com ${BOLINHAS_DO_TESTE_COMPLETO} bolinhas ou mais.`);
  else { pistasTestadas.add(assinaturaDaPista(teste.def)); mostrarFimDoTeste("Teste completo! Já dá para gerar o código.", true);
    // (o teste aberto pelo Gerar código volta sozinho e já pede o nome e o autor, 1 s depois
    // da última bolinha — pedido do usuário; saiu ou recomeçou antes = não abre)
    const vez = teste.vez;
    if (teste.def.completo) setTimeout(() => { if (vez === teste.vez && teste.rodando) { sairDoTeste(); $("ed-salvar").click(); } }, 1000);
  }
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
// A janela do nome da pista e do autor (antes de gerar o código). ok(nome,
// autor) devolve null (gerou) ou o erro, que aparece aqui
let aoConfirmarNomes = null;
function pedirNomes(atual, ok) {
  aoConfirmarNomes = ok;
  $("nomes-pista").value = atual.nome || ""; $("nomes-autor").value = atual.autor || "";
  conferirNomes();
  $("nomes-externo").hidden = false;
  ($("nomes-pista").value ? $("nomes-autor") : $("nomes-pista")).focus();
}
const limpo = (v) => v.replace(/\s+/g, " ").trim();
// LETRAS QUE NÃO PODEM, AVISADAS NA HORA (01/12, pedidos do usuário): a mesma
// regra do código de pista (limparTexto de codigo.js: letras, números e
// pontuação simples; sem emoji, invisível ou acento solto). O campo fica com a
// borda vermelha, aparece SÓ o que é permitido e o OK fica desabilitado até tirar
const PONTUACAO_QUE_PODE = `. , ! ? ' " ( ) - _ & : ; # + / @ *`;
function letrasQueNaoPodem(valor) {
  const ruins = [];
  for (const letra of valor.normalize("NFC")) {
    if (/\s/.test(letra) || limparTexto(letra, 2)) continue;
    const mostrar = /[\p{C}\p{M}\p{Z}]/u.test(letra) ? "(invisível)" : letra;
    if (!ruins.includes(mostrar)) ruins.push(mostrar);
  }
  return ruins;
}
function conferirNomes() {
  contarLetras();
  let ruim = false;
  for (const id of ["nomes-pista", "nomes-autor"]) {
    const ruins = letrasQueNaoPodem($(id).value).length > 0;
    $(id).classList.toggle("campo-com-erro", ruins);
    if (ruins) ruim = true;
  }
  $("nomes-erro").textContent = ruim ? `Use só letras, números e ${PONTUACAO_QUE_PODE}` : "";
  $("nomes-ok").disabled = ruim || !limpo($("nomes-pista").value) || !limpo($("nomes-autor").value);
}
function confirmarNomes() {
  const nome = limpo($("nomes-pista").value), autor = limpo($("nomes-autor").value);
  if (!nome || !autor) { $("nomes-erro").textContent = "Escreva o nome da pista e o seu nome."; return; }
  const erro = aoConfirmarNomes ? aoConfirmarNomes(nome, autor) : null;
  if (erro) { $("nomes-erro").textContent = erro; return; }
  $("nomes-externo").hidden = true;
}
$("nomes-pista").maxLength = TAMANHO_DO_NOME; $("nomes-autor").maxLength = TAMANHO_DO_AUTOR;
// CONTADOR DE LETRAS embaixo de cada campo (01/12, pedido do usuário): "12/40" e "5/25"
const contadoresDeLetras = {};
for (const [id, maximo] of [["nomes-pista", TAMANHO_DO_NOME], ["nomes-autor", TAMANHO_DO_AUTOR]]) {
  const c = document.createElement("span");
  c.className = "contador-ext";
  $(id).after(c);
  contadoresDeLetras[id] = () => {
    const n = [...$(id).value].length;
    c.textContent = `${n}/${maximo}`;
    c.classList.toggle("cheio", n >= maximo);
  };
}
const contarLetras = () => { for (const f of Object.values(contadoresDeLetras)) f(); };
for (const id of ["nomes-pista", "nomes-autor"]) {
  $(id).addEventListener("input", conferirNomes);
  $(id).addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); if (!$("nomes-ok").disabled) confirmarNomes(); } if (ev.key === "Escape") $("nomes-externo").hidden = true; });
}
$("nomes-ok").addEventListener("click", confirmarNomes);
$("nomes-voltar").addEventListener("click", () => { $("nomes-externo").hidden = true; });

// ---------- TESTE (física de verdade; SIMPLES ou 3D) ----------
let rapierPronto = null;
async function carregarRapier(vez) {
  if (!rapierPronto) {
    const { default: rapier } = await import("./rapier2d-compat-0.14.0.es.js");
    // Se saiu antes de init(), esta abertura nem inicia o Rapier.
    // Se init() já começou, a próxima abertura reaproveita a promessa.
    if (vez !== teste.vez) return;
    rapierPronto ??= rapier.init().then(() => { RAPIER = rapier; })
      .catch((e) => { rapierPronto = null; throw e; });
  }
  await rapierPronto;
}
const teste = { sim: null, motor: null, vez: 0, quadro: 0, pista: null, desenho: null, def: null, voltar: null, modo: "simples", velocidade: 1, acumulado: 0, ultimo: 0, cam: { x: 0, y: 0, zoom: 0.2 }, arraste: null };
const tela = $("teste-tela");
let ctx = tela.getContext("2d");
window.testeDoEditor = teste;   // (para conferir nos testes: só leitura)
const querWorker = new URLSearchParams(location.search).get("worker") === "1" && typeof Worker === "function";
let aberturaDoTeste, abrirMotorDoTeste;
// CHECKPOINT (01/12, igual ao do programa): com a bandeira do editor, o teste
// começa nela (500 bolinhas em fila, ou quantas a pessoa puser no campo; eram 30 até
// 26/12) e as bandeiras Início/Checkpoint, antes de largar,
// trocam onde começa; o teste roda também sem o Final. Parado até largar (lá não
// há porteira segurando).
// (o campo guarda um número para o Início e outro para o checkpoint; se não couberem
// todas entre a bandeira e o Começo, ele mostra quantas couberam)
const quantasPorLugar = { inicio: 300, checkpoint: 500 };   // (300 no Início: já vale como teste completo)
let campoMostra = { lugar: "inicio", valor: 300 };
function lerQuantas(campo, lugar) {
  const v = Math.round(Number(campo.value));
  if (v && v !== campoMostra.valor) quantasPorLugar[campoMostra.lugar] = Math.max(10, Math.min(1000, v));
  return quantasPorLugar[lugar];
}
function mostrarQuantas(campo, lugar, valor) {
  campo.value = valor; campoMostra = { lugar, valor };
  campo.title = valor < quantasPorLugar[lugar] ? `Só cabem ${valor} entre este checkpoint e o Começo` : "";
}
const noCheckpoint = () => teste.comeco >= 0 && !!(teste.checkpoints || [])[teste.comeco];   // (comeco: -1 = Início; 0, 1, 2 = o checkpoint)
function aoTestar(def, aoVoltar) {
  if (typeof globalThis.WebAssembly?.instantiate !== "function") return "este navegador não roda a física (sem WebAssembly). Abra o editor no Chrome ou no Safari.";
  const analise = montarPista(def, { quantas: 1000 });
  if (!podeTestar(analise)) return (analise.erros.find((e) => !e.semFinal) || analise.erros[0] || { texto: "A pista tem um problema." }).texto;
  teste.def = def; teste.pista = analise.pista; teste.voltar = aoVoltar; teste.desenho = null;
  teste.batalhaLocal = false;
  teste.checkpoints = (Array.isArray(def.checkpoints) ? def.checkpoints : []).filter((q) => Array.isArray(q)).slice(0, 3)
    .sort((a, b) => distanciaNoCaminho(analise.pista, a) - distanciaNoCaminho(analise.pista, b));   // (na ordem da pista)
  teste.comeco = teste.checkpoints.length ? 0 : -1;
  if (def.completo && lerQuantas($("teste-quantas"), "inicio") < BOLINHAS_DO_TESTE_COMPLETO) { quantasPorLugar.inicio = BOLINHAS_DO_TESTE_COMPLETO; mostrarQuantas($("teste-quantas"), "inicio", BOLINHAS_DO_TESTE_COMPLETO); }
  teste.erro = false;
  velocidadeNoTeste(1);
  teste.aceitouLento = false;   // (cada teste novo confere a lentidão de novo)
  if (querWorker) aberturaDoTeste = Symbol();
  $("teste-externo").hidden = false;
  retomarAviso3d();
  $("teste-nome").textContent = `TESTE · ${def.nome || "Pista sem nome"}`;
  try {
    ctx = tela.getContext("2d");
    ajustarTela();
    posicionarAvisosDoTeste();
    verPistaToda();
  } catch (e) { mostrarErroDoTeste(e, "preparar a tela"); return null; }
  recomecar();
  return null;
}
// O QUE O TESTE ESTÁ FAZENDO (02/12, pedido do usuário: no celular, aberto pelo
// app do Google, o teste ficava todo preto). Antes, enquanto a física (~1,5 MB)
// baixava, ou se ela falhava, nada era desenhado e não aparecia nenhum aviso.
// Agora a pista aparece na hora (sem bolinhas), com "Carregando a física…", e
// um erro vira uma mensagem na tela (com o motivo, para o usuário mandar).
// (SEGURANÇA, pedido do usuário: "pelo menos conseguir voltar" — todo aviso
// tem o botão Voltar ao editor, por cima de tudo; botoes = [[texto, ícone, ação]])
function situacaoDoTeste(texto, erro = false, botoes = []) {
  const caixa = $("teste-situacao");
  caixa.replaceChildren();
  if (texto) caixa.append(el("p", "", texto));
  if (texto && botoes.length) {
    const linha = el("div", "botoes-da-situacao");
    for (const [rotulo, nome, acao] of botoes) { const b = el("button", ""); b.append(icone(nome), document.createTextNode(" " + rotulo)); b.addEventListener("click", acao); linha.append(b); }
    caixa.append(linha);
  }
  caixa.classList.toggle("erro", !!erro); caixa.hidden = !texto;
}
const VOLTAR = ["Voltar ao editor", "arrow-back-up", () => sairDoTeste()];
const motivoDoErro = (e) => String((e && (e.message || e.name)) || e || "desconhecido").slice(0, 160);
function mostrarErroDoTeste(e, onde) {
  if (teste.erro) return;   // (só o primeiro: o mesmo erro a cada quadro não pisca)
  teste.erro = true;
  situacaoDoTeste(`O teste não conseguiu ${onde} neste navegador.\nTente "Recomeçar". Se continuar, abra o site no Chrome ou no Safari.\n(motivo: ${motivoDoErro(e)})`, true,
    [["Recomeçar", "refresh", () => recomecar(true)], VOLTAR]);
  console.error("TESTE:", e);
}
const SIM_VAZIO = { bolinhas: [], pedacos: [], rotores: [], caixas: null, porteira: false, passos: 0, largou: false, chegaram: [], sairam: [], tempo: 0 };
async function recomecar(manterCamera = false) {
  const vez = ++teste.vez;
  try { conferirCanvasDoTeste(); }
  catch (e) { teste.erro = false; mostrarErroDoTeste(e, "preparar a tela"); return; }
  // Recomeçar durante a carga herda o enquadramento pedido na abertura.
  if (!manterCamera) teste.enquadrar = true;
  teste.erro = false; teste.lentidao = 0;
  if (teste.pausouSozinho) { teste.pausouSozinho = false; pausarTeste(false); }   // (a pausa da lentidão não fica para o próximo teste)
  if (!RAPIER) $("teste-largar").disabled = true;   // (até a física chegar)
  if (!teste.rodando) { teste.rodando = true; teste.quadro = requestAnimationFrame(quadro); }   // (a pista já aparece enquanto a física carrega)
  let opcoes;
  if (querWorker) {
    // (a batalha roda na página só nesta abertura; falha do Worker vale pra sessão)
    if (teste.sim?.batalha) teste.batalhaLocal = true;
    const naPagina = teste.workerIndisponivel || teste.batalhaLocal;
    fecharMotorDoTeste(naPagina);
    if (!naPagina) {
      try {
        opcoes = opcoesDaSimulacaoDoTeste();
        await recomecarNoWorker(vez, opcoes);
        return;
      } catch (e) {
        if (vez !== teste.vez) return;
        fecharMotorDoTeste(true);
        teste.workerIndisponivel = true;
        console.warn("TESTE: a física em segundo plano falhou. Usando o modo normal.", e);
      }
    }
  }
  if (!RAPIER) {
    situacaoDoTeste("Carregando a física…");
    try { await carregarRapier(vez); }
    catch (e) {
      if (vez !== teste.vez) return;
      teste.enquadrar = false;
      mostrarErroDoTeste(e, "carregar a física");
      return;
    }
    if (vez !== teste.vez) return;
    teste.erro = false;   // (a tela pode ter voltado enquanto a física carregava)
  }
  situacaoDoTeste("");
  try { montarSimulacaoDoTeste(!teste.enquadrar, opcoes); }
  catch (e) { mostrarErroDoTeste(e, "montar a pista"); }
  teste.enquadrar = false;
}
function fecharMotorDoTeste(sair = false) {
  if (!teste.motor) return;
  const motor = teste.motor;
  teste.motor = teste.sim = null;
  motor.fechar(sair);
}
async function recomecarNoWorker(vez, opcoes) {
  $("teste-largar").disabled = true;
  situacaoDoTeste("Carregando a física…");
  abrirMotorDoTeste ??= (await import("./teste-no-worker.js")).abrirMotorDoTeste;
  if (vez !== teste.vez) return;
  const motor = abrirMotorDoTeste(teste.pista, opcoes, () => {
    if (teste.motor !== motor) return;
    teste.workerIndisponivel = true;
    teste.erro = false;
    mostrarErroDoTeste(new Error("A física em segundo plano parou. Recomeçar usa o modo normal."), "avançar a física");
  }, aberturaDoTeste);
  teste.motor = motor;
  await motor.pronto;
  if (vez !== teste.vez) return;
  teste.erro = false;
  situacaoDoTeste("");
  mostrarSimulacaoDoTeste(motor.sim, opcoes.lugares, !teste.enquadrar);
  teste.enquadrar = false;
}
function opcoesDaSimulacaoDoTeste() {
  const campo = $("teste-quantas"), lugar = noCheckpoint() ? "checkpoint" : "inicio";
  const quantas = lerQuantas(campo, lugar);
  const semente = 100000000 + Math.floor(Math.random() * 4194967295);
  const lugares = noCheckpoint() ? lugaresNoCheckpoint(teste.pista, teste.checkpoints[teste.comeco], quantas) : null;
  mostrarQuantas(campo, lugar, lugares ? lugares.length : quantas);
  return { quantas, semente, lugares };
}
function montarSimulacaoDoTeste(manterCamera, opcoes) {
  if (teste.sim) { liberar(teste.sim); teste.sim = null; }
  opcoes ??= opcoesDaSimulacaoDoTeste();
  const sim = criarSimulacao(RAPIER, teste.pista, opcoes);
  mostrarSimulacaoDoTeste(sim, opcoes.lugares, manterCamera);
}
function mostrarSimulacaoDoTeste(sim, lugares, manterCamera) {
  if (lugares && lugares.length && !manterCamera) {   // (a câmera nas bolinhas do checkpoint)
    const xs = lugares.map((q) => q[0]), ys = lugares.map((q) => q[1]), topo = $("teste-barra").getBoundingClientRect().bottom + 10;
    teste.cam.zoom = Math.min(innerWidth / (Math.max(...xs) - Math.min(...xs) + 1200), (innerHeight - topo) / (Math.max(...ys) - Math.min(...ys) + 1200));
    teste.cam.x = (Math.min(...xs) + Math.max(...xs)) / 2; teste.cam.y = (Math.min(...ys) + Math.max(...ys)) / 2 - (topo / 2) / teste.cam.zoom;
  }
  sim.bolinhas.forEach((b, i) => { b.skin = 1 + (i % 5); });   // (só as cores: sem imagens)
  teste.acabou = false; mostrarFimDoTeste("");
  teste.sim = sim; teste.largou = false; teste.acumulado = 0; teste.ultimo = performance.now();
  $("teste-largar").disabled = false;
}
function sairDoTeste() {
  teste.rodando = false;
  teste.vez++;
  cancelAnimationFrame(teste.quadro);
  teste.quadroPendente = null;
  fecharMotorDoTeste(true);
  if (teste.sim) { liberar(teste.sim); teste.sim = null; }
  situacaoDoTeste("");
  $("teste-externo").hidden = true;
  clearTimeout(tempoDoAviso3d);
  // A próxima abertura monta outra pista e outro desenho. O editor já pode
  // devolver os anteriores ao coletor, inclusive as sombras do 3D.
  teste.desenho = teste.pista = teste.def = teste.checkpoints = null;
  const voltar = teste.voltar; teste.voltar = null;
  if (voltar) voltar();
}
$("teste-largar").addEventListener("click", () => {
  if (!teste.sim || teste.sim.largou) return;
  if (teste.motor) {
    $("teste-largar").disabled = true;
    largarNoWorker(teste.motor);
  } else {
    largar(teste.sim);
    $("teste-largar").disabled = true;
  }
});
async function largarNoWorker(motor) {
  // A largada entra depois do quadro que já começou.
  try {
    // (se ele falhar, o quadroNoWorker avisa; a largada vale mesmo assim)
    if (teste.quadroPendente) await teste.quadroPendente.catch(() => {});
    if (teste.motor === motor) await motor.largar();
    else if (teste.sim === motor.sim && !teste.motor) largar(teste.sim);
  } catch (e) {
    if (teste.motor === motor) mostrarErroDoTeste(e, "largar");
  }
}
$("teste-recomecar").addEventListener("click", () => recomecar(true));   // (Recomeçar não mexe na câmera)
$("teste-voltar").addEventListener("click", sairDoTeste);
function escolherModoDoTeste(modo) {
  teste.modo = modo;
  for (const b of document.querySelectorAll("[data-modo]")) b.classList.toggle("escolhido", b.dataset.modo === modo);
}
for (const b of document.querySelectorAll("[data-modo]")) {
  b.addEventListener("click", () => {
    escolherModoDoTeste(b.dataset.modo);
    if (teste.sim && teste.erro && !(teste.motor && teste.workerIndisponivel)) { teste.erro = false; situacaoDoTeste(""); }   // (trocou o visual: tenta desenhar de novo)
    if (teste.modo === "3d") mostrarAviso3d(); else esconderAviso3d();
  });
}
// O aviso do 3D: aparece ao escolher o 3D, fecha no X ou sozinho em 30 s
let tempoDoAviso3d = 0, aviso3dAte = 0;
function mostrarAviso3d(texto = "O 3D pode ficar pesado. Se travar, volte para o 2D.") {
  const aviso = $("teste-aviso-3d");
  aviso.querySelector("span").textContent = texto;
  aviso.style.top = ($("teste-barra").getBoundingClientRect().bottom + 10) + "px";   // (logo abaixo da barra, que no celular tem 2 linhas)
  aviso.hidden = false;
  posicionarAvisosDoTeste();
  clearTimeout(tempoDoAviso3d);
  aviso3dAte = performance.now() + 30000;
  tempoDoAviso3d = setTimeout(esconderAviso3d, 30000);
}
function retomarAviso3d() {
  if (!aviso3dAte) return;
  // (o tempo do aviso continua contando enquanto está no editor)
  const falta = aviso3dAte - performance.now();
  if (falta > 0) tempoDoAviso3d = setTimeout(esconderAviso3d, falta);
  else esconderAviso3d();
}
function esconderAviso3d() { clearTimeout(tempoDoAviso3d); aviso3dAte = 0; $("teste-aviso-3d").hidden = true; posicionarAvisosDoTeste(); }
$("teste-aviso-fechar").addEventListener("click", esconderAviso3d);
// a câmera: arrastar move, a rodinha aproxima, V mostra a pista toda
// A TELA OU O 3D FALHOU (14/12, PR #16 do fork raiomarco): o navegador pode
// tirar o canvas (pouca memória, muito comum em celular e navegador de app).
// Antes o teste ficava preto e insistia a cada quadro. Agora avisa, para de
// desenhar e, quando o navegador devolve a tela ("contextrestored"), continua
// sozinho de onde estava; o 3D que falha volta para o 2D com aviso.
function conferirCanvasDoTeste() {
  if (!ctx || ctx.isContextLost?.()) throw new Error("o navegador tirou a tela do teste");
}
tela.addEventListener("contextrestored", () => {
  // (as imagens prontas foram junto; de novo 1 s depois: cada tela volta na sua hora)
  const refazer = () => { teste.desenho = null; camadasDoTeste = fazerCamadas(); esquecerDesenhosProntos(); };
  refazer(); setTimeout(refazer, 1000);
  if ($("teste-externo").hidden || !teste.pista || !teste.erro) return;
  if (teste.motor && teste.workerIndisponivel) return;
  if (!teste.sim) { recomecar(!teste.enquadrar); return; }
  teste.erro = false; teste.acumulado = 0; teste.ultimo = performance.now();
  situacaoDoTeste("");
  try { ajustarTela(); } catch (e) { mostrarErroDoTeste(e, "preparar a tela"); }
});
function ajustarTela() {
  conferirCanvasDoTeste();
  const dpr = Math.min(2, window.devicePixelRatio || 1);   // (no máximo 2x: desempenho no celular)
  tela.width = Math.max(1, Math.round(innerWidth * dpr)); tela.height = Math.max(1, Math.round(innerHeight * dpr));
}
window.addEventListener("resize", () => {
  if ($("teste-externo").hidden) return;
  try { ajustarTela(); posicionarAvisosDoTeste(); } catch (e) { mostrarErroDoTeste(e, "redimensionar a tela"); }
});
// (o ZOOM tem um limite para longe: metade do que mostra a pista toda — antes dava
// para afastar sem fim e a pista sumia; pedido do usuário, 30/11)
function zoomDaPistaToda() {
  const topo = $("teste-barra").getBoundingClientRect().bottom + 10, w = innerWidth, h = innerHeight - topo;
  const { x1, y1, x2, y2 } = caixaDoChao(teste.pista);
  return Math.min(w / (x2 - x1 + 200), h / (y2 - y1 + 200));
}
const zoomMinimoDoTeste = () => (teste.pista ? Math.min(0.5, zoomDaPistaToda() * 0.5) : 0.02);
function verPistaToda() {
  // (a caixa de TODO o chão da pista)
  const topo = $("teste-barra").getBoundingClientRect().bottom + 10, w = innerWidth, h = innerHeight - topo;
  const c = caixaDoChao(teste.pista);
  teste.cam.x = (c.x1 + c.x2) / 2; teste.cam.y = (c.y1 + c.y2) / 2 - (topo / 2) / Math.max(0.01, Math.min(w / (c.x2 - c.x1 + 200), h / (c.y2 - c.y1 + 200)));
  teste.cam.zoom = Math.min(w / (c.x2 - c.x1 + 200), h / (c.y2 - c.y1 + 200));
}
// Só os pisos entram nesta caixa. A câmera e o tamanho da tela mudam
// durante o teste, mas o chão é o mesmo até montar outra pista.
const caixasDoChao = new WeakMap();
function caixaDoChao(pista) {
  const pronta = caixasDoChao.get(pista);
  if (pronta) return pronta;
  let n = 0;
  for (const piso of pista.pisos) n += piso.length;
  // Acima de 64 mil pontos, conserve o limite de argumentos do navegador.
  if (n > 64000) {
    const pts = pista.pisos.flat();
    return { x1: Math.min(...pts.map((p) => p[0])), y1: Math.min(...pts.map((p) => p[1])), x2: Math.max(...pts.map((p) => p[0])), y2: Math.max(...pts.map((p) => p[1])) };
  }
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const piso of pista.pisos) for (const [x, y] of piso) {
    x1 = Math.min(x1, x); y1 = Math.min(y1, y);
    x2 = Math.max(x2, x); y2 = Math.max(y2, y);
  }
  const caixa = { x1, y1, x2, y2 };
  caixasDoChao.set(pista, caixa);
  return caixa;
}
// (toque: dois dedos = pinça para o zoom, como no editor)
const dedosDoTeste = new Map();
let pincaDoTeste = null;
const medirPinca = () => { const [a, b] = [...dedosDoTeste.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
tela.addEventListener("pointerdown", (e) => {
  tela.setPointerCapture(e.pointerId);
  if (e.pointerType === "touch") {
    dedosDoTeste.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedosDoTeste.size >= 2) { teste.arraste = null; pincaDoTeste = medirPinca(); return; }
  }
  teste.arraste = { sx: e.clientX, sy: e.clientY, x: teste.cam.x, y: teste.cam.y };
});
const soltarDoTeste = (e) => {
  const a = teste.arraste;
  dedosDoTeste.delete(e.pointerId); if (dedosDoTeste.size < 2) pincaDoTeste = null; teste.arraste = null;
  // (clique sem arrastar numa BANDEIRA, antes de largar: escolhe onde começa)
  if (e.type === "pointerup" && a && Math.hypot(e.clientX - a.sx, e.clientY - a.sy) < 6) {
    const b = bandeiraNoTeste(e.clientX, e.clientY);
    // (sem mexer na câmera — pedido do usuário: "clicar na bandeira não deve dar zoom")
    if (b !== null && b !== teste.comeco) { teste.comeco = b; recomecar(true); }
  }
};
tela.addEventListener("pointercancel", soltarDoTeste);
tela.addEventListener("pointermove", (e) => {
  if (dedosDoTeste.has(e.pointerId)) dedosDoTeste.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pincaDoTeste) {
    if (dedosDoTeste.size < 2) return;
    const p = medirPinca(), f = p.d / pincaDoTeste.d, mx = p.cx - innerWidth / 2, my = p.cy - innerHeight / 2;
    const novo = Math.max(zoomMinimoDoTeste(), Math.min(4, teste.cam.zoom * f));
    teste.cam.x += mx / teste.cam.zoom - mx / novo - (p.cx - pincaDoTeste.cx) / novo;
    teste.cam.y += my / teste.cam.zoom - my / novo - (p.cy - pincaDoTeste.cy) / novo;
    teste.cam.zoom = novo; pincaDoTeste = p;
    return;
  }
  if (!teste.arraste) return;
  teste.cam.x = teste.arraste.x - (e.clientX - teste.arraste.sx) / teste.cam.zoom;
  teste.cam.y = teste.arraste.y - (e.clientY - teste.arraste.sy) / teste.cam.zoom;
});
tela.addEventListener("pointerup", soltarDoTeste);
tela.addEventListener("wheel", (e) => {
  e.preventDefault();
  const mx = e.clientX - innerWidth / 2, my = e.clientY - innerHeight / 2;
  const novo = Math.max(zoomMinimoDoTeste(), Math.min(4, teste.cam.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
  teste.cam.x += mx / teste.cam.zoom - mx / novo; teste.cam.y += my / teste.cam.zoom - my / novo;
  teste.cam.zoom = novo;
}, { passive: false });
// A engrenagem do TESTE: pausar, câmera lenta, pista toda (só a página: a física não muda)
function pausarTeste(valor = !teste.pausado) {
  teste.pausado = valor;
  const b = document.querySelector('[data-teste="pausar"]');
  b.classList.toggle("ligado", valor);
  b.querySelector("i").className = "ti " + (valor ? "ti-player-play" : "ti-player-pause");
  b.querySelector(".texto").textContent = valor ? "Resumir" : "Pausar";
  $("teste-pausada").hidden = !valor;
  posicionarAvisosDoTeste();
}
// VELOCIDADE (26/12): 1x, 2x, 4x e 8x — botões na barra ou teclas 1 a 4
const VELOCIDADES = [1, 2, 4, 8], medidor = medidorDeVelocidade();
function velocidadeNoTeste(valor) {
  teste.velocidade = valor; medidor.zerar();
  if (teste.lenta) lentaNoTeste(false);
  for (const b of document.querySelectorAll("[data-velocidade]")) { const sim = Number(b.dataset.velocidade) === valor; b.classList.toggle("escolhido", sim); b.setAttribute("aria-pressed", sim); }
}
for (const b of document.querySelectorAll("[data-velocidade]")) b.addEventListener("click", () => velocidadeNoTeste(Number(b.dataset.velocidade)));
function lentaNoTeste(valor = !teste.lenta) {
  teste.lenta = valor; medidor.zerar();
  document.querySelector('[data-teste="lenta"]').classList.toggle("ligado", valor);
  $("teste-lenta").hidden = !valor;
  posicionarAvisosDoTeste();
}
// Os símbolos da pausa e da câmera lenta EM CIMA, como na corrida (03/12,
// pedido do usuário): logo abaixo da barra (no celular ela tem mais linhas)
// e, com o aviso do 3D aberto, abaixo dele
function posicionarAvisosDoTeste() {
  let embaixo = $("teste-barra").getBoundingClientRect().bottom;
  const aviso = $("teste-aviso-3d");
  if (!aviso.hidden) embaixo = Math.max(embaixo, aviso.getBoundingClientRect().bottom);
  $("teste-avisos").style.top = (embaixo + 10) + "px";
  $("teste-ritmo").style.top = (embaixo + 10 + ($("teste-pausada").hidden && $("teste-lenta").hidden ? 0 : 56)) + "px";
}
$("botao-gaveta").addEventListener("click", () => { $("controles").hidden = !$("controles").hidden; });
document.querySelector('[data-teste="pausar"]').addEventListener("click", () => pausarTeste());
document.querySelector('[data-teste="lenta"]').addEventListener("click", () => lentaNoTeste());
document.querySelector('[data-teste="toda"]').addEventListener("click", () => verPistaToda());
$("teste-centralizar").addEventListener("click", () => verPistaToda());
window.addEventListener("keydown", (e) => {
  if ($("teste-externo").hidden) return;
  // (Espaço: antes da largada = LARGAR; depois = pausar — pedido do usuário, 30/11)
  if (e.key === " ") {
    e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (teste.sim && !teste.sim.largou && !$("teste-largar").disabled) $("teste-largar").click();
    else if (teste.sim || !teste.motor) pausarTeste();   // (com o Worker remontando a pista, não pausa a próxima corrida)
  }
  else if (e.ctrlKey || e.metaKey || e.altKey) return;   // (26/12: Ctrl+C, Ctrl+V... são do navegador)
  else if (/^[1-4]$/.test(e.key) && !(e.target instanceof Element && e.target.matches("input"))) velocidadeNoTeste(VELOCIDADES[e.key - 1]);
  else if (e.key === "c" || e.key === "C") lentaNoTeste();
  else if (e.key === "Tab") { e.preventDefault(); $("controles").hidden = !$("controles").hidden; }
  else if (e.key === "v" || e.key === "V" || e.key === "Home") verPistaToda();
  else if (e.key === "Escape") sairDoTeste();
});
function quadro(agora) {
  if (!teste.rodando) return;
  if (!teste.erro && teste.motor && teste.sim) return quadroNoWorker(agora);
  // (com erro na tela não tenta de novo a cada quadro: Recomeçar, trocar o visual ou a tela voltar tentam)
  if (!teste.erro) try { conferirCanvasDoTeste(); desenharQuadroDoTeste(agora); } catch (e) { mostrarErroDoTeste(e, "desenhar a pista"); }
  if (teste.rodando) teste.quadro = requestAnimationFrame(quadro);
}
async function quadroNoWorker(agora) {
  const { quadro: id, vez } = teste;
  try {
    conferirCanvasDoTeste();
    teste.quadroPendente = desenharQuadroDoWorker(agora);
    await teste.quadroPendente;
  } catch (e) {
    if (vez === teste.vez) mostrarErroDoTeste(e, "desenhar a pista");
  } finally {
    if (teste.rodando && teste.quadro === id) {
      teste.quadroPendente = null;
      teste.quadro = requestAnimationFrame(quadro);
    }
  }
}
// (26/12, pedido do usuário: "um aviso ao invés de pausar só por travar um pouco": a
// física lenta mostra o aviso e a velocidade de verdade (mostrarVelocidade). Só pausa
// sozinho quando a página quase não responde: mais de 0,5 s por quadro EM MÉDIA)
function medirLentidao(ms) {
  teste.lentidao = (teste.lentidao || 0) * 0.8 + ms * 0.2;
  if (teste.aceitouLento || teste.pausado || teste.lentidao < 500) return;
  pausarTeste(true); teste.pausouSozinho = true;
  situacaoDoTeste("A física está lenta demais neste navegador, então o teste pausou.\nDiminua as bolinhas, ou abra o site no Chrome ou no Safari.", false,
    [["Continuar devagar", "player-play", () => { teste.aceitouLento = true; teste.pausouSozinho = false; situacaoDoTeste(""); pausarTeste(false); }], VOLTAR]);
}
function desenharQuadroDoTeste(agora) {
  if (!teste.sim) {   // (a física ainda carregando: só a pista, sem bolinhas)
    if (teste.pista) { const dpr = Math.min(2, window.devicePixelRatio || 1); desenharSimples(SIM_VAZIO, 0, dpr, agora); desenharBandeirasDoTeste(SIM_VAZIO, dpr); }
    return;
  }
  const sim = teste.sim;
  {
    // passo fixo (como na corrida): até 4 passos por quadro (vezes a VELOCIDADE; antes de largar, sempre 1x)
    const vezes = teste.lenta ? 0.2 : sim.largou ? teste.velocidade : 1;
    // (pausado: não anda; câmera lenta: 20% do tempo, como na corrida)
    const dt = teste.pausado ? 0 : ((agora - teste.ultimo) / 1000) * vezes;
    teste.acumulado = Math.min(teste.acumulado + dt, PASSO * 4 * Math.max(1, vezes));
    teste.ultimo = agora;
    // (TEMPO MÁXIMO DA FÍSICA POR QUADRO, 02/12: num celular fraco cada passo
    // pode demorar muito; com até 4 por quadro a página travava — tela preta e
    // nenhum botão respondia. Agora para em ~25 ms: o teste fica em câmera
    // lenta, mas a tela e os botões continuam respondendo. Os passos são os
    // mesmos, só mais devagar.)
    const inicio = performance.now();
    let passos = 0;
    while (teste.acumulado >= PASSO) {
      if (sim.largou || !noCheckpoint()) { passo(sim); conferirTesteCompleto(sim); }
      teste.acumulado -= PASSO; passos++;
      if (performance.now() - inicio > TEMPO_DO_TESTE) { teste.acumulado = 0; break; }
    }
    medirLentidao(performance.now() - inicio);
    if (teste.pausado || !sim.largou) medidor.zerar();
    mostrarVelocidade(medidor.quadro(agora, passos), vezes, $("teste-real"), $("teste-lentidao"));
    pintarQuadroDoTeste(sim, agora, teste.cam);
  }
}
async function desenharQuadroDoWorker(agora) {
  const { sim, motor, modo } = teste;
  const cam = { ...teste.cam }, { width, height } = tela;
  const acao = motor.esperarAcao();
  if (acao && !await acao) return;
  if (teste.sim !== sim) return;
  if (sim.batalha) {
    await continuarBatalhaNaPagina(sim, motor, sim.passos);
    if (teste.sim === sim && !teste.motor) desenharQuadroDoTeste(agora);
    return;
  }

  // O relógio da página continua escolhendo quantos passos entram no quadro.
  const vezes = teste.lenta ? 0.2 : sim.largou ? teste.velocidade : 1;
  const dt = teste.pausado ? 0 : ((agora - teste.ultimo) / 1000) * vezes;
  teste.acumulado = Math.min(teste.acumulado + dt, PASSO * 4 * Math.max(1, vezes));
  teste.ultimo = agora;
  const inicio = performance.now();
  let passos = 0;
  while (teste.acumulado >= PASSO) {
    if (sim.largou || !noCheckpoint()) {
      const anterior = sim.passos;
      const espera = motor.avancar();
      if (espera && !await espera) return;
      if (teste.sim !== sim) return;
      if (sim.batalha) {
        await continuarBatalhaNaPagina(sim, motor, anterior);
        if (teste.sim !== sim || teste.motor) return;
        desenharQuadroDoTeste(agora);
        return;
      }
      conferirTesteCompleto(sim);
    }
    teste.acumulado -= PASSO; passos++;
    if (performance.now() - inicio > TEMPO_DO_TESTE) { teste.acumulado = 0; break; }
  }
  motor.adiantar(vezes);
  medirLentidao(performance.now() - inicio);
  if (teste.pausado || !sim.largou) medidor.zerar();
  mostrarVelocidade(medidor.quadro(agora, passos), vezes, $("teste-real"), $("teste-lentidao"));
  if (modo !== teste.modo || width !== tela.width || height !== tela.height) return;
  conferirCanvasDoTeste();
  pintarQuadroDoTeste(sim, agora, cam);
}
// O controlador da batalha tem funções e precisa dos corpos do Rapier.
// Reproduz só os passos já exibidos, com a mesma semente e a mesma largada.
// Os passos adiantados pelo Worker ainda não fazem parte desta corrida.
async function continuarBatalhaNaPagina(sim, motor, passos) {
  const vez = teste.vez;
  await carregarRapier(vez);
  if (vez !== teste.vez || teste.motor !== motor) return;
  const local = criarSimulacao(RAPIER, teste.pista, motor.opcoes);
  const partida = sim.largou ? Math.round(sim.tempoDaLargada / PASSO) : -1;
  try {
    for (let i = 0; i < passos; i++) {
      if (i === partida) largar(local);
      passo(local);
    }
    if (partida === passos) largar(local);
  } catch (e) { liberar(local); throw e; }
  local.bolinhas.forEach((b, i) => { b.skin = sim.bolinhas[i].skin; });
  local.batalha = sim.batalha;
  motor.fechar(true);
  teste.motor = null;
  teste.batalhaLocal = true;
  delete sim.choques; delete sim.mortes;   // (podem ter vindo do passo adiantado; os que já valiam estão em local)
  Object.assign(sim, local);
  if (teste.desenho) teste.desenho.simDosChoques = null;   // (as bolinhas agora são outros objetos)
}
function pintarQuadroDoTeste(sim, agora, cam) {
  const fracao = teste.acumulado / PASSO, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (teste.modo === "3d") {
    try {
      if (!teste.desenho) teste.desenho = criarDesenho(teste.pista, { ...VISUAL_PADRAO, tema: teste.pista.tema });
      teste.desenho.numerosDosBotoes = true;   // (o teste do editor: com os números do Botão e Porta)
      teste.desenho.limparSuperficie = !!teste.motor;
      desenharQuadro(teste.desenho, ctx, cam, tela.width, tela.height, dpr, sim, fracao, agora);
    } catch (e) {
      conferirCanvasDoTeste();   // (foi a tela inteira que caiu? então não é o 3D)
      teste.desenho = null;
      escolherModoDoTeste("simples");
      tela.width = tela.width;   // (limpa o recorte e o que o quadro que falhou deixou pela metade)
      mostrarAviso3d(`Continuando em 2D: o 3D falhou neste navegador. (motivo: ${motivoDoErro(e)})`);
      console.error("TESTE 3D:", e);
    }
  }
  if (teste.modo === "simples") desenharSimples(sim, fracao, dpr, agora, cam);
  desenharBandeirasDoTeste(sim, dpr, cam);
  // (o placar: só ícone + número; o nome de cada um fica na dica)
  $("teste-chegaram").textContent = sim.chegaram.length;
  $("teste-cairam").textContent = sim.sairam.length;
  const t = sim.largou ? Math.max(0, sim.tempo - (sim.tempoDaLargada || 0)) : 0;
  $("teste-tempo").textContent = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
}
function bandeirasDoTeste(sim) {
  if (!(teste.checkpoints || []).length || !sim || sim.largou) return [];
  const q = teste.pista.porteira, v = teste.pista.vistaDaLargada, inicio = q ? [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2] : v ? [(v.x1 + v.x2) / 2, (v.y1 + v.y2) / 2] : [0, 0];
  return [{ qual: -1, p: inicio, nome: "Início", acesa: teste.comeco < 0 }, ...teste.checkpoints.map((p, i) => ({ qual: i, p, nome: String(i + 1), acesa: teste.comeco === i }))];
}
const naTelaDoTeste = (x, y, cam = teste.cam) => [(x - cam.x) * cam.zoom + innerWidth / 2, (y - cam.y) * cam.zoom + innerHeight / 2];
function desenharBandeirasDoTeste(sim, dpr, cam) {
  const lista = bandeirasDoTeste(sim);
  if (!lista.length) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const b of lista) { const [sx, sy] = naTelaDoTeste(...b.p, cam); desenharBandeira(ctx, sx, sy, b.acesa ? (b.qual < 0 ? "#22c55e" : "#f59e0b") : "rgba(148, 163, 184, 0.75)", b.nome, b.acesa); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function bandeiraNoTeste(cx, cy) {
  for (const b of bandeirasDoTeste(teste.sim || (teste.motor && SIM_VAZIO))) { const [sx, sy] = naTelaDoTeste(...b.p); if (cx >= sx - 12 && cx <= sx + 70 && cy >= sy - 70 && cy <= sy + 10) return b.qual; }
  return null;
}
// SIMPLES: o mesmo jeito do editor (sem sombra, sem relevo) + as bolinhas
let camadasDoTeste = fazerCamadas();
function desenharSimples(sim, fracao, dpr, agora, cam = teste.cam) {
  const p = teste.pista, paleta = paletaDoTema(p.tema), z = cam.zoom * dpr, w = tela.width, h = tela.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = css(paleta.terreno); ctx.fillRect(0, 0, w, h);
  ctx.setTransform(z, 0, 0, z, w / 2 - cam.x * z, h / 2 - cam.y * z);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  // TESTE LEVE (03/12, pedido do usuário: "bem leve para PCs mais fracos"): o chão
  // e as paredes vêm PRONTOS, como no editor (fazerCamadas/caminhosDaPista em
  // editor.js) — antes o chão era montado 2 vezes por quadro (pintar e recortar
  // o turbo) e as paredes pintadas de novo a cada quadro
  const caminhos = caminhosDaPista(p), camadas = camadasDoTeste(p, paleta, p.tema, cam.zoom, dpr, agora);
  if (camadas) { ctx.drawImage(camadas.chao, camadas.x, camadas.y, camadas.w, camadas.h); ctx.lineJoin = "round"; ctx.lineCap = "round"; }
  else desenharChaoDaPista(ctx, caminhos, paleta);
  const segundos = agora / 1000;
  // (o turbo só aparece onde tem pista: recortado pelo chão — pedido do usuário, 30/11)
  const noChao = p.turbos.length || p.freios.length;
  if (noChao) { ctx.save(); ctx.clip(caminhos.pisos); }
  for (const t of p.turbos) {
    ctx.fillStyle = "rgba(245, 158, 11, 0.40)";
    ctx.beginPath(); t.poligono.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(...t.origem); ctx.rotate(t.angulo);
    ctx.fillStyle = "rgba(245, 158, 11, 0.95)";
    const ande = (segundos * 60) % 40;
    for (let x = 14 + ande - 40; x < t.comprimento - 18; x += 40) { if (x < 6) continue; ctx.beginPath(); ctx.moveTo(x, -12); ctx.lineTo(x + 14, 0); ctx.lineTo(x, 12); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  desenharFreiosSimples(ctx, p);   // (o FREIO: por cima do turbo, como na corrida)
  if (noChao) ctx.restore();
  if (camadas) ctx.drawImage(camadas.paredes, camadas.x, camadas.y, camadas.w, camadas.h);
  else desenharParedesDaPista(ctx, caminhos, paleta, 1.5 / cam.zoom);
  // BUMPER e CAIXA: a caixa só até quebrar; depois, os pedaços (como a física)
  const inteiras = (p.caixas || []).filter((_, i) => !sim.caixas || !sim.caixas[i] || sim.caixas[i].quebrou === null);
  desenharSoltosSimples(ctx, { bumpers: p.bumpers, caixas: inteiras }, paleta, cam.zoom, false);
  // PORTAL (02/12): o Azul e o Rosa como no editor, sem a seta do Rosa (ela é só para montar)
  desenharPortaisSimples(ctx, p, cam.zoom, segundos, null, false);
  // BOTÃO + PORTA (07/12): a porta escorrega com a física
  desenharBotoesEPortasSimples(ctx, p, cam.zoom, sim, fracao);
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
  if (p.chegada) desenharFaixasDaChegada(ctx, p.chegada, p.chegadaAtras);
  if (sim.porteira && p.porteira) { ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(p.porteira[0], p.porteira[1]); ctx.lineTo(p.porteira[2], p.porteira[3]); ctx.stroke(); }
  // as bolinhas (só a cor de cada uma); as do CANHÃO, no ar, por cima de
  // tudo, um pouco maiores e com a sombra no chão
  // (as do chão JUNTAS POR COR: um preenchimento por cor, não um por bolinha —
  // 03/12, teste leve; quem está no pulinho vem por cima, com a sombra)
  const voando = [], pulando = [], porCor = new Map();
  for (const b of sim.bolinhas) {
    if (!b.viva || b.tubo) continue;
    const x = b.ax + (b.x - b.ax) * fracao, y = b.ay + (b.y - b.ay) * fracao;
    if (b.voo) { voando.push([b, x, y]); continue; }
    // (o pulinho de quem bateu forte e a parede segurou: sombra no chão, bolinha em cima)
    const hq = b.quique ? alturaDoQuique(sim, b, fracao) * 0.9 : 0;
    if (hq) { pulando.push([b, x, y, hq]); continue; }
    const cor = CORES[b.skin] || CORES[1];
    let g = porCor.get(cor);
    if (!g) porCor.set(cor, (g = new Path2D()));
    g.moveTo(x + RAIO, y); g.arc(x, y, RAIO, 0, Math.PI * 2);
  }
  for (const [cor, g] of porCor) { ctx.fillStyle = cor; ctx.fill(g); }
  for (const [b, x, y, hq] of pulando) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)"; ctx.beginPath(); ctx.arc(x, y, RAIO, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = CORES[b.skin] || CORES[1];
    ctx.beginPath(); ctx.arc(x, y - hq, RAIO, 0, Math.PI * 2); ctx.fill();
  }
  for (const [b, x, y] of voando) {
    const { h, arco } = alturaNoAr(sim, b, fracao), f = Math.min(1, arco / Math.max(1, b.voo.altura || 120));
    const sobe = h * 0.9;   // (a altura da física: canhão, pulinho da parede ou queda depois de um choque no ar)
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)"; ctx.beginPath(); ctx.arc(x, y, RAIO, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = CORES[b.skin] || CORES[1];
    ctx.beginPath(); ctx.arc(x, y - sobe, RAIO * (1 + 0.3 * f), 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- Começar ----------
// (os limites do nome e do autor são os do código)
$("ed-nome").maxLength = TAMANHO_DO_NOME;
$("ed-autor-campo").maxLength = TAMANHO_DO_AUTOR;
// O VOLTAR do celular (ou do navegador) não sai do site sem querer (30/11):
// fecha o que estiver aberto, um por vez — janela do nome, código, TESTE,
// lista de temas, a pista (como o botão Início: com mudança sem código, o 1º
// voltar pede confirmação e o 2º sai) — e só no começo sai do site.
history.replaceState({ gude: "base" }, "");
history.pushState({ gude: "guarda" }, "");
window.addEventListener("popstate", () => {
  const ficar = () => history.pushState({ gude: "guarda" }, "");
  if (!$("falta-testar").hidden) { $("falta-testar").hidden = true; ficar(); return; }
  if (!$("nomes-externo").hidden) { $("nomes-externo").hidden = true; ficar(); return; }
  if (!$("codigo-externo").hidden) { $("codigo-externo").hidden = true; ficar(); return; }
  if (!$("teste-externo").hidden) { sairDoTeste(); ficar(); return; }
  if (!$("ed-temas").hidden) { $("ed-temas").hidden = true; ficar(); return; }
  if (!$("ed-construcao").hidden) { $("ed-sair").click(); ficar(); return; }
  history.back();   // (no começo: sai do site de verdade)
});
abrirEditor({ externo: true, aoMostrarInicio: mostrarInicio, aoGerarCodigo: gerarCodigo, aoPedirNomes: pedirNomes, faltaTestar, aoTestar, aoSair: () => {} });
// fechar a página com mudança sem código gerado: o navegador pergunta antes
window.addEventListener("beforeunload", (e) => { if (temMudancaSemCodigo()) { e.preventDefault(); e.returnValue = ""; } });
