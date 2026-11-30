// externo/marca.js — liga o MODO EXTERNO do editor (cima/editor.js).
// Precisa ser o PRIMEIRO import do externo.js: os módulos rodam na ordem em
// que são importados, e o editor lê esta marca quando carrega.
globalThis.EDITOR_EXTERNO = true;
