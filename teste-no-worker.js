// TESTE no worker (03/12): remontar a parte da simulação que o desenho lê.
// O Worker transfere os buffers sem copiar. Cada bolinha continua sendo o mesmo
// objeto aqui, inclusive a que já cruzou a linha de chegada.
const JANELA_DE_PASSOS = 8;
const PRAZO_DA_RESPOSTA = 20_000;
const LISTAS = ["chegaram", "sairam", "quedas", "mortes", "choques"];

function aplicarRetrato(sim, m) {
  for (const k of ["passos", "tempo", "tempoDaLargada", "largou", "porteira", "pedacos"]) sim[k] = m[k];
  const { numeros, extras, eventos } = m;
  if ("gradeDosPisos" in m) sim.gradeDosPisos = m.gradeDosPisos;
  if (m.acao === "pronto") {
    const quantas = (numeros.length - 2 * sim.rotores.length - sim.caixas.length - sim.bumpers.length -
      sim.botoes.length - 4 * sim.portas.length) / 7;
    sim.bolinhas = Array.from({ length: quantas }, (_, id) => ({
      id, skin: 1 + (id % 5), corpo: { v: null, linvel() { return this.v; } }, x: 0, y: 0, g: 0, ax: 0, ay: 0, ag: 0,
      viva: true, chegou: false, noFreio: false, voo: null, tubo: null, quique: null, saiuDoCano: undefined, chegada: null, tempo: null,
    }));
  }
  let i = 0;
  for (const b of sim.bolinhas) {
    b.x = numeros[i++]; b.y = numeros[i++]; b.g = numeros[i++];
    b.ax = numeros[i++]; b.ay = numeros[i++]; b.ag = numeros[i++];
    const estado = numeros[i++]; b.viva = estado === 1 || estado === 3; b.chegou = estado === 2; b.noFreio = estado === 3;
    b.voo = b.tubo = b.quique = null; b.saiuDoCano = undefined;
  }
  for (const r of sim.rotores) { r.angulo = numeros[i++]; r.anterior = numeros[i++]; }
  for (const c of sim.caixas) { const p = numeros[i++]; c.quebrou = Number.isNaN(p) ? null : p; }
  for (const u of sim.bumpers) u.batida = numeros[i++];
  for (const b of sim.botoes) {
    const apertado = numeros[i++];
    b.apertado = Number.isNaN(apertado) ? null : apertado;
  }
  for (const p of sim.portas) {
    const inicio = numeros[i++], parou = numeros[i++];
    p.inicio = Number.isNaN(inicio) ? null : inicio;
    p.parou = Number.isNaN(parou) ? undefined : parou;
    p.deslize = numeros[i++];
    p.anterior = numeros[i++];
  }
  for (const { id, voo, tubo, quique, saiuDoCano, v } of extras) {
    const b = sim.bolinhas[id];
    // (o clarão do canhão compara por identidade com a peça da pista)
    if (voo) {
      voo.canhao = sim.pista.canhoes[voo.canhao] ?? null;
      if (voo.portal !== undefined) voo.portal = sim.pista.saidasDePortal[voo.portal];
      if (voo.azul !== undefined) voo.azul = sim.pista.portais[voo.azul];
      b.voo = voo;
    }
    b.corpo.v = v;
    if (tubo) { tubo.funil = sim.pista.funis[tubo.funil]; b.tubo = tubo; }
    b.quique = quique; b.saiuDoCano = saiuDoCano;
  }
  for (const { id, chegada, tempo } of eventos.chegaram || []) {
    const b = sim.bolinhas[id];
    b.chegada = chegada; b.tempo = tempo; sim.chegaram.push(b);
  }
  for (const id of eventos.sairam || []) sim.sairam.push(sim.bolinhas[id]);
  for (const k of LISTAS.slice(2)) {
    if (eventos[k]) sim[k].push(...eventos[k]);
  }
  if (m.barreiras) m.barreiras.forEach((b, j) => { sim.barreiras[j].caiu = b.caiu; sim.barreiras[j].batidas = b.batidas; });
}

// Ao sair do Testar, liberamos o mundo. O Worker fica vivo para reutilizar o Rapier.
let sessao;
function abrirSessao() {
  const worker = new Worker(new URL("./teste-worker.js", import.meta.url), { type: "module" });
  const estado = { worker, rodada: 0, atual: null, abertura: null, grade: undefined };
  function falhou(mensagem) {
    worker.terminate();
    if (sessao === estado) sessao = null;
    const atual = estado.atual;
    estado.atual = null;
    atual?.falhou(mensagem);
  }
  estado.falhou = falhou;
  worker.addEventListener("error", (e) => { e.preventDefault(); falhou(e.message); });
  worker.addEventListener("messageerror", () => falhou("O retrato do teste não abriu."));
  worker.addEventListener("message", ({ data: m }) => {
    const atual = estado.atual;
    if (!atual || m.rodada !== atual.rodada) return;
    if (m.acao === "falhou") { falhou(m.mensagem); return; }
    try { atual.receber(m); }
    catch (erro) { falhou(String(erro)); }
  });
  return estado;
}

