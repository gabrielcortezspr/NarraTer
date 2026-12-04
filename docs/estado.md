# Estado do projeto

Sobrescrito a cada fechamento de sessão (`/encerrar`). Nunca acrescentado; histórico é `git log`.
Máximo de ~30 linhas: se passar disso, algo aqui deveria estar num commit ou num doc.

## Última sessão

2026-12-04, Gabriel com Claude Code, na `main`. Nomes simples na tela e na CLI (D47), README novo com tour, e
**Me** (D48): cofre cifrado com as informações do usuário (fatos, arquivos, contas, segredos) que todo agente usa
pela CLI `narrater me`, por cena e por fio, com segredo usado (`fill`, `run`) e nunca lido.

## Onde parou

- Auditoria de confidencialidade do Me feita no app real (Xvfb, HOME isolado), tabela na D48. Fechou: DevTools do
  Chrome por pipe (era porta TCP aberta a qualquer agente), `run` executado pelo app, checagem de árvore de
  processos contra roubo de token, `suggest` sem vazar entre cenas, URL com senha mascarada na cena, redação de
  formas codificadas, `fill` checa antes de perguntar.
- Testado só com terminais `shell` e uma página local; não com um agente real usando o Me numa tarefa.

## Próximo passo

Usar o Me numa tarefa real (ex.: atualizar o LinkedIn com login por `fill`) com Claude Code e Codex, e ver se a
skill `narrater-me` basta para eles acharem e usarem os itens. Depois decidir se a checagem de árvore de
processos vale para toda a CLI (hoje um token roubado ainda passa fora do Me — limite na D48).

## Decisões pendentes

- Herdadas: relato como notificação do sistema (U1); Automatic teams; O3; poda de `drafts` (D41).

## Lembrar

- Este contêiner tem Xvfb, xdotool, tmux e google-chrome; o E2E do Me rodou aqui com `TMUX_TMPDIR` isolado.
- O Playwright do `ui:shot` não é global: use `NODE_PATH` com um `npm i playwright@1.49.1` se faltar.
- App real: `npx tauri build --no-bundle`; ou `./iniciar.sh`. Não usar `pkill -f` com padrão da própria linha.
