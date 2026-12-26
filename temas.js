// temas.js — os TEMAS VISUAIS das pistas (só desenho: física, tamanhos e
// blocos não mudam). Cada pista do editor guarda o id do tema (campo "tema";
// a lista de ids válidos também está em TEMAS de pistas_personalizadas.py:
// manter as duas iguais). Pista sem tema (antigas e as originais): "classico".
//
// Usado pela corrida (corrida.js: fundo, paredes, pinos, campo de força e as
// prévias da seleção) e pelo editor (editor.js: a área de construção e a
// escolha do tema), para a prévia ser igual à corrida.

export const TEMA_PADRAO = "classico";

// terreno: a cor do CHÃO lá embaixo, em volta da pista (30/11: cada tema tem
// o seu chão visto de cima; no 3D ele ganha a textura do tema — ver
// texturaDoChaoDoTema em cima/desenho.js —, no editor 2D, no TESTE simples e
// nas miniaturas fica só esta cor, sem carregar nada pesado).
// fundo: degradê de cima para baixo (na tela). parede: [borda, miolo] (a
// borda é mais larga e dá o contraste com o fundo; brilho: um halo largo por
// baixo, só no Neon). pino: [miolo, aro]. campo: a cor do campo de força
// (r, g, b). grade: as linhas da grade do editor. enfeite: os detalhes do
// fundo (ver desenharFundo). listras (opcional, só o Natal): as paredes de
// bengala doce (ver desenharTopoDasParedes).
export const TEMAS = {
  classico: {   // (chão de planta técnica: "blueprint")
    nome: "Clássico", terreno: "#4f93e0", fundo: ["#0c2a5c", "#133a78"],
    parede: ["#7fa7e0", "#eef4ff"], pino: ["#9cc0f0", "#ffffff"],
    campo: "34, 211, 238", grade: "255, 255, 255", enfeite: "poeira",
  },
  vulcanico: {
    nome: "Vulcânico", terreno: "#3a130d", fundo: ["#1a1412", "#2b2320"],
    parede: ["#e2551b", "#5a4740"], pino: ["#6e5a51", "#f08a3c"],
    campo: "251, 146, 60", grade: "255, 190, 150", enfeite: "brasas",
  },
  gelo: {
    nome: "Neve", terreno: "#e4eef7", fundo: ["#6f9cc6", "#a9cbe8"],
    // (fundo claro: o miolo da parede é azul-escuro e a borda branca, para
    // a parede aparecer bem até com a pista toda na tela)
    parede: ["#f4fbff", "#123a63"], pino: ["#123a63", "#f4fbff"],
    campo: "10, 45, 90", grade: "10, 40, 80", enfeite: "neve",
  },
  floresta: {   // (o id continua "floresta": pistas salvas e códigos já usam)
    nome: "Jardim", terreno: "#3c7a2c", fundo: ["#6b4a2b", "#8a6a45"],
    parede: ["#3d2a14", "#e9dcc0"], pino: ["#c94f4f", "#ffd1d1"],
    campo: "163, 230, 53", grade: "200, 255, 200", enfeite: "vagalumes",
  },
  espacial: {
    nome: "Espacial", terreno: "#05040f", fundo: ["#04030b", "#0d0a22"],
    parede: ["#5b21b6", "#a5b4fc"], pino: ["#4338ca", "#c4b5fd"],
    campo: "129, 140, 248", grade: "200, 200, 255", enfeite: "estrelas",
  },
  neon: {
    nome: "Neon", terreno: "#03020a", fundo: ["#06060b", "#100a1c"],
    parede: ["#ff2bd6", "#5ff7ff"], brilho: "rgba(255, 43, 214, 0.28)", pino: ["#b6ff3b", "#f5ffd6"],
    campo: "255, 43, 214", grade: "255, 100, 230", enfeite: "grade",
  },
  praia: {
    nome: "Praia", terreno: "#e8cd93", fundo: ["#2a7f9e", "#43a6c4"],
    parede: ["#8a5a2b", "#fff4dc"], pino: ["#e86f4c", "#ffd9c2"],
    campo: "255, 255, 255", grade: "120, 80, 40", enfeite: "poeira",
  },
  // NATAL (02/12, pedido do usuário: "NEVE + verde escuro com vermelho"; escolhido
  // numa prévia — o "G": o verde liso parecia mesa de sinuca, o xadrez no piso
  // ficou feio). O chão é a neve do tema Neve; listras: as paredes de BENGALA
  // DOCE [cor, cor, tamanho do padrão: a listra tem 1/4 dele] (só no 3D: o
  // editor, o TESTE simples e as miniaturas usam a cor lisa).
  // INDISPONÍVEL (26/12, pedido do usuário): fora da lista de temas e as pistas novas
  // começam no Clássico; as pistas e os códigos que já usam continuam com ele. NÃO apagar
  // daqui, de TEMAS_1 (codigo.js) nem de pistas_personalizadas.py. Para voltar, tirar a marca.
  natal: {
    indisponivel: true, nome: "Natal", terreno: "#e8eef0", fundo: ["#0f4a2a", "#17603a"],
    parede: ["#ffffff", "#d62a2a"], pino: ["#d62a2a", "#ffffff"], listras: ["#d62a2a", "#ffffff", 72],
    campo: "230, 80, 80", grade: "255, 255, 255", enfeite: "neve",
  },
};
export const temaDe = (id) => TEMAS[id] || TEMAS[TEMA_PADRAO];

