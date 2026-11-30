// cima/versao.js — a VERSÃO DO JOGO (GUDE GUDE).
//
// Aparece na seleção de pistas e no editor (o seu e o externo, do GitHub), e
// vai dentro de todo CÓDIGO DE PISTA (cima/codigo.js): assim dá para saber em
// que versão uma pista foi feita.
//
// REGRA DO NÚMERO (30/11, decisão do usuário): COISA NOVA (peça nova,
// mecânica nova, algo que não existia) sobe o número INTEIRO (1.0 → 2.0);
// CORREÇÃO de algo que já existe sobe o número depois do ponto (1.0 → 1.1).
// Uma pista feita numa versão MAIS NOVA que a sua não abre (o painel avisa
// para atualizar o programa); as feitas em versões antigas abrem sempre.

export const VERSAO_DO_JOGO = "1.0";
