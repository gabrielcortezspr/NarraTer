# Dados do E6: leitor de estado com o Claude Code 2.1.332 (D33)

Container Linux do Claude Code na web, 2026-11-30, Claude Code 2.1.332 (`--model haiku` no turn_eval).

- `turn-eval-tmux-vazio.txt`: `turn_eval --reps 3 --claude` completo, com o tmux em `-f /dev/null` (como o
  turn_eval era). O 0/3 de `claude-tmux-permission` é artefato desse conf (barra de status), ver
  `pesquisa/leitor-de-estado.md` §8.
- `turn-eval-conf-app-sem-titulos.txt`: só os cenários tmux, com o `TMUX_CONF` do app e
  `NARRATER_EVAL_NO_TITLES=1`, o "antes".
- `turn-eval-conf-app-com-titulos.txt`: os mesmos cenários com o repasse de título (`tmux_title_args`), o "depois".
- `relato-depois-titulos.txt`: 8 rodadas de `bench/e2e/relato.sh` no app real, com títulos repassados e
  `FINISH_MIN` de 4 s. `took` é o tempo que o relato mostra; o tempo final é do Enter até o `finished`.
- Antes do `FINISH_MIN` de 4 s, com títulos e o limite de 8 s: 2 de 3 rodadas com relato; a perdida mediu 6,6 s
  ("Baked for 6s" na tela). Essa rodada não foi guardada.
- 8 rodadas feitas no meio bateram no limite de cota do Claude ("You've hit your 5-hour limit") e foram descartadas.
