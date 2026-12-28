---
date: 2026-12-26
topics: [sign-in]
paths:
  - 'src/hooks.server.ts'
  - 'src/lib/server/auth/**'
  - 'src/routes/(auth)/**'
  - 'src/routes/settings/**'
  - 'scripts/reset-password.ts'
amended_by: [9, 14, 20, 31, 58]
---

# People sign in with a password, and every route is closed unless listed

## Context

A Macronaut install can be open to the internet, and holds what a few people eat. It has to keep everyone else out without a mail server or any outside service. The app runs on Node and keeps its data in SQLite (see 0001 and 0002). Invites and 2FA come later.

## Decision

**Routes**

- Every request needs sign-in unless its path is in the public list in `src/hooks.server.ts`: `/setup`, `/sign-in` and `/health`. Remote functions always need it
- API routes live under `/api/`. Signed out, they answer 401 and everything else goes to `/sign-in`
- A page that needs sign-in is never prerendered, because prerendered pages skip the hook. The build fails if one is

**Accounts**

- With no accounts, the server prints a setup code of 120 random bits each time it starts. It's kept in memory. Whoever enters it creates the admin account, then sign-up closes
- `createAccount` is the only code that creates accounts. `startSession` is the only code that creates sessions, and is reached through `finishSignIn`, which has the place for 2FA
- Whoever runs the server resets a password with `scripts/reset-password.ts`

**Passwords and sessions**

- The code is our own small modules over Node's `node:crypto`, with no auth library
- Passwords are hashed with `crypto.argon2`, as Argon2id with 19 MiB of memory, 2 iterations and parallelism 1. Each hash is stored in the PHC format, which holds its parameters. New passwords have 15 to 1,000 characters
- A session is a random 256-bit token in a cookie. The database has only its SHA-256 hash
- A session ends after 90 days without use, or a year after sign-in. The server checks both on every request

**Wrong guesses**

- They're counted in the database per account name typed (5 allowed) and per visitor address (20 allowed). Then each wrong guess starts a wait: 30 seconds, doubling up to 15 minutes. Counts are forgotten after 24 hours without a guess
- A username and an email count separately, whether or not the account exists. IPv6 addresses count per /64 network
- A device that has signed in to an account before has its own limit of 5 for that account, in place of the other two. A second cookie identifies it, and outlives signing out
- `visitorAddress` is the only auth code that reads the visitor's address. It uses SvelteKit's `getClientAddress()`

## Alternatives rejected

- **Better Auth**: it stores session tokens unhashed (checked in 1.7.32), so a copy of the database would let someone in. It would also bring its own tables and routes, for features that aren't wanted yet
- **Lucia**: it's deprecated. Its author now recommends writing sessions yourself, as here
- **An Argon2 package from npm**: Node has Argon2 built in, so it would be another native module to install for nothing more
- **Signed tokens (JWTs) in place of stored sessions**: "Sign out" has to stop a copied cookie, which needs a check against the server's own list anyway
- **Checking sign-in on each page**: forgetting it on one new page would leave that page open
- **Letting whoever opens the site first create the admin**: on the internet, that could be a stranger
- **Locking an account after too many guesses**: anyone could lock its owner out for good
- **Only a wait, with no known devices**: someone who never stops guessing would keep the owner waiting for ever
- **One count for an account's username and email**: guessing at one, then seeing a wait on the other, would show that the account exists
- **Counting guesses in memory**: the reset command is a separate process, so it couldn't clear them

## Consequences

- Node has to be 24.7 or later
- A new page or API route is closed without doing anything. A new API route has to go under `/api/` to get a 401
- Someone can guess at an account twice as often by using both its username and its email
- On a new device, an account's owner may have to wait while someone is guessing at it. The reset command clears the wait
- Behind a proxy, including the bundled Caddy, every visitor has the proxy's address until `ADDRESS_HEADER` is set (see [the install ADR](0004-self-hosters-install-with-docker-compose-behind-an-optional-caddy.md)). One person's wrong guesses could then make everyone on a new device wait
- Production needs HTTPS, because the cookies are `Secure`
- The reset command runs from source, using Node's type stripping. So the Docker image includes `scripts/` and `src/lib/server/`, and the files it imports have to name each other with their extensions
