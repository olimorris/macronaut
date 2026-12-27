---
date: 2026-12-27
topics: [log, offline, undo]
paths:
  - 'src/lib/server/log/**'
  - 'src/lib/server/db/schema.ts'
  - 'src/lib/offline/**'
  - 'src/lib/ui/log.svelte.ts'
  - 'src/lib/ui/meal-order.ts'
  - 'src/routes/+page.server.ts'
  - 'src/routes/today/**'
  - 'src/routes/api/entries/**'
amends: [13, 23]
amended_by: [40]
---

# A food that changes meal goes to the end, and a waiting one moves wherever it has got to

## Context

A food can be dragged to another meal, and undo puts it back where it was. Meals were ordered by when each food was added, so a moved food landed somewhere in the middle, and nothing could record where it had been.

Food that's waiting on the device can be moved too. By then the server may already have it, because an answer can be lost or a send can be halfway.

## Decision

**A food's place in its meal**

- `log_entries.place` is a number on the same scale as `created_at`. It's null until the food changes meal, and then the food goes by when it was added
- Every change of meal puts the food at the end, whether it was dragged, changed on its edit screen or changed by an app. Saving without changing the meal leaves its place alone
- Undo sends the old meal's foods in their old order, not a number. The server puts the food after the nearest one before it that's still there
- A copied food starts with no place of its own
- `src/lib/server/log/entries.ts` is the only code that sets or sorts by it

**Moving a food that's waiting**

- The device changes its own copy, with or without a connection. The entry keeps its ID
- The device records every meal the entry has been sent under. The next send names the others in `movedFrom`
- If the server already has the entry, it moves it only when it's still in one of those meals. Otherwise it changes nothing. Either way it reports success
- An answer settles the entry only if it's for the meal the entry is in now. If the food moved during the send, it's sent again
- Undo changes the device's copy while the entry is still waiting there, and asks the server once it isn't
- Waiting foods are listed after a meal's saved ones, which is where the server will put them
- A refused food can be moved, and stays refused until someone sends it again
- A saved food can't be moved without a connection

**Changes to earlier decisions**

- [0013](0013-log-entry-ids-are-made-on-the-device-and-a-repeated-send-is-stored-once.md): a repeated send can now change the stored entry's meal and place, in the one case above. It still never changes anything else
- [0023](0023-added-food-waits-on-the-device-until-the-account-that-logged-it-can-send-it.md): a waiting entry was fixed until it was sent. Now its meal can change, and so can a refused one's amount. The new fields are optional, and the database keeps its version

## Alternatives rejected

- **Numbering every food in a meal**: each move would rewrite the whole meal, and the upgrade would have to number every entry there is
- **Giving every existing entry a place in the upgrade**: null already means the order it had
- **Changing `created_at`**: the usual amount comes from the latest food added, so moving an old one would change it
- **Undo sending the old place as a number**: a food that never moved has none, and two foods added together can share one
- **Overwriting with the latest send**: 0013 rejected it because a late repeat would undo a change made since. `movedFrom` keeps that protection
- **Removing the waiting food and adding it again with a new ID**: if the server already had the first, it would be logged twice
- **Queueing moves of saved foods**: two devices could disagree about a food, and nothing here settles that

## Consequences

- Anything else that changes a food's meal has to go through the log module, or the food keeps a place from its old meal
- If a food was moved on another device back into a meal it was first sent under, a late repeat can still move it
- `/api/entries` has to go on accepting entries with no `movedFrom` or `order`