export function abrirMotorDoTeste(pista, opcoes, aoFalhar, abertura = Symbol()) {
  const estado = sessao ??= abrirSessao();
  const { worker } = estado, rodada = ++estado.rodada;
  const sim = {
    pista, batalha: null, bolinhas: [], ...Object.fromEntries(LISTAS.map(k => [k, []])),
    rotores: (pista.rotores || []).map((r) => ({ ...r })),
    caixas: (pista.caixas || []).map(() => ({ quebrou: null })),
    bumpers: (pista.bumpers || []).map(() => ({ batida: 0 })),
    botoes: (pista.botoes || []).map(() => ({ apertado: null })),
    portas: (pista.portas || []).map(() => ({ inicio: null, deslize: 0, anterior: 0 })),
    barreiras: (pista.barreiras || []).map(() => ({ caiu: false, batidas: [] })),
  };
  const fila = new Map();
  let revisao = 0, pedidoAte = 0, abriu = false, fechou = false;
  let faltaPasso, pendente, temporizador;
  let resolver, rejeitar;
  const pronto = new Promise((ok, falha) => { resolver = ok; rejeitar = falha; });
  const motor = {
    sim, pronto, opcoes,
    adiantar(vezes = 1) {
      if (sim.largou) pedir(sim.passos + Math.max(JANELA_DE_PASSOS, Math.ceil(vezes * 2)));
    },
    avancar() {
      const alvo = sim.passos + 1;
      const m = fila.get(alvo);
      if (m) {
        aplicarRetrato(sim, m);
        fila.delete(alvo);
        return null;
      }
      if (fechou) return Promise.resolve(false);
      pedir(alvo);
      limitarEspera("A física em segundo plano não enviou o próximo passo.");
      return new Promise(ok => { faltaPasso = { alvo, ok }; });
    },
    largar() {
      if (!sim.largou) return pedirLargada();
    },
    esperarAcao() {
      return pendente?.pronto;
    },
    fechar(sair = false) {
      if (estado.atual?.rodada !== rodada) return;
      estado.atual = null;
      encerrar();
      resolver();
      if (sair) { estado.abertura = null; estado.grade = undefined; }
      worker.postMessage({ acao: "liberar", rodada, sair });
    },
  };
  function limitarEspera(mensagem, prazo = PRAZO_DA_RESPOSTA) {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      if (estado.atual?.rodada === rodada) estado.falhou(mensagem);
    }, prazo);
  }
  function encerrar() {
    clearTimeout(temporizador);
    fechou = true;
    fila.clear();
    faltaPasso?.ok(false);
    pendente?.ok(false);
  }
  function pedir(ate) {
    if (fechou || pendente || ate <= pedidoAte) return;
    pedidoAte = ate;
    worker.postMessage({ acao: "produzir", rodada, revisao, ate });
  }
  function pedirLargada() {
    if (fechou) return Promise.resolve(false);
    if (pendente) return pendente.pronto;
    if (faltaPasso) throw new Error("A ação deve ficar entre dois quadros do Testar.");
    fila.clear();
    pedidoAte = sim.passos;
    pendente = {};
    pendente.pronto = new Promise(ok => { pendente.ok = ok; });
    worker.postMessage({ acao: "largar", rodada, revisao: ++revisao });
    limitarEspera("A física em segundo plano não confirmou a largada.");
    return pendente.pronto;
  }
  function receber(m) {
    if (m.acao === "iniciou") {
      limitarEspera("A física em segundo plano não ficou pronta em 20 segundos.");
      return;
    }
    if (m.revisao !== revisao) return;
    if (m.acao === "pronto") {
      if ("gradeDosPisos" in m) estado.grade = m.gradeDosPisos;
      m.gradeDosPisos = estado.grade;
      aplicarRetrato(sim, m);
      abriu = true;
      clearTimeout(temporizador);
      resolver();
    } else if (m.acao === "acao") {
      aplicarRetrato(sim, m);
      clearTimeout(temporizador);
      const { ok } = pendente;
      pendente = null;
      motor.adiantar();
      ok(true);
    } else if (m.acao === "passo") {
      if (faltaPasso?.alvo === m.passos) {
        aplicarRetrato(sim, m);
        clearTimeout(temporizador);
        const { ok } = faltaPasso;
        faltaPasso = null;
        ok(true);
      } else fila.set(m.passos, m);
    }
  }
  estado.atual = {
    rodada, receber,
    falhou(mensagem) {
      encerrar();
      if (abriu) aoFalhar();
      else rejeitar(new Error(mensagem));
    },
  };
  // Só Recomeçar e as trocas de checkpoint na mesma abertura podem reutilizar
  // a pista e a grade. Ao voltar do editor, até o mesmo objeto pode ter mudado.
  const mudou = estado.abertura !== abertura;
  try {
    // Prazo separado para um Worker que nem acusa a chegada de "criar".
    limitarEspera("A física em segundo plano não iniciou a rodada.", 60_000);
    worker.postMessage({ acao: "criar", rodada, ...(mudou && { pista }), opcoes, enviarGrade: mudou || estado.grade === undefined });
    if (mudou) estado.grade = undefined;
    estado.abertura = abertura;
  } catch (erro) { estado.falhou(String(erro)); }
  return motor;
}
