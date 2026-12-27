---
date: 2026-12-26
topics: [database, deployment]
paths:
  - 'src/lib/server/backup/**'
  - 'src/lib/server/db/index.ts'
  - 'src/hooks.server.ts'
  - 'compose.yaml'
---

# The app backs up its own database, and can't upgrade it without a good backup

## Context

Each install holds people's food logs in one SQLite file (see 0002). The app changes that database itself when it's upgraded. Backups should work from the first day, without the self-hoster setting anything up.

## Decision

- The running app takes the backups. Every night at 03:00, in the server's time zone, it saves a full copy of the database to the backups folder
- If a database that has data has migrations pending, the app takes a backup before any of them run. If that backup fails, no migration runs and the app exits. There's no setting to skip it
- A copy is made with SQLite's `VACUUM INTO`. It's opened and has to pass `integrity_check` before it's given a backup's name, so every file with that name was good when it was written. The time of the last good backup is read from the names
- The newest 14 nightly backups are kept. Old ones are deleted only after a new one succeeds
- Pre-upgrade backups have their own name, don't count towards the 14, and are kept until the self-hoster deletes them. A new one that's identical to the last is dropped, because Docker restarts the app over and over when a migration fails
- A missed nightly backup is logged when the app next starts, and isn't made up. The time the next one is due is kept in a file in the backups folder
- In Docker, backups are on a separate volume from the database. `BACKUPS_PATH` in `.env` puts them somewhere else
- The dev server doesn't take nightly backups. It does take pre-upgrade ones

## Alternatives rejected

- **Copying the database file**: a copy made during a write can be corrupt, and it misses what's still in the write-ahead log
- **SQLite's online backup API**: `better-sqlite3` only offers it as async, so opening the database would have to be async too. It would let the app answer requests during the copy, which matters less at 03:00
- **A cron job or a second container**: it's another thing to set up, and it couldn't stop an upgrade
- **Recording backups in the database**: restoring an old backup would bring back an old record

## Consequences

- The app answers no requests while it takes and checks a backup. A 108 MB database took about 0.6 seconds on a Mac
- A full disk, or a backups folder the app can't write to, blocks upgrades until it's fixed
- Pre-upgrade backups build up until someone deletes them
- By default backups are on the same disk as the database, so they don't cover losing the box. The guide shows how to copy them elsewhere, encrypted
