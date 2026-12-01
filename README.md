# NarraTer

*Narrator + Terminal.*

Every terminal is a character. A shell that does exactly what it's told. A
Claude that thinks out loud. A leader that gives orders but never touches the
code; a developer that asks its leader — not you — when in doubt. Alone, each
one just runs commands. Together, they need someone to tell the story.

That someone is you. NarraTer hands you the narrator's desk: an infinite
canvas where you place your characters, draw the lines of who may talk to
whom, and set the plot in motion. Delegations travel down the edges, questions
and reports climb back up the chain of command, and notes pile up in the
margins as the agents write down what they've learned. You don't type every
line of the story — you direct it.

And like any good book, a **scene** can be closed and reopened: leave, come
back tomorrow, and your characters are exactly where you left them.

---

In practice: NarraTer is a spatial manager for terminals and AI agents on
Linux — an infinite canvas, like Figma but for terminals, where you position
sessions, wire agents together, and watch them collaborate. Inspired by
[Maestri](https://www.themaestri.app/en) (macOS-only); NarraTer brings the
concept to Linux.

## Features

- **Start a scene from its premise**: a new scene asks *What is this scene
  about?* ("Keep my LinkedIn profile up to date with what I'm building"). Pick
  the Director's agent and model from chips and press *Set the scene*. NarraTer
  places one character, the Director, and gives it the premise as soon as it is
  ready. The Director decides the cast (alone by default; a team only with a
  reason), opens browser portals for any website (you sign in there yourself),
  writes the plan in a "Premise" note and starts working. *The premise* page (in
  the sidebar, above the cast) shows the premise, the cast and the portals on
  the table, and takes a new direction. Each scene without a project gets its
  own folder in `~/narrater-scenes/`.
- **Infinite canvas** with pan/zoom, undo/redo, a floating toolbar and a
  Ctrl+K command palette.
- **Terminals as nodes**: spawn Shell, Claude Code, Codex, Gemini CLI,
  OpenCode or any custom command anywhere on the canvas, each in its own
  working directory (xterm.js frontend, real PTYs in the Rust backend, with
  zoom-aware culling and level-of-detail rendering). Every terminal of a scene
  runs whether or not it's on screen.
- **Reports when a character finishes**: hand an agent a task (through the
  composer, the chat, a routine or by typing in its terminal) and, when it's
  done, NarraTer tells you — "*Redator finished.*", how long it took and what it
  said at the end (read from Claude Code's transcript when there is one) — in a
  notice and in *The story so far*. No approval step, no cooperation from the
  agent: the end of the turn comes from its screen.
- **The story so far** (Ctrl+J, or the pulse button in the toolbar; formerly the
  Activity panel): a history of
  every agent state (working, ready, needs you), every ask from request to
  answer (with how long it took and whether the answer came from the agent's
  transcript or its screen), direct messages, starts and exits. NarraTer writes
  it itself as things happen, never an agent, to
  `~/.config/narrater/activity.jsonl`, so it survives restarts. Filter by agent,
  by kind, or click an ask's `#id` to follow that one request.
- **Six node types**: terminal, note, text, file tree, attachment and portal.
- **Browser portals**: a portal is a real Chrome tab rendered live on the
  canvas (headless Chrome over the DevTools Protocol). You browse it like a
  normal tab; agents wired to it automate it with `narrater portal …` —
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
- **Maestro mode**: turn it on for an agent (crown in its header) and it can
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
- **Scenes (workspaces)**: auto-saved (1s debounce, Ctrl+S to flush) as JSON
  under `~/.config/narrater/scenes/` and restored on load. Each can have a
  working directory and be filed under sidebar groups and folders.
- **Floors**: levels inside a scene. When the scene's directory is a git
  repository a floor is a `git worktree` on its own branch, so agents can
  experiment there without touching your checkout — and still talk to the
  agents on other floors.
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

Same model as [Maestri](https://www.themaestri.app/en): the terminal is the
universal API, so nothing depends on which AI runs inside it.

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