// ---------- Fundo (na tela, sem a câmera) ----------
// O degradê e os enfeites (bem leves, só para dar identidade). Os enfeites
// andam um pouco com a câmera (parece longe) e alguns se mexem sozinhos,
// devagar (pedido do usuário em 27/11: brasas, neve e vagalumes bem leves).
// Feitos uma vez (posições sorteadas com semente fixa: iguais em todas as
// páginas) e desenhados como pontinhos: quase não custam nada.
function sorteador(semente) {
  let s = semente >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const PONTOS = (() => {
  const r = sorteador(20261127);
  return Array.from({ length: 140 }, () => ({ x: r(), y: r(), t: r(), v: r() }));
})();
const AFASTA = 0.12;  // quanto os enfeites andam com a câmera (0 = parados, 1 = colados na pista)

// ctx: com a transformação da TELA (1 unidade = 1 px do canvas). w, h: tamanho
// do canvas. cam: {x, y, zoom} (pode faltar). agora: ms (anima os enfeites)
export function desenharFundo(ctx, tema, w, h, agora = 0, cam = null, escala = 1) {
  const degrade = ctx.createLinearGradient(0, 0, 0, h);
  degrade.addColorStop(0, tema.fundo[0]);
  degrade.addColorStop(1, tema.fundo[1]);
  ctx.fillStyle = degrade;
  ctx.fillRect(0, 0, w, h);
  const ox = cam ? -cam.x * cam.zoom * AFASTA * escala : 0, oy = cam ? -cam.y * cam.zoom * AFASTA * escala : 0;
  const s = agora / 1000;
  const lugar = (p, vx = 0, vy = 0) => [(((p.x * w + ox + vx * s) % w) + w) % w, (((p.y * h + oy + vy * s) % h) + h) % h];
  const tamanho = Math.max(1, escala);
  ctx.save();
  switch (tema.enfeite) {
    case "estrelas": {
      for (const p of PONTOS) {
        const [x, y] = lugar(p);
        ctx.globalAlpha = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(s * (0.6 + p.v * 1.6) + p.t * 6.3));
        ctx.fillStyle = p.v > 0.85 ? "#c7d2fe" : "#ffffff";
        const r = (p.v > 0.9 ? 1.6 : 0.9) * tamanho;
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
      break;
    }
    case "brasas": {
      for (const p of PONTOS.slice(0, 70)) {
        const [x, y] = lugar(p, 6 * Math.sin(s * 0.3 + p.t * 6), -(7 + p.v * 11) * tamanho);
        ctx.globalAlpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(s * 0.8 + p.t * 9));
        ctx.fillStyle = p.v > 0.6 ? "#fdba74" : "#f97316";
        const r = (1 + p.v * 1.6) * tamanho;
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
      break;
    }
    case "neve": {
      ctx.fillStyle = "#ffffff";
      for (const p of PONTOS.slice(0, 90)) {
        const [x, y] = lugar(p, 8 * Math.sin(s * 0.22 + p.t * 6), (6 + p.v * 9) * tamanho);
        ctx.globalAlpha = 0.35 + 0.35 * p.v;
        ctx.beginPath(); ctx.arc(x, y, (0.9 + p.v * 1.6) * tamanho, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case "vagalumes": {
      for (const p of PONTOS.slice(0, 40)) {
        const [x, y] = lugar(p, 12 * Math.sin(s * 0.16 + p.t * 6), 9 * Math.cos(s * 0.12 + p.v * 6));
        const luz = 0.5 + 0.5 * Math.sin(s * (0.3 + 0.35 * p.v) + p.t * 7);
        ctx.globalAlpha = 0.12 * luz;
        ctx.fillStyle = "#d9f99d";
        ctx.beginPath(); ctx.arc(x, y, 6 * tamanho, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.25 + 0.6 * luz;
        ctx.beginPath(); ctx.arc(x, y, 1.4 * tamanho, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case "grade": {
      // Linhas finas em grade (estilo "synthwave"), andando com a câmera
      const passo = 90 * tamanho;
      ctx.strokeStyle = `rgba(${tema.grade}, 0.07)`;
      ctx.lineWidth = tamanho;
      ctx.beginPath();
      for (let x = ((ox % passo) + passo) % passo; x < w; x += passo) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let y = ((oy % passo) + passo) % passo; y < h; y += passo) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
      break;
    }
    default: {  // poeira: pontinhos quase parados
      ctx.fillStyle = "#c8d4ee";
      for (const p of PONTOS.slice(0, 60)) {
        const [x, y] = lugar(p);
        ctx.globalAlpha = 0.07 + 0.1 * p.v;
        const r = (1 + p.v) * tamanho;
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
    }
  }
  ctx.restore();
}

// ---------- Paredes e pinos (com a câmera: unidades do mundo) ----------
// Desenha a borda (mais larga) e o miolo por cima. espessura: a da física
// (o desenho passa 1 px de cada lado, para a borda aparecer)
export function desenharParedes(ctx, tema, paredes, espessura, minimo = 0) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of paredes) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
  if (tema.brilho) {
    ctx.strokeStyle = tema.brilho;
    ctx.lineWidth = Math.max(espessura + 12, minimo * 3);
    ctx.stroke();
  }
  ctx.strokeStyle = tema.parede[0];
  ctx.lineWidth = Math.max(espessura + 2, minimo * 1.6);
  ctx.stroke();
  ctx.strokeStyle = tema.parede[1];
  ctx.lineWidth = Math.max(espessura - 2, minimo);
  ctx.stroke();
}
export function desenharPinos(ctx, tema, pinos, minimo = 0) {
  ctx.fillStyle = tema.pino[1];
  ctx.beginPath();
  for (const [x, y, r] of pinos) { const raio = Math.max(r, minimo); ctx.moveTo(x + raio, y); ctx.arc(x, y, raio, 0, Math.PI * 2); }
  ctx.fill();
  ctx.fillStyle = tema.pino[0];
  ctx.beginPath();
  for (const [x, y, r] of pinos) {
    const raio = Math.max(r, minimo) - Math.max(1.5, Math.max(r, minimo) * 0.22);
    if (raio <= 0) continue;
    ctx.moveTo(x + raio, y); ctx.arc(x, y, raio, 0, Math.PI * 2);
  }
  ctx.fill();
}
