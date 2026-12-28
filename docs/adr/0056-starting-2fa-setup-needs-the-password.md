---
date: 2026-12-28
topics: ["sign-in"]
paths: ["src/lib/server/two-factor/**", "src/routes/settings/two-factor/**"]
amends: [11]
---

# Starting 2FA setup needs the password

## Context

0011 lists the 2FA changes that need the password: turning it off and making new recovery codes. Starting setup wasn't one of them, so anyone holding a signed-in phone could add the key to their own authenticator app, turn 2FA on and lock the owner out.

## Decision

- Starting 2FA setup needs the account's password. It goes through `withOwnProof` in `src/lib/server/two-factor/manage.ts`, so wrong passwords have the usual limits
- It's asked for once. A started setup lasts an hour, and in that time the page shows the same key and takes the first code without asking again

## Alternatives rejected

- **Asking again with the first code**: the password would be typed twice in one short task

## Consequences

- Someone who picks up a signed-in phone during an unfinished setup can still see the key and finish it
- A new way to start setup has to check the password first. `startSetup` itself checks nothing
