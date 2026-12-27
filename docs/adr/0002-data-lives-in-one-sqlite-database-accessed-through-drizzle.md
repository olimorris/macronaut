---
date: 2026-12-26
topics: [database, licensing]
paths:
  - 'src/lib/server/db/**'
  - 'src/hooks.server.ts'
  - 'drizzle/**'
  - 'drizzle.config.ts'
  - 'scripts/check-migrations/**'
amended_by: [9, 18]
---

# Data lives in one SQLite database, accessed through Drizzle

## Context

Macronaut stores foods, log entries and goals for the few people who share a self-hosted install. It runs as one Node server in one Docker container (see 0001). Whoever runs it should only have to say where the data goes. Open Food Facts data has its own licence, so it has to stay separable from the rest.

## Decision

- All data is in one SQLite file. `DATABASE_PATH` says where, and has no default
- The app reads and writes it through the stable `drizzle-orm` release, with `better-sqlite3` as the driver
- Migrations are generated from `src/lib/server/db/schema.ts` into `drizzle/`, and committed. The app applies them when it starts, before it serves any request. If one fails, the app exits
- A migration on main never changes. Installs with people's food logs have already run it. To upgrade, someone pulls and rebuilds, and does nothing else: no SQL, no extra command, no new database
- CI enforces this with `bun run check:migrations`, described below. A PR whose migration would break, be skipped or lose data on an install fails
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
6. If the branch has rows or declared changes for the old migration in `src/lib/server/db/upgrade/`, change them to the migration's new name
7. Run `bun run check:migrations`
8. If your own development database has had the old, unmerged migration, delete it. The app creates a new one. This is only for a developer's copy, never for an install

### Checking that an install can upgrade

`bun run check:migrations` compares the branch with main, and runs in CI's `check` job. Run `git fetch origin main` first, because it compares with your copy of `origin/main`. It checks that:

- **History**: main's migrations are untouched
- **Order**: new migrations are newer than all of main's, so Drizzle runs them
- **Schema**: `schema.ts` has no change that a migration doesn't cover
- **Upgrade**: a database on main's migrations, with rows in every table, upgrades with those rows intact

The rows are SQL files in `src/lib/server/db/upgrade/rows/`. Each is named after a migration, and goes in straight after that migration has run. Later migrations then upgrade the rows, as they would on an install.

A PR that adds a table or column adds rows for it, in a new file named after its migration. Every column needs a value in at least one row, and an `UPDATE` of an existing row is enough for a new column. Make the rows up. Never copy them from an install.

### Changing existing data on purpose

Dropping a table or column, or changing what's in one, fails the check unless the PR declares it. Add it to `src/lib/server/db/upgrade/declared-changes.json`:

```json
[
	{
		"migration": "0010_round_calories",
		"table": "log_entries",
		"columns": ["calories"],
		"rows": "is_estimate = 1",
		"why": "Estimates are shown as whole numbers"
	}
]
```

- `columns` lists the columns that can change or be dropped. The rows themselves still have to be there
- `rows` is an SQL condition on the table as it was before the migration, or `all`. Without `columns`, those rows can change in any way or be removed. Dropping a table needs `"rows": "all"`
- With both, only those columns in those rows can change
- A rename counts as dropping the old name, so declare that too. The check can't tell whether the data reached the new name, so check that yourself

Everything else is still compared, and the declaration covers only the migration it names. It can stay in the file after the PR is merged.
