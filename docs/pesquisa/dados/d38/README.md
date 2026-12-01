# Custo dos fios de tinta (D38)

`npm run ui:perf` (bench/ui/perf-fios.cjs, cena bench/ui/mock-30.js: 30 personagens, 49 fios), Chromium headless
sem GPU, container Linux da sessão, 2026-12-01. fps arrastando = um personagem do meio se movendo pelo store do
canvas ~30 vezes/s por 3 s. Duas rodadas por execução (`drag`, `drag2`), duas execuções por variante.

| Variante | fps arrastando (4 medições) | média |
|---|---|---|
| sem tinta (inkOutline devolve "") | 48,1 · 52,3 · 56,0 · 57,2 | 53,4 |
| tinta com sangramento por `filter: blur(1.2px)` (D36) | 47,8 · 48,1 · 46,2 · 50,0 | 48,0 |
| tinta sem sangramento | 54,9 · 53,8 · 55,9 · 56,9 | 55,4 |
| tinta com sangramento por contorno largo, sem filtro (D38) | 53,7 · 51,3 · 52,6 · 47,2 | 51,2 |

Parada, toda variante fica em 60 fps. `inkOutline` numa corda de 30 pontos: 0,04–0,07 ms por chamada.
O ruído entre rodadas é de ±4 fps; as diferenças de 2–3 fps não são conclusivas, a de ~5 fps do blur é.
