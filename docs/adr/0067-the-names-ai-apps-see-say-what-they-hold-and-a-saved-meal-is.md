---
date: 2026-12-30
topics: ["connected-apps"]
paths: ["src/lib/server/mcp/**"]
amends: [34]
---

# The names AI apps see say what they hold, and a saved meal is made with create_saved_meal

## Context

People and AI apps depend on the names MCP tools, inputs and results use, and a few misled. `create_meal` saves a meal to log later, but reads as logging one. A day called "finished" looked like one the person had marked complete. 1.2.0 wasn't yet released or announced, so few people used the old names.

## Decision

A name an AI app sees says what the thing is or holds, and "finished" means only a day the person marked complete.

- The tool that creates a saved meal is `create_saved_meal`. This replaces the name `create_meal` in [0034](0034-managing-goals-meals-and-foods-is-a-third-permission-and-a-repeated-create-is-found-by-its-call.md). Its other rules hold
- `read_summary` gives `days.counted`, `latestLoggedDays`, `figuresForAllLoggedDays` and `figuresForMarkedCompleteDays`
- `look_up_barcode` takes `fromOpenFoodFacts`
- A renamed tool, input or result field keeps no alias under its old name

What the tools do, their permissions and their results don't change.

## Alternatives rejected

- **Keeping the old names beside the new ones**: an AI would read two tools or fields for one thing, and with few users there was little to keep working
- **Renaming after 1.2.0 is announced**: more people and apps would depend on the old names by then

## Consequences

- Anything that calls `create_meal` or `pickedFromSearch`, or reads an old `read_summary` field, has to use the new name. Connections and keys keep their permissions
- A later rename breaks more callers, so a new name is worth getting right the first time
