---
date: 2026-12-28
topics: ["sign-in"]
paths: ["src/lib/server/auth/reset.ts", "src/routes/settings/password/**"]
amends: [6, 17]
---

# People can change their own password, which ends what a reset ends except the session in use

## Context

Only whoever runs the server could set a password, with `scripts/reset-password.ts`. People want to choose a new one themselves. A signed-in session isn't proof enough, because someone holding an unlocked phone could use it to lock the owner out.

## Decision

- A signed-in person can change their own password at `/settings/password`, and nobody else's
- It needs the current password, and a 2FA code if 2FA is on. `withOwnProof` checks both, with the usual limits on wrong guesses. The new password is checked first, so a refused one doesn't use up a code
- It ends what a reset ends: every other session, pending sign-ins, connections, keys and weight codes, and the account's count of wrong passwords. The session in use stays, and isn't replaced
- `preparePassword` in `src/lib/server/auth/reset.ts` is the one list of what a new password ends. `resetPassword` uses it too. It hashes first and returns the change, which the caller runs in a transaction

**Changes to 0006**

- "Whoever runs the server resets a password with `scripts/reset-password.ts`" still holds for a forgotten one, but it's no longer the only way to set a new password

**Changes to 0017**

- "Any later way to set a password has to go through `resetPassword`" now means through `preparePassword`, which `resetPassword` calls
- A new password still ends every connection and key. It no longer always signs out every device: a change of one's own keeps the session that made it

## Alternatives rejected

- **The session alone**: whoever holds the phone could take the account over
- **Calling `resetPassword`, then signing this device in again**: it would be a second transaction after the proof, and would give the device a new session for nothing
- **A second list of what ends**: something added to one could be left out of the other
- **Keeping connections, keys and weight codes**: someone who had the old password could have made one, and would keep reading

## Consequences

- After changing their password, a person has to connect every app and set up every tool again
- Whoever has both the password and a signed-in device can change the password. Only the server command can set it back
- Anything new that a new password should end is added to `preparePassword`
