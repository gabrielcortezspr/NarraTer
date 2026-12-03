#!/bin/bash
# Prepara e abre o app real para o vídeo de demonstração (bench/video/README.md):
# Xvfb 1920x1080 em :78, um HOME separado, a cena vazia, o perfil fictício em
# localhost:8765 e um Chromium (o do Playwright) para os portais.
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="$ROOT/src-tauri/target/release/narrater"
R=${VIDEO_DIR:-/tmp/ntv}
export DISPLAY=:78
pgrep -f "Xvfb :78" >/dev/null || { Xvfb :78 -screen 0 1920x1080x24 -nolisten tcp >/dev/null 2>&1 & sleep 1; }
pkill -x narrater 2>/dev/null; pkill -f "servidor.py 8765" 2>/dev/null; sleep 1
TMUX_TMPDIR=$R/tmux tmux -L narrater-local kill-server 2>/dev/null
rm -rf "$R"; mkdir -p $R/home/.config/narrater $R/home/.claude $R/tmux $R/work $R/out
W=$R/work
(cd $W && git init -q && echo "# Notas da Ana" > notas.md && git add -A && git -c user.name=a -c user.email=a@x commit -qm init)

python3 "$ROOT/bench/video/servidor.py" 8765 $R/perfil.json > $R/servidor.log 2>&1 &

# Chromium do Playwright; como root, precisa de --no-sandbox
CHROME=$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | tail -1)
printf '#!/bin/sh\nexec "%s" --no-sandbox "$@"\n' "$CHROME" > $R/chrome; chmod +x $R/chrome

# Claude Code sem telas de primeira execução; a pasta da cena é confiável
cat > $R/home/.claude.json <<J
{"hasCompletedOnboarding": true, "theme": "light", "bypassPermissionsModeAccepted": true,
 "projects": {"$W": {"hasTrustDialogAccepted": true, "hasCompletedProjectOnboarding": true}}}
J
echo '{"persistent_sessions": true, "auto_teams": false}' > $R/home/.config/narrater/preferences.json

cd $W
env HOME=$R/home DISPLAY=:78 TMUX_TMPDIR=$R/tmux IS_SANDBOX=1 TERM=xterm-256color LANG=C.UTF-8 \
  NARRATER_BROWSER=$R/chrome PATH="$R/home/.local/bin:$PATH" "$BIN" > $R/app.log 2>&1 &
echo $! > $R/app.pid
for i in $(seq 60); do WIN=$(xdotool search --name '^NarraTer$' 2>/dev/null | head -1); [ -n "$WIN" ] && break; sleep 0.5; done
sleep 2
for w in $(xdotool search --name "^NarraTer$"); do xdotool windowmove $w 0 0 windowsize $w 1920 1080; done
echo "janela $WIN"
