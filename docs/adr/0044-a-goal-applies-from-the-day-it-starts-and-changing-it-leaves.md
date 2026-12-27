---
date: 2026-12-27
topics: ["log", "database"]
paths: ["src/lib/server/goals/goals.ts"]
---

# A goal applies from the day it starts, and changing it leaves past days alone

## Context

A person's goals can change, while the days they've logged stay. Anything that shows a day beside its goal, now or later, needs to know which goal was that day's.

## Decision

Goals are typed in, apply every day until changed, and a change doesn't affect past days.

- The `goals` table has one row for each person and start day (`startsOn`). A null target means they have none for that number
- A day's goal is the person's latest one starting on or before it. Before their first goal, a day has none
- Read it through `goalForDay` in `src/lib/server/goals/goals.ts`
- `setGoal` saves from the person's today, so a change applies to today too. A second save that day replaces the first
- `setGoal` also removes any goal starting after today (see [0010](0010-log-entries-go-through-one-module-and-today-follows-the-persons-time-zone.md))

## Alternatives rejected

None were recorded.

## Consequences

- Today, including the 7 days kept on the device, Settings, and Claude's `read_day`, `read_summary` and `set_goals` read goals through `goalForDay`. `read_summary` looks up the goal for each logged day
- The last 7 days chart doesn't use goals. It shows calories eaten and their average
- A device can't call `goalForDay`. For a day it never loaded that's later than its newest saved day, `emptyDay` in `src/lib/offline/waiting.ts` reuses that newest day's targets
