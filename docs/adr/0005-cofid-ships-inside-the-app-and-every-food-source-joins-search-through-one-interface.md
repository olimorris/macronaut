---
date: 2026-12-26
topics: [foods, licensing]
paths:
  - 'src/lib/server/foods/**'
  - 'data/cofid/**'
  - 'scripts/**'
  - 'src/hooks.server.ts'
amended_by: [28, 53, 60]
---

# CoFID ships inside the app, and every food source joins search through one interface

## Context

Someone who has just installed Macronaut should find everyday foods without a download, a key or a setup step. The UK government publishes CoFID 2021 as a spreadsheet under the Open Government Licence. Each food source has its own tables (see 0002), and recipes are still to come.

## Decision

- A script turns the spreadsheet into `data/cofid/foods.json`, which is committed. The spreadsheet isn't
- The server code imports the data, so the build puts it inside the server
- The app loads it into `cofid_foods` every time it starts, after migrations. A food is matched by its code and updated where it is, so its database ID never changes. Foods are never deleted. The two foods CoFID gave the code `13-669` get codes of their own
- A trace (`Tr`) stays `Tr` in the data file and is 0 in the database. `N` (present, with no reliable figure) and blank cells are null, which means unknown
- Fibre is CoFID's AOAC figure only. Where there isn't one, fibre is unknown
- Common portions are listed by hand, each with a published source for its weight
- A food source joins search by implementing `FoodSource` in `src/lib/server/foods/sources.ts` and being added to `foodSources`. It says which foods a person can see and what their portions are. Matching and ranking work on names alone, so a new source doesn't change them

## Alternatives rejected

- **Downloading CoFID when the app first starts**: a new install would need the network, and the download could move or change
- **Reading the data file from `data/` at runtime**: the Docker image would have to include it
- **Loading the data with a migration**: each change to the data would add a large migration
- **Filling missing fibre with CoFID's NSP figure**: that method leaves out some fibre and gives different numbers
- **Treating a trace as unknown**: it's too small to matter in a day's total, and unknowns would spread to every total that has one

## Consequences

- The server bundle holds the data, about 500 KB
- Loading takes a fraction of a second at each start
- A food dropped from a later CoFID stays in the database, and in search
- Search reads the name of every food on each query, which suits a few thousand foods. A much larger source would need to narrow them in the database first
