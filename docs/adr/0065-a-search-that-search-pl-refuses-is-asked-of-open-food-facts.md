---
date: 2026-12-30
topics: ["foods"]
paths: ["src/lib/server/open-food-facts/**"]
amends: [21]
---

# A search that search.pl refuses is asked of Open Food Facts' newer search, once

## Context

People search for a shop's or brand's food, and sometimes get nothing back. [0021](0021-barcodes-are-looked-up-on-the-server-and-open-food-facts-foods-are-kept-in-their-own-tables.md) searches only through `/cgi/search.pl`, which refuses some anonymous searches with a 503 and an HTML page, whatever the words are. Open Food Facts also runs a newer search at `https://search.openfoodfacts.org/search`. Read on 2026-12-30:

- It takes Lucene syntax in `q`, and words separated by spaces must all match
- Plain words mostly match only a product's name. "sainsburys houmous" found nothing, and 28 products when each word could also be the brand
- Its brands are a list of values such as `xx:sainsbury-s` or `xx:Tesco Finest`

## Decision

**When it's asked**

- `/cgi/search.pl` is asked first, because it usually finds more
- When it refuses, fails, sends something unreadable or is too slow, the newer search is asked once. Neither is tried again
- A proper answer is final, even with no products
- Too many requests, whether the install's limit or a 429, never leads to the newer search
- Both count towards the 10 searches a minute, so a refused search uses two. With none left, the second isn't sent, and the person is told to try again in a minute
- Both finish within 7 seconds. The old search gets 4.5 of them, so the newer one has at least 2.5
- If both fail, it's "down", never an empty list

**The query**

- Only the typed words are sent, split by `words()` in `src/lib/ui/food-name.ts` and each quoted, so nothing typed is read as syntax
- Each word has to be in the name or be the brand: `"word" OR brands:"xx:word" OR brands:"xx:word-s"`
- A word ending in "s" also asks for it without, and the slug is made from that: "sainsburys" asks for `xx:sainsburys`, `xx:sainsbury-s` and `xx:sainsbury`

**The answer**

- Only the first brand is used. A slug is turned back into a name, such as "Sainsbury's", and one already written as a name only loses its `xx:`
- The request has the same User-Agent as any other, and nothing about the person

**What this changes**

- In 0021, searches no longer use only `/cgi/search.pl`. A search can also go to `search.openfoodfacts.org`. The rest of 0021 still holds, and barcodes are looked up as before

## Alternatives rejected

- **Only the newer search**: it usually finds less
- **Trying `search.pl` again**: it spends the limit on an address that has just refused
- **Asking both every time**: every search would use two of the 10
- **Plain words to the newer search**: most searches with a brand find little or nothing
- **Signing in to Open Food Facts**: the install would need an account, and its password

## Consequences

- While `search.pl` is refusing, an install gets half as many searches a minute
- The newer search can find less, or different things, and the person isn't told which answered
- A brand of more than one word, such as "Marks & Spencer", may be missed
- A slug doesn't keep the brand's own capitals or punctuation, so some show a little wrong
- `words()` drops accents. The newer search matches "creme" to "crème", but found fewer products for "creme fraiche" (148) than for "crème fraîche" (199)
- The server has to be able to reach a second address
