# Fact-check review: comparison.md

Reviewer, 2026-11-30. I checked every cell against official pages only: themaestri.app, orca.dev and conductor.build, read through the canvas portals (rendered `innerText`, FAQ accordions expanded) and curl. I did not edit comparison.md.

Labels: **SUPPORTED** · **UNSUPPORTED** (no evidence on the official site) · **CONTRADICTED** (the site says otherwise; quoted) · **OVERSTATED** · **WEAK SOURCE** (the claim may be right, but the cited page does not show it or is a poor source).

## Must-fix (summary)

1. **Takeaways contradict the table.** Maestri is not the "most Mac-centred": Conductor is macOS-only. Orca is not clearly "broadest on platforms": Maestri also ships Windows, Linux, iPhone, iPad and Android. Maestri is not "local-only (no cloud)": Maestri Box runs on a VPS.
2. **Maestri, Cloud execution.** "Not offered" is contradicted by Maestri Box (https://www.themaestri.app/en/box): "Maestri Box runs Maestri on a VPS or a machine set aside for it."
3. **Maestri, Collaboration.** The cell misses live multi-user canvases. The Box page says: "Everyone who pairs works on the same canvas, live, each with their own cursor."
4. **Conductor, Maker.** Source [C7] is a 404 page. My fetch of it contains no "Melty Labs" text, and every live page footer reads "© 2026 Meta". Re-source the claim to the Terms at https://www.conductor.build/terms.
5. **Conductor, Mobile.** The cited sources disagree: the Cloud FAQ still says "our mobile app (coming soon)", while the docs describe an *experimental* iOS Remote Control.
6. **Beta and experimental status is missing.** Maestri Remote is in TestFlight and closed beta. Orca's remote servers are beta and its cloud VMs are experimental. Conductor's Remote Control is experimental.

## Maestri

| Row | Verdict | Evidence / fix |
|---|---|---|
| Maker | SUPPORTED, but WEAK SOURCE | The only evidence is third-party testimonials ("Maestri desenvolvido pelo @evertjr") plus a link to https://x.com/evertjr on https://www.themaestri.app/en. No company name appears on the home page. Keep the wording "not stated by company name". The /en/terms or /en/privacy page may name the company and is worth checking. |
| Core idea | SUPPORTED | "the first infinite canvas made for orchestrating agents"; "Connect terminals together and let agents prompt each other directly." /en. The "terminal node" wording comes from a testimonial; the site's own copy says "Drop a new terminal wherever you need it". |
| Supported agents | SUPPORTED | "Claude Code, Codex, OpenCode, or just a plain shell." /en |
| Agent coordination | SUPPORTED | "One agent can delegate tasks, ask questions, or hand off work"; "Create reusable roles". /en. Could add Bands and Maestros. |
| Workspace isolation | SUPPORTED | "Create a floor… isolated copy of your entire workspace. New branch… land it back"; "APFS COPY-ON-WRITE". /en. Note: APFS is a macOS feature, so it is unclear how floors work on Windows and Linux. |
| Desktop platforms | SUPPORTED (could be more precise) | /en: "macOS 15.4+ · Apple Silicon". /en/windows: "Windows 11 · x64", "Portable version". /en/linux: "Linux x64 and arm64 · .deb or AppImage". Suggest citing these pages. |
| Mobile / remote | SUPPORTED, but leaves out beta status | /en/remote: "The first public build is live on TestFlight"; "Maestri Remote for Android is in a closed beta". Add "(beta)". |
| Cloud execution | **CONTRADICTED / OVERSTATED** | /en/box: "Maestri Box runs Maestri on a VPS or a machine set aside for it… keep running there around the clock." Fix: "No hosted cloud; self-hosted Maestri Box on your own server or VPS [/en/box]. The desktop app keeps data local." The quote "your data never leaves your Mac" is accurate (/en#privacy). |
| Browser / devices | SUPPORTED | "A website, an iOS Simulator, an Android emulator, or a real phone plugged into your Mac"; "Your agents can use your apps." /en |
| Review & git | SUPPORTED ("Not stated") | The site only says floors are for when you need to "Review a PR?". No diff or PR tooling is described. |
| Collaboration | **OVERSTATED framing, and incomplete** | A licence and seat manager is not collaboration. Add from /en/box: "Everyone who pairs works on the same canvas, live, each with their own cursor." |
| Notable extras | SUPPORTED | Sticky notes, sketching ("Draw your thinking"), "Every terminal gets a chat face", "Ombro requires macOS 26 or later." /en |
| Privacy / data | SUPPORTED | "Zero telemetry", "Fully local", "No account required". /en |
| Open source | SUPPORTED ("Not stated") | The site links no repository. |
| Price | SUPPORTED | Free $0 "1 workspace, Unlimited agents"; Pro "$18 one-time payment", "Use on up to 2 devices", "7 days free"; Teams "Up to 100 seats". /en#pricing. The Teams price is not stated; say so. |
| Model costs | WEAK SOURCE | The site discusses *data*, not billing: "Maestri does not control or intercept that traffic." Rephrase to "Agents use their own provider accounts; Maestri does not intercept their traffic." |

## Orca

| Row | Verdict | Evidence / fix |
|---|---|---|
| Maker | SUPPORTED | "© 2026 Stably AI. All rights reserved. Backed by Y Combinator." https://orca.dev footer |
| Core idea | SUPPORTED | "Run Claude Code, Codex, and any other coding agent in parallel, each in its own worktree"; "An ADE is built for you and your agents: worktrees, terminals, browser, and CLI in one app." |
| Supported agents | SUPPORTED | "Works with Claude Code, Codex, OpenCode, Grok, and any other agent CLI." Could add "27 supported agents" (comparison table on orca.dev). |
| Agent coordination | SUPPORTED | "Coordinator agents that run worker agents"; "Orca CLI… create worktrees, start workers". |
| Workspace isolation | SUPPORTED | FAQ: "Each agent runs in its own git worktree… Orca creates, tracks, and cleans up worktrees." |
| Desktop platforms | SUPPORTED | https://orca.dev/download: Apple Silicon DMG, Intel DMG, "Windows 10/11 x64", "Windows 11 ARM64", "Universal AppImage". |
| Mobile / remote | SUPPORTED, but leaves out beta status | FAQ (orca.dev): "Remote servers and Orca Relay are in beta; Cloud VMs are experimental." Add that. |
| Cloud execution | SUPPORTED, but incomplete | /enterprise: "Self-hostable… always-on Orca server". The FAQ adds: "give each worktree its own cloud VM from a recipe in your own provider account… Cloud VMs are experimental." Fix: "No hosted cloud; your own servers, SSH hosts, or cloud VMs in your own account (experimental)." |
| Browser / devices | SUPPORTED | "Embedded Chromium with design mode"; "Run an iOS Simulator or Android emulator"; "agents can see and drive desktop apps and external browsers." |
| Review & git | SUPPORTED | "Inline diff comments sent back to the agent". Bots connect to "Slack, Linear, GitHub, Gmail, Google Calendar, Sentry, Vercel, Notion, Webhooks." Linear appears as a bot connector, not as a git or review integration, so the wording should reflect that. |
| Collaboration | SUPPORTED | "Hand it jobs from Slack, Linear, GitHub, Gmail or a webhook." |
| Notable extras | SUPPORTED | Plugins, Automations ("Schedule prompts"), "Usage & Accounts", "Dictation". |
| Privacy / data | SUPPORTED | /enterprise: "No model in the middle. Prompts and code go straight to the providers you configure. Orca does not inspect or store them." |
| Open source | SUPPORTED | FAQ: "free and open source under the MIT license". |
| Price | SUPPORTED | FAQ: "Yes. Orca is free… Enterprise support is available for teams." |
| Model costs | SUPPORTED | "Plug in the subscriptions you already have"; "Bots run on the Claude Code or Codex you already pay for." |

## Conductor

| Row | Verdict | Evidence / fix |
|---|---|---|
| Maker | **WEAK SOURCE** (Melty Labs); SUPPORTED (Meta) | The [C7] 404 page as I fetched it contains no "Melty Labs" string; do not cite a 404. https://www.conductor.build/terms says: "by and between Melty Labs, Inc., a Delaware corporation…". The Privacy Notice (in https://www.conductor.build/llms-full.txt) says "Melty, Inc.", which is inconsistent. Every live footer says "Conductor from Meta · © 2026 Meta", and /announcement says "Conductor is joining Meta." Fix: "Built by Melty Labs, Inc. (Terms); now 'Conductor from Meta' (© 2026 Meta) [C1][C2][/terms]." |
| Core idea | SUPPORTED | /docs: "Each task gets its own workspace, branch, files, terminal, diff, and review path." |
| Supported agents | SUPPORTED | /docs/reference/harnesses: "Claude Code, Codex, and OpenCode come bundled… Cursor sessions use Cursor Agent through the Cursor API." Note that Cursor needs an API key. |
| Agent coordination | SUPPORTED ("Not stated") | Harnesses page: "Multiple chats in one workspace share the same branch and current code state." I found no agent-to-agent feature. |
| Workspace isolation | SUPPORTED, but WEAK SOURCE for [C4] | /docs/installation does not mention worktrees. Cite /docs/concepts/git-worktrees instead: "Conductor creates a Git worktree for that workspace and checks out a branch inside it." |
| Desktop platforms | SUPPORTED | /docs/installation: "Conductor is not available for Windows or Linux yet." |
| Mobile / remote | **CONTRADICTED within the cited sources / OVERSTATED** | The home page lists "macOS · iOS · API". /docs/cloud/faq says "our mobile app (coming soon)". The Remote Control docs say "Remote control is experimental… use the Conductor iOS app". Fix: "iOS app (Remote Control, experimental); Conductor API." The "isolated microVMs" claim is SUPPORTED by the home page ("Conductor Cloud runs on isolated microVMs", "booting Firecracker microVM"). However, the Cloud FAQ says "Conductor automatically creates a Vercel sandbox", so the two pages differ. |
| Cloud execution | SUPPORTED (the uncertainty is handled correctly) | /announcement: "except for Conductor Cloud, which will shut down over the next few weeks" … "Plans have changed! We'll still be developing Conductor." The home page still advertises Cloud. You could add from the Cloud FAQ: "Team plans are currently invite-only", and no extra fee "right now". |
| Browser / devices | SUPPORTED ("Not stated") | Nothing found. The only related item is "Google Chrome preinstalled" in the Cloud sandboxes (/docs/cloud/faq), which is not an agent-driven browser. |
| Review & git | SUPPORTED | /docs: "review the diff, open a pull request, merge, and archive the workspace." |
| Collaboration | SUPPORTED, but leaves out a dependency | The home page says "Share a workspace link (⌘⇧C)… prompt agents together in real-time." The docs file Multiplayer under *Cloud*, and the Cloud FAQ ties it to the Team plan. Note that it may be affected by the Cloud shutdown. |
| Notable extras | SUPPORTED | Changelog on the home page: "0.101.0 Multi-repo workspaces", "0.99.0 Auto-resume for Claude Code and Codex". |
| Privacy / data | SUPPORTED, but incomplete | /announcement: "We have never sold or trained on Conductor user data"; the footer shows "SOC 2 Type II". Add from /docs/cloud/faq: "chat messages from cloud workspaces are stored on Conductor's servers". Local sessions do not have this. |
| Open source | SUPPORTED ("Not stated") | The Terms mention only bundled "Open Source Components". |
| Price | SUPPORTED | Harnesses page: "Conductor is free to use. We do not bill or resell model usage." Cloud FAQ: "Pro, Teams, or Enterprise plans". No plan prices are shown. |
| Model costs | SUPPORTED | "Bring your own subscriptions and keys." (home page); "billed through the provider account or API key" (harnesses page). |

## Takeaways section

| Claim | Verdict | Fix |
|---|---|---|
| Maestri "the most Mac-centred and local-only (no cloud)" | **CONTRADICTED** | Conductor is macOS-only ([C4]). Maestri ships on Windows and Linux (/en/windows, /en/linux) and offers Box on a VPS (/en/box). Suggest: "native-Mac-first, with Windows/Linux builds; local-first, no hosted cloud (self-hosted Box)". |
| Orca "broadest on platforms (macOS, Windows, Linux, mobile)" | **OVERSTATED** | Maestri covers the same set (macOS, Windows, Linux, iOS/iPadOS, Android). Orca's edge is Intel Mac and Windows ARM64. Say "the broadest set of desktop architectures". |
| Orca "the only one that is open source" | **OVERSTATED** | The other two are "not stated". Say "the only one that states it is open source (MIT)". |
| Conductor "the only one with a hosted cloud sandbox" | SUPPORTED, with a caveat | True as advertised, but the Cloud row says its status is unclear. Add "(status unclear after the Meta announcement)". The Meta part is SUPPORTED. |

## Sources list
- [C7] is a 404 page, which is not a valid source. Replace it with https://www.conductor.build/terms.
- Add these: https://www.themaestri.app/en/windows, /en/linux, /en/remote, /en/box; https://www.conductor.build/docs/concepts/git-worktrees; and the Conductor Remote Control doc (`/docs/reference/remote-control`, as given in llms-full.txt).
