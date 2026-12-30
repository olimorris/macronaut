---
date: 2026-12-30
topics: ["connected-apps", "sign-in"]
paths: ["src/lib/server/oauth/**", "src/routes/oauth/authorize/**"]
amends: [60, 64]
---

# Gemini is a built-in app, recognised by the shape of its ID, and keeps its refresh token

## Context

The real Gemini was tried on 30 December 2026 with no ID or secret typed in, and Macronaut refused it. Macronaut advertises client ID metadata documents, so Gemini sent the address of one of its own:

`https://accountlinking.google.com/clientidmetadata/user_bound_provider/user_bound_custom-mcp-<hex>`

`<hex>` is 24 hex characters that differ for each connection or person, so a fixed list can't hold it. The document has no secret, and lists six redirect addresses. Google doesn't document any of this, and [its guide](https://developers.google.com/connected-apps/mcp/oauth) says a server also needs a `registration_endpoint`, which Gemini went ahead without. The guide also says a server must return the same refresh token each time.

## Decision

**Changes to 0060**

- "The list stays closed" and "the server still fetches only the listed documents" gain one exception: IDs of Gemini's shape. Claude and ChatGPT keep one fixed ID each, and the rejection of a pattern for ChatGPT stands

**Changes to 0064**

- "Listing Gemini as a built-in app" was rejected because "it publishes no document to list". That was wrong: it publishes one for each ID. Gemini is now built in
- A refresh token that isn't replaced needed a secret as well. Gemini is the exception
- The rules for added apps stay, and a Gemini someone added with an ID and secret is still an added app

**Which requests are Gemini's**

- The whole ID has to match the shape above: `https`, that host with no port or username, that path, and 24 lowercase hex characters. Anything else is an unknown app, and nothing is fetched
- A pattern is safe here because only the hex varies. The host and path are fixed, so whoever asks can only pick which of Google's own documents is read. It's fetched only for someone who's signed in, and redirects aren't followed
- Only `https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-<hex>`, with the ID's own hex, is accepted. The other five are removed from the document before `oidc-provider` reads it, so it never redirects to them, even to report another fault
- `scope` is removed from the document too, because the library refuses one that names scopes the provider doesn't. The app is always called Gemini, though its document says Google

**Its refresh token isn't replaced when it's used**

It lasts as long as the connection. Gemini has no secret, so whoever got hold of the token could use it until the connection ends, and we wouldn't notice. We accept that because:

- it's only ever sent between Google's servers and Macronaut, over HTTPS, and the database has only its hash
- it opens only `/mcp`, with the permission that was picked
- the connection still ends from Settings, on a new password, after 90 days without use, or a year after approval

Claude's and ChatGPT's are still replaced.

**The approval page warns about links from other people**

Anyone with a Google account can get an ID of this shape, start connecting in their own Gemini and send someone the link. If that person allowed it, the sender's Gemini could use their log. Macronaut can't tell whose Google account a request came from, so the page says to refuse unless they've just added Macronaut in their own Gemini. The warning goes by the app's ID, not its name.

## Alternatives rejected

- **Leaving Gemini as an added app**: this works, and the real Gemini connected that way on 30 December 2026. But each person has to add the app in Macronaut and copy an ID and secret into Gemini. If they leave those out, Gemini sends its own ID and is refused
- **Any ID on `accountlinking.google.com`**: it would let in other Google services that nobody has looked at
- **All six redirect addresses**: only the one above has been seen in use, and the sandbox and test hosts aren't for real people
- **Setting the provider's `scopes` to ours**: the document is then accepted, but Allow leads back to the approval page for every app
- **Replacing the refresh token, as for Claude and ChatGPT**: Google's guide says not to, and if Gemini used the old one again, the connection would end
- **Relying on the usual sentence, "Only allow this if you started it yourself"**: it doesn't say what happens to someone who follows another person's link
- **Dynamic Client Registration**: rejected in 0014 for reasons that still hold

## Consequences

- Google could change this undocumented format at any time. New connections would then stop until Macronaut is updated. Existing ones would go on working, unless Gemini's ID for them changed too
- Connecting needs the server to be able to reach accountlinking.google.com. Refreshing and reading don't
- Google learns that this server is asking about that ID
- The warning is all that protects someone who's sent a link, along with having to enter their password
- Connecting with no ID or secret has been tested only against a stand-in, not the real Gemini
