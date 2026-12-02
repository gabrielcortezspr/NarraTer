# Rascunho e custo no app real (D40, D41)

`bench/e2e/relato.sh` em 2026-12-02: app compilado (`npx tauri build --no-bundle`) sob Xvfb, um personagem
Claude Code (Opus) numa pasta git com `perfil.md` = `# perfil`, tarefa digitada direto no terminal.

- `tempo.txt`: o relato saiu 10 s depois do Enter.
- `rascunhos.txt`: um rascunho, tirado no começo do turno (sem fala: a tarefa foi digitada no terminal, não pela fila).
- `rascunho-perfil.md`: o `perfil.md` guardado no rascunho, **antes** da edição (`# perfil`).
- `perfil.md`: o arquivo depois do turno (três linhas novas).
- `costs.jsonl`: uma linha para o turno: 3 chamadas, 6 + 41 203 + 81 630 + 403 = 123 242 tokens. O
  `examples/cost_probe.rs` lendo o transcript da mesma rodada dá 123 242 (soma por linha também 123 242: nesta rodada
  curta não houve cópias repetidas).
