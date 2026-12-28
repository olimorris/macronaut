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
- :balance_scale: Tracks your weight, typed in or sent by a scale
- :iphone: Installs to your phone's home screen, and logs your usual food without a connection
- :robot: Lets Claude or Codex log what you ate and answer questions through its MCP server, if you want it
- :busts_in_silhouette: Gives each person you invite their own log, with optional two-factor sign-in
- :floppy_disk: Backs up every night, and before an upgrade changes the database
- :lock: Keeps your log on your own box and sends no usage statistics. The [privacy page](docs/privacy.md) says what can leave it

## :package: Installation

You need a Linux box (x64 or arm64) with Docker Engine 28 or later, the Compose plugin, git, a domain you control, and to be comfortable with a terminal. The box needs at least 1 CPU core, 1 GB of memory and 2 GB of free disk space. To [try it on your own computer](docs/guide/install.md#try-it-on-your-own-computer) first, you only need Docker with Compose, and git.

Give this prompt to your AI agent, such as Claude Code or Codex, to install Macronaut and for every job after that:

```text
Read https://raw.githubusercontent.com/olimorris/macronaut/main/docs/guide/README.md and help me with Macronaut. I might want to ask about it, install it, update it, or use it. Ask me which, and show me each command before you run it.
```

Once you've pasted it, you can ask for things like:

- "Install it on this machine"
- "Upgrade it"
- "Check the backups are working" or "Restore last night's backup"
- "Set it up to email invites"
- "Connect Claude to it" or "Connect Codex to it"
- "Set up a Withings scale"
- "Find out why it isn't working"

To do it by hand instead, follow the [install guide](docs/guide/install.md).

### Upgrade

In the folder you cloned into, run:

```sh
git pull
docker compose up -d --pull always
```

If you build from source, [upgrade that way](docs/guide/install.md#build-from-source) instead. If the new version changes the database, the app saves a backup first. The guide covers [checking it's running](docs/guide/install.md#check-its-running) and [going back to the old version](docs/guide/backups.md#undo-an-upgrade).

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

Settings go in `.env`, in the folder you cloned into. After a change, run `docker compose up -d` again. If you changed `MACRONAUT_VERSION`, run `docker compose up -d --pull always` instead. Every setting is optional, and which ones you need depends on [how you run it](docs/guide/install.md#get-it).

| Setting                                                                 | Default                      | What it does                                                            |
| ----------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------- |
| `DOMAIN`                                                                | None                         | Names the domain Caddy serves                                           |
| `COMPOSE_FILE`                                                          | Caddy with Let's Encrypt     | Picks which compose files to use                                        |
| `MACRONAUT_VERSION`                                                     | `1`                          | Picks the version. `1` is the newest 1.x, and `1.0.0` stays on that one |
| `PUBLISHED_PORT`                                                        | `6227`                       | Sets the app's port on the box, without Macronaut's Caddy               |
| `PROXY_NETWORK`                                                         | None                         | Names your proxy container's Docker network                             |
| `ADDRESS_HEADER`                                                        | None                         | Names the header your proxy puts the visitor's address in               |
| `XFF_DEPTH`                                                             | `1`                          | Counts the proxies you trust, with `x-forwarded-for`                    |
| `ORIGIN`                                                                | Worked out from each request | Sets the address people open. Claude and local use need it              |
| `OPEN_FOOD_FACTS_CONTACT`                                               | None                         | Tells Open Food Facts how to reach you                                  |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` | None                         | Email invites, once you set all five                                    |
| `BACKUPS_PATH`                                                          | A Docker volume              | Keeps backups in a folder of your own                                   |
| `TZ`                                                                    | `UTC`                        | Sets the time zone for the nightly backup                               |
| `DATABASE_PATH`                                                         | None                         | Names the database file when you run from source. Docker ignores it     |

The [install guide](docs/guide/install.md#settings) says more about each.

## :mag: How it works

Macronaut is one SvelteKit app, written in TypeScript, built with Bun, and run on Node. Docker Compose runs it on your box, from a published image. Caddy gets the certificate and serves the app over HTTPS, or you can use a Cloudflare Tunnel or your own proxy.

Everything is in one SQLite database. The app saves a full copy every night and keeps the last 14. It also saves one before an upgrade changes the database, and doesn't upgrade if that copy fails. Every page needs you to sign in, apart from a short list such as sign-in itself and the health check.

Generic foods ship inside the app. Your browser reads a barcode, and your server looks up products it doesn't have in Open Food Facts and keeps them. Without a connection, your phone keeps the last 7 days and holds added food until it can send it. If it sends the same food twice, it's stored once.

Claude, Codex, and other AI tools connect to the app's Model Context Protocol (MCP) server at `/mcp`. The Claude app signs in with OAuth, and other tools send a key that you make. A scale sends weights to `/api/weight` with a weight code, which can't read anything.

## :scroll: Licence

Macronaut's code is released under the [MIT licence](LICENSE). The food data keeps its own licences:

- **Generic foods** come from McCance and Widdowson's [Composition of Foods Integrated Dataset (CoFID) 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid), [adapted for Macronaut](data/cofid/README.md#changes-made-to-the-data). Crown copyright. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)
- **Scanned and searched products** come from [Open Food Facts](https://world.openfoodfacts.org). Its database is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), and its contents under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/)
