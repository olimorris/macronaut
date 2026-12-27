---
date: 2026-12-27
topics: [ui, database, security]
paths:
  - 'src/lib/server/undo.ts'
  - 'src/lib/server/meals/**'
  - 'src/routes/meals/**'
  - 'src/lib/ui/log.svelte.ts'
  - 'src/routes/foods/**'
  - 'src/routes/recipes/**'
  - 'src/routes/today/**'
  - 'src/routes/weight/**'
---

# What can be undone is done at once with Undo, and what can't asks first

## Context

Whether deleting asks first is spread over [0018](0018-deleting-a-created-food-hides-it-and-a-fix-can-make-a-value-unknown.md), [0036](0036-weights-are-deleted-straight-away-and-undo-restores-the-same-weight.md) and [0040](0040-a-deleted-food-is-put-back-from-what-the-page-holds-saved-or-waiting.md), and saved meals had neither a question nor Undo.

## Decision

What can be undone is done at once, with Undo in the message. What can't be undone asks first.

| Deleting       | What happens                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Logged food    | At once, with Undo ([0040](0040-a-deleted-food-is-put-back-from-what-the-page-holds-saved-or-waiting.md))                                  |
| A weight       | At once, with Undo ([0036](0036-weights-are-deleted-straight-away-and-undo-restores-the-same-weight.md))                                   |
| A saved meal   | At once, with Undo                                                                                                                         |
| A created food | Asks first. Its row is kept, but nothing restores it ([0018](0018-deleting-a-created-food-hides-it-and-a-fix-can-make-a-value-unknown.md)) |
| A recipe       | Asks first. Nothing restores it                                                                                                            |

A deleted saved meal works as a deleted weight does:

- The rows are removed, and the page holds them in a signed token, with a key of its own. The server keeps nothing
- Undo puts back the same meal and items, with the same IDs. Food already logged from it is never touched
- A link to a food whose row has gone since comes back empty
- If a repeated call has made another meal with the same `call_id` since (see [0034](0034-managing-goals-meals-and-foods-is-a-third-permission-and-a-repeated-create-is-found-by-its-call.md)), the old one comes back without it
- A meal with that ID is left as it is, so pressing Undo twice is harmless
- `src/lib/server/meals/` still does all the reading and writing (see [0016](0016-saved-meals-link-to-foods-and-are-private.md))

## Alternatives rejected

- **Asking before deleting a saved meal**: it's an extra tap every time, to prevent a mistake that Undo fixes
- **A `deleted_at` column on saved meals**: it needs a migration, every query would have to leave those rows out, and something would have to clear them later

## Consequences

- Undo is lost when the message goes, the page is closed or reloaded, or the server restarts
- Without JavaScript a saved meal is deleted at once, with no Undo
- Cancelling an invite link, going back to a food's original values and signing out of all devices are final on one tap, so they don't follow this yet
