# The `narrater` CLI and protocol

Every terminal on the canvas can reach the agents and notes connected to it
through the `narrater` CLI — a small Rust binary (`narrater-cli`, std +
serde_json only, `src-tauri/src/bin/narrater-cli/`) shipped next to the app
and copied at boot to `~/.local/bin/narrater` (temp file + rename, skipped
when identical). It only parses the command line and sends one JSON request
over the app's socket; the logic lives in the app. A
`narrater` skill teaching it is installed in `~/.claude/skills` and
`~/.agents/skills`, so any agent CLI that supports skills (Claude Code, Codex,
Gemini CLI, OpenCode…) knows how to use it.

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
| `narrater browser create URL ["Name"] [--size WxH]` | Browser next to you, connected to you |
| `narrater browser <verb> "Browser" …` | snapshot, click, fill, type, key, navigate, screenshot, evaluate, logs, resize, ua… (`narrater help browser`) |
| `narrater recruit "Name" [--preset P] [--model M] [--role R] [--command C] [--dir D]` | Lead: spawn a teammate next to you, connected to you; `--model` goes to the agent's own `--model` flag |
| `narrater recruit ["New"] --preset P [--model M] --replace "Old"` | Lead: swap the agent of a teammate in place (node, connections, position kept) |
| `narrater team templates` | The team shapes the generator knows (solo, dev-reviewer, dev-qa, readers, parallel-devs), with when each pays off and its cost |
| `narrater team create --template T --task "…" --reason "…" [--check C] [--model M] [--count N] [--isolate]` | Lead, or any agent with Automatic teams on: build a whole team (terminals, wiring, task and why notes); `--spec JSON` for a custom shape |
| `narrater dismiss "Name"` | Lead: stop and remove a connected teammate |
| `narrater preset list` | Lead: agent presets for `--preset` |
| `narrater role list \| show \| create \| write \| edit \| assign \| delete` | Lead: manage role presets; `assign` restarts the teammate with the role |
| `narrater notify "message"` | Lead: desktop notification (notify-send) |
| `narrater routine list \| show \| create \| edit \| enable \| disable \| run \| delete` | Lead: scheduled prompts/commands into a terminal of the scene, or reminders (`narrater help routine`) |
| `narrater scene list \| create \| rename \| move` | Lead: scenes (scenes with a directory), sidebar groups/folders, `--from` clones |
| `narrater branch list \| create \| land \| delete` | Lead: branches of this scene — a git worktree on its own branch when possible; land/delete only from Main |
| `narrater branch status ["Text"] [--state S] [--progress 2/5]` | Any agent: the status line of its branch (`--branch` is Lead-only); blocked/review/done notify the user |
| `narrater say "text" \| <<'EOF' \| --file P \| --attach P \| --progress "…"` | NarraTer Chat: reply to the user's chat message (each say is a bubble) |
| `narrater recall [thread] [--turns N \| --last … \| --from D [--to D] \| --all] [--json]` | NarraTer Chat: replay a thread; `recall list`, `recall attachment ID` |
| `narrater debug` | Environment + socket diagnostics |
| `narrater help [command]` | Help |

## Lead mode

Management commands only work from a terminal in **Lead mode** — the user
turns it on per terminal (the crown in the tile header, or the option in the
New Terminal dialog): the user decides which agent may
spawn others. A Lead's `narrater list` also shows each teammate's own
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

Who may: a Lead terminal, or any agent when the user turns on **Automatic
teams** (the team button in the toolbar; `auto_teams` in
`~/.config/narrater/preferences.json`, off by default). Members of a generated
team carry its name (`team` in the scene) and can't generate teams. With
`--isolate`, each writer gets its own branch (a git worktree). Taking a team
down is not automated yet: `dismiss` its members.

A swap (`--replace`, `role assign`) respawns the process under the **same
node id**: the backend kills the old process, drops asks waiting on it, and
its reader thread exits silently (no `pty_exit` for the new session); the
frontend gives the tile a fresh xterm (`sessionGen`).

