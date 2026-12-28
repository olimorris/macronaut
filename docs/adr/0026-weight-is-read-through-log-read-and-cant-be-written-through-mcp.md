---
date: 2026-12-26
topics: [connected-apps, weight]
paths:
  - 'src/lib/server/mcp/**'
  - 'src/lib/server/oauth/scopes.ts'
  - 'src/routes/oauth/authorize/**'
  - 'src/routes/settings/connections/**'
amends: [14]
amended_by: [30, 34, 48]
---

# Weight is read through log:read, and can't be written through MCP

## Context

People want to ask Claude or Codex how their weight is going, and whether what they eat shows in it. [0025](0025-weights-go-through-one-module-are-saved-in-kg-and-the-unit-only-affects-whats-shown.md) gave weights their own module. [0014](0014-apps-connect-through-oauth-and-only-listed-apps-can-ask.md) says that new access means a new scope and a new approval, so reading weight would need both.

## Decision

**Permission**

- `log:read` covers weight. The `read_weight` tool needs only that, so it works with "Read only" and "Read and add"
- Connections and keys that already exist can read weight as soon as this ships, with no new approval. Their owners approved them before the page mentioned weight
- The approval page, the key form and both guides say that weight is included, and that what's read is sent to the company that runs the AI
- No MCP tool adds, changes or deletes a weight. `log:add` doesn't cover it

**Numbers**

- Macronaut works out the change over a period: the last weight in it minus the first, as they're shown in the person's unit. The AI does no sums
- Food and weight are read by two tools over the same dates. Macronaut doesn't say that one caused the other

**What this changes**

- In [0014](0014-apps-connect-through-oauth-and-only-listed-apps-can-ask.md), "New access means a new scope and a new approval" no longer holds for reading weight. It's one more thing a person reads about themselves in Macronaut, and the question people ask needs it together with the log, so it belongs with the read permission they already gave. The rule still holds for any other new access, and for anything that writes. The rest of 0014 still holds
- [0022](0022-apps-can-add-to-the-log-only-if-the-person-picks-it-and-a-repeated-call-adds-nothing.md) still holds. There are still two permissions to pick from

## Alternatives rejected

- **A `weight:read` scope**: a third choice to read on the approval page and the key form, and everyone already connected would have to approve again before asking about weight
- **Putting weight in `read_summary`**: the food tools stay as they are, and a question about weight alone would bring back the food too
- **Letting the AI work out the change**: it can get sums wrong, and stone and pounds make that more likely

## Consequences

- Someone who connected an app before this and doesn't want it to read their weight has to end the connection or key. Nothing in the app tells them about the change
- Nobody can share their log with an app and keep their weight from it
- Writing weight through MCP would need a new decision, and a new approval
