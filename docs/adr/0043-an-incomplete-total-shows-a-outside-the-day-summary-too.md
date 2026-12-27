---
date: 2026-12-27
topics: ["log", "layout"]
paths: ["src/lib/ui/ListRow.svelte", "src/lib/ui/MealCard.svelte", "src/lib/ui/SavedMeals.svelte", "src/lib/ui/AddFood.svelte", "src/routes/foods/+page.svelte", "src/routes/scan/SessionList.svelte"]
amends: [38]
amended_by: [46]
---

# An incomplete total shows a + outside the day summary too

## Context

[0038](0038-an-incomplete-total-shows-a-plus-explained-once-and-stripes-mean-over-a-target.md) gave the day summary a +, and left totals elsewhere saying "incomplete". In practice they differed by screen: offline Saved meals said "incomplete" where Foods had a +, Today's meal cards showed both, and screen readers heard only "plus" beside some of them.

## Decision

- This replaces 0038's line "A meal's own total still says "incomplete", and so does everything outside the day summary."
- A total outside the day summary with unknown calories has a + too, such as `50+ kcal`, online and offline: Today's meal cards, saved meals in Add food, Foods and offline Saved meals, and the list of scanned foods
- Screen readers hear "or more" where the + is. The `orMore` snippet in `MacroBar.svelte` does both
- The page explains the + where it's visible. On Today, the day summary's note covers the meal cards
- The recipe page and the MCP tools keep their own wording

## Alternatives rejected

- **"Incomplete" outside the day summary**: the same gap would read differently from one screen to the next
- **Both the + and "incomplete"**: it says the same thing twice
- **A bare + for screen readers**: "plus" doesn't say that the real total may be higher

## Consequences

- A new total needs the + with its hidden words, and a note on its page if nothing there explains it
- `ListRow` takes its second line in two parts when a + goes between them
