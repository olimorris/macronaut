---
date: 2026-12-26
topics: [foods]
paths:
  - 'src/lib/ui/nutrition.ts'
  - 'src/lib/ui/DaySummary.svelte'
  - 'src/lib/server/db/schema.ts'
  - 'src/lib/server/foods/**'
  - 'src/lib/server/open-food-facts/**'
  - 'src/lib/server/mcp/**'
  - 'src/routes/recipes/**'
  - 'scripts/cofid.ts'
  - 'data/cofid/**'
amends: [21, 28]
amended_by: [38]
---

# Alcohol and caffeine are nutrients whose gaps are shown quietly

## Context

People want to see the alcohol in a pint and the caffeine in an energy drink. Most foods say nothing about either: most Open Food Facts products leave both out, CoFID leaves alcohol blank for 992 of its 2,887 foods, and it has no caffeine at all. Installs and phones already hold foods and entries saved without them.

## Decision

**Units**

- They're the ninth and tenth nutrients, stored as the others are. Alcohol is grams of pure alcohol, and caffeine is milligrams. Null means unknown
- Open Food Facts gives alcohol as percent by volume. For a product measured in millilitres, grams per 100 ml are the percent × 0.789, the weight of a millilitre of alcohol. It gives caffeine in grams, which are multiplied by 1,000
- A product measured in grams gets no alcohol figure, unless it's 0. Turning percent by volume into grams per 100 g needs the product's density, which Open Food Facts doesn't give

**CoFID**

- Alcohol comes from its own column, which is already in grams
- Caffeine is unknown for every CoFID food. It isn't filled in from anywhere else

**Foods saved before this**

- `off_foods.asked_alcohol_caffeine` says whether Open Food Facts has been asked. Null can't say it, because most products stay null after asking
- A scan of a food that hasn't been asked about asks once, and saves only the alcohol, the caffeine and a missing brand, all from one request. The alcohol goes by the unit the food was saved in
- If there's no answer, or Open Food Facts doesn't have the product, the scan returns the saved food with no error and the next scan asks again
- This adds to [0021](0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md) and [0028](0028-a-foods-brand-is-stored-apart-from-its-name-and-joined-when-shown-or-logged.md): a scan could already ask for a missing brand, and now asks for these two as well, even if the food has a brand

**Gaps**

- The day view never marks either as "incomplete". It shows the known sum, with one line under the list to say that it counts only the foods that list them. If the known sum is 0 and something is missing, it says "Unknown"
- The recipe page does without "incomplete" for them too, and has one line of its own. How a recipe is logged doesn't change: an ingredient without the value makes it unknown (see [0019](0019-recipes-are-worked-out-from-their-ingredients-as-their-creator-sees-them.md))
- `read_day` still flags both totals, but leaves them out of its note. `read_summary` counts an entry with unknown alcohol as adding none to the macro split
- The other eight nutrients keep their wording. `RARELY_GIVEN` in `src/lib/ui/nutrition.ts` lists the two that differ

The other eight are given for most foods, so "incomplete" there tells people something. For these two it would be on nearly every day, and people would learn to ignore it everywhere.

## Alternatives rejected

- **Counting a missing value as zero**: a day with an unlisted beer would claim to have no alcohol
- **Marking them incomplete like the rest**: almost every day would be marked
- **Storing percent by volume**: it can't be added up, and CoFID gives grams
- **Assuming that a drink in grams weighs the same as water**: spirits and liqueurs don't, and the figure would look exact
- **Filling in CoFID's caffeine from another source**: the foods wouldn't match one to one, and CoFID's data would no longer be only CoFID's
- **Asking about older foods in the background**: it would spend the limited requests on foods nobody is looking at

## Consequences

- A drink that Open Food Facts measures in grams has unknown alcohol until someone fixes it
- Coffee and tea from CoFID have unknown caffeine, and so does any recipe with a CoFID ingredient once it's logged
- The first scan of each older food waits for Open Food Facts, for up to 7 seconds
- Entries logged before this keep both unknown
- Entries that waited on a phone since before this have neither value. Code that reads them has to treat a missing value as null
