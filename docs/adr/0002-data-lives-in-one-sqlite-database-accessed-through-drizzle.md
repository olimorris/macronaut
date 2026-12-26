---
date: 2026-12-26
topics: [database, licensing]
paths: ['src/lib/server/db/**', 'src/hooks.server.ts', 'drizzle/**', 'drizzle.config.ts']
---

# Data lives in one SQLite database, accessed through Drizzle

## Context

Macronaut stores foods, log entries and goals for the few people who share a self-hosted install. It runs as one Node server in one Docker container (see 0001). Whoever runs it should only have to say where the data goes. Open Food Facts data has its own licence, so it has to stay separable from the rest.

## Decision

- All data is in one SQLite file. `DATABASE_PATH` says where, and has no default
- The app reads and writes it through the stable `drizzle-orm` release, with `better-sqlite3` as the driver
- Migrations are generated from `src/lib/server/db/schema.ts` into `drizzle/`, and committed. The app applies them when it starts, before it serves any request. If one fails, the app exits
- Foreign keys are off while migrations run and checked afterwards. Drizzle rebuilds a table by dropping the old one, which would otherwise delete or unlink the rows pointing at it
- Each food source has its own table: CoFID, Open Food Facts, and foods people create. Servings are split the same way. One person's fixes to an Open Food Facts food are in another table and never change the food
- A log entry keeps its own copy of the food's name, amount and nutrition, as the total eaten. Its link to the food is only for finding the food again, and is cleared when the food is deleted
- Unknown nutrition is null, never zero

## Alternatives rejected

- **A database server, such as Postgres**: it's a second service to install, run and back up
- **Node's built-in `node:sqlite` as the driver**: Drizzle supports it only in its 1.0 pre-releases. `drizzle-orm` 1.0.0-rc.6 has a `node-sqlite` driver and the stable 0.45.4 doesn't
- **Bun's SQLite driver**: the app runs on Node
- **Running migrations as a separate command**: people would have to remember it on every upgrade
- **One table for all foods, with a source column**: it would mix Open Food Facts data with everything else
- **Working out a log entry's nutrition from its food**: editing or deleting a food would change what people had already logged

## Consequences

- `better-sqlite3` is a native module, so the platform the app runs on needs a build of it. The package ships builds for macOS, Windows and Linux (glibc and musl), on x64 and arm64
- `drizzle/` is read from the folder the app is started in, so a Docker image has to include it next to `build/`
- Searching all foods means querying three tables
- Drizzle applies only the migrations that are newer than the last one a database has had. If main gains a migration after a branch generated its own, the branch's can be skipped without an error, so it has to be redone

### Redoing a branch's migration

When main has gained a migration since the branch generated its own:

1. Merge or rebase onto main. Resolve any conflict in `schema.ts` so that it has both changes
2. Note any SQL you added to the branch's migration by hand, because the next step deletes it
3. Replace the branch's `drizzle/` with main's: `rm -rf drizzle && git checkout origin/main -- drizzle`
4. Run `bun run db:generate`, then put back any SQL from step 2
5. Check that `git diff origin/main -- drizzle` only adds the branch's migration
6. Delete your local database if it has had the old migration. The app creates a new one
