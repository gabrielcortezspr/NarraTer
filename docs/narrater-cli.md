# The `narrater` CLI and protocol

Every terminal on the canvas can reach the agents and notes connected to it
through the `narrater` CLI — a small Rust binary (`narrater-cli`, std +
serde_json only, `src-tauri/src/bin/narrater-cli/`) shipped next to the app
and copied at boot to `~/.local/bin/narrater` (temp file + rename, skipped
when identical). It only parses the command line and sends one JSON request
over the app's socket; the logic lives in the app. A
`narrater` skill teaching it is installed in `~/.claude/skills` and
`~/.agents/skills`, so any agent CLI that supports skills (Claude Code, Codex,
Gemini CLI, OpenCode…) knows how to use it. The command set mirrors Maestri's
`maestri` CLI.

## Commands

| Command | What it does |
|---|---|
| `narrater list` | You (`You:`), connected agents (status, role) and reachable notes |
| `narrater ask "Agent" "prompt" [--timeout S]` | Types the prompt into the agent's terminal when it's idle; blocks until its turn is over and prints its screen |
| `narrater ask --batch '{"A": "…", "B": "…"}'` | Several asks in parallel; JSON array of `{name, output}` / `{name, error}` |
| `narrater ask "Agent" "prompt" --no-wait` | Same delivery, but returns an ask id at once (also `--batch … --no-wait` → `[{name, id}]`) |
| `narrater ask "Agent" "prompt" --check "CMD"` | Acceptance check: after the turn, NarraTer runs `CMD` (`sh -c`) in the agent's project; exit 0 adds "Acceptance check passed", anything else ends the ask as `failed` with the command's output |
| `narrater wait [ids…] [--all] [--timeout S]` | The first of the caller's asks to finish, as `[id] Agent · state` + its answer; without ids, the uncollected `--no-wait` asks one by one; `--all` → JSON array once every id finished |
| `narrater asks [--all]` | The caller's asks, newest first: id, agent, state, age, prompt |
| `narrater ask "Agent" --raw "2\n"` | Types raw keys (`\n` Enter, `\t`, `\e` ESC, `\xNN`) and prints the resulting screen |
| `narrater check "Agent"` | The agent's current screen, nothing sent |
| `narrater note create ["content"] [--name N]` | New note next to you, connected to you |
| `narrater note read "Note" [offset] [limit]` | Read with line numbers |
| `narrater note write "Note" "content"` | Replace the content |
| `narrater note edit "Note" "old" "new"` | Replace a unique substring |
| `narrater note delete "Note"` | Remove (only on explicit user request) |
| `narrater connect "From" "To"` | Wire two things you can reach |
| `narrater portal create URL ["Name"] [--size WxH]` | Browser portal next to you, connected to you |
| `narrater portal <verb> "Portal" …` | snapshot, click, fill, type, key, navigate, screenshot, evaluate, logs, resize, ua… (`narrater help portal`) |
| `narrater recruit "Name" [--preset P] [--model M] [--role R] [--command C] [--dir D]` | Maestro: spawn a teammate next to you, connected to you; `--model` goes to the agent's own `--model` flag |
| `narrater recruit ["New"] --preset P [--model M] --replace "Old"` | Maestro: swap the agent of a teammate in place (node, connections, position kept) |
| `narrater team templates` | The team shapes the generator knows (solo, dev-reviewer, dev-qa, readers, parallel-devs), with when each pays off and its cost |
| `narrater team create --template T --task "…" --reason "…" [--check C] [--model M] [--count N] [--isolate]` | Maestro, or any agent with Automatic teams on: build a whole team (terminals, wiring, task and why notes); `--spec JSON` for a custom shape |
| `narrater dismiss "Name"` | Maestro: stop and remove a connected teammate |
| `narrater preset list` | Maestro: agent presets for `--preset` |
| `narrater role list \| show \| create \| write \| edit \| assign \| delete` | Maestro: manage role presets; `assign` restarts the teammate with the role |
| `narrater notify "message"` | Maestro: desktop notification (notify-send) |
| `narrater routine list \| show \| create \| edit \| enable \| disable \| run \| delete` | Maestro: scheduled prompts/commands into a terminal of the scene, or reminders (`narrater help routine`) |
| `narrater workspace list \| create \| rename \| move` | Maestro: workspaces (scenes with a directory), sidebar groups/folders, `--from` clones |
| `narrater floor list \| create \| land \| delete` | Maestro: floors of this workspace — a git worktree on its own branch when possible; land/delete only from Ground |
| `narrater floor status ["Text"] [--state S] [--progress 2/5]` | Any agent: the status line of its floor (`--floor` is Maestro-only); blocked/review/done notify the user |
| `narrater say "text" \| <<'EOF' \| --file P \| --attach P \| --progress "…"` | NarraTer Chat: reply to the user's chat message (each say is a bubble) |
| `narrater recall [thread] [--turns N \| --last … \| --from D [--to D] \| --all] [--json]` | NarraTer Chat: replay a thread; `recall list`, `recall attachment ID` |
| `narrater debug` | Environment + socket diagnostics |
| `narrater help [command]` | Help |

