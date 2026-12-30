---
date: 2026-12-26
topics: [connected-apps, foods]
paths:
  - 'src/lib/server/mcp/**'
  - 'src/lib/server/oauth/scopes.ts'
  - 'src/lib/server/meals/**'
  - 'src/lib/server/recipes/**'
  - 'src/lib/server/db/schema.ts'
  - 'src/routes/oauth/authorize/**'
  - 'src/routes/settings/connections/**'
amends: [22, 26]
amended_by: [67]
---

# Managing goals, meals and foods is a third permission, and a repeated create is found by its call

## Context

People want to ask Claude to save a lunch once and log it by name from then on, set a goal, or correct a food. [0022](0022-apps-can-add-to-the-log-only-if-the-person-picks-it-and-a-repeated-call-adds-nothing.md) lets an app add to the log and create foods. Goals and corrections last longer than a log entry, and recipes and created foods are shared with everyone on the install.

An AI can send a create twice. 0022 recognises a repeated log call because an entry's ID is worked out from the call. Saved meals and recipes have integer IDs that the database picks, so theirs can't be.

## Decision

**The permission**

- `log:manage` is a third scope. It covers setting daily goals, creating saved meals and recipes, and editing foods
- "Read, add and manage" is the third entry in `PERMISSIONS`, and holds all three scopes. `log:manage` is never given without the other two
- A tool that manages names all three scopes when it refuses
- Connections and keys that exist keep what they have. More access means approving again, or a new key
- Nothing is deleted through it, and saved meals and recipes can't be edited. Removing a goal stays in the app. Weight can't be written with it

**What the tools do**

- They go through the app's own functions, so the app's rules hold. A person can change only foods they created, for everyone, and Open Food Facts foods, as a fix of their own. CoFID foods, recipes and other people's foods are refused
- A tool changes only what it's given. The rest is filled in from what's stored, unrounded, because the values an AI was shown are rounded
- The reply to a change has the old and new values. The descriptions tell the AI to give the person both before it calls
- Saved meals and recipes are made only from foods that search finds. There are no typed-in values, and a deleted food is refused

**A repeated create**

- `create_meal` and `create_recipe` take an ID from their caller. It's stored in `call_id` on the saved meal or recipe, and is null for one made in the app
- A person's call makes one of each at most. Sending it again gives the first one and says it already existed, whatever the second call says. A unique index on the person and the call backs this up
- Once the saved meal or recipe is deleted, its call is free. A deleted recipe's row stays, so its index leaves deleted ones out

**What this changes**

- In [0022](0022-apps-can-add-to-the-log-only-if-the-person-picks-it-and-a-repeated-call-adds-nothing.md), there are now three permissions to pick from, and an app that names no scope is offered all three. A refused tool names every scope it needs, which is no longer always two
- 0022 rejected a table or column for calls, because an entry's ID already says which call it came from. That still holds for log entries. It doesn't for saved meals and recipes, so they have a column
- The rest of 0022 still holds, including its rules on names, and `create_food` still makes a second food when it's sent twice
- [0026](0026-weight-is-read-through-log-read-and-cant-be-written-through-mcp.md) still holds, except that `read_weight` now works with three permissions

## Alternatives rejected

- **Adding these to `log:add`**: everyone who picked "Read and add" would have given away more than they agreed to
- **A scope for each of goals, meals, recipes and foods**: more to read on the approval page, for things people ask for together
- **A table of calls**: it would have to be kept in step when a saved meal or recipe is deleted. A column goes with its row
- **UUIDs for saved meals and recipes, worked out from the call**: log entries, items and ingredients point at the integer IDs, so each of those tables would have to be rebuilt
- **Treating the same name as a repeat**: people can have two saved meals with one name, and the app allows it

## Consequences

- A create sent again after the person deleted what it made creates it again, as 0022 does for log entries
- An AI that uses one ID for two different meals creates only the first. The reply says so
- Nothing makes the AI tell the person the values first. The reply has the old ones, so a change can be put back
- A fix to an Open Food Facts food is private, but it changes the numbers of recipes its owner created, which everyone sees ([0019](0019-recipes-are-worked-out-from-their-ingredients-as-their-creator-sees-them.md))
- Anything new that an app can change needs a decision on whether it belongs here. A new scope needs a new approval
