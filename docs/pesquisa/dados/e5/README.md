# Dados do E5: relato perdido quando a tarefa começa durante o boot (D32)

Gerados com `bench/e2e/relato.sh` no app real: build `npx tauri build --no-bundle`, Xvfb 1600×960, Claude Code
2.1.332 com tema claro, sessão persistente no tmux, IS_SANDBOX=1, container Linux do Claude Code na web,
2026-11-30.

- `rodadas-depois.txt`: as 12 rodadas depois da correção (commit a6631b5). Colunas:
  - `espera`: segundos entre o prompt do Claude aparecer e a digitação; 0 força a corrida;
  - `enter`: quando o Enter saiu, em segundos desde o início da gravação;
  - `primeiro_idle`: quando o app viu o Claude pronto pela primeira vez;
  - `corrida`: o Enter saiu antes do primeiro idle.
- `claude-2.1.332-tmux-corrida-boot.*`: a rodada 2, que teve a corrida, como evidência e para o `turn_replay`:
  - `.cast`: o pane gravado por `stamp.py`; o tempo zero é epoch 1796051574.629599;
  - `.meta.json`: quando o Enter saiu;
  - `.activity.jsonl`: o log do app, com o `finished` e o texto do transcript.

**Antes da correção** (o binário de e2899e1): 13 rodadas, 2 sem relato. Os arquivos dessas rodadas não foram
guardados: a gravação da falha (rodada `nq1`) foi apagada por engano ao limpar `/tmp`. O que se tirou dela
está na D32: Enter aos 5,2 s, primeiro idle aos 13,9 s e nenhum `finished`.
