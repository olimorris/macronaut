---
date: 2026-12-28
topics: ["connected-apps", "foods"]
paths: ["src/lib/server/mcp/**", "src/lib/server/open-food-facts/**"]
amends: [14, 21, 22, 26, 30]
---

# An AI looks in Macronaut, then Open Food Facts, and only then estimates

## Context

Someone tells an AI "add 50 g of Sainsbury's houmous", or sends a photo of the packet. `search_foods` sees only what's already in Macronaut, so the AI guessed at products that Open Food Facts knows. The app could already ask Open Food Facts ([0021](0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md)), but no MCP tool could. Its names are typed in by strangers, and its limits are shared by everyone on the install.

## Decision

**The order**

- An AI is told to look in Macronaut, then Open Food Facts, and to estimate only if neither has the food. The server's instructions and the tools' descriptions say so. `log_estimate` doesn't check that it was followed

**The tools**

- `search_open_food_facts` returns Open Food Facts' matches and saves nothing
- `look_up_barcode` returns the food with a barcode and its ID for `log_food`. It goes through `lookUp`, so the app's rules hold, and a product from Open Food Facts is saved for everyone. It logs nothing
- Both go through `src/lib/server/open-food-facts/`, and so share the app's limits and timeout
- When Open Food Facts doesn't answer, the tool gives an error that says why, that the product may still be there, and to ask the person before estimating. It's never an empty list or "not found"
- Replies with its data carry its credit in `notes`
- These two are the only tools with `openWorldHint: true`

**The permission**

- Both need `log:add`. There's no new scope, and connections and keys that already have it can use them with no new approval
- Search needs it too, though it saves nothing. A match is only useful once it's picked, and searches use up the shared limit

**Creating a food**

- `create_food` requires calories, protein, carbs and fat, each a number or `"unknown"`, which is stored as null. The other nutrients stay optional

**What this changes**

- In [0014](0014-apps-connect-through-oauth-and-only-listed-apps-can-ask.md), "New access means a new scope and a new approval" doesn't hold for asking Open Food Facts. "Read and add" already lets an app create foods that everyone can find, and a real product is a smaller thing to add than one the AI typed in. What's sent says nothing about the person. [0026](0026-weight-is-read-through-log-read-and-cant-be-written-through-mcp.md) and [0030](0030-an-estimate-can-be-logged-over-a-match-once-the-matches-have-been-returned.md) repeat that rule for anything else new, and 0026 for anything that writes, so this is an exception to both. The rule still holds for any other new access
- In [0021](0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md), a product is saved when it's scanned or picked from a search. It's now also saved when an AI looks its barcode up, without a person having pressed anything. `OffCredit.svelte` is still the credit on screens, and MCP replies give it as text. The rest of 0021 still holds, and only a person can refresh a food
- In [0022](0022-apps-can-add-to-the-log-only-if-the-person-picks-it-and-a-repeated-call-adds-nothing.md), `log:add` now also covers searching Open Food Facts and saving products from it. `create_food` could leave any value out, and now can't leave out those four. Its rules on names hold for Open Food Facts' names and brands
- `log_estimate` still works as 0022 and 0030 say. Only when an AI is told to use it has changed

## Alternatives rejected

- **`search_foods` asking Open Food Facts by itself**: read-only connections would send requests, and every search would spend the shared limit, even for foods Macronaut has
- **Saving every match**: it would fill everyone's search with products nobody ate
- **A new scope**: one more choice to read on the approval page, and everyone already connected would have to approve again for something close to what they allowed
- **Allowing search with `log:read`**: the AI couldn't use what it found, and would still spend the limit
- **Having `log_estimate` refuse until Open Food Facts was searched**: home-cooked food isn't there, so each estimate would waste a request, and an outage would stop people logging
- **Leaving `create_food`'s values optional**: an AI that forgot one looked the same as a label that didn't show it, and everyone gets the food

## Consequences

- An AI can ignore the order, and can pick the wrong product. The entry shows what was logged, and the person can change it
- An AI that searches a lot can use up the install's limit for a minute, for people using the app too
- Products an AI picks by mistake stay, and everyone can find them
- An app that calls `create_food` without the four values is refused until it reads the tool's new description
- A new tool that shows Open Food Facts data has to give the credit, and keep its names in their own fields
