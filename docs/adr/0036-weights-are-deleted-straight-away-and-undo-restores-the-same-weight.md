---
date: 2026-12-27
topics: [weight, undo]
paths:
  - 'src/routes/weight/**'
  - 'src/lib/server/weight/**'
  - 'src/lib/server/undo.ts'
amends: [25]
---

# Weights are deleted straight away, and Undo restores the same weight

## Context

The [v2 mockups](0033-screens-follow-the-v2-mockups-and-each-layout-has-its-own-navigation.md) do anything that can be undone without asking first. A deleted weight leaves the database, so something has to remember it until the message with Undo goes.

A weight is more than its number. [0031](0031-scales-send-weights-with-their-own-code-and-a-repeated-reading-is-saved-once.md) recognises a repeated reading by the weight's ID, and [0025](0025-weights-go-through-one-module-are-saved-in-kg-and-the-unit-only-affects-whats-shown.md) keeps the exact kg and where it came from. Typing it in again would lose all three.

## Decision

- Delete removes the row at once and doesn't ask. A message says what was deleted, with Undo
- Undo puts back the same row: its ID, exact kg, date, time, source and when it was added
- Until then the page holds the deleted row in a token that the server signed. The server keeps nothing
- The token has the person's ID in it, and only works for them. One that was changed or made up is refused
- If a weight with that ID is there already, Undo leaves it as it is. Pressing Undo twice is harmless, and so is a scale sending the reading again first
- The signing key is random and made each time the server starts

This adds to [0025](0025-weights-go-through-one-module-are-saved-in-kg-and-the-unit-only-affects-whats-shown.md), and changes one of its rules: of two weights in the same minute, the latest is the one with the later `created_at`. The order of the rows only decides if those are equal too, because a restored row goes to the end.

## Alternatives rejected

- **Asking before deleting**: it's an extra tap every time, to prevent a mistake that Undo fixes
- **Adding the weight again as a new one**: it would have a new ID, so a repeat from the scale would be saved beside it
- **Letting the page send the weight's values back, unsigned**: someone could make a weight with any ID and call it a scale's. IDs from a scale can be worked out, so they could take the ID of another person's next reading, and it would never be saved
- **A `deleted_at` column**: it needs a migration, every query would have to leave those rows out, and something would have to clear them later
- **Keeping deleted weights in the server's memory**: it would need a limit and a time to forget them, and a restart would lose them all the same

## Consequences

- If the server restarts while the message shows, Undo says it can't be done any more
- A token has no end date, but it's only in the open page. Leaving the page loses it
- Once the message goes, the weight can't be restored except from a backup
- A reading that's sent again after it was deleted is still saved again, as in 0031
