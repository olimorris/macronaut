---
date: 2026-12-26
topics: [connected-apps, log]
paths:
  - 'src/lib/server/mcp/**'
  - 'src/lib/server/oauth/**'
  - 'src/lib/server/log/calls.ts'
  - 'src/routes/oauth/**'
  - 'src/routes/settings/connections/**'
amends: [14, 15, 17]
amended_by: [30, 34, 48]
---

# Apps can add to the log only if the person picks it, and a repeated call adds nothing

## Context

People want to tell Claude or Codex what they ate and have it logged. Until now connections and keys could only read. An AI can send a call twice, make up an ID that someone else has used, guess at nutrition when the database has the real values, or take a food's name for an instruction.

## Decision

**The permission**

- `log:add` is a second scope. It covers adding, changing and removing log entries, including ones the person added, and creating foods, which everyone on the install can find
- The approval page and the key form offer "Read only" (`log:read`) and "Read and add" (`log:read log:add`). `PERMISSIONS` in `src/lib/server/oauth/scopes.ts` lists them. The first is selected until the person picks the other. `log:add` is never given alone
- A connection or key gets what the person picked. The approval page offers only choices within what the app asked for, so an app that asks only to read can't be given more. One that names no scope is offered both
- Before the code is made, the app's request is narrowed to what was picked. Otherwise `oidc-provider` would find the rest missing from the connection, and ask again
- Connections and keys keep the scope they have. More access means approving again, or a new key
- A tool that adds asks for both scopes when it refuses, because an app may request exactly the ones it's told

**A repeated call**

- Each logging call takes an ID from its caller. An entry's own ID is worked out from the person, that ID and the entry's place in the call (`src/lib/server/log/calls.ts`)
- If the person's log has any entry from a call, sending it again adds nothing. The reply gives those entries and says they were already logged. That holds whatever the second call says, and whatever has happened to the saved meal since
- After saving, the tool looks for the entries, and reports a failure if they aren't there

**Estimates**

- `log_food` takes no nutrition. Macronaut works it out, as it does for the app
- `log_estimate` takes the AI's own values, and searches for the name first. If any food, recipe or saved meal of the person's matches, it saves nothing and returns the matches. Otherwise the entry is marked as an estimate
- Only an estimate's values can be changed through MCP

**Names**

- Names are data that other people typed in. They appear in results only as values in their own fields, and never in descriptions, instructions, notes or errors. An error a tool didn't expect is logged, and the AI gets a fixed sentence

**What this changes**

- In [0014](0014-apps-connect-through-oauth-and-only-listed-apps-can-ask.md), `log:read` is no longer the only scope, and a connection no longer gets the scope the app asked for. It gets the one the person picked. The rest of 0014 still holds
- In [0015](0015-an-app-that-asks-for-too-much-gets-only-the-scopes-macronaut-has.md), a request that names no scope is no longer treated as asking for `log:read`. One that asks only for `log:add` is refused, as there's no such choice
- In [0017](0017-tools-that-cant-sign-in-use-keys-and-a-new-password-ends-every-connection-and-key.md), `KEY_SCOPES` is gone. Keys are offered the same `PERMISSIONS` as apps
- [0013](0013-log-entry-ids-are-made-on-the-device-and-a-repeated-send-is-stored-once.md) still holds for the app. Over MCP, the caller's ID isn't the entry's ID

## Alternatives rejected

- **Giving an app all it asks for**: Claude asks for every scope there is, so nobody could connect it to read only
- **Separate scopes for adding, changing, removing and creating foods**: more to read on the approval page, and an app that logs the wrong thing should be able to put it right
- **Using the caller's ID as the entry's ID**: IDs are unique across everyone. Another person's would make the entry vanish while the app was told it was saved
- **A table or column for calls**: the entries' IDs already say which call they came from, so it would store the same thing twice
- **Treating the same food, day and meal as a repeat**: people do have second helpings
- **Letting the AI log an estimate over a match**: its guesses would replace the database's values. It can send a more exact name instead

## Consequences

- A call sent again after all its entries have been removed logs them again, as in 0013
- An AI that uses one ID for two different foods logs only the first. The reply says so, and shows what was saved
- An estimate with a short, common name is often refused, because it matches something
- A new permission is an entry in `PERMISSIONS`, and needs a new approval
- The derived IDs can't change form, or calls made before the change would no longer be recognised
