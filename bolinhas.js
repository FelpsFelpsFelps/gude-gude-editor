// cima/bolinhas.js — o visual das BOLINHAS na corrida vista de cima.
//
// É o MESMO visual da corrida atual (corrida.js), copiado sem mudar nada:
//  - as skins (CORRIDA/skins/skinN.*) recortadas no círculo, sem distorcer, com
//    o fundo #11111B na parte transparente (decisão do usuário);
//  - sem imagem: a bolinha na cor da skin (CORES);
//  - a camada de luz (brilho, sombra, reflexo, aro e borda) por cima, sem girar;
//  - o brilho rosa da skin 5 (sub/membro).
// (copiado para não mexer na corrida atual enquanto a nova é testada; na
// troca, as duas passam a usar este arquivo)

export const CORES = { 1: "#60a5fa", 2: "#34d399", 3: "#fbbf24", 4: "#c084fc", 5: "#fe3867" };
export const FUNDO_DA_SKIN = "#11111b";

// (14/12: se a placa de vídeo cai, o navegador devolve estes desenhos VAZIOS
// ("contextrestored"): cada um se pinta de novo, senão as bolinhas sumiam)
const pintarSempre = (c, pintar) => { pintar(); c.addEventListener("contextrestored", pintar); };
const TAMANHO_DO_ADESIVO = 64;
export const adesivosDeCor = {};
for (const [skin, cor] of Object.entries(CORES)) {
  const c = document.createElement("canvas");
  c.width = c.height = TAMANHO_DO_ADESIVO;
  const g = c.getContext("2d"), r = TAMANHO_DO_ADESIVO / 2;
  pintarSempre(c, () => { g.fillStyle = cor; g.beginPath(); g.arc(r, r, r - 1, 0, Math.PI * 2); g.fill(); });
  adesivosDeCor[skin] = c;
}

// A camada de luz (idêntica à de corrida.js: luzDaBolinha)
const TAMANHO_DA_LUZ = 128;
export const luzDaBolinha = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = TAMANHO_DA_LUZ;
  const g = c.getContext("2d");
  const r = TAMANHO_DA_LUZ / 2, R = r - 1;
  pintarSempre(c, () => {
  g.clearRect(0, 0, c.width, c.height);
  g.save();
  g.beginPath(); g.arc(r, r, R, 0, Math.PI * 2); g.clip();
  const sombra = g.createRadialGradient(r * 0.78, r * 0.68, 0, r * 0.9, r * 0.82, R * 1.22);
  sombra.addColorStop(0, "rgba(0,0,0,0)"); sombra.addColorStop(0.55, "rgba(0,0,0,0)");
  sombra.addColorStop(0.82, "rgba(0,0,0,0.22)"); sombra.addColorStop(1, "rgba(0,0,0,0.5)");
  g.fillStyle = sombra; g.fillRect(0, 0, c.width, c.height);
  const baixo = g.createLinearGradient(0, r * 0.9, 0, r * 2);
  baixo.addColorStop(0, "rgba(0,0,0,0)"); baixo.addColorStop(1, "rgba(0,0,0,0.22)");
  g.fillStyle = baixo; g.fillRect(0, 0, c.width, c.height);
  g.save();
  g.translate(r * 0.8, r * 0.58); g.scale(1, 0.72);
  const brilho = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.62);
  brilho.addColorStop(0, "rgba(255,255,255,0.32)"); brilho.addColorStop(0.6, "rgba(255,255,255,0.1)"); brilho.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = brilho;
  g.beginPath(); g.arc(0, 0, R * 0.62, 0, Math.PI * 2); g.fill();
  g.restore();
  const ponto = g.createRadialGradient(r * 0.66, r * 0.5, 0, r * 0.66, r * 0.5, R * 0.17);
  ponto.addColorStop(0, "rgba(255,255,255,0.75)"); ponto.addColorStop(0.45, "rgba(255,255,255,0.35)"); ponto.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = ponto;
  g.beginPath(); g.arc(r * 0.66, r * 0.5, R * 0.17, 0, Math.PI * 2); g.fill();
  const aro = g.createLinearGradient(r * 0.4, r * 0.4, r * 1.7, r * 1.7);
  aro.addColorStop(0, "rgba(255,255,255,0)"); aro.addColorStop(0.6, "rgba(255,255,255,0)"); aro.addColorStop(1, "rgba(255,255,255,0.28)");
  g.strokeStyle = aro; g.lineWidth = 5;
  g.beginPath(); g.arc(r, r, R - 4.5, 0, Math.PI * 2); g.stroke();
  g.restore();
  g.strokeStyle = "rgba(0,0,0,0.45)"; g.lineWidth = 4;
  g.beginPath(); g.arc(r, r, R - 1.5, 0, Math.PI * 2); g.stroke();
  });
  return c;
})();

