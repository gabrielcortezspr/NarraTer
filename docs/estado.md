# Estado do projeto

Sobrescrito a cada fechamento de sessão (`/encerrar`). Nunca acrescentado; histórico é `git log`.
Máximo de ~30 linhas: se passar disso, algo aqui deveria estar num commit ou num doc.

## Última sessão

2026-11-30, Gabriel com Claude Code, branch `ccr-eb01a411-gzayfm`. O projeto virou "como construir uma ADE" para
agentes em geral, inclusive uso pessoal (D25, D26); estudo de ADEs; front novo "a mesa do narrador" (D27–D29);
relato ao terminar (D30); página do personagem (D31); relato na corrida do boot (D32).

## Onde parou

- O front inteiro está na base "a mesa do narrador" (Dia/Noite, Literata, vocabulário do Narrador), protegida
  pela skill `front`, pelo agente `front-narrador`, por `npm run check:design` (também como hook) e por `npm run ui:shot`.
- Relato ao terminar e página do personagem funcionam no app real (`bench/e2e/relato.sh`, Claude Code de verdade):
  depois da correção da corrida do boot (D32), 12 de 12 rodadas com relato; dados em `docs/pesquisa/dados/e5/`.

## Próximo passo

E6: rodar `turn_eval --claude` com o Claude Code 2.1.332 (PTY direto e tmux) para medir o leitor de estado sem o glifo
animado do título (`docs/pesquisa/leitor-de-estado.md` §7); começar por `src-tauri/examples/turn_eval.rs`.

## Decisões pendentes

- Relato também como notificação do sistema quando a janela está sem foco? (U1)
- F3: o tema escuro padrão do Claude Code no papel claro ainda não foi visto; se ficar ilegível, terminais escuros
  dentro da moldura clara.
- Herdadas: chave Automatic teams (liga/desliga ou "propor e confirmar"); O3 (tela ociosa × `narrater done`).

## Lembrar

- App real aqui: `npx tauri build --no-bundle` (com `cargo build --release` o binário procura o servidor do Vite);
  precisa de `libwebkit2gtk-4.1-dev` e `xdotool` (apt), de `Xvfb :77` e `IS_SANDBOX=1`. O Claude autentica pelo ambiente.
- O disco do contêiner enche com `target/` e rodadas: apague `target/debug/incremental` e `/tmp/nt*` antigos.
- O socket do tmux não aceita caminhos longos: rode testes de ponta a ponta em `/tmp/<curto>`.
- Não usar `pkill -f` com padrão que aparece na própria linha de comando.
