---
date: 2026-12-26
topics: [foods]
paths:
  - 'src/lib/server/foods/**'
  - 'src/lib/server/db/schema.ts'
  - 'src/routes/foods/**'
amends: [2]
---

# Deleting a created food hides it, and a fix records the values made unknown

## Context

People create foods that everyone on the install can log, and fix wrong numbers on Open Food Facts foods for themselves (see [0002](0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md)). A creator can delete their food when others have already logged it. A fix stores null for "not corrected", so it had no way to say that someone doesn't know a value the food gives.

## Decision

- Deleting a created food sets `deleted_at` on it. Its row and portions stay, and log entries keep their link to it
- A deleted food is left out by its `FoodSource`, so search, "Often at", logging and the Foods page don't see it. It can't be edited
- A fix lists the values its owner has made unknown in `made_unknown`. Null in a fix's value columns still means "not corrected"

This changes two rules in 0002:

- A log entry's link is no longer cleared when a created food is deleted from the app, because the row stays. The foreign key still clears it if a row really is removed
- Null in a fix no longer says everything about a value: a value listed in `made_unknown` is unknown, although its column is null

## Alternatives rejected

- **Removing the row**: entries would lose their link to the food, and its portions would go with it
- **A sentinel number, such as -1, for unknown**: every reader would have to know it, and one that didn't would add it into totals
- **Storing every value in a fix, with null as unknown**: values the person didn't change would stop following the original food
- **A flag column for each value**: eight more columns to say what one list says

## Consequences

- Anything that reads `created_foods` without going through its source has to leave deleted foods out
- Saved meals with a deleted food still log it, because the meals module reads its row (see [0016](0016-saved-meals-link-to-foods-and-are-private.md))
- Nothing restores a deleted food yet. Its data is still there if something needs to
- A new nutrient can be made unknown without another column
