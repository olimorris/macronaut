<h1>
	<picture>
		<source media="(prefers-color-scheme: dark)" srcset="assets/logo-wordmark-dark.svg">
		<img src="assets/logo-wordmark.svg" alt="Macronaut" width="375">
	</picture>
</h1>

A nutrition and calorie tracker you host yourself. It's for people who want to log what they eat without handing their log to someone else's service: you, and a few people you invite.

You need a Linux box with Docker, and to be comfortable with a terminal. You can [try it on your own computer](docs/guide/install.md#try-it-on-your-own-computer) first.

## What it does

- **Today**: your meals, calories and macros against your daily targets, and how the week is going. You can mark a day complete once everything's logged
- **Add food**: search about 2,900 generic UK foods, scan a barcode, type in calories, or create your own
- **Saved meals and recipes**: log what you eat often in one tap, or a portion of a dish you cooked
- **Weight**: type it in, and see it over time in kg, pounds, or stone and pounds
- **Phone**: installs to the home screen. Without a connection it shows your last 7 days, and takes food you often log to send later. See the [phone guide](docs/guide/phone.md), which has been tested in Chrome but not on a real iPhone yet, and the [offline guide](docs/guide/offline.md)
- **AI, if you want it**: tell Claude or Codex what you ate and it logs it, or ask how your month went
- **People**: invite others with a one-time link, which Macronaut can email if you [set up a mail service](docs/guide/people.md#set-up-email). Each has their own log. Sign-in can ask for a code from an authenticator app
- **Backups**: a full copy every night, and before an upgrade changes the database

## Install it

Follow the [install guide](docs/guide/install.md). It takes you from a Linux box with Docker to your first logged food:

```sh
git clone https://github.com/olimorris/macronaut.git macronaut
```

Caddy gets the certificate and serves the app over HTTPS, or you can use a Cloudflare Tunnel or your own proxy. There's no published image, so Docker builds it on your box.

If you'd rather your AI agent installed it, paste this into Claude Code, Codex or similar, on your server or your own computer:

```
Install Macronaut, a self-hosted calorie tracker, on this machine. Follow the install guide: https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md

- First look at this machine: the operating system, Docker, any proxy already running, ports in use and any Macronaut already installed
- Ask me only what you can't find out, such as my domain and whether Cloudflare is in front. Then pick the matching setup from the guide, which includes trying it on my own computer
- Ask before you install software or change anything that was already here, including another site's proxy config and firewall rules
- Finish by checking the app is healthy. Then tell me the address to open and how to get the setup code
- I'll create the admin account myself. Never ask for my password
```

## Where to go next

The [guide index](docs/guide/README.md) lists every guide, including [upgrading](docs/guide/install.md#upgrade), [backups](docs/guide/backups.md), [adding people](docs/guide/people.md) and [getting back in when locked out](docs/guide/locked-out.md).

## What's private

Your log is kept on your own box. Macronaut sends no usage statistics, and no email unless you set up a mail service for invites. It asks [Open Food Facts](https://world.openfoodfacts.org) about barcodes and searches, and sends what an AI reads to its company once you connect one. The [privacy page](docs/privacy.md) says exactly what, including what Cloudflare can see if you use it.

## Mark a day complete

Once you've logged everything you ate, press "Mark day complete" on Today. It works for past days too, and you can undo it. It's only a mark: you can still add, change or remove food, and the day stays complete.

The average in "Last 7 days" leaves today out until you mark it complete. Past days count either way, as long as something is logged.

## Track your weight

Type in your weight and Today shows the latest one. Press it for a chart of the last month, 3 months, year or everything, and a history of every weight. Adding one starts from your last weight. Press a weight in the history to correct or delete it. Deleting doesn't ask first, but you can undo it from the message that shows. Each person picks kg, pounds, or stone and pounds in Settings. Changing the unit doesn't change what's saved. [Removing someone's account](docs/guide/people.md#remove-someone) deletes their weights.

### From a scale

Step on a Withings scale and IFTTT can send the weight to Macronaut for you. Anything else that can send a JSON request works too. Your install has to be reachable from the internet, and IFTTT and Withings see the weight. It hasn't been tested with a real scale yet. The [scale guide](docs/guide/scale.md) has the setup.

## Scan barcodes

Press Scan at the bottom of the screen on a phone, or on Add food, point your phone at a packet, check the amount, and press Add. The camera needs HTTPS.

- **Amount**: if you've logged the food before, it starts at what you last had
- **Meal**: pick it at the top of the camera before you scan, or beside the amount once a food is found. It stays picked for the next packets
- **Next packet**: the camera is ready again after Add, so just point at the next one. The screen lists what you've added and the total calories, each food with Undo. Done takes you back to the day
- **No camera, or a damaged barcode**: press "Type the barcode"
- **Dark cupboard**: turn on the torch at the top right. The button only shows if your phone lets a web page use its torch

If the camera is blocked, the [phone guide](docs/guide/phone.md#allow-the-camera) says how to allow it. Scanning and the torch have been tested in Chrome with a simulated camera, but not on a real phone yet.

The first time anyone on your install scans a product, Macronaut looks it up in Open Food Facts and saves it. After that it comes from your own database. Products saved before Macronaut kept brands are looked up once more, to add the brand. If nobody has the product, you can create it with the barcode filled in, or just type its calories.

You can also press "Search Open Food Facts" under your search results. It's never searched while you type. Your whole install can look up 15 products and make 10 searches a minute, which are Open Food Facts' own limits.

## Connect an AI

Tell Claude "I had two eggs and toast" and it logs them, labelled as added by AI. Ask "how am I doing this month?" and it answers from your log. It can read your weight too, but not add or change it. You pick what it can do:

- **Read only**: answer questions
- **Read and add**: also log food, change entries, mark days complete and create foods
- **Read, add and manage**: also set your goals, create saved meals and recipes, and correct foods. Save your turkey mince lunch once, then say "log my usual turkey mince lunch"

To move to another one, [approve Claude again](docs/guide/connect-claude.md#change-what-claude-can-do) or [make a new key](docs/guide/connect-claude-code-and-codex.md#change-what-a-tool-can-do).

Set one up:

- [The Claude app](docs/guide/connect-claude.md): your install has to be reachable from the internet. It hasn't been tested with the real Claude app yet
- [Claude Code and Codex](docs/guide/connect-claude-code-and-codex.md), or any tool that can send a fixed bearer token: your install only has to be reachable from the computer the tool runs on

What an AI reads and logs is sent to the company that runs it, such as Anthropic or OpenAI.

## Food data

Generic foods come from McCance and Widdowson's [Composition of Foods Integrated Dataset (CoFID) 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid). Crown copyright. They ship with the app, so there's nothing to download or set up. See [`data/cofid/`](data/cofid/README.md) for what was changed.

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

Products you scan or search for come from [Open Food Facts](https://world.openfoodfacts.org). Its database is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), and its contents under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/). Your install keeps the ones it has looked up. A few are in `src/lib/server/open-food-facts/responses/`, for the tests. [ADR 0021](docs/adr/0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md) covers what the licence asks, and what we're still unsure of.

## Licence

Macronaut's code is released under the [MIT licence](LICENSE). The licence doesn't cover the food data, which keeps its own licence: see [Food data](#food-data).

## Run it locally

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
