---
date: 2026-12-26
topics: [sign-in, foods]
paths:
  - 'src/lib/server/invites/**'
  - 'src/lib/server/auth/**'
  - 'src/lib/server/db/schema.ts'
  - 'src/routes/(auth)/invite/**'
  - 'src/routes/settings/people/**'
amends: [2, 6]
amended_by: [29]
---

# People join through one-time invite links, and removing someone keeps the foods they created

## Context

Sign-up closes once the admin exists (see [0006](0006-people-sign-in-with-a-password-and-every-route-is-closed-unless-listed.md)). The admin needs a way to let a few more people in, and to remove them. Macronaut has no mail server. People share the foods they create, and a log entry can link to a food that someone else created (see [0002](0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md)).

## Decision

**Invites**

- The admin makes a link and sends it themselves. It isn't tied to a name or an email, and always creates a member, never an admin
- A link works once and expires after 3 days. Creating an account uses it up, and opening it doesn't
- The invite is used up in the transaction that adds the account, through the `claim` that `createAccount` takes. Two people sending the same link at once get one account between them
- The token is 256 random bits, and the database has only its SHA-256 hash. So the full link is shown once, when it's made
- Used, cancelled and expired invites stay in the database, so that the page can say which one a link is. An invite doesn't record who used it
- The state of the link is checked before anything else in the form, so a dead link can't be used to find out which usernames are taken
- `/invite` joins the public list from 0006. It's matched exactly, so the token is in the query, not the path. The page sends `Referrer-Policy: no-referrer`, and the app never logs the token

**Removing a person**

- Only the admin can, and never themselves. `requireAdmin` guards each page and action
- It deletes their account, sessions, known devices, log entries, goals and private fixes to Open Food Facts foods, and the count of wrong guesses at their account. It's one transaction, so all of it happens or none does
- Foods they created stay, with no creator. This changes 0002's schema: `created_by` can now be null
- The foreign keys do the deleting. A table of personal data uses `userId()` in `schema.ts`, which cascades

## Alternatives rejected

- **Sending invites by email**: it needs a mail server, which a self-hosted install may not have
- **Storing the link so that it can be copied again**: a copy of the database would let someone join
- **Using the link up when it's opened**: a chat app's link preview would use it up before the person saw it
- **Deleting invites once they stop working**: every dead link would look like a mistyped one
- **Deleting the foods a removed person created**: other people would lose foods they use
- **Giving those foods to the admin**: they'd show as something the admin made
- **Deactivating the account and keeping its data**: someone who has left would still have what they ate stored here

## Consequences

- An admin who loses a link cancels it and makes another
- Anyone who gets hold of an unused link can join with it, until it's cancelled or expires
- Nobody can edit a food whose creator was removed
- A new table of personal data that doesn't cascade from `users` stops people being removed, or leaves their data behind
- Joining needs JavaScript. With `no-referrer`, browsers send a plain form post with the origin `null`, which SvelteKit refuses. The page keeps its button off until its script has loaded
- A proxy that logs full addresses would log the token. The bundled Caddy has no access log