## Browsers

A browser is a real Chrome tab (`src-tauri/src/browser/`): NarraTer launches a
headless Chrome/Chromium on first use (Google Chrome, Chromium, Brave, Edge on
PATH, a Playwright Chromium, or `$NARRATER_BROWSER`) with its own profile in
`~/.local/share/narrater/browser-profile`, and drives one tab per browser node
over the DevTools Protocol (a minimal client in `browser/cdp.rs`).

- **The tile** paints the tab's screencast (`Page.startScreencast`, JPEG
  frames via the `portal_frame` event) only while it's on screen, and
  forwards mouse, wheel, keyboard and paste as `Input.*` events — so the page
  scales and moves with the canvas like any node.
- **Agents** use `narrater browser …` on the same tab. `snapshot` runs a
  script that tags interactive elements with `data-narrater-ref` and lists
  them as `@eN` refs (shadow DOM included); actions resolve refs, CSS or
  `x,y`, then use real input events (clicks are mouse presses, typing is
  `Input.insertText`).
- **Access**: a browser is reachable by the terminals wired to it (the canvas
  mirrors browsers and links to the backend with `portals_sync`). Browsers only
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
and the page shows it; click and type in it as in any page. Agents drive it like a browser, with coordinates
(`narrater browser click "Gimp" 350,200`, `type`, `key`, `screenshot`). Closing the page stops the program; a
scene saved with a program page starts it again when the page is seen.

It needs one of these on the machine:
- **xpra** 4 or later, with its HTML5 client (`xpra-html5`), or
- **Xvfb, x11vnc, websockify and novnc** (Debian/Ubuntu: `sudo apt install xvfb x11vnc websockify novnc`).
  With `matchbox-window-manager` too, the program fills its page.

## Me: the user's information

**Me** keeps the user's own information — facts (name, address, phone), files (CV, photos, documents), site
accounts and secrets (API keys, tokens) — so every agent, whatever AI runs in it, can use it instead of asking again
(`src-tauri/src/me.rs`, `src/components/MePanel/`). Open it from the sidebar; drag *Me* from the shelf onto the
canvas and wire agents to it.

```sh
narrater me                                   # what this scene may use (names, kinds, levels)
narrater me get "Address"                     # a fact; for an account, its username and site
narrater me file "CV"                         # path of a private, temporary copy of the file
narrater me fill "LinkedIn" "LinkedIn" @e4    # type the account's password into a password field
narrater me fill "LinkedIn" "LinkedIn" @e3 --username
narrater me run "GitHub token" --env GH_TOKEN -- gh api user
narrater me suggest "Shoe size" "42"          # the user approves before it's saved
```

The rules, all enforced by the app (never by the agent):

- **Encrypted at rest.** The vault (`~/.local/share/narrater/me/`) is encrypted with a password only the user knows
  (Argon2id + XChaCha20-Poly1305). The key lives only in the app's memory: when Me is locked, or the app is closed,
  nothing can be read — not even by a program running as the user.
- **Per scene.** Each item is open to every scene or only to some. Other scenes don't learn it exists.
- **Per connection.** *Public* items are open to any agent of the scene; *private* items and secrets only to agents
  wired to the *Me* node. Remote scenes (SSH, Docker) get nothing.
