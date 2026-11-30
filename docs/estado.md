# Estado do projeto

Sobrescrito a cada fechamento de sessão (`/encerrar`). Nunca acrescentado; histórico é `git log`.
Máximo de ~30 linhas: se passar disso, algo aqui deveria estar num commit ou num doc.

## Última sessão

2026-11-30, Gabriel com Claude Code, branch `ccr-eb01a411-gzayfm`. O projeto virou "como construir uma ADE" para
agentes em geral, inclusive uso pessoal (D25, D26); estudo de ADEs; front novo "a mesa do narrador" (D27–D29);
relato ao terminar (D30); página do personagem (D31); relato na corrida do boot (D32); tmux repassa o título, Claude 2.1.332 medido (D33).

## Onde parou

- O front inteiro está na base "a mesa do narrador" (Dia/Noite, Literata, vocabulário do Narrador), protegida
  pela skill `front`, pelo agente `front-narrador`, por `npm run check:design` (também como hook) e por `npm run ui:shot`.
- Relato ao terminar e página do personagem funcionam no app real (`bench/e2e/relato.sh`, Claude Code de verdade):
  12 de 12 depois da corrida do boot (D32) e 8 de 8 depois do repasse de título e do `FINISH_MIN` de 4 s (D33);
  o leitor de estado está medido com o Claude Code 2.1.332 no PTY e no tmux (`leitor-de-estado.md` §8).

## Próximo passo

F3: ver o tema escuro padrão do Claude Code (sem `"theme": "light"` no `.claude.json` do `bench/e2e/relato.sh`) no
terminal de Dia e decidir entre terminal claro e terminal escuro dentro da moldura clara.

## Decisões pendentes

- Relato também como notificação do sistema quando a janela está sem foco? (U1)
- F3: o tema escuro padrão do Claude Code no papel claro ainda não foi visto; se ficar ilegível, terminais escuros
  dentro da moldura clara.
- Herdadas: chave Automatic teams (liga/desliga ou "propor e confirmar"); O3 (tela ociosa × `narrater done`).

## Lembrar

- App real aqui: `npx tauri build --no-bundle` (com `cargo build --release` o binário procura o servidor do Vite);
  precisa de `libwebkit2gtk-4.1-dev` e `xdotool` (apt), de `Xvfb :77` e `IS_SANDBOX=1`. O Claude autentica pelo ambiente.
- A cota do Claude neste ambiente acaba (limite de 5 h): rodadas com "You've hit your limit" na tela não valem.
- O disco do contêiner enche com `target/` e rodadas: apague `target/debug/incremental` e `/tmp/nt*` antigos.
- O socket do tmux não aceita caminhos longos: rode testes de ponta a ponta em `/tmp/<curto>`.
- Não usar `pkill -f` com padrão que aparece na própria linha de comando.
