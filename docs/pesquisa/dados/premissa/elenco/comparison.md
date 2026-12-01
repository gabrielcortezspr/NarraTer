# Maestri vs Orca vs Conductor: agentic development environments

**Status: REVISED after fact-check.** The review is in `review.md`; every must-fix is applied.
Researched on 2026-11-30 from each product's official website only. Each cell cites a source key listed at the bottom. "Not stated" means we found nothing on the official site about that point. It does not mean the feature is missing.

## Comparison table

| | **Maestri** | **Orca** | **Conductor** |
|---|---|---|---|
| **Maker** | Evercraft Labs, named in the terms [M6]. Testimonials credit the developer @evertjr [M1]. | Stably AI, "Backed by Y Combinator" [O1] | Melty Labs, Inc., named in the terms [C8]. The site footer reads "Conductor from Meta · © 2026 Meta", and the company announced it is "joining Meta" [C1][C2]. |
| **Core idea** | An "infinite canvas" where each agent is a terminal node. You connect terminals, and agents prompt each other directly [M1]. | An "agent development environment" (ADE). Coding agents run in parallel, each in its own git worktree, with worktrees, terminals, browser and CLI in one app [O1]. | Coding agents run in parallel. Each task gets its own workspace, branch, files, terminal, diff and review path [C3]. |
| **Supported agents** | Claude Code, Codex, OpenCode, or a plain shell [M1] | Claude Code, Codex, OpenCode, Grok "and any other agent CLI" [O1] | Claude Code, Codex, Cursor and OpenCode. Claude Code, Codex and OpenCode come bundled [C3][C5]. |
| **Agent-to-agent coordination** | Connected agents can delegate, ask questions and hand off work. Each agent can be given a reusable role [M1]. | "Coordinator agents that run worker agents". An `orca` CLI lets agents create worktrees and start workers [O1]. | Not stated. Workspaces run in parallel and independently, and multiple chats in one workspace share a branch [C5]. |
| **Workspace isolation** | "Floors": an isolated copy of the workspace on a new branch, made with APFS copy-on-write, that you can land back [M1] | Each agent works in its own git worktree [O1] | Each workspace has its own git worktree and branch [C3][C9] |
| **Desktop platforms** | macOS 15.4+ on Apple Silicon [M1]; Windows 11 x64 [M2]; Linux x64 and arm64 as .deb or AppImage [M3] | macOS on Apple Silicon and Intel; Windows 10/11 x64 and Windows 11 ARM64; Linux as an AppImage [O2] | macOS only: "not available for Windows or Linux yet" [C4] |
| **Mobile / remote** | Maestri Remote for iPhone and iPad (TestFlight beta) and Android (closed beta) [M4] | iOS and Android companion apps [O2]. Remote servers and SSH hosts are in beta, and cloud VMs are experimental [O1]. | iOS app for Remote Control, marked experimental [C10], plus a Conductor API [C1]. The Cloud FAQ still calls the mobile app "coming soon" [C6]. |
| **Cloud / server execution** | No hosted cloud. Maestri Box runs Maestri "on a VPS or a machine set aside for it" [M5]. | No hosted cloud. You can run a self-hosted "always-on Orca server" [O3] or give each worktree a cloud VM in your own provider account (experimental) [O1]. | Conductor Cloud, on the Pro, Teams or Enterprise plans [C6]. The home page says it runs on isolated microVMs [C1]; the Cloud FAQ says Vercel sandboxes [C6]. The announcement first says Cloud "will shut down over the next few weeks", then "Plans have changed! We'll still be developing Conductor". **Cloud's current status is unclear** [C2]. |
| **Browser and devices for agents** | "Portals" embed a website, an iOS Simulator, an Android emulator or a real phone, and agents can drive them. Agents can also use other Mac apps (computer use) [M1]. | Embedded Chromium with a design mode, an iOS Simulator or Android emulator, and control of desktop apps [O1] | Not stated on the pages reviewed |
| **Review and git workflow** | Not stated beyond floors and branches [M1] | Inline diff comments are sent back to the agent [O1]. GitHub to agent task tracking is mentioned in a testimonial on the home page [O1]. | You review the diff, open a pull request, merge and archive from the app [C3]. |
| **Collaboration** | With Maestri Box, everyone who pairs works on the same canvas, live, each with their own cursor [M5]. A Teams licence has seat management [M1]. | Bots take jobs from Slack, Linear, GitHub, Gmail or webhooks [O1]. | "Multiplayer": share a workspace link and prompt agents together in real time [C1]. The docs file it under Cloud, so it may be affected by the Cloud status [C3][C6]. |
| **Notable extras** | Sticky notes written by agents, sketching, a chat view for each terminal, and the "Ombro" on-device assistant (macOS 26+) [M1] | Plugins, scheduled automations, usage-limit tracking, voice input [O1] | Auto-resume for Claude Code and Codex, and multi-repo workspaces, both from the changelog [C1] |
| **Privacy and data** | Zero telemetry, fully local, no account required [M1] | "No model in the middle": prompts and code go straight to your providers [O3] | The company says it has never sold or trained on user data [C2], and the footer shows a SOC 2 Type II badge [C1]. Chats in Cloud workspaces are stored on Conductor's servers [C6]. |
| **Open source** | Not stated: no source repository is linked [M1] | Yes, under the MIT licence [O1] | Not stated |
| **Price** | Free: 1 workspace and unlimited agents. Pro: $18 one-time, with unlimited workspaces, 2 devices and a 7-day trial. Teams licence: up to 100 seats [M1]. | Free. Enterprise support is available [O1]. | The app is "free to use" and model usage is billed by your provider [C5]. Cloud needs Pro, Teams or Enterprise; the price is not stated [C6]. |
| **Model access** | Agents use their own provider accounts; Maestri "does not control or intercept that traffic" [M1]. | Bring your own subscriptions [O1] | Bring your own subscriptions and keys [C1][C5] |

