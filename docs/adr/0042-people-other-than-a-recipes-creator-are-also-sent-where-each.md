---
date: 2026-12-27
topics: ["foods", "licensing"]
paths: ["src/lib/server/recipes/**", "src/routes/recipes/**"]
amends: [19]
---

# People other than a recipe's creator are also sent where each ingredient came from

## Context

The Open Food Facts credit has to show wherever its data does (see [0021](0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md)), and a recipe's page shows its ingredients to everyone. [0019](0019-recipes-are-worked-out-from-their-ingredients-as-their-creator-sees-them.md) sends people other than the creator only an ingredient's name, brand, amount, unit and calories, so their page can't tell whether an ingredient came from Open Food Facts.

## Decision

- People other than the creator are also sent an ingredient's source: CoFID, Open Food Facts or a created food
- It's the only addition. The rest of 0019's privacy rule stands: the food's ID, its other values and whether the creator fixed it aren't sent, and ingredient names are the reader's own

## Alternatives rejected

- **A yes or no for the whole recipe, worked out on the server**: it sends less, but adds a second way to say where a food came from, when every other screen reads `source`
- **The credit on every recipe page**: it would credit Open Food Facts for data that isn't theirs
- **Crediting only the creator**: everyone else is shown the data too

## Consequences

- Someone else can see whether an ingredient is from CoFID, Open Food Facts or a created food. That says nothing about the creator's fixes
- Anything more that's sent about an ingredient still needs a new decision
