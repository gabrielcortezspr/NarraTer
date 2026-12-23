# Estado do projeto

Sobrescrito a cada fechamento de sessão (`/encerrar`). Nunca acrescentado; histórico é `git log`.
Máximo de ~30 linhas: se passar disso, algo aqui deveria estar num commit ou num doc.

## Última sessão

2026-12-23, Gabriel com Claude Code, na `main` (branch `windows` juntado pelo PR #9). Ícone próprio do NarraTer;
Maestri desinstalado do PC. **O TCC virou "da IDE à ADE" (D50)**: sumário em `docs/tcc/sumario.md`.

## Onde parou

- Estudos novos (2026-12-23): `t3code.md` (rodado no Windows, t3 0.1.17), `orca.md` §8–9 (1.4.321 rodado no
  Windows), `ide-para-ade.md` (linha do tempo, literatura, grade, método), `ide-fica-para-tras.md`.
- Avaliação prática (variante autônoma, `bench/ide-ade/`, cap. 6 em `docs/tcc/avaliacao.md`): terminal puro, T3 Code,
  Orca e NarraTer na `armazem`, 3 rodadas cada, Opus 5.5 sem aprovação. Todos 46/46 e ~2,7 min; tokens a mais vêm
  do contexto fixo (TUI do Claude +15 mil no Orca e no NarraTer; T3 +20 mil). Apresentação atualizada (D50).
- Orca configurado para o usuário só com o Claude (hooks em `~/.claude/settings.json`, skills `orchestration`,
  `orca-cli`, `orca-computer-use`; CLI `orca` e `claude` do WinGet no PATH do usuário).

## Próximo passo

Rodadas com operador (aprovação ligada, roteiro de `ide-para-ade.md` §5.4) e uma tarefa fora do teto; o braço IDE
(Copilot) depende de assinatura. No Orca, use `--agent claude` só depois de pôr o Claude em *Full access* na interface.

## Decisões pendentes

- Herdadas: relato como notificação do sistema (U1); Automatic teams; O3; poda de `drafts` (D41).
- Windows: sessões persistentes sem tmux (ConPTY não sobrevive ao app); programas de desktop como página.

## Lembrar

- Windows: Rust em `%USERPROFILE%\.cargo\bin` (abra um terminal novo ou ponha no PATH); Build Tools 2022 + SDK
  instalados. `npm run tauri dev` / `npm run tauri build` (gera `bundle\nsis\NarraTer_0.1.0_x64-setup.exe`).
- Para guiar o app real no Windows: `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9229`.
- `ui:shot` no Windows: `NODE_PATH=%LOCALAPPDATA%\narrater-playwright\node_modules` (Playwright 1.49.1 local);
  usa o Chrome instalado, porque o download do Chromium do Playwright trava aqui.
- O WSL ficou meio instalado (componentes do Windows sim, distro não): reiniciar e rodar
  `wsl --install -d Ubuntu` como administrador.
- O link `claude.exe` do WinGet sumiu numa atualização falha (claude rodando); `winget upgrade
  Anthropic.ClaudeCode` com o Claude fechado o recria. O app acha o `claude.exe` mesmo assim.
