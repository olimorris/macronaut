---
date: 2026-12-26
topics: [log]
paths:
  - 'src/lib/server/log/**'
  - 'src/lib/server/offline/**'
  - 'src/lib/offline/waiting.ts'
  - 'src/lib/ui/MarkComplete.svelte'
  - 'src/routes/+page.server.ts'
  - 'src/lib/server/mcp/mark-day.ts'
---

# A complete day is only a mark, and every caller sets it through one function

## Context

Some people log most of what they eat, but not always all of it. The app can't tell a day with everything logged from one with gaps, so they need a way to say so. Today shows it first, and the MCP tools will set it too (see [0010](0010-log-entries-go-through-one-module-and-today-follows-the-persons-time-zone.md)). The app already calls a total "incomplete" when a value in it is unknown, which is a separate thing.

## Decision

**What it means**

- A complete day is only a mark. It doesn't lock the log: food can still be added, changed or removed, and the day stays complete until the person undoes it
- A day that isn't marked isn't treated as incomplete. Nothing describes it as unfinished, or asks the person to mark it
- It has nothing to do with incomplete totals. A complete day can have one. Code says `markedComplete` for the mark, and `incomplete` only for totals

**The average**

- Today counts in the app's 7-day average once it's marked complete, and stops counting if that's undone
- Past days count whether or not they're marked. A day with nothing logged never counts

**Where it's kept**

- `complete_days` has a row for each marked day, and no row means not marked
- Every caller uses `setMarkedComplete` in `src/lib/server/log/complete.ts`. It's given the person, the day and the state the day should be in, so a repeated call is harmless. Nothing else writes the table, and pages don't query it
- Marking needs a connection. Saved days carry the mark, and today's as well, because the average needs it whichever day is open

## Alternatives rejected

- **Locking a complete day**: something remembered later would mean undoing the mark first
- **Clearing the mark when the food changes**: fixing an amount doesn't mean something is missing
- **Leaving unmarked past days out of the average**: every day from before this existed would drop out, and so would the days of anyone who doesn't use it
- **A function that switches the mark over**: a repeated call would undo the first one

## Consequences

- The average is worked out in `src/lib/server/offline/days.ts` and again in `src/lib/offline/waiting.ts`, so a change to the rule has to be made in both
- The function doesn't know the person's today, so refusing later days is up to each caller
- Travelling west can leave a mark on what is now tomorrow. Today still shows that mark, and it can be undone
