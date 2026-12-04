//! Help texts of the `narrater` CLI (`narrater help [command]`).

/// `narrater help` with no topic.
pub const MAIN: &str = r#"NarraTer — a spatial canvas for AI agents and terminals.

The narrater CLI lets agents talk to each other and share sticky notes on the
canvas. Only agents and notes connected to you on the canvas are reachable.

Usage:
  narrater list                                    List connected agents and notes
  narrater ask "Agent" "prompt"                    Send a prompt to a connected agent; returns its answer when it finishes
  narrater ask --batch '{"A": "prompt", "B": "prompt"}'
                                                   Ask several agents in parallel; JSON array once all finish
  narrater ask "Agent" "prompt" --no-wait          Send without blocking; prints an ask id (also works with --batch)
  narrater ask "Agent" "prompt" --check "CMD"      Done only if CMD passes in the agent's project (e.g. the tests)
  narrater wait [id…] [--all] [--timeout S]        The first of your asks to finish, with its answer (--all: every one)
  narrater asks [--all]                            Your recent asks, their ids and states
  narrater ask "Agent" --raw "2\n"                 Type raw input into the agent's terminal (menus, keys, shell input).
                                                   Escapes: \n Enter, \t Tab, \e ESC, \xNN byte (\x03 = Ctrl-C), e.g. \e[A up arrow
  narrater check "Agent"                           Read what the agent's terminal shows right now
  narrater note create ["content"] [--name "Name"]  Create a note on the canvas, linked to you; prints its name
  narrater note read "Note" [offset] [limit]       Read a note with line numbers (optional line range)
  narrater note write "Note" "content"             Replace a note's content entirely
  narrater note edit "Note" "old text" "new text"  Replace a substring within a note
  narrater note delete "Note"                      Remove a connected note (only on explicit user request)
  narrater connect "From" "To"                     Wire two things you can reach (agents or notes)
  narrater say "text" | <<'EOF' | --file PATH | --attach PATH | --progress "text"
                                                   (NarraTer Chat only) Reply to the user's chat message
  narrater recall [thread] [--turns N | --last day|week|month | --from DATE [--to DATE] | --all] [--json]
                                                   (NarraTer Chat only) What a chat thread remembers
  narrater recall list | recall attachment ID      (NarraTer Chat only) The seven threads; fetch an attachment
  narrater browser create URL ["Name"] [--size WxH]  Open a browser next to you, connected to you
  narrater camera look ["Camera"]                  A frame from a camera wired to you, as a PNG path
  narrater app open "COMMAND" ["Name"]             Run a desktop program (gimp…) as a page next to you
  narrater me [list]                               The user's own information you may use (Me); `narrater help me`
  narrater browser snapshot "Browser"                Elements with refs (@e1, @e2…) to use as selectors
  narrater browser click|hover|focus "Browser" @e3   Act on a ref, CSS selector or x,y
  narrater browser fill "Browser" @e2 "text"         Clear a field and type into it
  narrater browser type "Browser" [@e2] "text"       Type into the focused (or given) element
  narrater browser key "Browser" "Enter"             Press a key (ctrl+a, shift+tab…)
  narrater browser navigate "Browser" "url"          Go to a URL (also: info, screenshot, text, html, evaluate…)
                                                   Run `narrater help browser` for every browser command
  narrater recruit "Name" [--preset P] [--model M] [--role R] [--branch F] [--scene W] [--command C] [--dir PATH]
                                                   (Lead only) Spawn a teammate, auto-connected to you
  narrater recruit ["New Name"] --preset P --replace "Old"
                                                   (Lead only) Swap which agent runs on a teammate, in place
  narrater team templates                          Team shapes the generator knows, with when each pays off
  narrater team create --template T --task "..." --reason "why a team" [--check "CMD"] [--model M]
                                                   Build a whole team at once: terminals, wiring and notes
  narrater dismiss "Name"                          (Lead only) Stop and remove a connected teammate
  narrater preset list                             (Lead only) List agent presets for --preset
  narrater role list | show "Name"                 (Lead only) List roles / print a role's full prompt
  narrater role create "Name" "Prompt"             (Lead only) Add a role preset
  narrater role write "Name" "Prompt"              (Lead only) Replace a role's prompt
  narrater role edit "Name" "old" "new"            (Lead only) Replace a substring within a role's prompt
  narrater role assign "Recruit" "Role" | --none   (Lead only) Reassign a teammate's role (restarts it)
  narrater role delete "Name" [--force]            (Lead only) Delete a role; --force unassigns it first
  narrater notify "message"                        (Lead only) Send the user a desktop notification
  narrater scene create "Name" --dir PATH [--from "Source"] [--group G] [--folder F]
                                                   (Lead only) New scene rooted at PATH (optionally cloning another)
  narrater scene list | rename "Old" "New" | move "Name" --group G | --folder F | --root
                                                   (Lead only) The sidebar hierarchy; rename; refile
  narrater branch create "Name" [--git-branch NAME] [--existing-branch] [--copy] [--no-git] [--copy-main]
                                                   (Lead only) New branch of this scene — a git worktree when possible
  narrater branch create ["Name"] --pull-request NUMBER|URL [--copy] [--copy-main]
                                                   (Lead only) New branch reviewing an open pull request
  narrater branch list                              (Lead only) main + branches with git branch, path, node count, status
  narrater branch status ["Text"] [--state working|blocked|review|done] [--progress 2/5] [--clear]
                                                   Post (or print) your branch's status line; --branch "F" is Lead only
  narrater branch land "Name" [--into GIT_BRANCH] [--delete-branch] [--keep-open]
                                                   (Lead only, from main, only when the user asks) Land a branch into git
  narrater branch delete "Name" [--keep-branch] [--force]
                                                   (Lead only, from main, only when the user asks) Remove a branch
  narrater routine list | show "Name"              (Lead only) Scheduled routines of this scene
  narrater routine create "Name" --command "..." <schedule> [options]
                                                   (Lead only) Schedule a prompt/command (default target: you)
  narrater routine edit "Name" [flags]             (Lead only) Change only the fields you pass
  narrater routine enable|disable|run|delete "Name" (Lead only) Resume, pause, fire now, remove
                                                   Schedules: --every 30m | --daily 09:00 | --weekly mon,fri@09:00 | --once "2026-06-20 15:00"
                                                   Options: --terminal "Name" | --reminder | --count N | --until DATE | --pre-run "..." | --no-notify | --disabled
  narrater debug                                   Diagnose connection issues
  narrater help [command]                          Show this help, or one command in detail

Prompt arguments decode \n to a newline and \t to a tab; double the
backslash to send them literally (\\n delivers \n)."#;

/// `narrater help <command>`.
pub fn topic(name: &str) -> Option<&'static str> {
    // Names before D47 still answer
    let name = match name {
        "portal" => "browser",
        "floor" => "branch",
        "workspace" => "scene",
        n => n,
    };
    Some(match name {
        "ask" => r#"Usage:
  narrater ask "Agent" "prompt" [--timeout SECONDS] [--no-wait] [--check "CMD"]
  narrater ask --batch '{"A": "prompt", "B": "prompt"}' [--no-wait] [--check "CMD"]
  narrater ask "Agent" --raw "2\n"

`ask` types your prompt into the agent's terminal when it is idle and blocks
until its turn is over, then prints what its terminal shows. Scale your shell
tool timeout to the work: about 1 minute for something easy, up to 10 for a
real task. If your timeout expires, do NOT re-send the prompt: the ask keeps
running. `narrater asks` shows its id and state, and `narrater wait <id>`
picks up its answer (`narrater check "Agent"` shows the progress meanwhile).

--no-wait sends the prompt the same way but returns at once with an ask id,
so you can keep working or delegate to several agents and then
`narrater wait` for whichever finishes first. See `narrater help wait`.

The ask back pattern: tell the agent to report with
`narrater ask "Your Name" "<result>"` when it finishes (your name is under
`You:` in `narrater list`). Its message resolves your waiting `ask` and
arrives in your terminal in full as a new prompt, instead of being clipped to
one screen.

--check "CMD" is the acceptance criterion. When the agent's turn ends,
NarraTer runs CMD with `sh -c` in the agent's project directory (not in its
terminal; the agent doesn't have to do anything). Exit 0: the answer comes
back with "Acceptance check passed". Anything else: the ask ends as "failed",
with the check's output first and the agent's answer after it — send the
failure back to the agent instead of trusting its "done". Example:
  narrater ask "Dev" "implement X" --check "python3 -m unittest discover -s tests"

--batch takes a JSON map of agent name to prompt, runs every target in
parallel and returns a JSON array of {name, output} (or {name, error}) once
all of them are done. Batch prompts use plain JSON string escaping. With
--no-wait it returns [{name, id}] at once instead.

--raw types bytes straight into the terminal, for interactive menus and
prompts that `ask` cannot drive, and prints the resulting screen.
Escapes: \n Enter, \t Tab, \e ESC, \xNN byte (\x03 = Ctrl-C). Special keys
are ESC sequences, e.g. \e[A up arrow, \e[Z Shift-Tab."#,
        "wait" => r#"Usage:
  narrater wait                       The next of your --no-wait asks to finish
  narrater wait ask-1a2b3c [ask-…]    The first of these to finish (or a finished one at once)
  narrater wait ask-1a2b3c ask-… --all  Once all of these finished: JSON array of {id, name, state, output}
  Options: --timeout SECONDS (default 3600; scale it to your shell tool's limit)

Prints `[id] Agent · state` and then the agent's answer — its screen at the
end of its turn, or the notice for what happened instead. States: done,
attention (stopped at a permission prompt or menu), answered (it messaged you
back), timeout, exited, cancelled, unknown (NarraTer restarted mid-ask).

Without ids it collects your --no-wait asks one by one: each answer is
printed once, so call it again for the next. When nothing finishes in time it
lists what is still running; just wait again — never re-send the prompt.

The fan-out pattern:
  narrater ask --batch '{"A": "task…", "B": "task…"}' --no-wait
  narrater wait      # react to whichever finishes first
  narrater wait      # then the next"#,
        "asks" => r#"Usage:
  narrater asks [--all]

Your asks, newest first (15 unless --all): id, agent, state, age and the
start of the prompt. "uncollected" marks a finished --no-wait ask whose
answer you haven't read yet. Asks survive a NarraTer restart; one that was
still running comes back as "unknown". `narrater wait <id>` prints the answer
of any of them."#,
        "check" => r#"Usage:
  narrater check "Agent"

Prints what the agent's terminal is showing right now without sending
anything. Use it to see whether earlier work finished, or to follow a long
task while it runs. Don't mistake unsent text in its input box for
instructions to you."#,
        "note" => r#"Usage:
  narrater note create ["content"] [--name "Name"]
  narrater note read "Note" [offset] [limit]
  narrater note write "Note" "content"
  narrater note edit "Note" "old text" "new text"
  narrater note delete "Note"

Notes connected to your terminal (or chained to one that is) can be read and
written. `create` puts a new note next to your terminal and connects it; the
response prints the exact name. Without --name, a note is named after its first
line and may be renamed when that line changes — prefer --name for notes you
will address again. Prefer `edit` over `write` when a note already has content.
`delete` is destructive: only run it when the user explicitly asks."#,
        "list" => r#"Usage:
  narrater list

Shows who you are (You:), the agents connected to you with their status and
role, and the notes you can read and write. Always run it first to get exact
names."#,
        "connect" => r#"Usage:
  narrater connect "From" "To"

Wires two things you can reach (yourself, a connected agent, or a connected
note). Agent ↔ agent lets both sides `ask` each other; note ↔ agent shares the
note. Tell the agents about the new connection — they are not notified."#,
        "say" => r#"Usage:
  narrater say <<'EOF'
  your answer
  EOF
  narrater say 'short answer'
  narrater say --file /abs/path.md|.png      UTF-8 text becomes the message; an image is attached
  narrater say --attach /abs/file.pdf 'text' attach files (repeatable, final reply only)
  narrater say --progress 'Running tests...' interim update; your turn continues

(NarraTer Chat only) Answers a message that arrived with the NarraTer Chat
header. Every say is a bubble the user sees; the last one closes your turn —
send as many as the answer needs, and don't repeat the answer in the terminal.
The heredoc takes any text as-is (quoting breaks on apostrophes, $, backticks).
To show an image with prose, put ![Description](/absolute/path.png) on its own
line. An identical reply sent right after the previous one counts once."#,
        "recall" => r#"Usage:
  narrater recall [thread] [--turns N | --last day|week|month | --from YYYY-MM-DD [--to YYYY-MM-DD] | --all] [--json]
  narrater recall list
  narrater recall attachment ID

(NarraTer Chat only) Prints what you and the user already said in a thread
(default: the current thread's last 10 turns; N between 1 and 500). Run it on
the first chat message, when the thread color changes, and after a restart or
a context compaction. Threads: blue, purple, pink, red, orange, yellow, green.
Dates are local; --to includes that whole day. Attachments have stable ids:
`recall attachment ID` prints a path you can open."#,
        "camera" => r#"Usage:
  narrater camera look ["Camera"]   take a frame from a camera wired to you; prints the PNG's path

The user can put the computer's camera on the canvas, as a page. Wire it to
you and `look` saves what it sees right now as a PNG; open the path to see it.
Without a name, the only camera wired to you is used."#,
        "me" => r#"Usage:
  narrater me [list]                          what the user keeps in Me for this scene
  narrater me get "Item"                      a fact (address, phone…), or an account's username and site
  narrater me file "Item"                     the path of a private copy of a file (CV, photo…)
  narrater me fill "Item" "Browser" @e3       type an account's password into a password field
  narrater me fill "Item" "Browser" @e2 --username   type its username
  narrater me run "Item" --env VAR -- command [args…]   run a command with a secret in $VAR
  narrater me suggest "Name" "value"          ask the user to save something new in Me

Me is where the user keeps their own information (facts, documents, photos,
passwords, tokens) so every agent can use it instead of asking again. Look
here before asking the user for something personal.

What you can reach: items the user allowed for this scene. Public ones are
open to every agent of the scene; private items and secrets only to agents
connected to the Me node on the canvas.

Secrets are never shown to you. `fill` types a password only into a password
field, only on the item's own site (https), and asks the user first; `run`
has NarraTer run one command, in your folder, with the secret in an
environment variable, after the user approves that exact command. It runs
with NarraTer's environment, not your shell's (no aliases, no activated
virtualenv): name a program on PATH or give its full path. Its output comes
back with the value replaced by [secret: Name]. Don't
try to read a secret back (echo, base64, evaluate): while a page holds a
password from Me, `narrater browser evaluate` and `html` are off until it
navigates. If the user says no, or doesn't answer, carry on without it and
tell them what you needed.

Me can be locked: then nothing is read, and you should ask the user to unlock
it in the sidebar."#,
        "app" => r#"Usage:
  narrater app open "COMMAND" ["Name"]   run a desktop program as a page next to you, connected to you
  narrater app close "Name"              stop the program and remove its page

The program (gimp, libreoffice --calc, a GUI you are building) runs on a
screen of its own and shows on the canvas as a page; the user sees and uses
it there. Drive it like a browser: `narrater browser screenshot "Name"` to see
it, `narrater browser click "Name" 350,200` (coordinates: a program has no
@refs), `narrater browser type "Name" "text"`, `narrater browser key "Name"
"ctrl+s"`. Needs xpra 4+ (xpra-html5), or Xvfb + x11vnc + websockify + novnc.

A web server you start (npm run dev, jupyter…) needs nothing: when it starts
serving, its page opens next to you by itself."#,
        "browser" => r#"Usage:
  narrater browser create URL ["Name"] [--size WxH]   new browser next to you, connected to you
  narrater browser edit "Browser" --url URL            point a browser at a new URL
  narrater browser close "Browser"                     remove a browser (only on explicit user request)

  narrater browser snapshot "Browser"                  elements with refs (@e1…) + viewport, url, title
  narrater browser info "Browser"                      url, title, viewport
  narrater browser screenshot "Browser"                PNG of the viewport; prints its path
  narrater browser check "Browser"                     peek: same as screenshot

  narrater browser navigate "Browser" "url"
  narrater browser click "Browser" @e3                 ref, CSS selector or x,y
  narrater browser fill "Browser" @e2 "text"           clear the field, then type
  narrater browser type "Browser" [@e2] "text"         append to the focused (or given) element
  narrater browser key "Browser" "Enter"               Enter, Tab, Escape, Backspace, Arrow*, ctrl+a, shift+tab…
  narrater browser hover|focus "Browser" @e3
  narrater browser select "Browser" @e5 "Option"       pick a <select> option by text or value
  narrater browser check|uncheck "Browser" @e6         set a checkbox
  narrater browser selectall|clear "Browser" [@e2]     on the focused (or given) field
  narrater browser scroll "Browser" down 300 [@e5|x,y] up/down/left/right, at the viewport center or a target
  narrater browser scrollintoview "Browser" @e10
  narrater browser drag "Browser" @e3 @e7
  narrater browser text "Browser" @e1                  element text
  narrater browser html "Browser"                      full page HTML
  narrater browser evaluate "Browser" "js"             run JavaScript, print the result
  narrater browser wait "Browser" @e3 [timeoutMs]      wait for an element (default 5000ms)
  narrater browser logs-start "Browser"                start capturing console output
  narrater browser logs "Browser"                      read (and clear) captured console output
  narrater browser resize "Browser" 390 844            set the CSS viewport (responsive QA)
  narrater browser ua "Browser" [preset]               ios, android, firefox-android, edge-android,
                                                     chrome, firefox, edge, desktop; omit to read

Workflow: snapshot → act with refs → snapshot again to verify (refs go stale
when the page changes). Prefer snapshot + refs over screenshot + coordinates.
Only browsers connected to you are reachable (`narrater list`)."#,
        "team" => r#"Usage:
  narrater team templates
  narrater team create --template T --task "..." --reason "why a team" [--check "CMD"]
                       [--name "Team"] [--preset P] [--model M] [--count N] [--isolate]
  narrater team create --spec '{"members": [...]}'      (or --spec - to read it from stdin)

The team generator. One command builds a whole team next to you: the
terminals (agent, model, role), the wiring between them and two notes — the
task (with its acceptance check) for everyone, and why this team (for you).

Who may: a Lead terminal (the crown in its header), or any agent when the
user turned on Automatic teams in NarraTer. Members of a generated team can't
generate teams of their own.

Is a team worth it? Usually not. Measured in NarraTer: one Opus terminal did
two coding tasks faster than any team, with the same result (docs/relatorios).
Build a team only when at least one holds, and say which in --reason:
  - 2+ independent parts, in separate files, each worth several minutes;
  - an independent reviewer or tester with a clean context pays off (the
    writer is a cheaper model, or the change is risky);
  - the work doesn't fit in one context (wide investigation, many areas).
Otherwise do it yourself: `--template solo` only records that decision.

  --template   solo, dev-reviewer, dev-qa, readers, parallel-devs
               (`narrater team templates` shows members, wiring and cost)
  --task       what the team must deliver; goes in the task note
  --check      acceptance command (tests, build); written in the task note —
               delegate with `narrater ask ... --check "CMD"`
  --reason     why a team beats doing it alone (required, except for solo)
  --name       team name (default: the template's), used in note names
  --preset     agent for every member (default: yours); --model its model
  --count      members for readers / parallel-devs (2–5)
  --isolate    each writer works in its own git worktree (a git branch)

--spec takes the whole team as JSON instead, for custom shapes:
  {"name": "Checkout", "task": "...", "check": "make test", "reason": "...",
   "members": [{"name": "Dev", "preset": "codex", "model": "gpt-5-codex",
                "role": "Implement the task...", "writes": true},
               {"name": "Reviewer", "preset": "claude", "model": "opus",
                "role": "Review the diff, never edit...", "writes": false}],
   "edges": [["me", "Dev"], ["Dev", "Reviewer"]]}
"me" is you; without "edges", every member is wired to you.
Removing a team is not automated yet: dismiss its members one by one."#,
        "recruit" => r#"Usage:
  narrater recruit "Name" [--preset P] [--model M] [--role R] [--branch F] [--scene W] [--command C] [--dir PATH]
  narrater recruit ["New Name"] --preset P [--model M] --replace "Old"

(Lead only) Spawns a new terminal on the canvas next to you, names it and
connects it to you. Returns when the terminal exists; the agent may still be
booting, and your first `narrater ask` simply waits until it is ready.

Run `narrater list` first: if a connected teammate already has a fitting role,
ask it instead of recruiting a duplicate.

  Name       a short codename you invent (not the role name); the canvas
             appends (2), (3)… on a collision
  --preset   an agent preset (`narrater preset list`); default: a copy of you
  --model    the model it runs, passed to the agent's own --model flag
             (e.g. sonnet, opus, gpt-5-codex, gemini-2.5-pro); default: the
             CLI's own default. Not for Custom or Shell
  --role     an existing role (`narrater role list`); the recruit boots with
             its prompt as CLAUDE.md / AGENTS.md
  --command  override the program; matching a preset's program uses that preset
  --branch    put it on another branch of this scene ("main" for the
             scene itself); without --dir it works in that branch's worktree
  --scene  put it in another scene (its main, or --branch there;
             `narrater scene list` shows them). It starts in that
             scene's directory and runs with it — the scene starts
             running if it wasn't. You address it as `Name @ Scene`,
             exactly as `narrater list` prints it
  --dir      working directory (must exist); default: yours

--replace swaps the agent running on an existing teammate in place: the node,
its connections and position survive; only the process restarts (chat history
is lost — brief it again). Needs --preset or --command; --role and --dir
optional; the positional name renames it."#,
        "dismiss" => r#"Usage:
  narrater dismiss "Name"

(Lead only) Stops a connected teammate's process and removes its terminal.
Notes wired only to it become unreachable from the CLI — to swap its agent,
use `narrater recruit --replace` instead."#,
        "role" => r#"Usage:
  narrater role list
  narrater role show "Name"
  narrater role create "Name" "Prompt"
  narrater role write "Name" "Prompt"
  narrater role edit "Name" "old text" "new text"
  narrater role assign "Recruit" "Role" | narrater role assign "Recruit" --none
  narrater role delete "Name" [--force]

(Lead only) Role presets are the instructions a recruit boots with
(<your_assigned_role> in its CLAUDE.md / AGENTS.md). Be specific: name and
prompt should leave no doubt about the recruit's scope, and tell it to run
`narrater list` before asking anyone anything. `assign` restarts the recruit
with the new role (connections kept, chat history lost)."#,
        "preset" => r#"Usage:
  narrater preset list

(Lead only) Lists the agent presets you can pass to `recruit --preset`."#,
        "notify" => r#"Usage:
  narrater notify "message"

(Lead only) Sends the user a desktop notification. Only when the user asked
to be notified — otherwise assume they're following along on the canvas."#,
        "scene" => r#"Usage:
  narrater scene list
  narrater scene create "Name" --dir PATH [--from "Source"] [--group "G"] [--folder "F"] [--root]
  narrater scene rename "Current" "New"
  narrater scene move "Name" --group "G" | --folder "F" | --root

(Lead only) Scenes are the canvases in the sidebar, each rooted in a
project directory. Creation is silent: the new scene appears in the
sidebar and its terminals start when the user opens it. The directory must
already exist (create it, and `git init` if wanted, first).

--from clones an existing scene: its whole layout (terminals, notes,
branches, connections) with every path under the source's directory retargeted
onto PATH; terminals start fresh, and branches come over as plain branches.
--group files it under a sidebar group; --folder in a folder (matched
anywhere, created at the root when missing; with --group, inside that group;
with --root, only root folders). `move` refiles; --root alone moves it out of
any group or folder. There is no delete command — that stays in the UI."#,
        "branch" => r#"Usage:
  narrater branch list
  narrater branch create "Name" [--git-branch NAME] [--existing-branch] [--copy] [--no-git] [--copy-main]
  narrater branch create ["Name"] --pull-request NUMBER|URL [--copy] [--copy-main]
  narrater branch status ["Text"] [--state working|blocked|review|done] [--progress 2/5] [--branch "Name"] [--clear]
  narrater branch land "Name" [--into GIT_BRANCH] [--delete-branch] [--keep-open]
  narrater branch delete "Name" [--keep-branch] [--force]

(Lead only, except `status`) A branch is a separate canvas inside this
scene. When the scene directory is a git repository, the branch gets its own
git worktree on its own git branch (default: a slug of the name), so a
teammate can work there without touching the main checkout. Otherwise it's a
plain branch sharing the directory, and the answer says why. "main" is the
scene's own canvas and directory.

  --git-branch NAME     git branch for the worktree (fails if it already exists)
  --existing-branch     check out an existing git branch instead (not the one
                        main has checked out — add --copy for that)
  --copy                a full copy of the repository instead of a worktree,
                        only where the disk clones instantly (btrfs/XFS); it
                        can share main's git branch, and landing brings its
                        work back
  --no-git              skip isolation and share the main directory
  --copy-main           start with a copy of main's layout

--pull-request reviews an open pull/merge request (42, #42 or its link): the
host's CLI (gh or glab, signed in) says where it comes from, its git branch is
brought into the project and checked out on the new branch (named #42 and its
title). From the project's own repository the worktree has that git branch, so
pushes reach the pull request; from a fork it gets a copy of the commits as
pr-42. Refused when the pull request isn't open, is already on a branch, moved
while fetched, or your local git branch of that name went its own way or
pushes somewhere else. --git-branch, --existing-branch and --no-git don't apply.

Staff a branch without leaving yours: `narrater recruit "Name" --branch "F"` —
the recruit works in the branch's worktree and stays connected to you, so ask
and check work across branches.

status — the one line the user sees on a branch's chip. Any terminal posts it
for the branch it is on; only the Lead may name another with --branch
("main" for main). --state defaults to working; moving into blocked, review
or done notifies the user. --progress takes 2/5, 40% or 0.4. Without text (or
flags) it prints the current status; --clear removes it.

land — ONLY when the user asks, from a terminal on main. Removes the branch
and keeps its git branch in the project; --into GIT_BRANCH also merges it there
(--delete-branch then deletes the branch's git branch); --keep-open leaves the
branch in place. Refused, with nothing changed, on uncommitted work on the
branch or on main, or when the merge would conflict (the files are named).

delete — ONLY when the user asks, from main. Removes the branch, everything
on it and its worktree, and deletes its git branch unless --keep-branch. A
worktree with uncommitted work is refused unless --force (which discards it)."#,
        "routine" => r#"Usage:
  narrater routine list
  narrater routine show "Name" [--id PREFIX]
  narrater routine create "Name" --command "..." <schedule> [options]
  narrater routine edit "Name" [--id PREFIX] [--name "New"] [--command ...] [schedule] [options]
  narrater routine enable|disable|run|delete "Name" [--id PREFIX]

(Lead only) Routines fire a command — a shell command or a prompt for an
agent — into a terminal of this scene on a schedule, or show a desktop
reminder. Delivery waits until the terminal is idle, like `ask`.

Schedule (exactly one):
  --every 30m                 interval: 45s, 30m, 2h, 1h30m (a bare number = minutes)
  --daily 09:00               every day at a 24-hour time
  --weekly mon,wed,fri@09:00  chosen weekdays at a time
  --once "2026-06-20 15:00"   a single time (YYYY-MM-DD HH:MM)

Target: omit to fire into your own terminal; --terminal "Name" for another
terminal of the scene; --reminder for a desktop notification instead.

Options:
  --count N            stop after N fires        --until 2026-07-01   stop after that day
  --pre-run "script"   runs first (sh); must exit 0 or the fire is skipped. Its
                       stdout replaces {{output}} in --command. Env:
                       $NARRATER_SCENE_NAME $NARRATER_SCENE_DIR
                       $NARRATER_ROUTINE_NAME $NARRATER_TERMINAL_NAME
  --no-skip-if-busy    queue the fire even if the terminal is mid-task
                       (default: a fire is skipped while it's busy)
  --no-notify          no toast when it fires    --disabled   create it paused

edit changes only the fields you pass (--name renames; a new schedule resets
the fire counters; --skip-if-busy / --notify turn those back on). `run` fires
once now. `delete` is destructive — only on an explicit user request. Two
routines with the same name? Add --id with the prefix from `routine list`.

  narrater routine create "Daily digest" --command "Summarize today's commits:

{{output}}" --daily 18:00 --pre-run "git log --since=midnight --oneline"
  narrater routine create "Standup" --command "Time for standup" --weekly mon,tue,wed,thu,fri@09:00 --reminder"#,
        "debug" => r#"Usage:
  narrater debug

Prints the environment and tests the connection to NarraTer."#,
        _ => return None,
    })
}
