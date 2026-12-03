// TESTE no worker (03/12): remontar a parte da simulação que o desenho lê.
// O buffer vai e volta sem cópia. Cada bolinha continua sendo o mesmo
// objeto aqui, inclusive a que já cruzou a linha de chegada.
function aplicarRetrato(sim, m) {
  for (const k of ["passos", "tempo", "tempoDaLargada", "largou", "porteira", "pedacos", "totalDeChoques"]) sim[k] = m[k];
  const { numeros, extras, eventos } = m;
  if ("gradeDosPisos" in m) sim.gradeDosPisos = m.gradeDosPisos;
  if (m.blocosCaidos) {
    sim.blocosCaidos = m.blocosCaidos;
    for (const k of ["rotores", "caixas", "bumpers"]) {
      sim[k].forEach((peca, i) => { peca.caiu = m.pecasCaidas[k][i]; });
    }
  }
  if (m.acao === "pronto") {
    const quantas = (numeros.length - 2 * sim.rotores.length - sim.caixas.length - sim.bumpers.length) / 7;
    sim.bolinhas = Array.from({ length: quantas }, (_, id) => ({
      id, skin: 1 + (id % 5), corpo: { v: null, linvel() { return this.v; } }, x: 0, y: 0, g: 0, ax: 0, ay: 0, ag: 0,
      viva: true, chegou: false, voo: null, tubo: null, quique: null, saiuDoCano: undefined, chegada: null, tempo: null,
    }));
  }
  let i = 0;
  for (const b of sim.bolinhas) {
    b.x = numeros[i++]; b.y = numeros[i++]; b.g = numeros[i++];
    b.ax = numeros[i++]; b.ay = numeros[i++]; b.ag = numeros[i++];
    const estado = numeros[i++]; b.viva = estado === 1; b.chegou = estado === 2;
    b.voo = b.tubo = b.quique = null; b.saiuDoCano = undefined;
  }
  for (const r of sim.rotores) { r.angulo = numeros[i++]; r.anterior = numeros[i++]; }
  for (const c of sim.caixas) { const p = numeros[i++]; c.quebrou = Number.isNaN(p) ? null : p; }
  for (const u of sim.bumpers) u.batida = numeros[i++];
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
  if (m.choques) sim.choques = m.choques;
  for (const k of ["quedas", "mortes"]) {
    if (eventos[k]) sim[k].push(...eventos[k]);
  }
}

let sessao;
function abrirSessao() {
  const worker = new Worker(new URL("./teste-worker.js", import.meta.url), { type: "module" });
  const estado = { worker, rodada: 0, atual: null, pista: null, grade: undefined };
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

export function abrirMotorDoTeste(pista, opcoes, aoFalhar) {
  const estado = sessao ??= abrirSessao();
  const { worker } = estado, rodada = ++estado.rodada;
  const sim = {
    pista, bolinhas: [], chegaram: [], sairam: [], quedas: [], mortes: [], choques: [],
    rotores: (pista.rotores || []).map((r) => ({ ...r })),
    caixas: (pista.caixas || []).map(() => ({ quebrou: null })),
    bumpers: (pista.bumpers || []).map(() => ({ batida: 0 })),
  };
  let numeros, emVoo = 0, naFila = 0, largarDepois = null, podeMandar = false, abriu = false;
  let cortes = [];
  let ultimoPasso = -1, ultimaFracao = 0;
  let resolver, rejeitar;
  const pronto = new Promise((ok, falha) => { resolver = ok; rejeitar = falha; });
  const motor = {
    sim, pronto, largou: false,
    avancar(passos) {
      // Se a física atrasou, guarda só mais um lote de até 4. Sem fila
      // crescendo para sempre nem pulo de número de passo.
      naFila = Math.min(4, naFila + passos);
      mandar();
    },
    largar() {
      if (motor.largou) return;
      motor.largou = true;
      largarDepois = naFila;
      mandar();
    },
    derrubarBlocos(ids) {
      // Executa após os passos que já estavam na fila, no mesmo lote.
      if (!ids.size) return;
      cortes.push({ depois: naFila, ids: [...ids] });
      mandar();
    },
    fracao(resto, lenta) {
      // O desenho já usa o passo anterior e o atual do retrato. Dá mais
      // um passo de folga para ele voltar (a 20%, só 1/5 de passo).
      const f = Math.max(0, Math.min(1, resto + emVoo + naFila - (lenta ? 0.2 : 1)));
      ultimaFracao = ultimoPasso === sim.passos ? Math.max(f, ultimaFracao) : f;
      ultimoPasso = sim.passos;
      return ultimaFracao;
    },
    fechar() {
      if (estado.atual?.rodada !== rodada) return;
      estado.atual = null;
      resolver();
      worker.postMessage({ acao: "liberar", rodada });
    },
  };
  function mandar() {
    if (estado.atual?.rodada !== rodada || !podeMandar || (!naFila && largarDepois === null && !cortes.length)) return;
    podeMandar = false;
    emVoo = naFila;
    worker.postMessage({ acao: "avancar", rodada, passos: naFila, largarDepois, numeros, ...(cortes.length && { cortes }) }, [numeros.buffer]);
    naFila = 0; largarDepois = null;
    cortes = [];
  }
  function receber(m) {
    if (m.acao === "pronto") {
      if ("gradeDosPisos" in m) estado.grade = m.gradeDosPisos;
      m.gradeDosPisos = estado.grade;
    }
    aplicarRetrato(sim, m);
    numeros = m.numeros; emVoo = 0; podeMandar = true;
    if (m.acao === "pronto") { abriu = true; resolver(); }
    mandar();
  }
  estado.atual = {
    rodada, receber,
    falhou(mensagem) {
      if (abriu) aoFalhar();
      else rejeitar(new Error(mensagem));
    },
  };
  // A mesma pista montada mantém a preparação no Worker. O desenho também
  // reaproveita a grade recebida no primeiro retrato dessa pista.
  const mudou = estado.pista !== pista;
  try {
    worker.postMessage({ acao: "criar", rodada, ...(mudou && { pista }), opcoes, enviarGrade: mudou || estado.grade === undefined });
    if (mudou) estado.grade = undefined;
    estado.pista = pista;
  } catch (erro) { estado.falhou(String(erro)); }
  return motor;
}
