---
date: 2026-12-26
topics: [foods]
paths:
  - 'src/lib/server/recipes/**'
  - 'src/lib/server/foods/**'
  - 'src/routes/recipes/**'
amended_by: [42, 68]
---

# Recipes are worked out from their ingredients, as their creator sees them

## Context

Someone enters what went into a dish once, and anyone on the install can then log portions of it. Its ingredients are foods from any source. Those change: a created food is edited or deleted, and each person has private fixes to Open Food Facts foods (see [0018](0018-deleting-a-created-food-hides-it-and-a-fix-can-make-a-value-unknown.md)).

## Decision

- A recipe is stored as a name, a number of portions, an optional cooked weight and a list of ingredients, each a link to a food and an amount. Its nutrition isn't stored, and is worked out each time it's read. 1 ml counts as 1 g
- Recipes join search through a `FoodSource` (see [0005](0005-cofid-ships-inside-the-app-and-every-food-source-joins-search-through-one-interface.md)), as a food per 100 g with a "1 portion" portion. So logging, "Often at" and saved meals treat one as any other food. Log entries and saved meal items have a link column for it
- Everyone gets the same numbers: the ones its creator sees, with the creator's fixes and never the reader's. Once the creator is removed, their fixes are gone and the foods' shared values count. Ingredient names are the reader's own, so a fixed name stays private
- People other than the creator are sent only an ingredient's name, brand, amount, unit and calories. Its other values, and whether the creator fixed it, stay private
- A nutrient that any ingredient doesn't give is unknown in search and in a log entry. The recipe page shows the sum of the known values, marked incomplete
- A recipe can't contain a recipe
- Everyone can see and log every recipe, and only its creator can change it
- Deleting one sets `deleted_at`, as for a created food. A source that hides foods still reads them through `kept`, which saved meals and recipes fall back to. So a recipe keeps its numbers when a created food in it is deleted

## Alternatives rejected

- **Storing a recipe's nutrition**: it would have to be redone after every change to a food or a fix
- **Each reader's own fixes**: the same recipe would have different numbers for different people
- **Logging the sum of the known values**: a total with a gap in it would look complete
- **Recipes inside recipes**: it wasn't asked for, and it would need a way to stop a recipe containing itself
- **A recipe as a created food with stored values**: it couldn't follow its ingredients

## Consequences

- A recipe's numbers change when its ingredients do. Entries already logged don't
- A saved meal or "Often at" keeps the weight it had, not the number of portions
- A creator's fix to a value shows to others through the recipe's totals
- Each search works out every recipe, which suits the number one install has
- A food source that can be an ingredient goes in `ingredientSources`, and needs a link column on `recipe_ingredients`
