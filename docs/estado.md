# Estado do projeto

Sobrescrito a cada fechamento de sessão (`/encerrar`). Nunca acrescentado; histórico é `git log`.
Máximo de ~30 linhas: se passar disso, algo aqui deveria estar num commit ou num doc.

## Última sessão

2026-12-22, Gabriel com Claude Code, no branch **`windows`** (Windows 10 19045, RTX 3080). NarraTer roda no
Windows (D49): `platform.rs` concentra o que difere; IPC por TCP em loopback, ConPTY + PowerShell, Chrome/Edge
pelo pipe do CRT, IP Helper para portas, instalador NSIS com a CLI. GPU: WebGL no D3D11 da RTX 3080.

## Onde parou

- `cargo test` passa no Windows (133 lib + 8 CLI + transcrições, com 8 gravações novas `windows-*`);
  6 testes Unix-only com `#[cfg(unix)]`. `turn_eval` medido no Windows (PowerShell 15/15, Claude 8/8).
- App real testado nas duas rodadas (D49, evidência): agentes, ask/check/raw, notas, rotinas, navegador, notify,
  portas, Noite, Codex/Gemini/OpenCode abrindo. Corrigido o fim de sessão no ConPTY. Instalador reconstruído.
- `ui:shot`/`ui:perf` rodam no Windows. Workflow de CI (Ubuntu + Windows) criado, ainda não enviado (sem push).
- Não compilado no Linux depois das mudanças.

## Próximo passo

Dar push no branch `windows` para o CI rodar no Ubuntu (ou reiniciar e `wsl --install -d Ubuntu`); entrar nas
contas do Codex/Gemini/OpenCode e repetir o `ask` com eles; depois decidir juntar com a `main`.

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
