---
date: 2026-12-26
topics: [connected-apps, sign-in]
paths:
  - 'src/lib/server/keys/**'
  - 'src/lib/server/mcp/**'
  - 'src/lib/server/oauth/connections.ts'
  - 'src/lib/server/oauth/approval.ts'
  - 'src/lib/server/auth/reset.ts'
  - 'src/lib/server/two-factor/manage.ts'
  - 'src/routes/settings/connections/**'
  - 'scripts/reset-password.ts'
amends: [14]
amended_by: [22, 31, 57]
---

# Tools that can't sign in use keys, and a new password ends every connection and key

## Context

[0014](0014-apps-connect-through-oauth-and-only-listed-apps-can-ask.md) lets apps connect with OAuth, and only Claude's web, desktop and phone apps are listed. People also want to ask Claude Code and Codex. Those run on the person's own computer and can send a fixed bearer token. They may be used with an install that has no public address and no `ORIGIN`.

0014 also left connections working after a password reset, with no screen for ending one. Someone resetting a password because it was stolen would expect everything opened with it to stop.

## Decision

**Keys**

- A key is a fixed token that a person makes in Settings, for any tool that can send one to `/mcp`. OAuth stays the way for apps that can sign in
- Making one needs the password, and a 2FA code if 2FA is on. `withOwnProof` in `src/lib/server/two-factor/manage.ts` checks both, with the usual limits on wrong guesses
- A key is `macronaut_` and 256 random bits. The database has only its SHA-256 hash, so it's shown once
- It has scopes in the same form as a connection's, and tools check them the same way. `KEY_SCOPES` lists what a key can be given, which is only `log:read`. A new scope isn't offered for keys until it's added there
- It opens only `/mcp`, and only its owner's data. Keys work with `ORIGIN` set or unset, because nothing about them depends on the install's address
- A key has no end date. It lasts until it's ended, the password is reset or the account is removed
- Keys are taken out of what `/mcp` logs, because the MCP library's errors can quote what was sent

**Ending them**

- The Connections page lists a person's own live connections and keys, and ends any of them without asking for the password
- `resetPassword` ends every connection and key for the account, in the transaction that changes the password. Any later way to set a password has to go through it
- Making a key or a connection checks, in the transaction that saves it, that the password hasn't changed since the request was checked. Otherwise one could be saved just after a reset

**Changes to 0014**

- "An access token opens only this install's `/mcp`" still holds, but an OAuth access token is no longer the only thing that opens it. A key does too
- Without `ORIGIN`, `/mcp` still answers 503 to a request with no token. A request with a token that isn't a working key now gets 401
- Resetting a password now ends connections. Signing out still doesn't
- `endConnection` is no longer the only way to end a connection early. `endAllConnections` ends all of a person's at once
- There's now a screen for ending connections

## Alternatives rejected

- **OAuth for Claude Code and Codex**: it needs `ORIGIN`, and these tools' sign-in would mean listing more apps and allowing redirects to the person's own computer. A key is enough for a tool the person runs themselves
- **Using the password or a session cookie as the token**: either opens the whole account, and ending it would sign the person out
- **Signed tokens (JWTs)**: they'd keep working after being ended, unless each request also checked the database
- **Storing keys so that they can be shown again**: a copy of the database would open everyone's log
- **Argon2 for the hash**: it protects secrets that people choose. 256 random bits can't be guessed from a fast hash, and it would slow down every request
- **An end date for keys**: tools would stop working with no clear reason. The page shows when each key was last used instead
- **Leaving connections and keys alone on a password reset**: someone who got in with the old password could have made one, and would keep reading

## Consequences

- Someone who gets a key can read its owner's log until it's ended. Nothing tells the owner except when it was last used
- Claude Code saves the key unencrypted in its settings file, and Codex reads it from an environment variable
- After a password reset, the person has to connect every app and set up every tool again
- `keys.ts` and `connections.ts` are part of the reset command, which runs on plain Node. So they and what they import can't use `$app/...`, and name files with their extensions
