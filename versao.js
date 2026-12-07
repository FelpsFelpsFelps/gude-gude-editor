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

export const VERSAO_DO_JOGO = "2.9";   // (2.9: 07/12, LANÇAR pedido pelo usuário ("Lançar a versão 2.9") — bloco BOTÃO E PORTA, GIRO LIVRE (360°, 45° de padrão), salas Pinos/Vazia e Ilha, arte externa + menu VISUAL, correções dos feedbacks de 04/12 (afunilado, canhão, curva fechada), editor (barra do giro, soltar na biblioteca apaga, hover), largada mais leve (nomes de longe); 2.7: 03/12, LANÇAR pedido pelo usuário ("Lançar e ser a versão 2.7") — editor leve (60 quadros/s em pista grande: chão e paredes prontos), teste 2D do editor público leve, zoom da rodinha suave e rápido no editor; 2.6: 03/12, LANÇAR pedido pelo usuário ("Fazer a versão 2.6") — no editor, os quadradinhos de tamanho sempre na caixa tracejada da seleção; 2.5: 03/12, o usuário escolheu o número no LANÇAR — código formato 8 (mais curto, sem "_": usa "."), Arco de volta, Final com 4 faixas, quadrados laranja, Funil 3D menor, Apocalipse na ordem, card do ganhador 1 s depois; 2.0: 02/12, LANÇAR pedido pelo usuário — PORTAL, APOCALIPSE, encontro de pistas, Começo: Reto, código curto (formatos 5/6), campo 32.000, tema NATAL; 1.95: 01/12, o usuário escolheu o número no LANÇAR — Funil com a saída virada, checkpoints do teste, Juntar caminhos na Junção; antes: 1.9)
