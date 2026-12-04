---
name: narrater-scenes
description: Create NarraTer scenes and branches from the command line, optionally cloning an existing scene as a starting point; file scenes into sidebar groups and folders; land or delete a branch when its work is done; post a branch's status. Use inside NarraTer when the user asks to provision, spin up or scaffold a new scene or project environment, or an isolated branch (a git worktree on its own branch) for risky or experimental work, or to land, merge back or remove a branch — and whenever you are working on a task on a branch, to keep its status current. Also use it whenever a prompt carries the `<narrater-create-branch />` tag (the composer's New branch action).
---

# NarraTer scene provisioning

You're running inside NarraTer, a spatial canvas that connects AI agents, terminals, notes and browsers. The `narrater` CLI is on your PATH (or use `"$NARRATER_CLI"`).

**Scenes** are standalone canvases, each rooted in its own project directory — isolation *between* projects. **Branches** are levels inside one scene, optionally backed by a git worktree of its repository on its own branch — isolation *within* a project. These commands provision either without leaving the terminal.

They need **Lead mode** on your terminal, except `narrater branch status`, which any agent uses for the branch it is on. If one answers "this terminal is not the Lead", the user must turn it on (the crown in your terminal's header).

## Branch status (any agent)

When you work on a task on a branch, keep that branch's status current with `narrater branch status`. It is the line the user glances at on the branch's chip to see how things stand, so post when you start, at a real milestone, when you need the user (`--state blocked`), and when the work is ready (`--state review`). Moving to `blocked`, `review` or `done` also notifies the user, so use those states only when they are true. One short line in plain words; don't post every step.

## Scope & safety

- Creation and filing are additive and reversible; renaming only changes a label. Scenes have deliberately **no delete command** — removing one stays in the UI, on explicit user action.
- Branches are the exception: `narrater branch land` and `narrater branch delete` change the user's project (a merge into their branch, a deleted worktree and branch). **Run them only when the user asks, or after confirming with them** — a branch reporting `review` is ready for the user to decide, not a signal to land it yourself. Both run **from a terminal on main** only.
- Creation is silent: nothing changes on the user's screen. A new scene appears in the sidebar; its terminals start when the user opens it.
- The directory must already exist — create it (and `git init` if wanted) before `scene create`.

## A New Branch request

The user's prompt composer has a **New branch** action. A prompt sent with it ends with the tag `<narrater-create-branch skill="narrater-scenes" />`: the user wants a branch of its own for the task the prompt describes.

1. Create it: `narrater branch create "Name"`, the name being the task in two to four words (the branch is derived from it). Add no other flags unless the prompt asks for them. If the task is reviewing a pull request, use `--pull-request` with its number or link instead of a name.
2. If the prompt also asks for the work to be done, recruit a teammate onto the new branch to do it — `narrater recruit "Name" --branch "Branch"` (narrater-manager skill) — and hand it the task, instead of doing it yourself from where you are.
3. Reply with the branch's name and branch (and who you recruited, if anyone).

## Commands

### `narrater scene create "Name" --dir PATH [--from "Source"] [--group "Group"] [--folder "Folder"]`

- `--from "Source"` — clone an existing scene: its full layout (terminals, notes, file trees, branches, connections) is deep-copied and every path under the source's directory is retargeted onto PATH. Terminals start fresh (no scrollback, nothing running); branches come over as plain branches.
- `--group "Group"` — file it under a sidebar group (created if missing).
- `--folder "Folder"` — file it in a folder. Alone, the folder is matched anywhere (created at the root when missing); with `--group`, inside that group; with `--root`, only root folders. An ambiguous folder name asks for `--group` or `--root`.

The user's "template" is just a normal scene — suggest keeping one laid out the way they like and cloning it by name:

```
narrater scene create "Acme Churn" --dir ~/Work/acme-churn --from "Data Project Template" --group "Data Projects"
narrater scene create "Q3 Report" --dir ~/Work/q3 --group "Data Projects" --folder "Reports"
```

### `narrater scene move "Name" --group "G" | --folder "F" | --root`
Refiles a scene in the sidebar (same rules as `create`; `--root` alone moves it out of any group or folder). The scene itself is untouched.

### `narrater scene rename "Current Name" "New Name"`
Only the label changes — canvas, branches, routines and directory stay.

### `narrater scene list`
The sidebar hierarchy — root scenes, folders, groups — with each scene's directory and branch count, marking yours. Run it before `create` or `move` to pick a free name, the exact `--from` source and where to file it.

### `narrater branch create "Name" [--git-branch NAME] [--existing-branch] [--copy] [--no-git] [--copy-main]`
Adds a branch to **your own scene**. When the scene directory is a git repository, the branch gets its own **git worktree** on its own branch (default: a slug of the branch name), outside the project, so work there can't disturb the main. The worktree shares the project's history: its branch and commits are in the project from the start. Otherwise a plain branch is created and the answer says why.

- `--git-branch NAME` — branch for the worktree (fails if it already exists).
- `--existing-branch` — check out an existing branch instead of creating one. A worktree can't take the branch Main has checked out; add `--copy` for that.
- `--copy` — instead of a worktree, a fully isolated copy of the repository, exactly as it is right now (only where the disk clones instantly — btrfs, XFS; otherwise it's refused and says so). Because it's separate, it can check out the same branch as Main, and landing the branch transfers its work back. Use it for that, or when the user asks for full isolation; a worktree is the right choice for most work.
- `--no-git` — skip isolation and share the main directory.
- `--copy-main` — start the branch with a copy of the main's layout.

```
narrater branch create "Refactor Auth" --branch refactor-auth
narrater branch create "Scratch" --no-git
```

### `narrater branch create ["Name"] --pull-request NUMBER|URL [--copy] [--copy-main]`
Adds a branch to review an open pull request of the project: `42`, `#42` or its link. NarraTer asks the project's host about it (its CLI — `gh` or `glab` — signed in), brings its branch into the project and checks it out on the branch. The name defaults to `#42` and the title. When the host confirms the pull request's branch is in the project's own repository, the branch has that branch and commits pushed from it go to the pull request. Otherwise (a fork), the branch has a copy of its commits named `pr-42`: commits made there can't reach it. The branch's menu in the branch bar shows the pull request's review and checks, and can merge it. It's refused, with the reason, when the pull request isn't open, is already on a branch or being made into one, changed while it was fetched, the host has no CLI that can list pull requests, or your local branch of that name went its own way or pushes somewhere else. `--branch`, `--existing-branch` and `--no-git` don't apply.

```
narrater branch create --pull-request 42
narrater branch create "Review Login Fix" --pull-request https://github.com/acme/app/pull/42
```

### `narrater branch land "Name" [--into BRANCH] [--delete-branch] [--keep-open]`
Brings the branch's work into the project, like the Land action on the branch's chip. **Only when the user asks, or after confirming with them; only from Main.** A worktree's branch already lives in the repository, and a copy's branch is fetched back into the project's branch of the same name; landing then removes the branch and keeps the branch, ready to review or merge.

- `--into BRANCH` — also merge the branch's branch into BRANCH (e.g. `main`). If BRANCH is checked out on Main the merge happens there; if it's checked out nowhere, the branch is moved directly.
- `--delete-branch` — after a merge with `--into`, delete the branch's branch.
- `--keep-open` — leave the branch in place after landing.

A land is refused, with nothing changed, when there is uncommitted work on the branch or on the main, or when the merge would conflict (the files are named). Ask the branch's agent to commit first, or to merge BRANCH into its own branch and resolve the conflict there, then land again.

```
narrater branch land "Refactor Auth"
narrater branch land "Refactor Auth" --into main --delete-branch
```

### `narrater branch delete "Name" [--keep-branch] [--force]`
Removes the branch — its terminals, notes and other nodes — and its worktree; the branch is deleted too unless `--keep-branch` (the answer prints the commit to bring it back). **Only when the user asks, or after confirming with them; only from Main.** A worktree with uncommitted work is refused unless `--force`, which discards that work.

### `narrater branch list`
Main and every branch, with branch, worktree path, node count and status line.

### `narrater branch status ["Text"] [--state working|blocked|review|done] [--progress 2/5] [--branch "Name"] [--clear]`
The one line the user sees on a branch's chip. Any terminal posts it for the branch it is on; only the Lead can name another branch with `--branch` (`"main"` for the scene itself, where a summary of the branches above belongs). `--state` defaults to `working`; moving into `blocked`, `review` or `done` notifies the user, new text or progress in the same state doesn't. `--progress` takes `2/5`, `40%` or `0.4`. Without text it prints the current status; `--clear` removes it. Lines are cut at 120 characters.

```
narrater branch status "Tests green, wiring the login screen" --progress 3/5
narrater branch status "Need a decision on the token format" --state blocked
narrater branch status "Branch committed, ready to land" --state review
narrater branch status "2 of 3 branches in review" --branch "Main"
```

## Isolated-experiment flow

When the user wants risky or experimental work kept out of the main checkout:

1. `narrater branch create "Experiment" --branch feat/idea`
2. `narrater recruit "Name" --branch "Experiment" --role "..."` (from the narrater-manager skill) — the recruit works in the branch's worktree, on its own branch, while you and the user stay on the main. The connection spans branches: `narrater ask` and `check` work the same. Tell the recruit to keep `narrater branch status` current and to commit its work when done.
3. When the branch reports `review`, tell the user; land it (`narrater branch land "Experiment" --into main`) only when they say so.
