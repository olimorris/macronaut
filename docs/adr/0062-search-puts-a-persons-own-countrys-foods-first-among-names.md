---
date: 2026-12-30
topics: ["foods"]
paths: ["src/lib/server/foods/**", "src/lib/server/mcp/search-foods.ts", "src/routes/add/+page.server.ts"]
amends: [53]
---

# Search puts a person's own country's foods first among names that match as well

## Context

With CoFID and the USDA's foods both loaded ([0061](0061-usda-generic-foods-ship-beside-cofid-with-carbs-made-to-mean.md)), one country's foods crowd the other's search. Nearly every USDA food has portions, so for someone in the UK they often come above CoFID's. Both countries' foods are still worth finding: each has foods, and names for foods, that the other lacks.

## Decision

**Where the country comes from**

- Each person has a Country of UK, US or Other in Settings, saved in `users.country`
- Null means they haven't picked. The country is then guessed on each read from `users.time_zone`, and never saved: UK zones give UK, US zones give US, and any other zone, or none, gives Other. `countryFor` in `src/lib/server/foods/country.ts` is the one place that answers it

**Which foods it moves**

- A `FoodSource` can have a `country`. CoFID's is `uk` and the USDA's is `us`. Open Food Facts, created foods and recipes have none
- A food is pushed down when its source has a country and it isn't the person's. With Other, nothing is pushed down
- Nothing is hidden. Every food that matches is still in the results, given room within the limit

**Where it sits in the order**

Both orders are settled before the list is cut to its limit. A rank is the list of parts in `match.ts`.

| Order | The app's food search, ingredients included | Claude's `search_foods` |
| --- | --- | --- |
| 1 | Logged foods, the most recent first | |
| 2 | `partWords`, `otherHeadWords` | The whole rank |
| 3 | Pushed-down foods after the rest | Pushed-down foods after the rest |
| 4 | `noPortions`, `notTypical`, `otherWords` | |
| 5 | Name | Name |

- In the app, the country comes after the two parts that say how well the typed words match the start of the name, and before the parts that only choose between such matches. So every "Milk, ..." of the person's own country comes before the other's, but the other country's "Grits, ..." still beats a food of their own that only mentions grits
- Claude looks for what someone described, where the closest name matters most, so the country only decides between equal ranks
- `searchFoods` takes `countryAfter`: `head` for the app's order, and `rank`, the default, for Claude's

**What this changes**

In [0053](0053-the-apps-food-search-puts-a-persons-logged-foods-first-and.md):

- "The rest are ordered by name, as before" no longer holds. The rest are ordered as in the table
- Claude's search no longer ignores the person: it uses their country as a tie-break. It still doesn't put logged foods first

Logged foods still come first in the app, whichever country they're from.

## Alternatives rejected

- **All of one country's foods above all of the other's**: a poor match would bury an exact one, such as a US person's "Grits" below every UK food that mentions grits
- **Hiding the other country's foods**: people travel, move and eat imported food, and some foods are only in one dataset
- **The country only as a tie-break in the app too**: the USDA's foods have portions, which are compared before a tie-break, so they'd still come above CoFID's for people in the UK
- **The country after `noPortions`**: a food with portions from the other country would still beat one of the person's own
- **Saving the guess**: it would fix a country nobody picked, from wherever their browser happened to be

## Consequences

- Every search reads the person's country and time zone, one query
- Until someone picks, their country follows their time zone, so it can change when they travel
- Someone with Other, including anyone with no saved time zone, sees the order as it was
- The two countries' names for a food, such as courgette and zucchini, aren't linked, so the country can't bring up one for the other
- A new source of one country's generic foods needs only its `country`
