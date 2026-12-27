# Work on Macronaut

## Run it locally

You need [Node](https://nodejs.org) 24.7 or later and [Bun](https://bun.sh) (the version in `packageManager` in `package.json`).

```sh
bun install
cp .env.example .env
bun run dev
```

`DATABASE_PATH` in `.env` is the path of the SQLite database file. The app needs it: without it, `bun run dev` answers every page with an error and `bun run start` exits. The app creates the file if it's missing, but not the folder it's in.

Then open the address it prints, usually <http://localhost:5173>. The first time, it asks you to [create the admin account](guide/install.md#create-the-admin-account). The setup code is in the terminal, and `bun run dev` prints it when you open the first page.

To run the built app instead:

```sh
bun run build
DATABASE_PATH=macronaut.db ORIGIN=http://localhost:6227 bun run start
```

It serves on <http://localhost:6227>. Set `PORT` to use another port, and change `ORIGIN` to match. Without `ORIGIN` it expects HTTPS, and refuses every form sent over plain HTTP. Use Chrome or Firefox, because Safari doesn't keep the sign-in cookie without HTTPS. Unlike `bun run dev`, `bun run start` doesn't read `.env`, so set these on the command line as above. Run it from the root of the repo, because it reads the migrations from `drizzle/`.

To retake the screenshots in the README after a design change:

```sh
bun run screenshots
```

It builds the app, fills a temporary database with a made-up week and saves the images in `docs/screenshots/`. It needs Google Chrome, as some tests do (see [Checks](#checks)).

## Change the database

Edit `src/lib/server/db/schema.ts`, then generate a migration:

```sh
bun run db:generate --name add_something
```

Commit what it adds to `drizzle/`. The app applies new migrations when it starts, so restart `bun run dev` to get them. If the database already exists, the app first saves a copy in `backups/` next to it. `bun run dev` doesn't take nightly backups.

If main has gained a migration since you generated yours, [redo yours](adr/0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md#redoing-a-branchs-migration).

## Checks

```sh
bun run check   # types
bun run lint    # formatting and lint rules (`bun run format` fixes formatting)
bun run test
bun run build
```

Some tests run the built app in Google Chrome, in a separate headless copy with its own profile. If Chrome isn't in the usual place, set `CHROME_PATH`.
