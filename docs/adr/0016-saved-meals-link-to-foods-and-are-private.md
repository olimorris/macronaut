---
date: 2026-12-26
topics: [foods, log]
paths:
  - 'src/lib/server/meals/**'
  - 'src/routes/meals/**'
  - 'src/routes/add/**'
amended_by: [23]
---

# Saved meals link to foods, take their values when logged, and are private

## Context

People eat the same things together, and want to log them in one tap. Foods change after a meal is saved: someone fixes an Open Food Facts food, or deletes a food they created (see [0002](0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md)).

## Decision

- A food item in a saved meal is a link to the food and an amount. Logging takes the food's name and values at that moment, as that person sees them, including their own fix. The amount is read in the food's current unit
- A typed-in item keeps its own values, as a log entry does
- A saved meal belongs to one person. Every query is limited to them, and it goes when they do
- `src/lib/server/meals/` is the one place that reads and writes saved meals. It writes entries through the log module (see [0010](0010-log-entries-go-through-one-module-and-today-follows-the-persons-time-zone.md))
- A deleted created food is hidden and its row kept. Search no longer returns it, so the meals module reads its row, and saved meals with it still log
- Logging is all or nothing. It's refused if an item's food is gone for good, or the meal has changed since the list was read
- Entries take their IDs from the device, and ones already saved are skipped before the meal is read (see [0013](0013-log-entry-ids-are-made-on-the-device-and-a-repeated-send-is-stored-once.md))

## Alternatives rejected

- **Copying a food's values into the saved meal**: a fix made later would never reach it
- **Sharing saved meals with everyone on the install**: they're about what one person eats
- **Refusing to log a meal with a hidden food**: deleting a food would break other people's meals
- **Removing the item when its food goes**: the meal would log less than the person expects, without saying so
- **Logging whatever the meal holds now, whatever the list showed**: the person could log something they haven't seen

## Consequences

- What a saved meal logs can change without the person changing it
- A source other than CoFID, Open Food Facts and created foods needs its own link column here, as in log entries
- Saving a meal gives its items new IDs
