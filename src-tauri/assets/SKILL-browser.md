---
name: narrater-browser
description: Use a browser on the NarraTer canvas — a real Chrome tab with a persistent profile — to navigate the web, sign in to and act on online accounts, fill forms, read content, capture screenshots and console logs. Use inside NarraTer (NARRATER_ID is set) whenever a task involves any website or online account (LinkedIn, Gmail, social networks, dashboards, a local dev server…), including 'connect to', 'update my profile', 'post', 'check my inbox', 'browse', 'test a web UI'. Inside NarraTer you always have this browser: never answer that you can't reach a site or need Claude in Chrome or another connector.
---

# NarraTer browser automation

You're running inside NarraTer, a spatial canvas that connects AI agents, terminals, notes and browsers. The `narrater` CLI is on your PATH (or use `"$NARRATER_CLI"`).

Browsers are real browser tabs (Chrome) shown as nodes on the canvas — the user sees exactly what you do. **This is your browser inside NarraTer:** for any website or online account, open a browser instead of saying you have no browser or asking for another tool. The profile persists across sessions: when a site needs a login, open the browser on its login page and ask the user to sign in there (they type the password, never you); after that it stays signed in. You can navigate, click, type, take screenshots and inspect pages without any window focus. The browser name is always required; only browsers connected to you are reachable — run `narrater list` to see them.

## Creating a browser

`narrater browser create URL ["Name"] [--size WxH]` opens a new browser next to your terminal, connected to you. Without a name it's called "Browser". `--size` sets the viewport (e.g. `--size 390x844` for mobile QA); default 1280x800.

```
narrater browser create http://localhost:3000
narrater browser create https://example.com "Docs"
narrater browser create http://localhost:5173 "Mobile" --size 390x844
```

`narrater browser edit "Browser" --url URL` points it elsewhere. `narrater browser close "Browser"` removes it — **destructive: only when the user explicitly asks**, never to tidy up.

**A server you start opens its own browser.** When a program in your terminal starts serving HTTP on this machine (`npm run dev`, `jupyter`, `python -m http.server`), NarraTer opens a browser on it next to you, connected to you, named after the port (`localhost:5173`). Don't create a second one: run `narrater list` to see its name.

## Desktop programs

`narrater app open "COMMAND" ["Name"]` runs a desktop program (gimp, `libreoffice --calc`, a GUI you're building) on a screen of its own and shows it as a browser next to you. Drive it with coordinates — a program has no @refs: `screenshot` to see it, `click "Name" 350,200`, `type "Name" "text"`, `key "Name" "ctrl+s"`. `narrater app close "Name"` stops the program (only when the user asks or the task is over and they agreed). If the machine lacks the tools, the error says what to install: tell the user.

## Snapshot and selectors

**`narrater browser snapshot "Browser"`** is the most important command: it lists the page's interactive elements (and headings) with **refs** you use as selectors:

```
viewport: 1280x800  url: https://example.com  title: Example
@e1 a "Home" href=https://example.com/ [10,5 60x20]
@e2 input "Search" type=text [200,50 300x32] *focused*
@e3 button "Submit" [510,50 80x32]
```

Selectors accepted everywhere: `@e3` (ref from the latest snapshot — most reliable), `#submit` (CSS), `350,200` (viewport coordinates). Refs go stale when the page changes: snapshot again.

## Commands

### Navigation
- `narrater browser navigate "Browser" "url"` — go to a URL (waits for load; prints url/title)
- `narrater browser info "Browser"` — url, title, viewport
- `narrater browser screenshot "Browser"` — PNG of the viewport; prints the file path (read it as an image)

### Interaction
- `narrater browser click "Browser" @e3` — real mouse click
- `narrater browser fill "Browser" @e2 "text"` — clear a field and type
- `narrater browser type "Browser" "text"` / `type "Browser" @e2 "text"` — append text
- `narrater browser key "Browser" "Enter"` — Enter, Tab, Escape, Backspace, Delete, Space, ArrowUp/Down/Left/Right, Home, End, PageUp/Down, one character; modifiers as `ctrl+a`, `shift+tab`, `cmd+c`
- `narrater browser hover "Browser" @e3` · `focus "Browser" @e2`
- `narrater browser select "Browser" @e5 "Option text"` — dropdown option
- `narrater browser check "Browser" @e6` / `uncheck` — checkbox (without a target, `check` is a peek: screenshot path)
- `narrater browser selectall "Browser" [@e2]` · `clear "Browser" [@e2]`
- `narrater browser drag "Browser" @e3 @e7`

### Scrolling
- `narrater browser scroll "Browser" down 300` — from the viewport center (up/down/left/right)
- `narrater browser scroll "Browser" down 300 @e5` — scroll the container under an element (or `x,y`)
- `narrater browser scrollintoview "Browser" @e10`

### Reading
- `narrater browser text "Browser" @e1` — element text
- `narrater browser html "Browser"` — full HTML
- `narrater browser evaluate "Browser" "document.title"` — run JavaScript (promises are awaited)
- `narrater browser wait "Browser" @e3 [timeoutMs]` — wait for an element (default 5000ms)

### Console
- `narrater browser logs-start "Browser"` — start capturing console output (once, after navigating)
- `narrater browser logs "Browser"` — read and clear the captured lines

### Responsive testing
- `narrater browser resize "Browser" 390 844` — exact CSS viewport (iPhone SE 375 667, iPhone 12 Pro 390 844, Pixel 7 412 915, iPad Mini 768 1024)
- `narrater browser ua "Browser" ios` — user agent preset + reload: `ios`, `android`, `firefox-android`, `edge-android`, `chrome`, `firefox`, `edge`, `desktop` (default). Omit the preset to read the current one. Pair with `resize` for device emulation.

## Recommended workflow

1. `narrater browser snapshot "Browser"` — understand the page, get refs
2. Act with refs: `click @e3`, `fill @e2 "value"`, `key "Enter"`
3. `snapshot` again to verify the result (or `screenshot` for visual layout)
4. Refs stale after a page change → snapshot again

Prefer snapshot + refs over screenshot + coordinates. If a command fails with a connection error, run `narrater debug`.
