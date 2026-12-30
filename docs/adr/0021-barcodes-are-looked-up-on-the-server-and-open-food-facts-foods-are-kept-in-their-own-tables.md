---
date: 2026-12-26
topics: [foods, licensing]
paths:
  - 'src/lib/server/open-food-facts/**'
  - 'src/lib/ui/barcode.ts'
  - 'src/lib/ui/OffCredit.svelte'
  - 'src/lib/ui/OffSearch.svelte'
  - 'src/routes/scan/**'
  - 'src/routes/add/**'
amended_by: [28, 32, 48, 54, 65]
---

# Barcodes are looked up on the server, and Open Food Facts foods are kept in their own tables

## Context

People scan packets to log them. Open Food Facts knows millions of products, and is run by volunteers who limit how often each address can ask. Anyone can edit it, so some values are wrong. Its data has its own licence, and [0002](0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md) keeps it in its own tables so that it stays separable.

## Decision

**Looking up**

- A barcode is looked for in the saved Open Food Facts foods, then in created foods that haven't been deleted, and only then at Open Food Facts
- EAN-13, UPC-A and UPC-E barcodes are kept as 13 digits, and EAN-8 as 8. `src/lib/ui/barcode.ts` is the one place that reads them. The check digit has to be right before anything is looked up
- Open Food Facts keeps some UPC-E products under their 8 digits. If the 13 digits aren't found and can be shortened, it's asked for the 8, which is a second request
- Not finding a product isn't saved

**Saving**

- A product is saved when it's scanned or picked from a search, for everyone on the install. Search results aren't saved
- A missing value is null, and so is one that can't be true: below 0, over 100 g in 100, or over 900 kcal in 100. The other values are kept as they are
- Portions come only from the serving and pack sizes. A pack gives a half and a whole. A size in grams isn't used for a food measured in millilitres, or the other way round
- A product with no name counts as not found

**Refreshing**

- Only a person pressing the button refreshes a food. It updates the same row for everyone, so its ID stays. Fixes and log entries aren't touched. If the refresh fails, nothing changes

**Asking politely**

- `client.ts` is the only code that calls Open Food Facts, and only on the server. A request has the barcode or search words, the fields wanted and a User-Agent
- At most 15 product requests and 10 searches go out in any minute, for the whole install. They're counted in memory
- It gives up after 7 seconds, before the browser's 10. Being down, slow or refused is never shown as "not found"
- Products come from the v3 API. Searches use the legacy `/cgi/search.pl`, because v3 has no search by name yet

**Reading barcodes**

- `zxing-wasm` reads the camera's picture in the browser. Its WebAssembly file ships with the app, because by default the library fetches it from a CDN

**Credit**

- `OffCredit.svelte` shows wherever a scan result, the amount panel or a list of foods has Open Food Facts data. It names Open Food Facts and the ODbL, and links to both

## What the licences ask

Read on 2026-12-26: the [terms of use](https://world.openfoodfacts.org/terms-of-use), the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) and the [API docs](https://openfoodfacts.github.io/openfoodfacts-server/api/). This is our reading, not legal advice.

- The database is under the ODbL, and its contents under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/)
- **Credit.** The terms ask anyone who reuses the data to name the licence and credit Open Food Facts, with a link to it or to the product's page. ODbL 4.3 asks for a similar notice on a work made from the database and used publicly
- **Collective database.** The database "in unmodified form as part of a collection of independent databases" is a collective one. The other databases in it don't have to be under the ODbL, but this one stays under it (4.5a)
- **Derivative database.** A modified database is a derivative one, and so is a substantial part of the contents put into a new database (1.0, 4.4b). If it's used publicly it has to be under the ODbL (4.4a), and the people who get it must be offered a copy of it, or of the changes made (4.6)
- **Public use.** "Publicly" means to anyone other than you or people under your control. Using a derivative database inside an organisation isn't public (4.5c)
- **Passwords.** The data can be behind a sign-in, as long as that doesn't restrict anyone's rights under the licence (4.7c)

So the data stays in `off_` tables, nothing from CoFID or from created foods is written into them, and people's fixes have a table of their own. If a copy ever has to be offered, those tables can be exported without anyone's log or created foods.

### Open questions

Nobody at Open Food Facts has been asked about these.

- Are separate tables that are searched together a collective database, or does showing them in one list make a derivative one?
- Saving only some fields of some products may already be a derivative database. Does dropping impossible values make it one, if it wasn't?
- Do people's fixes make a derivative database? They're in another table, but they're applied when a food is shown
- Is sharing an install with a few people, such as a household, public use? Nobody there is under the control of whoever runs it
- How many saved products are a "substantial" part? The ODbL says that repeatedly taking small parts can add up to one
- If a copy has to be offered, is an export on request enough? The app can't make one yet

## Alternatives rejected

- **Calling Open Food Facts from the browser**: it would see each person's address, the limits couldn't be shared, and nothing would be saved for the next person
- **Downloading the whole database**: it's far more than a few people need, and would have to be kept up to date
- **The browser's own `BarcodeDetector`**: not every browser has it, Safari and Firefox among them
- **Refreshing foods by themselves after a while**: it would spend the limited requests on foods nobody is looking at, and change numbers without anyone asking
- **Saving what wasn't found**: a product added to Open Food Facts later would stay missing
- **Refusing a product that has an impossible value**: its other values are still useful
- **Counting requests in the database**: one server runs the app, and starting the count again at a restart does little harm

## Consequences

- An install that restarts often could go over the limits
- Several installs behind one address share Open Food Facts' limits, and don't know about each other
- A product that gives its energy only in kJ has unknown calories, until someone fixes it
- Drinks are measured in millilitres only when the data says so somewhere
- The camera needs HTTPS, except on localhost. Without it, barcodes can still be typed
- New code that shows Open Food Facts data has to show `OffCredit.svelte`
