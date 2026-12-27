---
date: 2026-12-27
topics: [database, offline, security]
paths:
  [
    'src/lib/server/undo.ts',
    'src/lib/server/log/**',
    'src/lib/offline/**',
    'src/lib/ui/log.svelte.ts',
    'src/lib/ui/day-order.ts',
    'src/routes/+page.server.ts',
    'src/routes/today/**'
  ]
---

# A deleted food is put back from what the page holds, saved or waiting

## Context

A food on Today can be swiped away without being asked about, so Undo has to put the same one back in the same place. A saved food's row is gone by then. One that's waiting on the device may be on the server already, or be on its way there or being deleted when Undo is pressed.

## Decision

**A saved food**

- It works as [a deleted weight](0031-weights-are-deleted-straight-away-and-undo-restores-the-same-weight.md) does. The row is deleted at once, and the page holds it in a token that the server signed and that only works for that person
- Foods and weights share the signing in `src/lib/server/undo.ts`. Each has its own key, so a token for one can't restore the other
- The token also has the IDs in the food's meal, in order. Undo puts the food after the nearest one before it that's still there, as undoing a move does
- If the food it came from has gone from the database since, it comes back without that link
- An entry with that ID is left as it is, so pressing Undo twice is harmless
- Deleting one that's already gone is a success, but offers no Undo

**A food waiting on the device**

- The page holds the device's own copy, unsigned. Undo saves it again with the same ID, still waiting or still refused
- If the server may have it, it's marked `removing` as before. Undo marks it `waiting` again, and it's sent again. That's harmless if the server still has it, and stores it if it has been deleted
- The answer to a delete only counts if the entry is still being removed
- Undo gives the entry its meal's `order`, so the server puts it in its place even if the foods around it were sent first

**Changes to earlier decisions**

- [0023](0023-added-food-waits-on-the-device-until-the-account-that-logged-it-can-send-it.md): removing a waiting entry was final. Now it can go back to waiting, even after the server has deleted its copy
- [0032](0032-a-food-that-changes-meal-goes-to-the-end-and-a-waiting-one-moves-wherever-it-has-got-to.md): waiting foods were always listed after the saved ones. Now one with an `order` is listed in its place, which is where the server will put it. `order` is also set by undoing a delete, not only a move
- [0013](0013-log-entry-ids-are-made-on-the-device-and-a-repeated-send-is-stored-once.md) is unchanged, and this relies on it. A repeated send stores an entry once, and one sent after its delete is stored again

## Alternatives rejected

- **A `deleted_at` column, unsigned values or the server's memory**: 0031 rejected them for weights, and the reasons are the same
- **Adding the food again as a new entry**: it would have a new ID and time, and could be logged twice if the server had the first
- **Holding back the delete until the message goes**: closing the app in those 8 seconds would lose the delete, and other devices would still show the food
- **Keeping deleted waiting foods in the device's database**: something would have to clear them, and older versions of the app would show them or send them
- **Queueing deletes of saved foods without a connection**: 0032 rejected this for moves, because two devices could disagree

## Consequences

- If the server restarts, or the page is closed or reloaded, a deleted saved food can't be put back
- If the answer to a delete is lost, the food shows again until the day is loaded, and there's no Undo for it
- A waiting food that's put back after the server deleted it gets a new time added, and its values are worked out again
- If a delete reaches the server after the page gave up on it and sent the food again, the food is lost. The page waits 10 seconds for each answer and sends one thing at a time, which makes that unlikely
