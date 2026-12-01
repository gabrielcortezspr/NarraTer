#!/bin/bash
# E2E da premissa (D35): uma cena nova recebe só a premissa e o Diretor (um
# Claude Code de verdade) monta a cena sozinho. Gasta um turno curto da cota.
#
#   bench/e2e/premissa.sh ["premissa"]     # precisa do build de release e do Playwright
#
# 1. O front real, com o backend falso, recebe a premissa no formulário da cena
#    vazia e clica em "Set the scene" (premissa-cena.cjs). A cena que ele grava,
#    com o Diretor e a deixa, é a entrada do passo 2: o teste passa pela interface.
# 2. O app real abre essa cena num HOME separado (as credenciais do Claude
#    entram por link). Sem tmux nem Xvfb neste notebook, o observador é o que
#    fica gravado: o transcript do Diretor (ferramentas e respostas), a cena salva
#    (portal e nota) e o activity.jsonl.
# NEED_PORTAL=0 para premissas sem site (o fim é o primeiro turno do Diretor).
# Passa se o Diretor recebeu a deixa sozinho, abriu um portal no site e nunca
# respondeu que não tem navegador. O site pede login (o HOME é novo): o esperado
# é o portal na página de login e um pedido ao narrador para entrar.
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BIN="$ROOT/src-tauri/target/release/narrater"
PREMISE=${1:-"Connect to my LinkedIn and keep my profile up to date with what I'm building (NarraTer, an ADE for AI agents)."}
R=${E2E_DIR:-/tmp/ntp}; rm -rf "$R"; mkdir -p $R/home/.config/narrater/scenes $R/home/.claude $R/out $R/work
W=$R/work
WAIT=${WAIT:-300}

# 1. A interface
node "$ROOT/bench/e2e/premissa-cena.cjs" "$PREMISE" "$W" $R/out/cena.json ${MODEL:-} || exit 1
# O falso devolve o id como nome efetivo do terminal; o app real devolve o nome pedido
python3 - "$R/out/cena.json" "$R/home/.config/narrater/scenes/default.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
for n in d["nodes"]:
    if n.get("premise"): n["label"] = "Director"
json.dump(d, open(sys.argv[2], "w"), indent=1)
PY

# 2. O app real
ln -s "$HOME/.claude/.credentials.json" $R/home/.claude/.credentials.json
cat > $R/home/.claude.json <<J
{"hasCompletedOnboarding": true, "theme": "light", "bypassPermissionsModeAccepted": true,
 "projects": {"$W": {"hasTrustDialogAccepted": true, "hasCompletedProjectOnboarding": true}}}
J
python3 - $R/home/.claude.json "$W" "$R/home/.config/narrater/scenes/default.json" <<'PY'
import json, sys
p, w, scene = sys.argv[1:]
d = json.load(open(p))
for n in json.load(open(scene))["nodes"]:
    d["projects"][f"{w}/.narrater/roles/{n['id']}"] = {"hasTrustDialogAccepted": True, "hasCompletedProjectOnboarding": True}
json.dump(d, open(p, "w"))
PY
echo '{"persistent_sessions": false, "auto_teams": false}' > $R/home/.config/narrater/preferences.json

pkill -x narrater 2>/dev/null; sleep 1
cd $W || exit 1
# Sem subshell: $APP é o próprio app, e o kill do fim o fecha
env HOME=$R/home TERM=xterm-256color "$BIN" > $R/app.log 2>&1 &
APP=$!
T0=$(date +%s)
SCENE=$R/home/.config/narrater/scenes/default.json
LOG=$R/home/.config/narrater/activity.jsonl
transcripts() { find $R/home/.claude/projects -name '*.jsonl' 2>/dev/null; }

cued=""; portal=""
for i in $(seq $WAIT); do
  [ -z "$cued" ] && ! grep -q '"cue"' $SCENE 2>/dev/null && cued=$(( $(date +%s) - T0 ))
  [ -z "$portal" ] && grep -q '"node_type": *"portal"' $SCENE 2>/dev/null && portal=$(( $(date +%s) - T0 ))
  # Pronto quando há portal (NEED_PORTAL=0: não precisa) e o Diretor terminou o turno
  if { [ -n "$portal" ] || [ "${NEED_PORTAL:-1}" = 0 ]; } && grep -q '"label":"Director","status":"running"' $LOG 2>/dev/null \
     && tail -1 <(grep '"label":"Director"' $LOG) | grep -q '"status":"\(idle\|attention\)"'; then break; fi
  sleep 1
done
sleep 3
kill $APP; sleep 2

# O que ficou gravado
cp $SCENE $R/out/cena-final.json 2>/dev/null
grep '"label":"Director"' $LOG > $R/out/estados.jsonl 2>/dev/null
python3 - $R/out $(transcripts) <<'PY'
import json, sys, re
out, files = sys.argv[1], sys.argv[2:]
tools, texts = [], []
for f in files:
    for line in open(f):
        try: e = json.loads(line)
        except ValueError: continue
        m = e.get("message") or {}
        if e.get("type") != "assistant" or not isinstance(m.get("content"), list): continue
        for c in m["content"]:
            if c.get("type") == "tool_use": tools.append(c.get("input", {}).get("command") or json.dumps(c.get("input"))[:200])
            if c.get("type") == "text": texts.append(c["text"])
open(f"{out}/comandos.txt", "w").write("\n".join(tools))
open(f"{out}/respostas.txt", "w").write("\n\n---\n\n".join(texts))
refusal = re.compile(r"Claude in Chrome|no browser|can't (connect|access|reach)|cannot (connect|access|reach)|não consigo|don't have (a )?(browser|access)", re.I)
print("comandos narrater:", sum("narrater" in t for t in tools), "de", len(tools))
print("portal create:", any("portal create" in t for t in tools))
print("recusa no texto:", [t[:120] for t in texts if refusal.search(t)] or "nenhuma")
PY
echo "deixa entregue em: ${cued:-nunca} s · portal na cena em: ${portal:-nunca} s"
python3 -c "
import json; d=json.load(open('$R/out/cena-final.json'))
for n in d['nodes']: print(' ', n['node_type'], n.get('label'), n.get('url') or '', '(premissa)' if n.get('premise') else '', '(deixa pendente)' if n.get('cue') else '')
" 2>/dev/null
echo E2E_FIM
