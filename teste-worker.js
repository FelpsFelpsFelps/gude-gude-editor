// TESTE no worker (03/12): o Rapier e o passo de verdade moram aqui. A página
// manda quanto tempo cabe no quadro e recebe só o que dá para desenhar.
import { assinatura, criarSimulacao, derrubarBlocos, DURACAO_DO_QUIQUE, largar, liberar, passo } from "./fisica.js";

let sim, pista, rapierPronto, pedido;
const enviados = { chegaram: 0, sairam: 0, quedas: 0, mortes: 0 };

function retrato(dados, primeiro = false, cortou = false) {
  const tamanho = 7 * sim.bolinhas.length + 2 * sim.rotores.length + sim.caixas.length + sim.bumpers.length;
  const numeros = dados?.length === tamanho ? dados : new Float64Array(tamanho);
  const extras = [], eventos = {};
  let i = 0;
  for (const b of sim.bolinhas) {
    numeros[i++] = b.x; numeros[i++] = b.y; numeros[i++] = b.g;
    numeros[i++] = b.ax; numeros[i++] = b.ay; numeros[i++] = b.ag;
    numeros[i++] = b.viva ? 1 : b.chegou ? 2 : 0;
    const { voo, tubo, quique, saiuDoCano } = b;
    const pulinho = quique && sim.passos - quique.passo < DURACAO_DO_QUIQUE ? quique : null;
    const saiu = sim.passos - saiuDoCano < 15 ? saiuDoCano : undefined;
    if (b.viva && (voo || tubo || pulinho || saiu !== undefined)) {
      // A previsão de pouso do 3D usa a velocidade do voo após o choque.
      const v = voo?.livre && !voo.portal ? b.corpo.linvel() : null;
      extras.push({
        id: b.id, quique: pulinho, saiuDoCano: saiu, v,
        voo: voo && { ...voo, canhao: sim.canhoes.indexOf(voo.canhao),
          portal: voo.portal ? sim.pista.saidasDePortal.indexOf(voo.portal) : undefined,
          azul: voo.azul ? sim.pista.portais.indexOf(voo.azul) : undefined },
        tubo: tubo && { ...tubo, funil: sim.funis.indexOf(tubo.funil) },
      });
    }
  }
  for (const r of sim.rotores) { numeros[i++] = r.angulo; numeros[i++] = r.anterior; }
  for (const c of sim.caixas) numeros[i++] = c.quebrou ?? NaN;
  for (const u of sim.bumpers) numeros[i++] = u.batida;

  for (const lista of Object.keys(enviados)) {
    const itens = sim[lista];
    if (itens && itens.length > enviados[lista]) {
      eventos[lista] = itens.slice(enviados[lista]);
      enviados[lista] = itens.length;
    }
  }
  // (as chegadas do desenho usam as MESMAS bolinhas do retrato, na ordem
  // da linha de chegada; nunca mandar o corpo do Rapier junto)
  if (eventos.chegaram) eventos.chegaram = eventos.chegaram.map(({ id, chegada, tempo }) => ({ id, chegada, tempo }));
  if (eventos.sairam) eventos.sairam = eventos.sairam.map(({ id }) => id);

  const pedacos = [];
  for (const { corpo, forma, x, y, ax, ay, g, inicio, cai, caiu, sumiu } of sim.pedacos) {
    if (sim.passos - (caiu ?? sumiu ?? sim.passos) < 40) {
      pedacos.push({ corpo: corpo ? true : null, forma, x, y, ax, ay, g, inicio, cai, caiu, sumiu });
    }
  }
  // (03/12) Só os clarões que ainda aparecem precisam atravessar o Worker.
  const { passos, tempo, tempoDaLargada, largou } = sim;
  const totalDeChoques = sim.choques?.length ?? 0;
  const choques = [];
  for (let i = totalDeChoques - 1; i >= 0; i--) {
    const choque = sim.choques[i];
    if ((passos - choque.passo) / 60 > 0.35) break;
    choques.push(choque);
  }
  choques.reverse();
  const queda = cortou ? {
    blocosCaidos: sim.blocosCaidos,
    pecasCaidas: Object.fromEntries(["rotores", "caixas", "bumpers"].map(k => [k, sim[k].map(p => !!p.caiu)])),
  } : {};
  postMessage({
    acao: primeiro ? "pronto" : "retrato", rodada: pedido.rodada, passos, tempo, tempoDaLargada, largou, porteira: !!sim.porteira,
    numeros, extras, eventos, pedacos, choques, totalDeChoques, ...queda,
    ...((cortou || (primeiro && pedido.enviarGrade !== false)) && { gradeDosPisos: sim.gradeDosPisos }),
  }, [numeros.buffer]);
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.acao === "criar") {
      pedido = m;
      if (m.pista) pista = m.pista;
      // Mantém só a pista mais recente. Opções e geometria da mensagem
      // ficam disponíveis para a criação, mesmo se ela esperar pelo Wasm.
      rapierPronto ??= import("./rapier2d-compat-0.14.0.es.js").then(async ({ default: rapier }) => {
        await rapier.init();
        return rapier;
      });
      const rapier = await rapierPronto;
      if (pedido !== m) return;
      if (sim) liberar(sim);
      for (const lista of Object.keys(enviados)) enviados[lista] = 0;
      sim = criarSimulacao(rapier, pista, m.opcoes);
      retrato(null, true);
      return;
    }
    if (!pedido || m.rodada !== pedido.rodada) return;
    if (m.acao === "liberar") {
      pedido = null;
      if (sim) liberar(sim);
      sim = null;
    } else if (m.acao === "avancar" && sim) {
      // (a largada entra na fila entre os passos de antes e os de depois)
      let corte = 0;
      for (let i = 0; i <= m.passos; i++) {
        if (i === m.largarDepois) largar(sim);
        while (m.cortes?.[corte]?.depois === i) {
          derrubarBlocos(sim, new Set(m.cortes[corte++].ids));
        }
        if (i < m.passos) passo(sim);
      }
      retrato(m.numeros, false, corte > 0);
    } else if (m.acao === "assinatura" && sim) {
      postMessage({ acao: "assinatura", rodada: pedido.rodada, passos: sim.passos, assinatura: assinatura(sim) });
    }
  } catch (erro) {
    postMessage({ acao: "falhou", rodada: m.rodada, mensagem: String(erro) });
  }
};
