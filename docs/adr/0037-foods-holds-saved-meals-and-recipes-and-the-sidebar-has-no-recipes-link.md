---
date: 2026-12-27
topics: [layout, foods]
paths:
  - 'src/lib/ui/navigation.ts'
  - 'src/lib/ui/SavedMeals.svelte'
  - 'src/routes/foods/**'
  - 'src/routes/meals/**'
  - 'src/routes/recipes/**'
amends: [33]
---

# Foods holds saved meals and recipes, and the sidebar has no Recipes link

## Context

Foods, saved meals and recipes each had a list of their own. Recipes was in the sidebar on a desktop, but on a phone the lists of saved meals and recipes could only be reached through Add food. Add food now logs all three itself, so those lists are only for looking after what someone has made.

## Decision

**One screen**

- `/foods` lists a person's own foods, saved meals and recipes, one kind at a time. The kind is in the address: `/foods`, `/foods?show=meals` and `/foods?show=recipes`
- It only has what's theirs. Other people's foods and recipes are found and logged in Add food
- With a connection, `/meals` and `/recipes` redirect there. The pages for making, seeing and editing one stay at `/meals/...` and `/recipes/...`
- Without a connection, `/meals` still shows the saved meals on the device, to log
- A saved meal goes back to where it was opened from: Today, Add food or Foods. Its address says which

**What this changes**

In [0033](0033-screens-follow-the-v2-mockups-and-each-layout-has-its-own-navigation.md), two navigation rules are replaced. The rest still applies.

- The sidebar's links are Add food, Today, Foods, Weight, Settings. Recipes is gone from it
- "Saved meals is reached from Add food, and so is Recipes on a phone" no longer holds. Both are reached from Foods in every layout that links to it, and Add food still opens and creates them

## Alternatives rejected

- **Keeping the Recipes link, pointing at `/foods?show=recipes`**: two links would open one screen, and saved meals would still have none
- **Keeping the choice out of the address**: Back from a recipe, or a reload, would land on Foods
- **Redirecting `/meals` without a connection too**: Foods needs the server, so a saved bookmark would stop being able to log a meal

## Consequences

- Foods is one of the pages that updates the saved meals kept on the device, because saving a meal can end there
- The service worker can't tell a redirect from signing out, so opening `/meals` or `/recipes` directly removes the saved days. `Connection.svelte` asks for them again after a redirect
- The side strip of a folding phone has no Foods link, so from there Foods is reached by its address or by opening the phone upright
