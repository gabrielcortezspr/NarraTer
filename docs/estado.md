# Estado do projeto

Sobrescrito a cada fechamento de sessão (`/encerrar`). Nunca acrescentado; histórico é `git log`.
Máximo de ~30 linhas: se passar disso, algo aqui deveria estar num commit ou num doc.

## Última sessão

2026-12-01, Gabriel com Claude Code, na `main`. Fios entre personagens viraram traços de tinta de caneta-tinteiro
(D36), com três tintas por estado (preta, azul, vermelha) e uma volta de tinta no personagem que trabalha (D37).
Antes, em 2026-11-30: ADE e uso pessoal (D25, D26), front "a mesa do narrador" (D27–D29), relato e página do
personagem (D30–D32), leitor de estado com o Claude 2.1.332 (D33), terminal legível com qualquer tema (D34).

## Onde parou

- Front na base "a mesa do narrador", protegida pela skill `front`, pelo agente `front-narrador`, por
  `npm run check:design` (também como hook) e por `npm run ui:shot`.
- Fios de tinta e volta de tinta vistos no front real (Chromium) e no app compilado (WebKitGTK,
  `docs/pesquisa/img/volta-tinta-app-real.png`).
- Relato e leitor de estado medidos no app real com o Claude Code 2.1.332 (`docs/pesquisa/dados/e5`, `e6`).

## Próximo passo

Medir o arrasto numa cena grande no app real (WebKitGTK), não só no Chromium: `npm run ui:perf` mostrou 60 → ~53 fps
com 30 personagens mesmo sem tinta (D38). Se pesar, o alvo é a física de corda (`src/lib/useRope.ts`: `obstacleKey`
e o passo por quadro).

## Decisões pendentes

- Herdadas: relato como notificação do sistema (U1); Automatic teams; O3.

## Lembrar

- Neste notebook não há Xvfb, xdotool nem tmux. O E2E roda na tela do usuário com HOME separado (as credenciais do
  Claude entram por link). O Playwright do `ui:shot` não é global: use `NODE_PATH` com um `npm i playwright@1.49.1`.
- A cena "Linkedin" antiga do usuário aponta para `~/Projects/NarraTer/Area de Teste` (cópia velha do repositório).
- App real: `npx tauri build --no-bundle`; ou `./iniciar.sh`. Não usar `pkill -f` com padrão da própria linha.
