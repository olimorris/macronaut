---
date: 2026-12-26
topics: [connected-apps, sign-in]
paths:
  - 'src/lib/server/oauth/**'
  - 'src/lib/server/mcp/**'
  - 'src/lib/server/auth/cross-site.ts'
  - 'src/lib/server/auth/return-to.ts'
  - 'src/routes/oauth/**'
  - 'src/routes/mcp/**'
  - 'src/routes/.well-known/**'
  - 'src/hooks.server.ts'
  - 'vite.config.ts'
amends: [6]
amended_by: [17, 22, 26, 30, 48, 55, 60, 64]
---

# Apps connect through OAuth, and only the apps we list can ask

## Context

People want to ask Claude what they've eaten. The Claude app reads other services over MCP, and signs in to them with OAuth. Its servers call Macronaut over the internet, so the install has to be public. Sign-in, 2FA and sessions are our own (see 0006 and 0011).

## Decision

**Libraries**

- `oidc-provider` does the OAuth protocol. Its own sessions and pages aren't used: our sign-in and approval page decide, and its session records last for one exchange, in memory
- `@modelcontextprotocol/server` does MCP at `/mcp`, and `zod` describes what tools take and return
- `src/lib/server/oauth/provider.ts` is the only file that knows about `oidc-provider`

**Which apps**

- An app's ID is the address of a document that describes it (a Client ID Metadata Document). `allowedApps` in `src/lib/server/oauth/apps.ts` lists the IDs that work. It has one, which Claude's web, desktop and phone apps share
- That document is fetched only when someone who's signed in opens an approval, and only for a listed app. Redirects aren't followed
- An unknown app, or a redirect address that isn't exactly one in the document, gets an error page here. It's never redirected

**Connections and tokens**

- Nothing is stored until the person presses Allow. That creates a connection: the person, the app and the scope. Deleting the person deletes it
- `endConnection` is the only way to end one early. Its codes and tokens go with it, so the app's next request is refused
- Codes and tokens are random, and the database has only their SHA-256 hashes
- A code lasts 5 minutes and works once. An access token lasts an hour. A refresh token is replaced each time it's used
- A connection ends after 90 days without use, or a year after it was approved
- An access token opens only this install's `/mcp`. A session cookie never opens it

**Scopes**

- `log:read` is the only scope: read the food log and goals. A connection keeps the scopes it was approved with, and each tool says which it needs. New access means a new scope and a new approval
- Tools never take a person. They use the one the token belongs to

**Addresses**

- They all come from `ORIGIN`, never from a request. Without it, connecting apps is off, the server's log says so, and the rest of the app works

**Changes to 0006**

- The public list gains `/mcp`, `/oauth/token`, `/oauth/revoke` and the three metadata addresses under `/.well-known/`. The approval page isn't on it
- SvelteKit's cross-site form check is off. `isCrossSiteForm` makes the same check in `src/hooks.server.ts`, on every request, and lets only `/oauth/token` and `/oauth/revoke` through. Apps' servers post forms there with no `Origin` header. Neither reads cookies, so another site gains nothing by posting to them

## Alternatives rejected

- **Better Auth's OAuth plugin**: it needs Better Auth's own users and sessions, which 0006 rejected
- **`@node-oauth/oauth2-server`**: it fits our requests more easily, but has no metadata documents, resource indicators or revocation. We'd have to write those security checks ourselves
- **Writing the protocol ourselves**: mistakes in it let people in, and a maintained library already does it
- **Letting apps register themselves (Dynamic Client Registration)**: MCP has deprecated it and Claude doesn't need it. It would let anyone on the internet add rows to the database
- **Any app with a metadata document**: anyone can publish one, so a stranger's app could ask for approval, and the server would fetch an address they chose
- **Signed tokens (JWTs)**: they'd keep working after a connection ends, unless each request also checked the database
- **SvelteKit's `trustedOrigins`**: it can't allow one address, or a request with no origin
- **Working addresses out from the request**: anyone can put another host in its headers

## Consequences

- Using an old refresh token ends the connection, because it may have been stolen. An app that loses the reply to a refresh has to be connected again
- Connecting needs the app's server to be able to reach claude.ai. Reading the log afterwards doesn't
- If Claude's ID changes, nobody can make a new connection until `allowedApps` is updated
- Signing out or resetting a password doesn't end connections. There's no screen for ending one yet
- `isCrossSiteForm` has to keep up with SvelteKit's own check. Removing it from the hook leaves every form open to other sites
- `oidc-provider` won't accept an app without a signing key, so it gets one that's made at start and kept in memory. It signs nothing
- The approval page can't be shown in a frame. It still has the app's navigation around it: the sidebar on a desktop, and the side strip on a folding phone that's closed or open on its side. There's no bottom bar, because `/oauth/authorize` is in `pagesWithoutBottomBar`