- **Secrets are used, never read.** `get` never returns them. `fill` types a password only into a password field,
  over https, on the item's own site (or a subdomain), and only on a page no agent has run JavaScript in since it
  loaded; afterwards `browser evaluate`/`html` are off on that page until it navigates. `run` has the app itself run one
  command (the program resolved on the app's PATH, the app's environment, the caller's folder) with the secret in an
  environment variable, after the user approves that exact command, and replaces the value in its output with
  `[secret: Name]`. The agent's process never receives the value. Every reply of the CLI is also scrubbed of every secret.
- **Each use asks the user.** `fill` can be allowed once or for the scene (until the app closes); `run` and
  `suggest` are always once. Unanswered requests end after two minutes and nothing is used.
- **Activity** records what was used, by whom, never the value.

- **Browsers are driven over a private pipe**, never a DevTools port: no other process can attach to a page and read
  what was typed.

Limits: an approved command gets the secret and can do anything with it — read the command before allowing it. A
process running as the user can still read the app's memory with a debugger where ptrace is allowed, or fake input
on an X11 desktop; Me guards against agents doing their work, not against malware with the user's own permissions.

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
aimed at it. Creating and editing is Lead-only. The old
per-tile "scheduled prompt" is now a routine (scenes are migrated on load).

## Scenes and branches

**Scenes** are the scenes in the sidebar, each with an optional working
directory (right-click a scene → *Set directory…*, or
`narrater scene create --dir`), filed under groups and folders. The
layout lives in `~/.config/narrater/workspaces.json` (backend-owned: agents
refile scenes without racing the canvas auto-save). New terminals start
in the branch's or the scene's directory. `--from` deep-copies a scene
with fresh ids and paths retargeted onto the new directory.

**Branches** are levels of one scene: every node has a branch (`data.floor`,
absent = main), the canvas shows one branch at a time (branch bar, top-left),
and **every branch's terminals keep running** — so `ask`/`check` span branches.
When the scene directory is a git repository, a branch gets a
`git worktree` on its own branch under `~/.local/share/narrater/floors/`
(`src-tauri/src/floors.rs`) — or a
copy-on-write clone where the disk supports it. `narrater recruit --branch "F"` staffs a branch from anywhere.

Each level carries a **status line** (`FloorMeta.status`, and
`ground_status` in the scene file) that agents post with
`narrater branch status`; the chip shows its state as a colored dot plus the
progress, the tooltip the text. Moving into `blocked`/`review`/`done` raises
a toast and a desktop notification.

**Landing** (`narrater branch land`, or *Land…* on the chip's menu) keeps the
branch's branch in the repo and removes the worktree; `--into BRANCH` merges
it first — `git merge` when BRANCH is checked out on Main, otherwise
`merge-tree --write-tree` + `commit-tree` + `update-ref` (or a fast-forward).
Conflicts are found with `merge-tree` *before* anything changes, and
uncommitted work on the branch (untracked included) or on Main (tracked)
refuses the land. **Deleting** from the chip keeps the branch;
`narrater branch delete` deletes it unless `--keep-branch` (printing the sha
to restore it), and a dirty worktree needs `--force`. Both CLI verbs run only
from a terminal on Main.

## Live scenes

Several scenes run at once. The canvas store keeps
the scene on screen in its top-level fields and the others that are running
in `background`; switching scenes stashes one and restores the other — no
terminal stops. Every CLI request is served against the caller's own scene
(`sceneOfNode(req.from)`), so agents off screen keep using notes, recruit,
branches and browsers. The backend names terminals per scene (`names.rs`):
`Dev` here and `Dev` elsewhere are different agents, and `Dev @ Frontend`
addresses across scenes. `recruit --scene` wakes the target scene (from
disk, in the background) and records a cross-workspace link in
`~/.config/narrater/links.json`; links count as connections, and opening a
scene wakes the scenes linked to it. Routines fire for every live scene.
"Stop agents" in a scene's sidebar menu puts a background scene to sleep.

Navigation: `Ctrl+Tab` cycles recent scenes; the `Ctrl+Space` prefix
then `n/p`, `1…9`, `l`, `w`, `o/O`, `f/F`, `?` (`src/components/WorkspaceNav`).
Keys are captured before xterm, so they work from inside a terminal.

## Remote scenes (SSH, Docker)

A scene's `environment` (in `scenes.json`) can be an SSH server or a
running Docker container (`src-tauri/src/environments.rs`). Terminals of such
a scene are `ssh -tt … sh .narrater/launch/<key>.sh` or `docker exec -it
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