## Takeaways

- **Maestri** is built around *agents that talk to each other* on a visual canvas: roles, connections and agent-written notes. It runs locally, with an optional self-hosted Box for remote and shared use, and Pro is a one-time licence. Its mobile apps are in beta.
- **Orca** is the only one of the three that *states* it is open source (MIT). It supports the broadest range of desktop hardware (Intel Mac and Windows ARM64 included) and is strongest on parallel worktrees plus bots wired into team tools.
- **Conductor** focuses most on the path *to a pull request* (workspace → diff → PR → merge). It is the only one with a hosted cloud sandbox, but it is macOS-only, and both Cloud and the product's direction are in flux after the Meta announcement.

## Sources (official sites only, read 2026-11-30)

- [M1] https://www.themaestri.app/en: home page (features, privacy, pricing)
- [M2] https://www.themaestri.app/en/windows
- [M3] https://www.themaestri.app/en/linux
- [M4] https://www.themaestri.app/en/remote
- [M5] https://www.themaestri.app/en/box
- [M6] https://www.themaestri.app/en/terms
- [O1] https://orca.dev: home page (features and FAQ)
- [O2] https://orca.dev/download
- [O3] https://orca.dev/enterprise
- [C1] https://www.conductor.build: home page (Cloud, agents, multiplayer, changelog, footer)
- [C2] https://www.conductor.build/announcement
- [C3] https://www.conductor.build/docs: Introduction and docs navigation
- [C4] https://www.conductor.build/docs/installation
- [C5] https://www.conductor.build/docs/reference/harnesses (also in https://www.conductor.build/llms-full.txt)
- [C6] https://www.conductor.build/docs/cloud/faq
- [C8] https://www.conductor.build/terms
- [C9] https://www.conductor.build/docs/concepts/git-worktrees
- [C10] https://www.conductor.build/docs/reference/remote-control
