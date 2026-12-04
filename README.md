# NarraTer

*Narrator + Terminal.*

An infinite canvas for terminals and AI agents on Linux. Every terminal is a
node; you place agents on the canvas, connect the ones that may talk to each
other, and watch them work. Delegations travel along the connections, answers
and reports come back, and notes sit next to the agents that read them.

A **scene** can be closed and reopened: leave, come back tomorrow, and your
agents are exactly where you left them.

---

In practice: NarraTer is a spatial manager for terminals and AI agents on
Linux — an infinite canvas, like Figma but for terminals, where you position
sessions, wire agents together, and watch them collaborate. Inspired by
[Maestri](https://www.themaestri.app/en) (macOS-only); NarraTer brings the
concept to Linux.

## Features

- **Start a scene from a goal**: a new scene asks *What should this scene get
  done?* ("Keep my LinkedIn profile up to date with what I'm building"). Pick
  the Lead's agent and model and press *Start*. NarraTer places one agent, the
  Lead, and gives it the goal as soon as it is ready. The Lead decides who else
  is needed (alone by default; a team only with a reason), opens browsers for
  any website (you sign in there yourself), writes the plan in a "Goal" note
  and starts working. The *Goal* page (in the sidebar, above the cast) shows
  the goal, the cast and the browsers, and takes a new goal. Each scene without
  a project gets its own folder in `~/narrater-scenes/`.
- **Infinite canvas** with pan/zoom, undo/redo, a floating toolbar and a
  Ctrl+K command palette.
- **Terminals as nodes**: spawn Shell, Claude Code, Codex, Gemini CLI,
  OpenCode or any custom command anywhere on the canvas, each in its own
  working directory (xterm.js frontend, real PTYs in the Rust backend, with
  zoom-aware culling and level-of-detail rendering). Every terminal of a scene
  runs whether or not it's on screen.
- **Reports when an agent finishes**: hand an agent a task (through the
  composer, the chat, a routine or by typing in its terminal) and, when it's
  done, NarraTer tells you — "*Redator finished.*", how long it took and what it
  said at the end (read from Claude Code's transcript when there is one) — in a
  notice and in *Activity*. No approval step, no cooperation from the
  agent: the end of the turn comes from its screen.
- **Activity** (Ctrl+J, or the pulse button in the toolbar): a history of
  every agent state (working, ready, needs you), every ask from request to
  answer (with how long it took and whether the answer came from the agent's
  transcript or its screen), direct messages, starts and exits. NarraTer writes
  it itself as things happen, never an agent, to
  `~/.config/narrater/activity.jsonl`, so it survives restarts. Filter by agent,
  by kind, or click an ask's `#id` to follow that one request.
- **Six node types**: terminal, note, text, file tree, attachment and browser.
- **Browsers**: a browser is a real Chrome tab rendered live on the
  canvas (headless Chrome over the DevTools Protocol). You browse it like a
  normal tab; agents wired to it automate it with `narrater browser …` —
  accessibility-style snapshots with `@e1` refs, clicks, forms, keys,
  screenshots, console logs, responsive resize and user-agent presets.
  Requires Google Chrome or Chromium.
- **Agents from any vendor talk to each other**: connect two terminals and
  either side can `narrater ask` the other. The prompt is typed into the
  target's terminal when it's idle, and `ask` returns what the target's
  screen shows once its turn is over — the target needs no plugin, hook or
  special protocol, so Claude can ask Codex, Gemini can ask a shell, and so on.
  `--no-wait` returns an ask id instead of blocking, and `narrater wait`
  collects answers as they finish; asks survive an app restart.
  See [docs/narrater-cli.md](docs/narrater-cli.md).
- **Lead mode**: turn it on for an agent (crown in its header) and it can
  assemble a team by itself — `narrater recruit` spawns teammates next to it
  (any preset, any role), `--replace` swaps a teammate's agent in place,
  `dismiss` removes one, and `narrater role …` manages role presets.
- **Team generator**: `narrater team create --template dev-reviewer --task "…"
  --reason "…"` builds a whole team at once — terminals with agent, model and
  role, the wiring and a task note with its acceptance check. Shapes: solo,
  dev-reviewer, dev-qa, readers, parallel-devs. Turn on **Automatic teams**
  (team button in the toolbar) to let agents build one when a task is worth it;
  one agent stays the default, because in our benchmark a single agent beat
  every team on time with the same result.
- **Acceptance checks**: `narrater ask "Dev" "…" --check "make test"` — NarraTer
  runs the check after the agent's turn and reports `failed` with the output
  instead of trusting the agent's "done".
- **Routines**: scheduled prompts or commands fired into a terminal (or
  desktop reminders) — `--every 30m`, `--daily 09:00`, `--weekly
  mon,fri@09:00`, `--once …`, with an optional pre-run script whose output
  fills the prompt. A backend scheduler, idle-gated delivery, and a Routines
  panel in the sidebar.
- **Chat with your agents**: the chat button on an agent opens a panel with
  seven color threads, attachments and inline images; the agent replies with
  `narrater say`, sends progress updates, and replays a thread with
  `narrater recall` after a restart.
- **Shared notes**: agents create, read and edit sticky notes connected to
  them (`narrater note …`) and can wire agents and notes together
  (`narrater connect`).
- **Roles**: reusable role presets (name, color, instructions). A role reaches
  the agent as `CLAUDE.md` + `AGENTS.md` in `<project>/.narrater/roles/<id>/`,
  where the agent is started — every agent CLI loads its instruction file
  natively. A role can be flagged **delegate-only (orchestrator)**: the agent
  only coordinates (Claude Code also loses its file-editing tools). The
  default roles are **Leader** (delegate-only) and **Developer**.
- **Scenes (scenes)**: auto-saved (1s debounce, Ctrl+S to flush) as JSON
  under `~/.config/narrater/scenes/` and restored on load. Each can have a
  working directory and be filed under sidebar groups and folders.
- **Branches**: levels inside a scene. When the scene's directory is a git
  repository a branch is a `git worktree` on its own branch, so agents can
  experiment there without touching your checkout — and still talk to the
  agents on other branches.
- **Sticky notes, sketch layer and edge history** for annotating and auditing
  what your agents did.

## Stack

- [Tauri 2](https://tauri.app/) — Rust backend (PTY management,
  Unix-socket IPC between agents, scene persistence)
- React 18 + TypeScript + Vite — frontend
- [@xyflow/react](https://reactflow.dev/) (React Flow) — canvas
- [xterm.js](https://xtermjs.org/) — terminal rendering (WebGL addon)
- Zustand — state (the store is the single source of truth for the canvas)
- Tailwind CSS + Framer Motion — styling and animation

## Running the app

### Prerequisites

- Node.js (18+) and npm
- Rust (stable) — `rustup` recommended
- The [Tauri 2 Linux system dependencies](https://tauri.app/start/prerequisites/).
  On Ubuntu/Debian:

  ```sh
  sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
    libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
  ```

### Quick start

```sh
./iniciar.sh                    # builds only when the code changed, then opens the app
./iniciar.sh --dev              # development mode (hot reload)
./iniciar.sh --instalar-atalho  # adds "NarraTer" to the application menu
```

The first run builds the release binary (several minutes); later runs open at
once. The log is in `~/.local/state/narrater/iniciar.log`.

### Run (development)

```sh
npm install        # first time only
npm run tauri dev
```

This starts the Vite dev server on `http://localhost:1420` and launches the
desktop window with hot reload. The first run compiles the Rust backend and
takes a few minutes; subsequent runs start in seconds.

### Build (production)

```sh
npm run tauri build
```

The bundled binary and packages land in `src-tauri/target/release/`.

### Tests

```sh
cd src-tauri && cargo test   # Rust backend tests
npx tsc --noEmit             # frontend typecheck
```

## How agent communication works

The terminal is the universal API, so nothing depends on which AI runs inside it.

1. **Screen model.** Every PTY is mirrored into a headless terminal emulator
   (`vt100`) in the backend (`src-tauri/src/screen.rs`). From the rendered
   screen it derives each terminal's turn state — `working` (screen changing,
   or a busy footer like `esc to interrupt`), `idle` (settled), or
   `attention` (a permission menu / y-n prompt) — and whether the program
   enabled bracketed paste. Shells are `working` while a foreground job runs.
2. **CLI + skill.** At boot NarraTer installs the `narrater` CLI in
   `~/.local/bin` and a `narrater` skill in `~/.claude/skills` and
   `~/.agents/skills` (read by Claude Code, Codex, Gemini CLI, OpenCode…).
   Each terminal gets `NARRATER_ID`, `NARRATER_TOKEN` and `NARRATER_SOCKET`;
   the CLI speaks JSON over a private Unix socket
   (`/tmp/narrater-<pid>/narrater.sock`).
3. **ask.** The prompt waits in the target's queue until it's idle, is typed
   in as `[narrater from X]: …` (bracketed paste when the program enabled
   it), and the call blocks until the target settles; it returns the screen.
   If the target messages the caller back meanwhile (`narrater ask "X" …`),
   that resolves the waiting ask instead (the *ask back* pattern, for answers
   longer than a screen). `check` reads a screen, `--raw` types keys,
   `--batch` fans out in parallel.
4. **Connections** are undirected and only gate who can reach whom.

## Distribution goal

`sudo apt install narrater` — a `.deb` via GitHub Releases plus an APT
repository, and Flatpak for universal Linux distribution.

## License

Not yet defined.
