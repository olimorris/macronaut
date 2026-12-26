# Macronaut

A self-hosted nutrition and calorie tracker, to be installed with Docker.

**In development.** So far you can create the admin account, sign in, turn on two-factor sign-in, invite people, see each day's meals and totals, change or remove what's logged, set daily targets, and choose Light, Dark or Match device. You can add food from search or by scanning its barcode, create foods, and fix wrong numbers on Open Food Facts ones.

## Install it

You need a Linux box with Docker. Caddy gets the certificate and serves the app over HTTPS, or you can use a Cloudflare Tunnel or your own proxy.

Follow the [install guide](docs/guide/install.md). There's no published image, so Docker builds it on your box. Then [create the first account](#create-the-first-account).

## Backups

The app saves a full copy of its database every night and keeps the last 14. It also saves one before an upgrade changes the database. The [backup guide](docs/guide/backups.md) covers restoring one and copying them off the box.

## Put it on your phone

Macronaut installs to the home screen on iPhone and Android. Without a connection it still shows your last 7 days. You can add foods you often log and saved meals, and they send when you next open the app online. The [offline guide](docs/guide/offline.md) has the limits.

Follow the [phone guide](docs/guide/phone.md). It's been tested in Chrome, but not on a real iPhone yet.

## Scan barcodes

