---
date: 2026-12-30
topics: ["connected-apps", "sign-in"]
paths: ["src/lib/server/oauth/**", "src/lib/server/auth/reset.ts", "src/routes/settings/connections/**"]
amends: [14]
amended_by: [66]
---

# People can add their own apps, which connect with a secret that only their owner can approve

## Context

People want to connect apps that Macronaut doesn't list, such as Gemini. Many speak MCP with OAuth and let a person type in a client ID and secret, and have no document to list in `allowedApps`. [Google's guide](https://developers.google.com/connected-apps/mcp/oauth) says a server "must avoid rotating the Refresh Token". Nobody has tested this with the real Gemini.

## Decision

**Changes to 0014**

"Only the apps we list can ask" and "a refresh token is replaced each time it's used" now hold only for the built-in apps. Claude and ChatGPT stay public clients, listed in `allowedApps`.

**Added apps**

- A person can add an app in Settings, with a name and one `https` redirect address, which can be filled in later. It gets a random ID and a secret of 256 random bits. The secret is shown once, and the database has only its SHA-256 hash
- Only the person who added it can approve it. To anyone else it doesn't exist, so they see the page for an unknown app and are never redirected
- The redirect address has to match exactly, PKCE is still required, and approval asks for the password and any 2FA code. The server never fetches anything for an added app
- The token and revocation endpoints take its secret by `client_secret_basic` or `client_secret_post`
- Its refresh token isn't replaced, and lasts as long as the connection, which still ends after 90 days without use or a year after approval. This is safe because refreshing also needs the secret
- Removing the app deletes it with its connections and tokens. A new password, reset or changed, removes all of a person's added apps in `preparePassword`, as it ends their connections
- There's no Dynamic Client Registration, and `registration_endpoint` isn't advertised

## Alternatives rejected

- **Listing Gemini as a built-in app**: it publishes no document to list, and the redirect address is reported to differ for each Google account
- **Letting anyone on the install approve an added app**: whoever added it chose where it answers, so they could send another person a link that gives them that person's log
- **No secret, only PKCE**: apps like Gemini ask for one, and without it a refresh token that isn't replaced would be enough on its own
- **Only one way of sending the secret**: reports disagree on which Gemini uses, and the library accepts either at no extra cost
- **Replacing the refresh token, as for the others**: an app that follows Google's guide would use the old one again, which ends the connection
- **Keeping added apps on a new password**: someone who had the old password could have added one, and it would stay on the list
- **Asking for the password to add an app**: it can read nothing until approved, and approval asks
- **Dynamic Client Registration**: rejected in 0014 for reasons that still hold

## Consequences

- Someone who gets an added app's secret and refresh token can read the log until the connection ends. A stolen refresh token isn't noticed by being used twice
- After a new password, the person has to add each app again and enter a new ID and secret
- A new way for a person's account to be opened still has to be added to `preparePassword`
- `added-apps.ts` is part of the reset command, which runs on plain Node
