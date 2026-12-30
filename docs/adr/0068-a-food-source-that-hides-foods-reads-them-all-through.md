---
date: 2026-12-30
topics: ["foods"]
paths: ["src/lib/server/foods/**", "src/lib/server/recipes/**"]
amends: [19]
---

# A food source that hides foods reads them all through `foodsWithDeleted`

## Context

[0019](0019-recipes-are-worked-out-from-their-ingredients-as-their-creator-sees-them.md) has a source that hides foods read them through `kept`. In the code, "kept" meant "including deleted ones", which nobody would guess from the word.

## Decision

A `FoodSource` that hides foods reads every food it has, deleted ones too, through `foodsWithDeleted`. Saved meals and recipes fall back to it.

This replaces only the name `kept` in 0019. Its rules hold.

## Alternatives rejected

- **Keeping `kept`**: a reader has to look up what it keeps

## Consequences

- The `kept` that a device sends with an entry to `/api/entries` keeps its name, because phones that haven't updated still send it
