# Macronaut

A self-hosted nutrition and calorie tracker, to be installed with Docker.

**In development.** So far it has a home page showing its name, a Settings page where you choose Light, Dark or Match device, and a database holding generic foods. There's no search screen or tracking yet.

## Install it

You need a Linux box with Docker. Caddy gets the certificate and serves the app over HTTPS, or you can use a Cloudflare Tunnel or your own proxy.

Follow the [install guide](docs/guide/install.md). There's no published image, so Docker builds it on your box.

## Run it locally

You need [Node](https://nodejs.org) 24 or later and [Bun](https://bun.sh) (the version in `packageManager` in `package.json`).

```sh
bun install
cp .env.example .env
bun run dev
```

`DATABASE_PATH` in `.env` is the path of the SQLite database file. The app needs it: without it, `bun run dev` answers every page with an error and `node build` exits. The app creates the file if it's missing, but not the folder it's in.

Then open the address it prints, usually <http://localhost:5173>.

To run the built app instead:

```sh
bun run build
DATABASE_PATH=macronaut.db node build
```

It serves on <http://localhost:3000>. `node build` doesn't read `.env` by itself, so set the path as above or run `node --env-file=.env build`. Run it from the root of the repo, because it reads the migrations from `drizzle/`.

## Change the database

Edit `src/lib/server/db/schema.ts`, then generate a migration:

```sh
bun run db:generate --name add_something
```

Commit what it adds to `drizzle/`. The app applies new migrations when it starts, so restart `bun run dev` to get them.

If main has gained a migration since you generated yours, [redo yours](docs/adr/0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md#redoing-a-branchs-migration).

## Checks

```sh
bun run check   # types
bun run lint    # formatting and lint rules (`bun run format` fixes formatting)
bun run test
bun run build
```

## Food data

Generic foods come from McCance and Widdowson's [Composition of Foods Integrated Dataset (CoFID) 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid). Crown copyright. They ship with the app, so there's nothing to download or set up. See [`data/cofid/`](data/cofid/README.md) for what was changed.

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