## Maestro mode

Management commands only work from a terminal in **Maestro mode** — the user
turns it on per terminal (the crown in the tile header, or the option in the
New Terminal dialog). It mirrors Maestri: the user decides which agent may
spawn others. A Maestro's `narrater list` also shows each teammate's own
connections. The `narrater-manager` skill teaches the workflow (reuse before
recruiting, codenames, roles, `--batch` delegation).

### Generated teams

`narrater team create` builds a whole team in one request, handled by the
frontend (`src/lib/teamCommands.ts`): terminals with agent, model and role, the
wiring (a star around the caller unless the template or the spec says
otherwise), a `<team> · task` note wired to everyone (the task and its
acceptance check) and a `<team> · why` note wired to the caller (template,
reason, expected cost, who decided). The shapes are data
(`src/lib/teamTemplates.ts`); `solo` creates no terminal and only records the
decision. Except for `solo`, `--reason` is required: the decision rule is
D22 (one agent by default).

Who may: a Maestro terminal, or any agent when the user turns on **Automatic
teams** (the team button in the toolbar; `auto_teams` in
`~/.config/narrater/preferences.json`, off by default). Members of a generated
team carry its name (`team` in the scene) and can't generate teams. With
`--isolate`, each writer gets its own floor (a git worktree). Taking a team
down is not automated yet: `dismiss` its members.

A swap (`--replace`, `role assign`) respawns the process under the **same
node id**: the backend kills the old process, drops asks waiting on it, and
its reader thread exits silently (no `pty_exit` for the new session); the
frontend gives the tile a fresh xterm (`sessionGen`).

## Browser portals

A portal is a real Chrome tab (`src-tauri/src/browser/`): NarraTer launches a
headless Chrome/Chromium on first use (Google Chrome, Chromium, Brave, Edge on
PATH, a Playwright Chromium, or `$NARRATER_BROWSER`) with its own profile in
`~/.local/share/narrater/browser-profile`, and drives one tab per portal node
over the DevTools Protocol (a minimal client in `browser/cdp.rs`).

- **The tile** paints the tab's screencast (`Page.startScreencast`, JPEG
  frames via the `portal_frame` event) only while it's on screen, and
  forwards mouse, wheel, keyboard and paste as `Input.*` events — so the page
  scales and moves with the canvas like any node.
- **Agents** use `narrater portal …` on the same tab. `snapshot` runs a
  script that tags interactive elements with `data-narrater-ref` and lists
  them as `@eN` refs (shadow DOM included); actions resolve refs, CSS or
  `x,y`, then use real input events (clicks are mouse presses, typing is
  `Input.insertText`).
- **Access**: a portal is reachable by the terminals wired to it (the canvas
  mirrors portals and links to the backend with `portals_sync`). Portals only
  wire to agents.
- Without Chrome, the tile and the CLI say so plainly; nothing else breaks.

## Servers and desktop programs

