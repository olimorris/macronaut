---
date: 2026-12-28
topics: ["foods"]
paths: ["src/lib/server/open-food-facts/product.ts"]
amends: [21]
---

# Kilojoules typed in as calories in Open Food Facts are converted

## Context

Anyone can edit Open Food Facts, and some people type a product's kilojoules into its calories field. "Danone GetPro Blueberry Yoghurt" says 229 kcal per 100 g, but its macros come to about 53. [0021](0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md) keeps every value that isn't impossible, so people logged about four times what they ate.

## Decision

`readProduct` divides the calories by 4.184 when all of this is true, on the values per 100:

- Protein, carbs and fat are all given
- Protein × 4 + carbs × 4 + fat × 9, plus fibre × 2 when it's given, is at least 10 kcal
- The calories are within 10% of 4.184 times that sum (roughly 3.77 to 4.60 times)
- The alcohol percentage Open Food Facts gives isn't above 0. For a product measured in ml it has to be given, as 0

It does this before the limit of 900 kcal, so kilojoules typed in for biscuits or crisps are converted too. Everything else is left as given, and nobody is told that a value was converted.

This changes one rule in 0021, that values which aren't impossible are kept as they are. The rest of 0021 still holds.

**The tolerance** allows for rounded labels and for energy the sum doesn't count. The yoghurt's ratio is about 4.36.

**The minimum** is there because small macros round badly. With each rounded to the nearest gram, rounding alone can only give this ratio below about 3 kcal, so 10 leaves room to spare.

**Alcohol** has calories that the macros don't show, so a cider with correct calories can look like this mistake.

## Alternatives rejected

- **Working the calories out from the macros**: the sum is rougher than the label's figure
- **Converting any large gap between calories and macros**: a ratio of 2 or 3 has some other cause, and dividing by 4.184 would be a guess
- **Warning the person instead**: they'd have to check and fix a mistake that's already clear
- **Converting from the kJ field**: the mistake is in the calories field, and the kJ field may be missing or wrong too

## Consequences

- Foods saved before this stay as they are until someone presses "Refresh from Open Food Facts"
- A drink that Open Food Facts gives no ml size for counts as grams, so if its alcohol isn't given it could be wrongly converted
- A product whose calories really are about four times its macros, for a reason other than alcohol, is wrongly converted. A person can fix it
