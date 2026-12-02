#!/bin/bash
# E2E do relato ao terminar (D30) e da página do personagem (F6), no app real
# sob Xvfb, com um Claude Code de verdade (gasta uma tarefa pequena da cota).
#
#   bench/e2e/relato.sh      # precisa do build de release e de Xvfb em :77
#
# Cena: um personagem "Redator" (Claude Code, Dia) num repositório git. A
# tarefa é digitada direto no terminal (o caminho sem fila, o mais frágil do
# D30). Espera o evento `finished` no activity.jsonl e confere que ele traz o
# texto do transcript. Tira fotos da tela no meio e no fim.
# O caminho é curto de propósito: o socket do tmux não aceita caminhos longos.
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="$ROOT/src-tauri/target/release/narrater"
R=${E2E_DIR:-/tmp/ntr}; rm -rf $R; mkdir -p $R/home/.config/narrater/scenes $R/tmux $R/out $R/work
W=$R/work
(cd $W && git init -q && echo "# perfil" > perfil.md && git add -A && git -c user.name=e -c user.email=e@x commit -qm init)

# Claude Code sem as telas de primeira execução: onboarding feito, tema claro
# (o Dia do NarraTer; CLAUDE_THEME=dark mede o padrão do Claude, F3), pasta confiável.
# A autenticação vem do ambiente.
cat > $R/home/.claude.json <<J
{"hasCompletedOnboarding": true, "theme": "${CLAUDE_THEME:-light}", "bypassPermissionsModeAccepted": true,
 "projects": {"$W": {"hasTrustDialogAccepted": true, "hasCompletedProjectOnboarding": true}}}
J
echo '{"persistent_sessions": true, "auto_teams": false}' > $R/home/.config/narrater/preferences.json
cat > $R/home/.config/narrater/scenes/default.json <<J
{"nodes": [
 {"id": "terminal-redator", "node_type": "terminal", "x": 0, "y": 0, "width": 760, "height": 460,
  "agent_type": "claude", "label": "Redator", "cwd": "$W", "skip_permissions": true}],
 "edges": []}
J

pkill -x narrater 2>/dev/null; sleep 1
# O ambiente do Claude (autenticação, proxy) passa; os marcadores de sessão do
# processo pai o próprio app tira dos terminais filhos (CLAUDE.md, armadilhas).
cd $W && env HOME=$R/home DISPLAY=:77 TMUX_TMPDIR=$R/tmux IS_SANDBOX=1 TERM=xterm-256color LANG=C.UTF-8 \
  "$BIN" > $R/app.log 2>&1 &
APP=$!
S=narrater-terminal_redator
for i in $(seq 600); do TMUX_TMPDIR=$R/tmux tmux -L narrater-local has-session -t $S 2>/dev/null && break; sleep 0.1; done
# Grava o terminal do personagem desde o começo (para o turn_replay, backlog E5)
read PW PH < <(TMUX_TMPDIR=$R/tmux tmux -L narrater-local display -p -t $S '#{pane_width} #{pane_height}')
TMUX_TMPDIR=$R/tmux tmux -L narrater-local pipe-pane -t $S "python3 -u $ROOT/bench/e2e/stamp.py $PW $PH > $R/out/pane.cast"
# O Claude abre e fica pronto
for i in $(seq 60); do
  TMUX_TMPDIR=$R/tmux tmux -L narrater-local capture-pane -p -t $S 2>/dev/null | grep -q "for shortcuts\|? for\|bypass permissions" && break
  sleep 1
done
# PRE_TYPE_SLEEP=0 digita assim que o Claude desenha o prompt: força a corrida
# do boot (o app ainda não o viu pronto), o caso da falha de E5 (D32)
sleep ${PRE_TYPE_SLEEP:-3}
DISPLAY=:77 import -window root $R/out/1-pronto.png
TMUX_TMPDIR=$R/tmux tmux -L narrater-local capture-pane -p -t $S > $R/out/1-tela.txt

# A tarefa, digitada direto no terminal
TMUX_TMPDIR=$R/tmux tmux -L narrater-local send-keys -t $S -l "Melhore o arquivo perfil.md: escreva três linhas apresentando um pesquisador de ambientes para agentes de IA. Depois diga, em uma frase, o que você fez."
sleep 1
TMUX_TMPDIR=$R/tmux tmux -L narrater-local send-keys -t $S Enter
T0=$(date +%s)
# Quando o prompt foi enviado, no relógio da gravação (meta para o turn_replay)
python3 -c "import time; t0=float(open('$R/out/pane.cast.t0').read()); print('{\"enter_s\": %.3f}' % (time.time()-t0))" > $R/out/pane.meta.json 2>/dev/null
LOG=$R/home/.config/narrater/activity.jsonl
for i in $(seq ${FINISH_WAIT:-240}); do
  grep -q '"kind":"finished"' $LOG 2>/dev/null && break
  # O personagem trabalhando: volta de tinta na borda e fios molhados (D37)
  [ $i -eq ${WORK_SHOT_AT:-3} ] && DISPLAY=:77 import -window root $R/out/2-trabalhando.png
  [ $i -eq $(( ${WORK_SHOT_AT:-3} + 1 )) ] && DISPLAY=:77 import -window root $R/out/2-trabalhando-b.png
  sleep 1
done
echo "finished depois de $(( $(date +%s) - T0 )) s" > $R/out/tempo.txt
sleep 2
DISPLAY=:77 import -window root $R/out/3-relato.png
grep '"kind":"finished"' $LOG > $R/out/finished.jsonl
grep '"kind":"state"' $LOG > $R/out/estados.jsonl
(cd $W && git status --porcelain > $R/out/git-status.txt; cat perfil.md > $R/out/perfil.md)
TMUX_TMPDIR=$R/tmux tmux -L narrater-local capture-pane -p -t $S > $R/out/3-tela.txt
# O custo do turno (D40) e o rascunho tirado no começo dele (D41)
cp $R/home/.config/narrater/costs.jsonl $R/out/costs.jsonl 2>/dev/null
for st in $R/home/.local/share/narrater/drafts/*/; do
  git --git-dir "$st" log --format='%H %s' refs/heads/drafts > $R/out/rascunhos.txt 2>&1
  git --git-dir "$st" ls-tree -r --name-only refs/heads/drafts > $R/out/rascunho-arquivos.txt 2>&1
  git --git-dir "$st" show refs/heads/drafts:perfil.md > $R/out/rascunho-perfil.md 2>&1
done

# A página do personagem (F6): clique no avatar do Redator, depois em "What changed"
if command -v xdotool >/dev/null; then
  WIN=$(DISPLAY=:77 xdotool search --name NarraTer | head -1)
  DISPLAY=:77 xdotool windowactivate --sync $WIN 2>/dev/null
  # O personagem no elenco da capa (posição fixa, ao contrário do tile, que
  # depende do enquadramento): também abre a página dele
  DISPLAY=:77 xdotool mousemove ${CAST_X:-57} ${CAST_Y:-158} click 1; sleep 2
  DISPLAY=:77 import -window root $R/out/4-pagina.png
  DISPLAY=:77 xdotool mousemove ${TAB_X:-1150} ${TAB_Y:-147} click 1; sleep 2
  DISPLAY=:77 import -window root $R/out/5-mudancas.png
fi

kill $APP; sleep 2; TMUX_TMPDIR=$R/tmux tmux -L narrater-local kill-server 2>/dev/null
echo E2E_FIM
