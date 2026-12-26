// cima/versao.js — a VERSÃO DO JOGO (GUDE GUDE).
//
// Aparece na seleção de pistas e no editor (o seu e o externo, do GitHub), e
// vai dentro de todo CÓDIGO DE PISTA (cima/codigo.js): assim dá para saber em
// que versão uma pista foi feita.
//
// REGRA DO NÚMERO (30/11, decisão do usuário): COISA NOVA (peça nova,
// mecânica nova, algo que não existia) sobe o número INTEIRO (1.0 → 2.0);
// CORREÇÃO de algo que já existe sobe o número depois do ponto (1.0 → 1.1).
// Pista de outra versão (conferido em 30/11 com 1.0 ↔ 1.5): a de versão
// ANTIGA abre sempre; a de versão MAIS NOVA também abre, desde que só use o
// que esta versão conhece — se tiver algo novo (peça, opção), não abre e o
// aviso diz "Pista feita na vX (mais nova que esta): atualize o programa".
// (Só muda o formato do código — FORMATO em codigo.js — se a regra mudar.)

export const VERSAO_DO_JOGO = "3.0";   // (3.0: 26/12, LANÇAR pedido pelo usuário ("Lançar o 3.0") — peças BARREIRA e FREIO, código só depois do teste completo com 300 bolinhas, velocidade 1x a 8x e 500 no checkpoint do teste, tema NATAL fora da lista, clique no objeto embaixo da pista, montar a pista 2-3x mais rápido, acertos em telas pequenas; 2.97: 14/12, LANÇAR pedido pelo usuário ("já fazer a versão 2.97 em tudo") — física, editor e Testar mais leves, editor e Testar que se recuperam quando a placa de vídeo cai, faixa da marca no editor público, aviso de versão nova no pacote; 2.96: 14/12, LANÇAR pedido pelo usuário ("lançar a versão v2.96") — editor público com os botões Pistas, Envie a pista (Discord) e Feedback, código de pista mais rápido de gerar (mesmos códigos); 2.95: 11/12, LANÇAR pedido pelo usuário ("Lançar a versão 2.95. Em todos os lugares.") — BUMPER com rebote de verdade e PORTAL AZUL em S nas pistas feitas depois da 2.9, código formato 9 (~12% menor), correções do portal rosa/porteira/quedas/Apocalipse/miniatura, física mais leve (parede em pedaços, CCD só nas rápidas, menos lixo); 2.9: 07/12, LANÇAR pedido pelo usuário ("Lançar a versão 2.9") — bloco BOTÃO E PORTA, GIRO LIVRE (360°, 45° de padrão), salas Pinos/Vazia e Ilha, arte externa + menu VISUAL, correções dos feedbacks de 04/12 (afunilado, canhão, curva fechada), editor (barra do giro, soltar na biblioteca apaga, hover), largada mais leve (nomes de longe); 2.7: 03/12, LANÇAR pedido pelo usuário ("Lançar e ser a versão 2.7") — editor leve (60 quadros/s em pista grande: chão e paredes prontos), teste 2D do editor público leve, zoom da rodinha suave e rápido no editor; 2.6: 03/12, LANÇAR pedido pelo usuário ("Fazer a versão 2.6") — no editor, os quadradinhos de tamanho sempre na caixa tracejada da seleção; 2.5: 03/12, o usuário escolheu o número no LANÇAR — código formato 8 (mais curto, sem "_": usa "."), Arco de volta, Final com 4 faixas, quadrados laranja, Funil 3D menor, Apocalipse na ordem, card do ganhador 1 s depois; 2.0: 02/12, LANÇAR pedido pelo usuário — PORTAL, APOCALIPSE, encontro de pistas, Começo: Reto, código curto (formatos 5/6), campo 32.000, tema NATAL; 1.95: 01/12, o usuário escolheu o número no LANÇAR — Funil com a saída virada, checkpoints do teste, Juntar caminhos na Junção; antes: 1.9)

// O BUMPER (09/12, decisão do usuário: "pistas até HOJE rodam o De Lado. E a
// partir da próxima, o editor e todas as pistas serem o DE VERDADE"): a pista
// guarda a versão do jogo em que foi FEITA (`pista.jogo`; nos códigos, a versão
// que vai neles). Feita até esta versão — ou sem a versão (as salvas de antes,
// as oficiais) — = o rebote "de lado" de 29/11; feita depois = o rebote DE
// VERDADE (espelho). Ver BUMPER em cima/fisica.js. NUNCA mudar este número.
export const ULTIMA_VERSAO_DO_BUMPER_DE_LADO = "2.9";
// O PORTAL AZUL encaixado numa peça de outra largura (09/12, visto pelo usuário:
// do Começo: Reto, 800, para 160 em ~70 px ficava um "canto"): nas pistas feitas
// DEPOIS desta versão o portal cresce o que precisar para o S inteiro, como o
// Final; nas de antes (ou sem versão) fica como era. NUNCA mudar este número.
export const ULTIMA_VERSAO_SEM_S_NO_PORTAL = "2.9";
// "a.b" depois de "c.d"? (os números como o código guarda: maior e menor inteiros)
export function versaoDepoisDe(v, ref) {
  const ler = (x) => String(x).split(".").map((n) => Number(n) || 0);
  const [a, b] = ler(v), [c, d] = ler(ref);
  return a > c || (a === c && b > d);
}
export const VERSAO_VALIDA = /^\d{1,3}\.\d{1,3}$/;
// o rebote do bumper de uma pista ("lado" ou "espelho")
export const reboteDaPista = (pista) =>
  pista && typeof pista.jogo === "string" && VERSAO_VALIDA.test(pista.jogo) && versaoDepoisDe(pista.jogo, ULTIMA_VERSAO_DO_BUMPER_DE_LADO) ? "espelho" : "lado";
