<div align="center">

# ✒️ NarraTer

### *Narrator + Terminal*

**An infinite canvas where your terminals and AI agents work side by side, and you tell the story.**

<sub>Linux · Tauri 2 · Rust · React</sub>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/canvas-night.png">
  <img src="docs/img/canvas-day.png" alt="A NarraTer scene: three agents wired together on a paper-and-ink canvas, with a folder, a browser and a camera" width="100%">
</picture>

<br>

[What it is](#-what-it-is) ·
[A tour](#-a-tour) ·
[How it works](#-how-it-works) ·
[Everything it does](#-everything-it-does) ·
[The CLI](#-the-cli-agents-use) ·
[Run it](#-run-it)

</div>

---

## 📖 What it is

Every terminal has a voice of its own. A shell does exactly what it's told. Claude thinks out loud.
Codex keeps its head down and writes. Each of them is good on its own, but put them in a room and
**someone has to decide who speaks to whom**.

That someone is you. NarraTer gives you a desk with endless room:

- 🖋 **Place** terminals and agents anywhere on an infinite canvas.
- 🔗 **Connect** the ones that may talk. A line between two agents is permission, and nothing else gets through.
- 👀 **Watch** the work happen: who is working, who is ready, who needs you, and what each one changed.

Close the app, come back tomorrow, and every agent is exactly where you left it. A **scene**
remembers its layout, its notes and its history.

> [!TIP]
> You don't have to place anyone by hand. Open an empty scene, write **what it should get done**,
> and press *Start*. A **Lead** agent reads the goal, decides whether it needs help, opens the
> browsers it needs, writes the plan in a note, and gets going.

---

## 🎬 A tour

<div align="center">
  <img src="docs/img/tour.gif" alt="Animated tour: peeking at an agent from the sidebar, opening Activity, an agent's details with its changes and earlier versions, and switching to Night" width="100%">
  <br>
  <sub>Peek at an agent from the cast · read <b>Activity</b> · open an agent's details · turn on <b>Night</b></sub>
</div>

<br>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/img/goal.png" alt="An empty scene asking what it should get done">
      <p align="center"><b>Start with a goal</b><br><sub>Write what you want done and pick the Lead's agent and model. The Lead handles the rest.</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/img/activity.png" alt="The Activity panel at night">
      <p align="center"><b>Activity</b><br><sub>Every state, every question and answer, every exit, written down as it happens.</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/img/details.png" alt="An agent's details: its changes, earlier versions and checks">
      <p align="center"><b>An agent's details</b><br><sub>What it did, the files it changed, what it cost in tokens, and earlier versions you can restore with one click.</sub></p>
    </td>
  </tr>
</table>

---

## 🧭 How it works

**The terminal is the universal API.** NarraTer never asks an agent to install a plugin, speak a
protocol or run a hook. It reads the screen the way you do. That is why Claude can ask Codex, Gemini
can ask a shell, and any CLI you bring will just work.

```mermaid
sequenceDiagram
    autonumber
    participant L as 🧠 Lead (Claude Code)
    participant N as ✒️ NarraTer
    participant D as 🛠 Dev (Codex)
    L->>N: narrater ask "Dev" "Add a coupon to the cart" --check "npm test"
    Note over N: Is there a line between Lead and Dev?<br/>No line, no conversation.
    N-->>N: waits until Dev's screen is idle
    N->>D: types the prompt into Dev's terminal
    Note over D: works… (NarraTer watches the screen)
    D-->>N: turn is over: the screen settles
    N-->>N: runs npm test (the acceptance check)
    N->>L: Dev's answer + "check passed" (or the failing output)
```

<details>
<summary><b>Under the hood</b>, in four steps</summary>

<br>

1. **A screen for every terminal.** Each PTY is mirrored into a headless terminal emulator in the
   Rust backend (`src-tauri/src/screen.rs`). From what's on that screen NarraTer works out each
   agent's state: **working** (the screen is moving, or a footer says `esc to interrupt`), **ready**
   (settled) or **needs you** (a permission menu or a y/n prompt).
2. **A CLI and a skill.** At startup NarraTer installs the `narrater` CLI in `~/.local/bin`, plus
   skills in `~/.claude/skills` and `~/.agents/skills` that Claude Code, Codex, Gemini CLI and
   OpenCode all read. Each terminal gets its own identity and token, and the CLI talks JSON over a
   private Unix socket.
3. **Questions wait their turn.** A prompt waits in the target's queue until it is idle, gets typed
   in (bracketed paste when the program supports it), and the call returns once the target's turn is
   over. Questions survive an app restart. A timeout never resends anything.
4. **Lines are permission.** Every request from the CLI is checked against the canvas: if two agents
   aren't connected, they can't reach each other.

</details>

---

## ✨ Everything it does

<table>
  <tr>
    <td width="33%" valign="top">
      <h4>🗺 The canvas</h4>
      Infinite pan and zoom, undo/redo, a floating toolbar, a <kbd>Ctrl</kbd>+<kbd>K</kbd> palette, a sketch layer, and a camera that can follow whoever starts or finishes a turn.
    </td>
    <td width="33%" valign="top">
      <h4>💻 Any agent, any CLI</h4>
      Shell, Claude Code, Codex, Gemini CLI, OpenCode or any command, each in its own folder, with real PTYs. Every terminal in a scene keeps running when it's off screen.
    </td>
    <td width="33%" valign="top">
      <h4>🗣 Agents that talk</h4>
      <code>narrater ask</code> between connected agents, from any vendor to any other. <code>--no-wait</code> and <code>narrater wait</code> let one question become several running in parallel.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h4>👑 Lead mode</h4>
      Turn it on for an agent and it can build its own team: <code>recruit</code> teammates, swap one's agent in place, <code>dismiss</code> another, manage roles.
    </td>
    <td valign="top">
      <h4>✅ Acceptance checks</h4>
      <code>--check "make test"</code> runs after the agent's turn. NarraTer reports <i>failed</i> with the output instead of taking "done" on faith.
    </td>
    <td valign="top">
      <h4>🔔 It tells you when it's done</h4>
      <i>"Dev finished."</i> How long it took, what it said at the end, and what it cost. No approval step, and nothing needed from the agent.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h4>🌐 Browsers on the canvas</h4>
      A real Chrome tab, live on the canvas, with a profile that remembers your logins. Agents drive it with snapshots and <code>@e1</code> refs, clicks, forms, keys, screenshots and console logs.
    </td>
    <td valign="top">
      <h4>🪟 Desktop apps as pages</h4>
      <code>narrater app open gimp</code> runs a program on a screen of its own and shows it on the canvas. Start a web server in a terminal and its page opens next to it.
    </td>
    <td valign="top">
      <h4>🌿 Branches</h4>
      Separate canvases inside one scene. In a git repository each branch gets its own <code>git worktree</code>, so agents can experiment without touching your checkout, then you merge the work back with <code>land</code>.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h4>🗂 Notes, folders and a shelf</h4>
      Notes that agents read and write, live folder trees marked with who changed what, a camera, and a shelf of things to drag onto the canvas.
    </td>
    <td valign="top">
      <h4>⏰ Routines</h4>
      Prompts or commands on a schedule (<code>--every 30m</code>, <code>--daily 09:00</code>, <code>--weekly mon,fri@09:00</code>), delivered only when the terminal is idle.
    </td>
    <td valign="top">
      <h4>⏪ Earlier versions</h4>
      Before every turn NarraTer saves the agent's folder. Restore one agent, or the whole scene, to any earlier moment.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h4>💬 Chat</h4>
      Color-coded threads with each agent, with attachments and images. Agents reply with <code>narrater say</code> and catch up with <code>narrater recall</code>.
    </td>
    <td valign="top">
      <h4>🎭 Roles and teams</h4>
      Reusable roles delivered as <code>CLAUDE.md</code> + <code>AGENTS.md</code> in the folder where the agent starts. <code>narrater team create</code> builds a whole team, with its connections, in one go.
    </td>
    <td valign="top">
      <h4>🔐 Me</h4>
      Your name, address, CV, photos, logins and API keys, kept once and encrypted, for every agent of any vendor. Secrets are <i>used</i>, never shown: typed only on their own site, or handed to one command you approve.
    </td>
  </tr>
  <tr>
    <td colspan="3" valign="top">
      <h4>🌗 Day and Night</h4>
      Paper and ink by day, warm paper under a lamp at night. Literata for names, Inter for controls, JetBrains Mono for what the agents type.
    </td>
  </tr>
</table>

> [!NOTE]
> **One agent is the default, on purpose.** In our benchmark, a single agent beat every team on
> time and matched them on results. Teams are there when a task really splits: independent parts,
> a reviewer who needs a fresh context, or work too big for one context.

---

## ⌨️ The CLI agents use

Every agent inside NarraTer can use `narrater`. Here's what a Lead's turn can look like:

```sh
# Who can I reach?
narrater list

# Hand off a task, and don't take "done" on faith
narrater ask "Dev" "Add a 10% coupon to the cart total" --check "npm test"

# Ask two agents at once, then collect the answers as they arrive
narrater ask --batch '{"Dev": "fix the double coupon", "Reviewer": "review src/cart.ts"}' --no-wait
narrater wait

# Open the app's page on the canvas and look at it
narrater browser create http://localhost:5173 "App"
narrater browser screenshot "App"

# Give risky work its own git worktree, and staff it
narrater branch create "Checkout v2"
narrater recruit "Tester" --preset codex --branch "Checkout v2"

# Use the user's information instead of asking again (passwords ask the user first)
narrater me get "Address"
narrater me fill "LinkedIn" "LinkedIn" @e4

# Leave a note on the canvas for the next agent
narrater note create "1. cart total  2. coupon  3. README" --name "Plan"
```

The full reference is in [docs/narrater-cli.md](docs/narrater-cli.md), and `narrater help <command>`
explains any command.

---

## 🚀 Run it

<details open>
<summary><b>Prerequisites</b></summary>

<br>

- Node.js 18+ and npm
- Rust (stable), installed with `rustup`
- The [Tauri 2 Linux dependencies](https://tauri.app/start/prerequisites/). On Ubuntu/Debian:

  ```sh
  sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
    libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
  ```

- Optional: Google Chrome or Chromium for browsers on the canvas; `xvfb x11vnc websockify novnc` (or
  xpra 4+) for desktop apps as pages.

</details>

### One command

```sh
./iniciar.sh                    # builds only when the code changed, then opens the app
./iniciar.sh --dev              # development mode with hot reload
./iniciar.sh --instalar-atalho  # adds NarraTer to your application menu
```

The first run builds the release binary, which takes a few minutes; after that the app opens at once.

### By hand

```sh
npm install && npm run tauri dev   # development
npm run tauri build                # release build → src-tauri/target/release/
```

### On Windows

NarraTer also runs on Windows 10 (1809+) and 11. You need:

- Node.js 18+, Rust (stable, `rustup`, MSVC toolchain) and the
  [Visual Studio C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the
  *Desktop development with C++* workload (MSVC + Windows SDK). WebView2 ships with Windows.
- [Git for Windows](https://git-scm.com/download/win): branches use `git`, and acceptance checks
  (`--check`) and routine scripts run in its bash.
- Optional: Chrome or Brave for browsers on the canvas (Microsoft Edge is used when neither is installed).

```powershell
npm install
npm run tauri dev     # development
npm run tauri build   # installer → src-tauri\target\release\bundle\nsis\NarraTer_<version>_x64-setup.exe
```

What changes on Windows:

- A *Shell* agent opens PowerShell 7 when installed, else Windows PowerShell (`NARRATER_SHELL` picks
  another). Terminals run on ConPTY.
- The `narrater` CLI is installed to `%USERPROFILE%\.local\bin\narrater.exe` and talks to the app over
  loopback TCP (`NARRATER_SOCKET=tcp:127.0.0.1:PORT`); every request still carries the terminal's token.
- Terminals, the canvas and browser pages draw on the GPU (WebGL through Direct3D 11); the window asks
  Windows for the high-performance GPU.
- Not on Windows: persistent sessions (tmux), desktop apps as pages (they need an X display), and
  `--copy` branches (NTFS can't clone instantly; plain worktree branches work).
- App data lives in `%LOCALAPPDATA%\app.narrater` and `%APPDATA%\narrater`.

### Tests

```sh
cd src-tauri && cargo test   # backend
npx tsc --noEmit             # frontend typecheck
npm run check:design         # colors, text sizes and wording on screen
npm run ui:shot              # screenshots of the real frontend (Day and Night)
```

---

## 🧱 Built with

| | |
|---|---|
| **[Tauri 2](https://tauri.app/) + Rust** | PTYs (ConPTY on Windows), the screen model, the queue, IPC (Unix socket; loopback TCP on Windows), git worktrees, saving scenes |
| **React 18 + TypeScript + Vite** | the interface |
| **[React Flow](https://reactflow.dev/)** | the canvas |
| **[xterm.js](https://xtermjs.org/)** | terminals, rendered with WebGL |
| **Zustand** | state (the store owns the graph) |
| **Tailwind CSS + Framer Motion** | styling and motion |

---

<div align="center">

**Where it's going:** `sudo apt install narrater`, with a `.deb` on GitHub Releases, an APT repository and Flatpak.

<sub>License not yet defined.</sub>

<br>

*Every terminal has a voice. NarraTer lets you direct them.* ✒️

</div>
