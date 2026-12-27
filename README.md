# Macronaut

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-wordmark-dark.svg">
    <img src="assets/logo-wordmark.svg" alt="Macronaut" width="375">
  </picture>
</p>

Tracking what you eat usually means handing your food log to someone else's service. Macronaut is a nutrition and calorie tracker that you host yourself. It's for you and a few people you invite.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/today-desktop-dark.webp">
    <img src="docs/screenshots/today-desktop-light.webp" alt="Today on desktop: the meals and their foods, calories left, protein, carbs and fat against their targets, the last 7 days, and weight" width="600">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/today-phone-dark.webp">
    <img src="docs/screenshots/today-phone-light.webp" alt="Today on a phone: calories left, protein, carbs and fat against their targets, and breakfast and lunch" width="195">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/add-food-dark.webp">
    <img src="docs/screenshots/add-food-light.webp" alt="Add food on a phone: foods often eaten at breakfast, each with a button to add it, under a search box and a Scan button" width="240">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/scan-dark.webp">
    <img src="docs/screenshots/scan-light.webp" alt="Scanning on a phone: a barcode in the camera, and below it the food it found, with its amount, macros, meal and an Add to snacks button" width="240">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/weight-dark.webp">
    <img src="docs/screenshots/weight-light.webp" alt="Weight on a phone: the latest weight, a chart of 3 months going down, and earlier weights from a scale" width="240">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/folding-dark.webp">
    <img src="docs/screenshots/folding-light.webp" alt="Today on a folding phone open on its side: the day's totals and last 7 days on the left, its meals on the right" width="600">
  </picture>
</p>

## :sparkles: Features

- :fork_and_knife: Shows your meals, calories, and macros beside your daily targets, and how your week is going
- :mag_right: Searches about 2,900 generic UK foods, scans barcodes, and takes typed calories or your own foods
- :stew: Saves meals and recipes, so you log what you eat often in one tap
- :scales: Tracks your weight, typed in or sent by a scale
- :iphone: Installs to your phone's home screen, and logs your usual food without a connection
- :robot: Lets Claude or Codex log what you ate and answer questions, if you want it
- :busts_in_silhouette: Gives each person you invite their own log, with optional two-factor sign-in
- :floppy_disk: Backs up every night, and before an upgrade changes the database

## :package: Installation

