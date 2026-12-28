---
date: 2026-12-26
topics: [connected-apps, log]
paths:
  - 'src/lib/server/mcp/**'
  - 'src/lib/server/oauth/scopes.ts'
amends: [14, 22, 26]
amended_by: [48]
---

# An estimate can be logged over a match once the matches have been returned

## Context

[0022](0022-apps-can-add-to-the-log-only-if-the-person-picks-it-and-a-repeated-call-adds-nothing.md) had `log_estimate` save nothing if anything in Macronaut matched the name. A match only means the words are in both names, so a poor one could block a real estimate. The only way round was to send a different name, which left the wrong name in the log. People also want to tell an AI that they've finished logging a day, which `log:add` didn't mention.

## Decision

**Estimates**

- A first `log_estimate` call that matches something still saves nothing and returns the matches. The AI can then say that none of them is what was eaten, and the estimate is saved
- The server doesn't take the AI's word that it has seen the matches. They come with a code, `noneFitCode`, and the second call has to send it back. The code is an HMAC of the person, the name (ignoring case) and the IDs of the matches (`src/lib/server/mcp/none-fit.ts`)
- A code that's made up, or was given for another name or person, saves nothing and returns the matches again. So does one from before the matches changed, because the AI hasn't seen the new ones
- The secret for the HMAC is made when Macronaut starts, and is never stored. After a restart, an old code returns the matches with a new one
- The check for a repeated `callId` comes first, so sending a saved override again adds nothing, even with an old code

**Complete days**

- `log:add` now covers marking a day complete and undoing it, through `setMarkedComplete` ([0027](0027-a-complete-day-is-only-a-mark-and-every-caller-sets-it-through-one-function.md)). `log:read` covers seeing which days are marked
- There's no new scope. Connections and keys that already exist can do this within the permission they have, with no new approval

**What this changes**

- In [0022](0022-apps-can-add-to-the-log-only-if-the-person-picks-it-and-a-repeated-call-adds-nothing.md), under Estimates, "If any food, recipe or saved meal of the person's matches, it saves nothing and returns the matches" now holds only until the code for those matches is sent. The rejected alternative "Letting the AI log an estimate over a match" is now allowed on that condition. The list of what `log:add` covers gains marking days complete. The rest of 0022 still holds
- In [0014](0014-apps-connect-through-oauth-and-only-listed-apps-can-ask.md), "New access means a new scope and a new approval" doesn't hold for marking days complete. A mark changes no food, can be undone, and is a smaller change than the ones "Read and add" already allows. The rule still holds for any other new access. Marking a day writes, so this is also an exception to [0026](0026-weight-is-read-through-log-read-and-cant-be-written-through-mcp.md), which says the rule still holds for anything that writes

## Alternatives rejected

- **A plain "none of these fit" flag**: an AI could send it the first time, and its guess would replace the database's values without it having looked
- **Remembering in memory which matches were returned**: it needs limits on size and age, and a restart loses it just the same
- **A table of returned matches**: a write and a clean-up for something that only matters between two calls
- **A scope for marking days complete**: one more choice to read on the approval page, and everyone already connected would have to approve again

## Consequences

- The server knows the matches were returned, not that the AI judged them well. It can still log an estimate over a good match. The entry says it's an estimate added by AI, and the person can change it
- A code has no end date while Macronaut keeps running. It only allows an estimate for the same person, name and matches
- With more than one Macronaut process, a code from one wouldn't work in another. There's only one today
