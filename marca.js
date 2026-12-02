// externo/marca.js — liga o MODO EXTERNO do editor (cima/editor.js).
// Precisa ser o PRIMEIRO import do externo.js: os módulos rodam na ordem em
// que são importados, e o editor lê esta marca quando carrega.
globalThis.EDITOR_EXTERNO = true;

// NAVEGADORES MAIS VELHOS (02/12, pedido do usuário: no celular, aberto pelo
// app do Google, o TESTE ficava todo preto). Os navegadores dentro de apps
// (app do Google, Instagram, etc.) às vezes são versões mais antigas, sem
// algumas funções novas que o desenho usa. Aqui elas ganham uma versão simples,
// só quando faltam (no Chrome/Safari atuais nada muda).
if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r = 0) {
    const raio = Math.max(0, Math.min(Math.abs(w) / 2, Math.abs(h) / 2, Number(Array.isArray(r) ? r[0] : r) || 0));
    this.moveTo(x + raio, y);
    this.arcTo(x + w, y, x + w, y + h, raio); this.arcTo(x + w, y + h, x, y + h, raio);
    this.arcTo(x, y + h, x, y, raio); this.arcTo(x, y, x + w, y, raio);
    this.closePath();
  };
}
if (!Array.prototype.at) {
  Object.defineProperty(Array.prototype, "at", { configurable: true, writable: true,
    value(i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return i < 0 || i >= this.length ? undefined : this[i]; } });
}
if (!Object.hasOwn) Object.defineProperty(Object, "hasOwn", { configurable: true, writable: true, value: (o, k) => Object.prototype.hasOwnProperty.call(o, k) });
