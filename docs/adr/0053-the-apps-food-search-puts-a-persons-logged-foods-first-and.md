---
date: 2026-12-28
topics: ["foods"]
paths: ["src/lib/server/foods/search.ts", "src/lib/server/mcp/search-foods.ts", "src/routes/add/+page.server.ts"]
amends: [5]
amended_by: [62]
---

# The app's food search puts a person's logged foods first, and Claude's doesn't

## Context

Someone searching for "yog" usually wants one of the yoghurts they've had before. Ordering by name alone ([0005](0005-cofid-ships-inside-the-app-and-every-food-source-joins-search-through-one-interface.md)) can put it far down the list, or below the 20 that are returned. Claude's `search_foods` uses the same function to find what someone described, where the closest name matters most.

## Decision

- In the app's food search, the matches the person has logged come before all others, the most recently logged first. The rest are ordered by name, as before
- "Most recently logged" goes by when the entry was added, not the day it's for. Every entry that links to a food counts, at any meal and on any day, including ones an AI added. Only the person's own log counts
- Logging changes the order only. A food still has to match the words, and the logged ones go first before the list is cut to its limit
- `searchFoods` does this only when the caller passes `loggedFirst`. The `search` action on Add food passes it, which every food search box in the app posts to. Claude's `search_foods` doesn't
- Logged foods aren't labelled or marked

**What this changes**

- In [0005](0005-cofid-ships-inside-the-app-and-every-food-source-joins-search-through-one-interface.md), "Matching and ranking work on names alone" no longer holds for ranking in the app's search, which now looks at the person's log first. Matching still works on names alone (the joined name, since [0028](0028-a-foods-brand-is-stored-apart-from-its-name-and-joined-when-shown-or-logged.md)), and so does the ranking within each group and in Claude's search. A new source still needs no change

## Alternatives rejected

- **Putting logged foods first everywhere, Claude's search included**: someone's habits could push the food they just described below a different one they ate last week
- **Ordering by how often each food was logged**: the often-logged list already does that before typing, and something eaten for the first time yesterday would rank low
- **Reordering the 20 results after the cut**: a logged food that ranks lower by name would still be missing
- **Asking when each matching food was logged**: search runs as the person types, so it reads the person's logged foods once instead

## Consequences

- Every search in the app also reads the person's log, one query that groups all their entries
- A weaker name match that was logged comes before an exact one that wasn't
- The app and Claude can list the same search in a different order
