---
date: 2026-12-28
topics: ["foods"]
paths: ["src/lib/ui/FoodSearch.svelte", "src/lib/ui/OffSearch.svelte"]
---

# Open Food Facts is searched without a press only when Macronaut has no match and the typing has stopped

## Context

Someone types "Sainsbury's houmous", Macronaut has no match, and they stop. A button to press next was a dead end for some. But Open Food Facts forbids searching while someone types, and can ban the server's address for it. Everyone on the install shares 10 searches a minute ([0021](0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md)).

## Decision

- Enter and **Search Open Food Facts** search at once
- It's also searched without a press, only when all of these are true: Macronaut's own search has answered with no matches, the words haven't changed for a second, they're at least 3 characters, and there's a connection. Words typed without one aren't searched when it comes back
- It waits because nothing may be sent while someone is still typing. Macronaut's search runs as they type, so its answer alone doesn't say they've stopped. Any change to the box starts the second again
- It isn't searched when Macronaut has matches. The person usually wants one of those, and each search would spend the shared limit
- The same words are sent once while someone stays on a screen. The answers are kept in the browser until they leave it
- A search that fails or hits the limit isn't retried by itself. Only a press sends those words again

## Alternatives rejected

- **Searching as they type**: Open Food Facts forbids it
- **Searching whenever they stop, matches or not**: it would use up the limit on foods Macronaut already has
- **Only ever on a press**: people took "nothing in Macronaut matches" as the end
- **A shorter wait**: a pause between two words would send the first one alone
- **Retrying after a failure**: while the limit is reached or Open Food Facts is down, retries only add to it

## Consequences

- More searches go out, so the install reaches its limit sooner
- Someone who pauses for a second part-way through a name can send the part they've typed
- A change to when the box searches has to keep the wait, or the server's address can be banned
