---
date: 2026-12-26
topics: [connected-apps]
paths:
  - 'src/lib/server/oauth/**'
  - 'src/routes/oauth/**'
amended_by: [22]
---

# An app that asks for too much gets only the scopes Macronaut has

## Context

An app can ask for scopes Macronaut doesn't have, such as `openid`, along with `log:read`. The OAuth standard lets a server grant fewer scopes than it was asked for, as long as it tells the app which.

## Decision

- Scopes Macronaut doesn't have are dropped before the approval page. The page, the connection and the tokens have only the rest, and the token reply says which those are
- A request with none that Macronaut has is refused with `invalid_scope`. It's never given a scope it didn't ask for
- A request that names no scope is treated as asking for `log:read`, as before
- `oidc-provider` checks the request as the app sent it, and the scopes are dropped after that
- A connection is kept only if Allow ends with a code for the app

This adds to [0014](0014-apps-connect-through-oauth-and-only-listed-apps-can-ask.md) and replaces none of it.

## Alternatives rejected

- **Refusing any request with an unknown scope**: the app couldn't connect at all, though it could work with what it's given
- **Granting `openid`**: Macronaut doesn't sign people in to other apps, and has no ID token to give
- **Dropping scopes from the address before the library reads it**: the library refuses a `nonce` without `openid`, so an app that sends both would be turned away

## Consequences

- An app that can't work without a dropped scope finds out from the token reply, after the person has pressed Allow
- When a second scope is added, a request that names none needs a new decision