Press Scan on Add food and point your phone at a packet, or type the barcode. The camera needs HTTPS. The first time anyone on your install scans a product, Macronaut looks it up in [Open Food Facts](https://world.openfoodfacts.org) and saves it. After that it comes from your own database. If nobody has the product, you can create it with the barcode filled in.

You can also press "Search Open Food Facts" under your search results. It's never searched while you type.

Your server sends Open Food Facts:

- the barcode or the words you searched for, and which fields it wants back
- Macronaut's name and version
- your contact, if you set [`OPEN_FOOD_FACTS_CONTACT`](docs/guide/install.md#open-food-facts)

They also see your server's address, as any site would. They don't get anyone's name, account or log. The camera's picture stays in the browser.

Your whole install can look up 15 products and make 10 searches a minute, which are Open Food Facts' own limits.

## Connect Claude

Tell the Claude app "I had two eggs and toast" and it logs them, labelled as added by AI. Ask "how am I doing this month?" and it answers from your log. You choose whether it can add or only read. Your install has to be reachable from the internet, and what Claude reads and logs is sent to Anthropic.

Follow the [Claude guide](docs/guide/connect-claude.md). It hasn't been tested with the real Claude app yet.

## Connect Claude Code and Codex

Claude Code, Codex and other tools that can send a fixed bearer token can do the same with a key. You make one in Settings, under Connections, and choose whether it can add or only read. Your install only has to be reachable from the computer the tool runs on. What a tool reads and logs is sent to the company that runs its AI: Anthropic for Claude Code, OpenAI for Codex.

Follow the [Claude Code and Codex guide](docs/guide/connect-claude-code-and-codex.md).

## Run it locally

You need [Node](https://nodejs.org) 24.7 or later and [Bun](https://bun.sh) (the version in `packageManager` in `package.json`).

```sh
bun install
cp .env.example .env
bun run dev
```

`DATABASE_PATH` in `.env` is the path of the SQLite database file. The app needs it: without it, `bun run dev` answers every page with an error and `bun run start` exits. The app creates the file if it's missing, but not the folder it's in.

Then open the address it prints, usually <http://localhost:5173>. The first time, it asks you to [create the admin account](#create-the-first-account).

To run the built app instead:

```sh
bun run build
DATABASE_PATH=macronaut.db ORIGIN=http://localhost:6227 bun run start
```

It serves on <http://localhost:6227>. Set `PORT` to use another port, and change `ORIGIN` to match. Without `ORIGIN` it expects HTTPS, and refuses every form sent over plain HTTP. Use Chrome or Firefox, because Safari doesn't keep the sign-in cookie without HTTPS. Unlike `bun run dev`, `bun run start` doesn't read `.env`, so set these on the command line as above. Run it from the root of the repo, because it reads the migrations from `drizzle/`.

## Create the first account

While there are no accounts, the server prints a setup code each time it starts:

```
Macronaut has no accounts yet. Open it in a browser and enter this setup code:

    5AE16F-3BPC32-P1J0HT-3HBE7W
```

1. Find the code in the server's log. With Docker, run `docker compose logs app`. Otherwise it's in the terminal running `bun run dev` or `bun run start`. `bun run dev` prints it when you open the first page
2. Open Macronaut in a browser. It takes you to the setup page
3. Enter the code, a username and a password of at least 15 characters. The email is optional, and only gives you another way to sign in

You're then signed in as the admin, and sign-up closes. The code stops working, and so does the one from an earlier start.

On the internet, Macronaut needs HTTPS. Browsers won't keep the sign-in cookie without it.

## Invite people

Only the admin can invite people, and nobody can sign up without an invite.

1. In Settings, under People, press "Manage people", then "Make an invite link"
2. Copy the link and send it yourself. Macronaut never sends it, and only shows it once
3. Whoever opens it creates their own account, and is signed in straight away

A link works once and expires after 3 days. Until then you can cancel it on the same page. If you lose a link, cancel it and make another.

To remove someone, press "Remove" next to their name. That deletes their account, log and goals, and signs them out everywhere. Foods they created stay for everyone else.

## Reset a password

Macronaut never sends email, so whoever runs the server resets forgotten passwords. Give the command the person's email or username. With Docker, while Macronaut is running:

```sh
docker compose exec app node scripts/reset-password.ts ann
```

From source, use the same `DATABASE_PATH` as the server:

```sh
DATABASE_PATH=macronaut.db node scripts/reset-password.ts ann
```

It asks for the new password. The server can stay running.

The person is signed out on every device. All their [connections and keys](docs/guide/connect-claude-code-and-codex.md#end-a-key) end too, so they have to connect Claude again and make new keys. Any wait after too many wrong passwords for their account is cleared too. If they have 2FA on, it stays on.

## Turn off 2FA for someone

Each person can turn on two-factor sign-in (2FA) in Settings. They then need a code from an authenticator app to sign in, as well as their password. If they lose their phone, a recovery code works instead.

If they've lost both, whoever runs the server can turn 2FA off for them. Give the command the person's email or username. With Docker, while Macronaut is running:

```sh
docker compose exec app node scripts/turn-off-2fa.ts ann
```

From source, use the same `DATABASE_PATH` as the server:

```sh
DATABASE_PATH=macronaut.db node scripts/turn-off-2fa.ts ann
```

The command deletes the person's key and recovery codes, so they sign in with only their password. They can set 2FA up again in Settings. Devices that are signed in stay signed in. The server can stay running.

## Change the database

Edit `src/lib/server/db/schema.ts`, then generate a migration:

```sh
bun run db:generate --name add_something
```

Commit what it adds to `drizzle/`. The app applies new migrations when it starts, so restart `bun run dev` to get them. If the database already exists, the app first saves a copy in `backups/` next to it. `bun run dev` doesn't take nightly backups.

If main has gained a migration since you generated yours, [redo yours](docs/adr/0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md#redoing-a-branchs-migration).

## Checks

```sh
bun run check   # types
bun run lint    # formatting and lint rules (`bun run format` fixes formatting)
bun run test
bun run build
```

Some tests run the built app in Google Chrome, in a separate headless copy with its own profile. If Chrome isn't in the usual place, set `CHROME_PATH`.

## Food data

Generic foods come from McCance and Widdowson's [Composition of Foods Integrated Dataset (CoFID) 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid). Crown copyright. They ship with the app, so there's nothing to download or set up. See [`data/cofid/`](data/cofid/README.md) for what was changed.

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

Products you scan or search for come from [Open Food Facts](https://world.openfoodfacts.org). Its database is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), and its contents under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/). Your install keeps the ones it has looked up. A few are in `src/lib/server/open-food-facts/responses/`, for the tests. [ADR 0014](docs/adr/0014-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md) covers what the licence asks, and what we're still unsure of.

## Licence

Macronaut's code is released under the [MIT licence](LICENSE). The licence doesn't cover the food data, which keeps its own licence: see [Food data](#food-data).
