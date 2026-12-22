# Estado do projeto

Sobrescrito a cada fechamento de sessão (`/encerrar`). Nunca acrescentado; histórico é `git log`.
Máximo de ~30 linhas: se passar disso, algo aqui deveria estar num commit ou num doc.

## Última sessão

2026-12-22, Gabriel com Claude Code, no branch **`windows`** (Windows 10 19045, RTX 3080). NarraTer roda no
Windows (D49): `platform.rs` concentra o que difere; IPC por TCP em loopback, ConPTY + PowerShell, Chrome/Edge
pelo pipe do CRT, IP Helper para portas, instalador NSIS com a CLI. GPU: WebGL no D3D11 da RTX 3080.

## Onde parou

- `cargo test` passa no Windows (131 lib + 8 CLI + transcrições); 8 testes Unix-only com `#[cfg(unix)]`.
- App real testado: shell PowerShell, `narrater debug`, Claude Code em Lead recrutando e perguntando a um shell
  (42), porta aberta virando página, uso do Claude no painel. Instalador construído, instalado e aberto.
- Não compilado no Linux depois das mudanças: os `cfg` foram escritos para manter o Linux igual, mas falta rodar
  `cargo test` e `ui:shot` numa máquina Linux antes de juntar com a `main`.

## Próximo passo

Rodar `cargo test` + `check:design` no Linux neste branch; medir a regra de prompt do shell (D49) com o
`turn_eval` no Windows; testar Codex e Gemini no Windows (shims `.cmd` do npm por `cmd /c`).

## Decisões pendentes

- Herdadas: relato como notificação do sistema (U1); Automatic teams; O3; poda de `drafts` (D41).
- Windows: sessões persistentes sem tmux (ConPTY não sobrevive ao app); programas de desktop como página.

## Lembrar

- Windows: Rust em `%USERPROFILE%\.cargo\bin` (abra um terminal novo ou ponha no PATH); Build Tools 2022 + SDK
  instalados. `npm run tauri dev` / `npm run tauri build` (gera `bundle\nsis\NarraTer_0.1.0_x64-setup.exe`).
- Para guiar o app real no Windows: `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9229`.
- O link `claude.exe` do WinGet sumiu numa atualização falha (claude rodando); `winget upgrade
  Anthropic.ClaudeCode` com o Claude fechado o recria. O app acha o `claude.exe` mesmo assim.
