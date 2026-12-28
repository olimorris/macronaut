---
date: 2026-12-28
topics: ["connected-apps", "sign-in"]
paths: ["src/lib/server/oauth/approval.ts", "src/routes/oauth/authorize/**"]
amends: [14]
---

# Connecting an app needs the password and any 2FA code

## Context

In [0014](0014-apps-connect-through-oauth-and-only-listed-apps-can-ask.md), a signed-in session was enough to press Allow. Anyone holding an unlocked, signed-in phone could link Macronaut to their own Claude account. That link outlives "Sign out of all devices". Making a key already needed the password and any 2FA code (see [0017](0017-tools-that-cant-sign-in-use-keys-and-a-new-password-ends-every-connection-and-key.md)).

## Decision

**Changes to 0014**

- "Nothing is stored until the person presses Allow" still holds, but pressing Allow is no longer enough. It needs the account's password, and a 2FA code if 2FA is on, even just after signing in
- Both are checked by `withOwnProof`, so wrong guesses count towards the same limits as when making a key
- The app's request and the picked permission are checked first, so a request that can't be allowed doesn't use up a code
- Refuse needs neither

The rules of 0017 are unchanged, including that a password reset while the request is being checked stops the connection.

## Alternatives rejected

- **The session alone**: whoever holds the phone could make a connection that stays after its owner signs it out
- **Skipping it just after a sign-in**: it needs a rule for how recent is recent, and keys make no such exception
- **Ending connections on "Sign out of all devices"**: the person would have to notice first, and the other account could read the log until then

## Consequences

- Connecting takes one more step. Someone who has just signed in with a code has to wait for the next one, or use a recovery code
- A new way to make a connection has to ask for the same proof
- Ending a connection still needs no password
- Connections made before this stay
