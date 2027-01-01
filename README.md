<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-wordmark-dark.svg">
    <img src="docs/assets/logo-wordmark.svg" alt="Macronaut" width="375">
  </picture>
</p>

Tracking what you eat usually means handing your food log to someone else's service. Macronaut is a nutrition and calorie tracker that you host yourself. It's for you and a few people you invite.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/today-scan-dark.webp">
    <img src="docs/screenshots/today-scan-light.webp" alt="Today on desktop, with each meal's foods, calories left, protein, carbs and fat against their targets, the last 7 days, and weight. Over its corner, a phone scans the barcode on a packet of biscuits and shows the food it found, with an Add to snacks button" width="800">
  </picture>
</p>

## :sparkles: Features

- :fork_and_knife: Shows your calories and macros beside your daily targets
- :camera: Scans barcodes with your phone's camera to fill in a food's nutrition
- :robot: Lets Claude, ChatGPT, Gemini or Codex log what you ate through its MCP server
- :mag_right: Searches about 2,900 generic UK foods and 5,800 US ones
- :iphone: Logs your usual food without a connection
- :lock: Sends no usage statistics. The [privacy page](docs/privacy.md) says what can leave your box

## :package: Installation

You need a Linux box (x64 or arm64) with Docker Engine 28 or later, the Compose plugin, git, a domain you control, and to be comfortable with a terminal. To [try it on your own computer](docs/guide/install.md#try-it-on-your-own-computer) first, you only need Docker with Compose, and git.

Give this prompt to your AI agent, such as Claude Code or Codex, to install Macronaut and for every job after that:

```text
Read https://go.olimorris.dev/macronaut and help me with Macronaut. I might want to ask about it, install it, update it, or use it. Ask me which, and show me each command before you run it.
```

Once you've pasted it, you can ask for things like:

- "Install it on this machine"
- "Upgrade it"
- "Restore last night's backup"
- "Connect Claude to it"

To do it by hand instead, follow the [install guide](docs/guide/install.md), or see [all the guides](docs/guide/README.md).

## :mag: How it works

Macronaut is one SvelteKit app, written in TypeScript, built with Bun, and run on Node. Docker Compose runs it from a published image. Caddy gets the certificate and serves the app over HTTPS, or you can use a Cloudflare Tunnel or your own proxy. Everything is in one SQLite database on your box, and the app saves a full copy every night.

## :scroll: Licence

Macronaut's code is released under the [MIT licence](LICENSE). The food data keeps its own licences:

- **UK generic foods** come from McCance and Widdowson's [Composition of Foods Integrated Dataset (CoFID) 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid), [adapted for Macronaut](data/cofid/README.md#changes-made-to-the-data). Crown copyright. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)
- **US generic foods** come from the U.S. Department of Agriculture's [FoodData Central](https://fdc.nal.usda.gov/), [adapted for Macronaut](data/usda/README.md#changes-made-to-the-data). The data is in the public domain, under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- **Scanned and searched products** come from [Open Food Facts](https://world.openfoodfacts.org). Its database is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), and its contents under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/)
