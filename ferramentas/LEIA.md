# Ferramentas de medição (fork)

Páginas para medir o desempenho do desenho com muitas bolinhas, usando a física de verdade.

1. Cole o código de uma pista (o mesmo do "Gerar código") num arquivo `ferramentas/pista.txt`.
2. Sirva a pasta do projeto (ex.: `python -m http.server 5533`) e abra:
   - `ferramentas/medir-desenho.html?n=5000&c=toda` — o desenho 3D (`c=toda`: pista inteira na tela; `c=perto`: zoom de quem segue uma bolinha).
   - `ferramentas/medir-simples.html?n=5000` — só as bolinhas do modo Simples, o jeito antigo × o novo.
   - Outro arquivo de pista: `&pista=outra.txt`.

As bolinhas são espalhadas pela pista inteira (não só na largada), para medir com mais bolinhas do que a largada comporta.