You need a Linux box (x64 or arm64) with Docker Engine 28 or later, the Compose plugin, git, a domain you control, and to be comfortable with a terminal. To [try it on your own computer](docs/guide/install.md#try-it-on-your-own-computer) first, you only need Docker with Compose, and git.

Give this prompt to your AI agent, such as Claude Code or Codex. It works for installing Macronaut and for every job after that:

```
I want help with Macronaut, a self-hosted nutrition tracker. Its documentation is at https://github.com/olimorris/macronaut/blob/main/docs/guide/README.md

<what you want>
```

Replace `<what you want>` with your request, for example:

- "Install it on this machine"
- "Upgrade it"
- "Check the backups are working" or "Restore last night's backup"
- "Set it up to email invites"
- "Connect Claude to it" or "Connect Codex to it"
- "Set up a Withings scale"
- "Find out why it isn't working"

To do it by hand instead, follow the [install guide](docs/guide/install.md).

## :rocket: Usage

1. Open your install and [create the admin account](docs/guide/install.md#create-the-admin-account) with the setup code from the log
2. [Log your first food](docs/guide/install.md#log-your-first-food), and set your daily targets in Settings

Then pick what you need:

- [Move or delete food, mark days complete, and track your weight](docs/guide/everyday-use.md)
- [Put it on your phone and scan barcodes](docs/guide/phone.md), or [log without a connection](docs/guide/offline.md)
- [Invite people](docs/guide/people.md), and [email the invites](docs/guide/people.md#set-up-email)
- Connect [the Claude app](docs/guide/connect-claude.md), or [Claude Code and Codex](docs/guide/connect-claude-code-and-codex.md)
- [Send weights from a scale](docs/guide/scale.md)

The [guide index](docs/guide/README.md) lists every guide, including [upgrading](docs/guide/install.md#upgrade), [backups](docs/guide/backups.md), and [getting back in when locked out](docs/guide/locked-out.md).

## :gear: Configuration

Settings go in `.env`, in the folder you cloned into. After a change, run `docker compose up -d` again. Every setting is optional, and which ones you need depends on [how you run it](docs/guide/install.md#get-it).

| Setting                                                                 | Default                      | What it does                                                        |
| ----------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------- |
| `DOMAIN`                                                                | None                         | Names the domain Caddy serves                                       |
| `COMPOSE_FILE`                                                          | Caddy with Let's Encrypt     | Picks which compose files to use                                    |
| `PUBLISHED_PORT`                                                        | `6227`                       | Sets the app's port on the box, without Macronaut's Caddy           |
| `PROXY_NETWORK`                                                         | None                         | Names your proxy container's Docker network                         |
| `ADDRESS_HEADER`                                                        | None                         | Names the header your proxy puts the visitor's address in           |
| `XFF_DEPTH`                                                             | `1`                          | Counts the proxies you trust, with `x-forwarded-for`                |
| `ORIGIN`                                                                | Worked out from each request | Sets the address people open. Claude and local use need it          |
| `OPEN_FOOD_FACTS_CONTACT`                                               | None                         | Tells Open Food Facts how to reach you                              |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` | None                         | Email invites, once you set all five                                |
| `BACKUPS_PATH`                                                          | A Docker volume              | Keeps backups in a folder of your own                               |
| `TZ`                                                                    | `UTC`                        | Sets the time zone for the nightly backup                           |
| `DATABASE_PATH`                                                         | None                         | Names the database file when you run from source. Docker ignores it |

The [install guide](docs/guide/install.md#settings) says more about each.

## :mag: How it works

Macronaut is one SvelteKit app, written in TypeScript, built with Bun, and run on Node. Docker Compose runs it on your box, and builds it there because there's no published image. Caddy gets the certificate and serves the app over HTTPS, or you can use a Cloudflare Tunnel or your own proxy.

Everything is in one SQLite database. The app saves a full copy every night and keeps the last 14. It also saves one before an upgrade changes the database, and doesn't upgrade if that copy fails. Every page needs you to sign in, apart from a short list such as sign-in itself and the health check.

Generic foods ship inside the app. Your browser reads a barcode, and your server looks up products it doesn't have in Open Food Facts and keeps them. Without a connection, your phone keeps the last 7 days and holds added food until it can send it. If it sends the same food twice, it's stored once.

Claude, Codex and other AI tools connect to the app's Model Context Protocol (MCP) server at `/mcp`. The Claude app signs in with OAuth, and other tools send a key that you make. A scale sends weights to `/api/weight` with a weight code, which can't read anything.

## :lock: What's private

Your log stays on your own box. Macronaut sends no usage statistics, and no email unless you set up a mail service for invites. It asks [Open Food Facts](https://world.openfoodfacts.org) about barcodes and searches, and sends what an AI reads to its company once you connect one. The [privacy page](docs/privacy.md) says exactly what, including what Cloudflare can see if you use it.

## :apple: Food data

Generic foods come from McCance and Widdowson's [Composition of Foods Integrated Dataset (CoFID) 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid). Crown copyright. They ship with the app, so there's nothing to download or set up. See [`data/cofid/`](data/cofid/README.md) for what was changed.

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

Products you scan or search for come from [Open Food Facts](https://world.openfoodfacts.org). Its database is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), and its contents under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/). Your install keeps the ones it has looked up. A few are in `src/lib/server/open-food-facts/responses/`, for the tests. [ADR 0021](docs/adr/0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md) covers what the licence asks, and what we're still unsure of.

## :scroll: Licence

Macronaut's code is released under the [MIT licence](LICENSE). The licence doesn't cover the food data, which keeps its own licence: see [Food data](#apple-food-data).

## :computer: Run it locally

You need [Node](https://nodejs.org) 24.7 or later and [Bun](https://bun.sh) (the version in `packageManager` in `package.json`).

```sh
bun install
cp .env.example .env
bun run dev
```

`DATABASE_PATH` in `.env` is the path of the SQLite database file. The app needs it: without it, `bun run dev` answers every page with an error and `bun run start` exits. The app creates the file if it's missing, but not the folder it's in.

Then open the address it prints, usually <http://localhost:5173>. The first time, it asks you to [create the admin account](docs/guide/install.md#create-the-admin-account). The setup code is in the terminal, and `bun run dev` prints it when you open the first page.

To run the built app instead:

```sh
bun run build
DATABASE_PATH=macronaut.db ORIGIN=http://localhost:6227 bun run start
```

It serves on <http://localhost:6227>. Set `PORT` to use another port, and change `ORIGIN` to match. Without `ORIGIN` it expects HTTPS, and refuses every form sent over plain HTTP. Use Chrome or Firefox, because Safari doesn't keep the sign-in cookie without HTTPS. Unlike `bun run dev`, `bun run start` doesn't read `.env`, so set these on the command line as above. Run it from the root of the repo, because it reads the migrations from `drizzle/`.

To retake the screenshots at the top of this page after a design change:

```sh
bun run screenshots
```

It builds the app, fills a temporary database with a made-up week and saves the images in `docs/screenshots/`. It needs Google Chrome, as some tests do (see [Checks](#white_check_mark-checks)).

## :card_file_box: Change the database

Edit `src/lib/server/db/schema.ts`, then generate a migration:

```sh
bun run db:generate --name add_something
```

Commit what it adds to `drizzle/`. The app applies new migrations when it starts, so restart `bun run dev` to get them. If the database already exists, the app first saves a copy in `backups/` next to it. `bun run dev` doesn't take nightly backups.

If main has gained a migration since you generated yours, [redo yours](docs/adr/0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md#redoing-a-branchs-migration).

## :white_check_mark: Checks

```sh
bun run check   # types
bun run lint    # formatting and lint rules (`bun run format` fixes formatting)
bun run test
bun run build
```

Some tests run the built app in Google Chrome, in a separate headless copy with its own profile. If Chrome isn't in the usual place, set `CHROME_PATH`.
