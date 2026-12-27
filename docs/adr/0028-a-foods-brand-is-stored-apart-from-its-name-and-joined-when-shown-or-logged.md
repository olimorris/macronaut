---
date: 2026-12-26
topics: [foods]
paths:
  - 'src/lib/ui/food-name.ts'
  - 'src/lib/ui/portion.ts'
  - 'src/lib/server/open-food-facts/**'
  - 'src/lib/server/foods/**'
  - 'src/lib/server/mcp/search-foods.ts'
  - 'src/lib/server/db/schema.ts'
amends: [5, 21]
amended_by: [32]
---

# A food's brand is stored apart from its name, and joined when it's shown or logged

## Context

Open Food Facts often leaves the brand out of a product's name, so a tube of Pringles is only "Sour Cream & Onion". It gives the brand in a field of its own, which wasn't saved. Installs already have foods that were saved without it.

## Decision

**Storing and showing**

- `off_foods.brand` holds the first brand Open Food Facts gives. `name` stays as Open Food Facts gives it
- Null means the food was saved before brands were kept. An empty string means Open Food Facts gives no brand
- `foodName` in `src/lib/ui/food-name.ts` is the one place that joins them, and everything that shows or logs a food's name uses it. It leaves the brand out if the name already has it as whole words
- A new log entry's name is the joined one. Entries already logged don't change
- A fix is to the name alone, so a fixed name still has the brand in front
- MCP's search gives the brand in its own field, and the name alone

**Foods saved before brands were kept**

- A scan of a food whose brand is null asks Open Food Facts, and saves only the brand. Once there's an answer, it isn't asked again
- If it doesn't answer, is over the limit or doesn't have the product, the scan returns the saved food with no error. The brand stays null, so the next scan asks again

**What this changes**

- In [0021](0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md), a saved food was never asked about, and only the button updated one. A scan can now ask, and fill in a missing brand. Every other value is still updated only by the button, which updates the brand too
- In [0005](0005-cofid-ships-inside-the-app-and-every-food-source-joins-search-through-one-interface.md), matching and ranking worked on names alone. They now work on the joined name, so a search can match the brand, the name or both. A source without brands needs no change

## Alternatives rejected

- **Saving the brand in the name**: the "Fix food" page would show it as part of the name, a fix would store it, and the name would no longer be what Open Food Facts gives
- **Filling in every older food in the background**: it would spend the limited requests on foods nobody is looking at
- **Refreshing the whole food on that scan**: numbers would change without anyone asking
- **Leaving older foods until someone presses Refresh**: the foods people scan most would be the ones without a brand

## Consequences

- The first scan of an older food waits for Open Food Facts, for up to 7 seconds, and counts towards the 15 product requests a minute
- An older food that Open Food Facts no longer has is asked about on every scan
- Often-logged foods kept on a device by an older version have no brand until they're next updated, so `brand` is optional
- New code that shows a food's name has to use `foodName`