// O brilho da skin de sub/membro (o brilho no chão embaixo da bolinha 5): na
// COR DO NOME DO DONO (02/12, pedido do usuário; ajustável na aba Visual do
// painel — a página da corrida chama pintarBrilhoDeSub; o editor fica no rosa)
export const brilhoDeSub = document.createElement("canvas");
brilhoDeSub.width = brilhoDeSub.height = 128;
let corDoBrilhoDeSub = null;
export function pintarBrilhoDeSub(cor) {
  if (!/^#[0-9a-f]{6}$/i.test(cor) || cor === corDoBrilhoDeSub) return;
  corDoBrilhoDeSub = cor;
  const [r, gr, bl] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  const g = brilhoDeSub.getContext("2d");
  g.clearRect(0, 0, 128, 128);
  const halo = g.createRadialGradient(64, 64, 10, 64, 64, 64);
  halo.addColorStop(0, `rgba(${r},${gr},${bl},0.9)`); halo.addColorStop(0.4, `rgba(${r},${gr},${bl},0.35)`); halo.addColorStop(1, `rgba(${r},${gr},${bl},0)`);
  g.fillStyle = halo; g.fillRect(0, 0, 128, 128);
}
pintarBrilhoDeSub("#fe3867");
brilhoDeSub.addEventListener("contextrestored", () => { const cor = corDoBrilhoDeSub; corDoBrilhoDeSub = null; pintarBrilhoDeSub(cor); });

// As imagens das skins: a lista vem do programa (GET /corrida/estado, campo
// "skins": skin → "arquivo?v=versão"; só leitura, não muda nada na corrida)
const TAMANHO_DO_ADESIVO_COM_IMAGEM = 128;
export const adesivosDeImagem = {};
// (26/12) muda a cada imagem trocada ou tirada: o atlas das bolinhas (desenho.js) se
// refaz na hora — antes a imagem nova só aparecia quando o zoom mudava
export let versaoDasSkins = 0;
function adesivoDaImagem(imagem) {
  versaoDasSkins++;
  const c = document.createElement("canvas");
  c.width = c.height = TAMANHO_DO_ADESIVO_COM_IMAGEM;
  const g = c.getContext("2d"), r = TAMANHO_DO_ADESIVO_COM_IMAGEM / 2;
  const lado = Math.min(imagem.naturalWidth, imagem.naturalHeight);
  pintarSempre(c, () => {
    g.save();
    g.beginPath(); g.arc(r, r, r - 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = FUNDO_DA_SKIN; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = "high";
    g.drawImage(imagem, (imagem.naturalWidth - lado) / 2, (imagem.naturalHeight - lado) / 2, lado, lado, 0, 0, c.width, c.height);
    g.restore();
  });
  return c;
}
export async function carregarSkins() {
  let skins = {};
  try {
    const r = await fetch("/corrida/estado?desde=0&corrida=-1", { cache: "no-store" });
    skins = (await r.json()).skins || {};
  } catch (erro) { return 0; }
  const pedidos = Object.keys(CORES).map((skin) => new Promise((pronto) => {
    const arquivo = typeof skins[skin] === "string" ? skins[skin] : "";
    if (!arquivo) { pronto(); return; }
    const imagem = new Image();
    imagem.onload = () => { if (imagem.naturalWidth > 0) adesivosDeImagem[skin] = adesivoDaImagem(imagem); pronto(); };
    imagem.onerror = () => pronto();
    imagem.src = `/corrida/skins/${arquivo}`;
  }));
  await Promise.all(pedidos);
  return Object.keys(adesivosDeImagem).length;
}
// O adesivo de uma skin (a imagem, se carregou; senão, a cor)
export const adesivoDaSkin = (skin) => adesivosDeImagem[skin] || adesivosDeCor[skin] || adesivosDeCor[1];

// As skins mandadas pelo programa (a corrida de cima pergunta 2x por segundo:
// GET /corrida/estado, campo "skins"). Igual a usarImagensDasSkins de
// corrida.js: só pede de novo o que mudou. aoMudar(skin, endereço | "") avisa
// a página (a legenda do lobby mostra a mesma imagem).
const imagensPedidas = {};
export function usarSkins(skins, aoMudar = () => {}) {
  if (!skins || typeof skins !== "object") return;
  for (const skin of Object.keys(CORES)) {
    const arquivo = typeof skins[skin] === "string" ? skins[skin] : "";
    const endereco = arquivo ? `/corrida/skins/${arquivo}` : "";
    if (imagensPedidas[skin] === endereco) continue;
    imagensPedidas[skin] = endereco;
    if (!endereco) { delete adesivosDeImagem[skin]; aoMudar(skin, ""); continue; }
    const imagem = new Image();
    imagem.onload = () => {
      if (imagensPedidas[skin] !== endereco) return;
      if (imagem.naturalWidth > 0 && imagem.naturalHeight > 0) { adesivosDeImagem[skin] = adesivoDaImagem(imagem); aoMudar(skin, endereco); }
      else { delete adesivosDeImagem[skin]; aoMudar(skin, ""); }
    };
    imagem.onerror = () => { if (imagensPedidas[skin] !== endereco) return; delete adesivosDeImagem[skin]; aoMudar(skin, ""); };
    imagem.src = endereco;
  }
}
