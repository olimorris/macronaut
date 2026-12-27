---
date: 2026-12-27
topics: [ui]
paths:
  [
    'src/routes/add/**',
    'src/lib/ui/Add*.svelte',
    'src/lib/ui/AmountPanel.svelte',
    'src/lib/server/log/often.ts'
  ]
---

# + adds the usual amount and stays on Add food, and the amount panel opens on the last one

## Context

Add food has foods, saved meals and recipes in one place. A row can be added in one tap with its +, or opened to choose an amount. People often add several things at once, and going to Today after each one meant coming back for the next. A food also has two amounts worth offering: the one logged most often at that meal, and the one logged last.

## Decision

**One tap**

- The + adds what the row says: an often-eaten food's usual amount at that meal, every food of a saved meal, or one portion of a recipe
- It stays on Add food, with the same list in the same order. The + is a tick until its message goes, and the message can undo all of it
- The order is kept until the screen is opened again, even though adding a food changes which are logged most

**The amount panel**

- It opens on the amount the person logged last, at any meal, and says so. That goes for often-eaten foods, search results, Open Food Facts results and recipes
- A food they've never logged, or only in another unit, opens on its first portion, or 100
- Add in the panel, and in Type in calories, still goes to Today

**Where the last amount comes from**

- The server sends it as `last`, beside the usual amount or on the food. It's optional, because lists saved on a device by an older version don't have it, and then the panel opens on the usual amount. `LISTS_FORMAT` didn't change
- Anything waiting on the device counts as later than what the server sent

## Alternatives rejected

- **Going to Today after +, as before**: each food after the first took two more taps
- **+ adding the last amount**: one odd helping would change what a single tap logs. The usual amount is steadier, and it's on the row
- **The panel opening on the usual amount**: someone who opens it wants a different amount from the row's, and the last one is the likeliest
- **Showing the new order straight away**: a row could move under a finger that's about to press it
- **Staying after Add in a panel too**: the mockups go to Today, and it's what people are used to

## Consequences

- A row and its panel can show different amounts for the same food
- The message and its Undo have to work on Add food, online and offline
- The day beside the list on an open folding phone has to follow each add, so the page loads it again once an entry has been sent or removed
- A new list on Add food has to give each food its `last`