**A server opens its own page.** When a program started in a terminal begins serving HTTP on this machine
(`npm run dev`, `jupyter lab`, `python -m http.server`), NarraTer sees it and opens a page on it next to that
terminal, wired to it. Nothing to configure, and the program doesn't have to print its URL: the app reads which
process listens on which port (`/proc`). Only answers a page can show count (2xx/3xx), so a WebSocket bridge or an
API without a page at `/` opens nothing. If you close that page, it stays closed until the server stops.

**A desktop program as a page.**

```sh
narrater app open "gimp"                 # its page appears next to you, connected to you
narrater app open "libreoffice --calc" "Sheet"
narrater app close "Sheet"               # stops the program
```

From the sidebar: *On the shelf* → *An app…*, type the command, Enter. The program runs on a screen of its own
and the page shows it; click and type in it as in any page. Agents drive it like a portal, with coordinates
(`narrater portal click "Gimp" 350,200`, `type`, `key`, `screenshot`). Closing the page stops the program; a
scene saved with a program page starts it again when the page is seen.

It needs one of these on the machine:
- **xpra** 4 or later, with its HTML5 client (`xpra-html5`), or
- **Xvfb, x11vnc, websockify and novnc** (Debian/Ubuntu: `sudo apt install xvfb x11vnc websockify novnc`).
  With `matchbox-window-manager` too, the program fills its page.

## Camera

A camera page puts the computer's camera on the canvas (drag *Camera* from the sidebar shelf). An agent wired to it
can take one frame:

```sh
narrater camera look            # the only camera wired to you
narrater camera look "Camera"   # by name
```

It prints the path of a PNG. The live picture shows only while the page is on screen. When the user covers the
camera (the eye button on the page), every `look` is refused, for every agent.

## NarraTer Chat

Talk to an agent without its terminal (`src-tauri/src/chat.rs`,
`src/components/ChatPanel/`): the chat button on an agent's tile opens a
panel with **seven threads by color**. A message is stored, then typed into
the agent's terminal — idle-gated like `ask` — with a header:

```
---
Below is a message from the user through NarraTer Chat.
Reply only via `narrater say`. If the narrater-chat skill isn't already loaded, load it first.
thread: blue
---
<the user's words>
```

The agent answers with `narrater say` (each say is a bubble; `--progress` for
interim updates; `--file` sends a text file or an image; `--attach` files;
`![…](/abs.png)` lines become inline images; an identical reply within 10 s
counts once) and catches up with `narrater recall` after a restart or a
compaction. The panel shows a working indicator while the agent's turn is
open, and the tile an unread badge. Chats are stored per terminal in
`~/.config/narrater/chat/<terminal id>.json`, attachments copied next to them.

## Routines

Scheduled commands — a shell command or an agent prompt — fired into a
terminal of the scene, or desktop reminders (`src-tauri/src/routines/`). The
**scheduler runs in the backend** (1 s tick), so it keeps time whether or not
the window is focused or the tile is on screen; a fire goes through the same
idle-gated queue as `ask`, and by default is *skipped* while the target is
busy. Schedules: `--every` (≥ 10 s), `--daily`, `--weekly`, `--once`;
options `--count`, `--until`, `--pre-run` (its stdout fills `{{output}}`),
`--no-skip-if-busy`, `--no-notify`, `--disabled`.

Routines belong to the scene: `~/.config/narrater/routines/<scene>.json`,
loaded when the scene opens (renames and deletions follow). Recurring
routines don't replay fires missed while the app was closed; a missed
one-shot fires on load. The sidebar's **Routines** panel lists them (fire
now, pause/resume, delete) and the tile shows a clock badge for routines
aimed at it. Creating and editing is Maestro-only, like Maestri. The old
per-tile "scheduled prompt" is now a routine (scenes are migrated on load).

## Workspaces and floors

**Workspaces** are the scenes in the sidebar, each with an optional working
directory (right-click a scene → *Set directory…*, or
`narrater workspace create --dir`), filed under groups and folders. The
layout lives in `~/.config/narrater/workspaces.json` (backend-owned: agents
refile workspaces without racing the canvas auto-save). New terminals start
in the floor's or the workspace's directory. `--from` deep-copies a scene
with fresh ids and paths retargeted onto the new directory.

