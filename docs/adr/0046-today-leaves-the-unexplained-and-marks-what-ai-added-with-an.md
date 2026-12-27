---
date: 2026-12-27
topics: ["log", "layout"]
paths: ["src/lib/ui/DaySummary.svelte", "src/lib/ui/MacroBar.svelte", "src/lib/ui/FoodTags.svelte", "src/lib/ui/MealCard.svelte", "src/lib/ui/SplitDay.svelte"]
amends: [38, 43]
---

# Today leaves the + unexplained, and marks what AI added with an icon

## Context

[0038](0038-an-incomplete-total-shows-a-plus-explained-once-and-stripes-mean-over-a-target.md) and [0043](0043-an-incomplete-total-shows-a-outside-the-day-summary-too.md) had Today explain the + under the macros, with "+ means at least. Some foods have missing values." The user found the note confusing: it often showed with no + in sight, because the one it explained was inside More nutrients or on the chart. Separately, an "Added by AI" label under every food Claude logged made the list much taller.

## Decision

- Today doesn't explain the +. This replaces 0038's explanation of it, including "A + with no explanation" under Alternatives rejected, and 0043's line that the day summary's note covers Today's meal cards
- The + itself, its "or more" for screen readers and the bowl's words don't change
- Other screens keep their notes: Add food, Foods, Saved meals and the scanned list. Add food's also shows beside an open day
- On Today, a food added by AI has the sparkle icon beside its name, without words or a box. Screen readers hear "Added by AI", and pointing at the icon shows it
- The icon sits outside the name, so shortening the name never cuts it off
- The food's own page still says it in words, and an estimate still says "Estimate"

## Alternatives rejected

- **Showing the note only when a + is in sight**: what's in sight depends on the layout and on whether More nutrients is open, and the note was still hard to follow
- **A shorter label, such as "AI"**: it would still take a line under each food
- **An icon with no name**: screen readers would hear nothing

## Consequences

- A new total on Today needs the + and its hidden words, but no note
- Someone who doesn't know what the + means is no longer told on Today
- The sparkle means "added by AI", so it can't be used for anything else on Today
- A touch screen has no hover, so the words are on the food's own page
