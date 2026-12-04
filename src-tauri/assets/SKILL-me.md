---
name: narrater-me
description: Use the user's own information kept in NarraTer's "Me" (name, address, phone, documents, CV, photos, site accounts, API tokens) instead of asking the user again. Use when you run inside NarraTer (NARRATER_ID is set) and a task needs something personal — filling a form, writing as the user, attaching their CV or photo, logging into a site, calling an API with their key — or the user says "my address", "my CV", "my LinkedIn", "my token".
---

# Me: the user's information

The user keeps their own information in **Me**, inside NarraTer, so that every agent — whatever AI runs in it — can
use it. **Look there before asking the user for anything personal:**

```sh
narrater me                       # what you can use in this scene (names, kinds, what each is for)
narrater me get "Address"         # a fact; for an account, its username and site
narrater me file "CV"             # prints the path of a private copy of the file (read or attach it)
```

## Secrets are used, never read

Passwords and tokens never reach you. You use them through two commands, and the user approves each use:

```sh
# Log in: type the account's password into a password field of a browser page on that account's site
narrater browser snapshot "LinkedIn"               # find the fields' @refs
narrater me fill "LinkedIn" "LinkedIn" @e3 --username   # the username (no approval needed)
narrater me fill "LinkedIn" "LinkedIn" @e4              # the password (the user approves)

# Call an API: NarraTer runs ONE command with the secret in an environment variable; its output is scrubbed
narrater me run "GitHub token" --env GH_TOKEN -- gh api user
```

- `fill` works only on a password field, only on https, and only on the account's own site. If it's refused for the
  site, don't look for another way: tell the user.
- After a password is typed, `narrater browser evaluate` and `html` are off on that page until it navigates. Use
  `snapshot`, `click` and `screenshot`.
- `run` is executed by NarraTer, in your current folder but with NarraTer's environment (not your shell's: no aliases,
  no activated virtualenv) — name a program on PATH or give its full path. The user sees the exact command first. Keep it to the one call that needs the key; never echo,
  write to a file, or send the value anywhere else.
- If the user denies, doesn't answer, or Me is locked, carry on without it and say what you needed.

## What you can reach

Items are scoped by the user to some scenes. **Public** items are open to any agent of the scene; **private** items
and secrets only to agents connected to the *Me* node on the canvas. `narrater me` says how many items are hidden
from you; if you need them, ask the user to connect you to Me.

## Saving something new

When the user tells you a durable fact about themselves (a new address, a preferred e-mail), offer to keep it:

```sh
narrater me suggest "Shoe size" "42"
```

The user approves it in NarraTer; it is saved as private, for this scene. Never suggest passwords or tokens: the
user adds those in the Me panel.