**Floors** are levels of one scene: every node has a floor (`data.floor`,
absent = ground), the canvas shows one floor at a time (floor bar, top-left),
and **every floor's terminals keep running** — so `ask`/`check` span floors.
When the workspace directory is a git repository, a floor gets a
`git worktree` on its own branch under `~/.local/share/narrater/floors/`
(`src-tauri/src/floors.rs`) — the Linux take on Maestri's copy-on-write
clones. `narrater recruit --floor "F"` staffs a floor from anywhere.

Each level carries a **status line** (`FloorMeta.status`, and
`ground_status` in the scene file) that agents post with
`narrater floor status`; the chip shows its state as a colored dot plus the
progress, the tooltip the text. Moving into `blocked`/`review`/`done` raises
a toast and a desktop notification.

**Landing** (`narrater floor land`, or *Land…* on the chip's menu) keeps the
floor's branch in the repo and removes the worktree; `--into BRANCH` merges
it first — `git merge` when BRANCH is checked out on Ground, otherwise
`merge-tree --write-tree` + `commit-tree` + `update-ref` (or a fast-forward).
Conflicts are found with `merge-tree` *before* anything changes, and
uncommitted work on the floor (untracked included) or on Ground (tracked)
refuses the land. **Deleting** from the chip keeps the branch;
`narrater floor delete` deletes it unless `--keep-branch` (printing the sha
to restore it), and a dirty worktree needs `--force`. Both CLI verbs run only
from a terminal on Ground.

## Live workspaces

Several workspaces run at once (Maestri Pro's model). The canvas store keeps
the scene on screen in its top-level fields and the others that are running
in `background`; switching scenes stashes one and restores the other — no
terminal stops. Every CLI request is served against the caller's own scene
(`sceneOfNode(req.from)`), so agents off screen keep using notes, recruit,
floors and portals. The backend names terminals per scene (`names.rs`):
`Dev` here and `Dev` elsewhere are different agents, and `Dev @ Frontend`
addresses across scenes. `recruit --workspace` wakes the target scene (from
disk, in the background) and records a cross-workspace link in
`~/.config/narrater/links.json`; links count as connections, and opening a
scene wakes the scenes linked to it. Routines fire for every live scene.
"Stop agents" in a workspace's sidebar menu puts a background scene to sleep.

Navigation: `Ctrl+Tab` cycles recent workspaces; the `Ctrl+Space` prefix
then `n/p`, `1…9`, `l`, `w`, `o/O`, `f/F`, `?` (`src/components/WorkspaceNav`).
Keys are captured before xterm, so they work from inside a terminal.

## Remote workspaces (SSH, Docker)

A workspace's `environment` (in `workspaces.json`) can be an SSH server or a
running Docker container (`src-tauri/src/environments.rs`). Terminals of such
a workspace are `ssh -tt … sh .narrater/launch/<key>.sh` or `docker exec -it
… sh $HOME/.narrater/launch/<key>.sh`; setup installs the skills and the
`narrater` wrapper (`assets/narrater-remote.sh`, sh + curl) over there. The
wrapper posts its argv (NUL-separated, plus stdin for `say`) to the bridge
(`src-tauri/src/bridge.rs`, HTTP on 127.0.0.1:7433 and on Docker gateways),
which parses it with the shared `cli_core` and runs the same dispatch as the
Unix socket — token-checked. SSH terminals reach the bridge through
`-R /tmp/narrater-<rand>.sock:127.0.0.1:<port>` (`NARRATER_BRIDGE=unix:…`);
containers through their network gateway (`tcp:<gw>:<port>`). With a
persistent session the launcher runs the agent in `tmux -L narrater
new-session -A -s narrater-<key>` and publishes `NARRATER_BRIDGE_<key>` /
`NARRATER_TOKEN_<key>` in tmux's global environment, which the wrapper
prefers — so a reattached shell keeps working after a reconnect.

## Flow

```
agent (any vendor) ── shell tool ──► narrater ask "Dev" "…"
  │ JSON {from: $NARRATER_ID, token: $NARRATER_TOKEN, mode: "ask", to, msg}
  ▼ Unix socket /tmp/narrater-<pid>/narrater.sock (dir 0700, socket 0600)
ipc.rs ask_one():
  resolve "Dev" among the caller's connections (undirected)
  ask back? if Dev is itself blocked asking the caller → wake that ask
  enqueue [narrater from Caller]: … → pty.rs monitor types it when Dev is idle
  wait until Dev's turn state settles (screen.rs) → return Dev's screen
```

- **Turn state** (`screen.rs`): every PTY feeds a headless `vt100` emulator.
  A 200 ms monitor hashes the rendered screen; `working` while it changes (or
  shows a busy footer such as `esc to interrupt`, for up to 20 s without
  change), `attention` when a settled screen shows a permission menu
  (`1. Yes`/`1. Allow`… or `(y/n)`), `idle` otherwise. Shells are `working`
  while a foreground job other than the shell runs.
- **Delivery** (`plan_delivery`): bracketed paste + Enter when the program
  enabled DECSET 2004; otherwise text then Enter after 300 ms (newlines
  flattened). Control bytes are stripped from prompts.
- **Canvas commands** (`list`, `note …`, `connect`) are forwarded to the
  frontend (`canvas_request` event → `src/lib/canvasBridge.ts` →
  `canvas_respond`), which owns the graph. An agent reaches only notes wired
  to its terminal, or chained to such a note.
- **Roles** (`roles.rs`): `<project>/.narrater/roles/<key>/{CLAUDE.md,AGENTS.md}`
  (+ `.gemini/settings.json` / `.qwen/settings.json` pointing at AGENTS.md);
  the agent starts there and the files point back to the project.

## Durable asks

Every `ask` is a record in the backend (`src-tauri/src/asks.rs`), whether it
blocks or not: the synchronous `ask` is `--no-wait` plus a wait on its own id.
The ask runs as a background task (`run_ask` in `ipc.rs`), so a caller whose
shell tool timed out can still collect it with `narrater wait <id>`.

- **States**: `queued` → `delivered` → one of `done`, `attention` (permission
  menu / y-n prompt), `answered` (ask-back), `timeout`, `exited`, `cancelled`
  (removed from the queue by the user) or `unknown`.
- **Persistence**: JSON lines in `~/.config/narrater/asks.jsonl`, one line per
  state change (the last line of an id wins), compacted on load to the newest
  500. An ask that was in flight when the app stopped comes back as `unknown`
  — its target may have finished, but nothing observed it.
- **Collecting**: a bare `wait` returns the caller's finished `--no-wait`
  asks one at a time, each once (`reported`); `wait <id>` returns any of the
  caller's asks, collected or not. Asks are private to their caller.

## Testing the heuristics against a real program

```sh
cd src-tauri
cargo run --example turn_probe -- --shell 'sleep 2; echo done' /bin/bash
cargo run --example turn_probe -- 'Reply with PONG' claude
```

The probe spawns the program in a PTY, waits for idle, delivers the prompt
with the app's delivery plan and prints each turn-state transition plus the
final screen. Run it when adding a new agent preset or after an agent CLI
changes its TUI.

### Measuring the reader

`turn_probe` shows one run. To *measure*, `turn_eval` runs scenarios against an
independent oracle (the command's own end timestamp; Claude Code's `Stop` and
`PermissionRequest` hooks, used only by the evaluator) and reports, per run,
the state an ask would return and its latency (negative = premature):

```sh
cd src-tauri
cargo run --release --example turn_eval -- --reps 5 --tmux-fg pane          # shells, direct and in tmux
cargo run --release --example turn_eval -- --reps 5 --claude --only claude  # needs a logged-in `claude`
cargo run --example turn_replay -- target/turn-eval/claude-short-1.cast     # replay a recording
```

Each run is recorded as an asciicast plus a timeline; recordings copied to
`tests/transcripts/` (with their `.meta.json`) become regression tests
(`cargo test --test turn_transcripts`). Method and results:
`docs/pesquisa/leitor-de-estado.md`.
