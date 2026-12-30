---
date: 2026-12-30
topics: ["foods", "licensing"]
paths: ["data/usda/**", "scripts/usda.ts", "scripts/build-usda.ts", "src/lib/server/foods/**"]
amends: [5]
---

# USDA generic foods ship beside CoFID, with carbs made to mean what CoFID's mean

## Context

CoFID ([0005](0005-cofid-ships-inside-the-app-and-every-food-source-joins-search-through-one-interface.md)) has UK foods only, so someone in the US finds few foods they know, and no US portions. The U.S. Department of Agriculture's [FoodData Central](https://fdc.nal.usda.gov/) has several datasets, in the public domain. Its carbohydrate figure isn't the same thing as CoFID's, and many of its values are missing.

## Decision

**Datasets**

- Two ship with the app: FNDDS 2021-2023 (5,432 everyday foods and drinks, with household portions) and Foundation Foods, October 2026 (424 foods, analysed by the USDA)
- A script turns their JSON downloads into `data/usda/foods.json`, which is committed. The downloads aren't. It's loaded at each start, as CoFID is, into `usda_foods` and `usda_servings`. One source, `usda`, and one pair of tables hold both, because they share a licence and a shape
- The data is in the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The USDA asks to be named, so FoodData Central is credited in the README, in Settings and beside each food's amount

**Carbs**

- The USDA's figure includes fibre. The [Foundation Foods documentation](https://fdc.nal.usda.gov/docs/Foundation_Foods_Documentation_Apr2024.pdf) says that "carbohydrate by difference" is "the difference between 100 and the sum of the percentages of water, protein, total lipid (fat), ash, and alcohol (when present)", and that "values for carbohydrate by difference include total dietary fiber content". The [FoodData Central FAQ](https://fdc.nal.usda.gov/faq/) gives the same sum, which takes no fibre away. FNDDS uses the same nutrient, and its values are compiled from FoodData Central's ([data documentation](https://fdc.nal.usda.gov/data-documentation/)). FNDDS's own documentation PDF wasn't read, because the USDA's research service refused the request
- CoFID's figure doesn't. Page 10 of its [2021 user guide](https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/971021/McCance_and_Widdowsons_Composition_of_Foods_integrated_dataset_2021.pdf) says that total carbohydrate and its parts, "but not fibre", are wherever possible given as monosaccharide equivalents, generally from the sum of the analysed "available carbohydrate", "contrasting with figures for carbohydrate 'by difference'", and that such figures "many include the contribution from any dietary fibre present"
- So carbs are the USDA's figure minus fibre, and never below 0
- **Unknown fibre is never treated as 0.** Without a fibre figure, carbs are unknown, unless the USDA's figure is 0 or below, which is 0. This affects no FNDDS food and 108 Foundation foods, such as cheeses, yoghurts and dried egg

**Other values**

- A value the download doesn't give is unknown, never 0. Foundation Foods has no alcohol or caffeine
- Calories are the USDA's `Energy`, or else its Atwater specific figure, or else its general one. We don't work any out
- Salt is sodium × 2.5, as for CoFID. Everything is per 100 g, drinks too, because that's how the USDA gives it
- Portions are FNDDS's only, without "Quantity not specified" and any that weigh nothing

**Duplicates and codes**

- A Foundation food with an FNDDS food's name, ignoring case, is left out (23 foods). The FNDDS one has portions and all the values. Names that are merely similar are both kept
- A food is matched by its dataset and the number the USDA keeps for it: the FNDDS food code, or the Foundation NDB number. `fdcId` can't be used. All 5,389 foods in both FNDDS 2019-2020 and 2021-2023 have a new one. Between the Foundation releases of October 2023 and October 2026, two breads got new ones and kept their NDB numbers

**Search**

- The two built-in datasets are narrowed by name in the database before `matcher` sees them, as 0005 suggested. The condition lets through more than `matcher` accepts, so results and their order don't change: the first eight typed words without their plural endings, cut to 50 characters because SQLite refuses very long conditions, and every name with a character beyond plain ASCII. The old and new code gave the same results for 4,642 queries of CoFID, and a test compares narrowed and whole searches of both datasets
- Looking up one built-in food reads one row, not the whole table, which recipes would otherwise do on every search
- Times of `searchFoods` with `loggedFirst`, 1,000 log entries, 50 runs of each query, on an 8-CPU AMD EPYC-Rome server with 16 GB and Node 26.15.1. `node scripts/search-timing.ts` measures them. Median / slowest, in ms:

| Query | Before, CoFID only | Unnarrowed, both | After, CoFID only | After, both |
| --- | --- | --- | --- | --- |
| `chicken` | 21 / 30 | 63 / 93 | 7 / 10 | 24 / 36 |
| `chick` | 23 / 38 | 67 / 97 | 8 / 11 | 23 / 31 |
| `chicken breast` | 19 / 24 | 62 / 85 | 5 / 7 | 14 / 21 |
| `cheese` | 19 / 22 | 68 / 89 | 7 / 9 | 26 / 34 |
| `c` | 31 / 42 | 130 / 168 | 26 / 41 | 118 / 140 |
| `xylophone` (no match) | 20 / 28 | 51 / 72 | 5 / 7 | 14 / 21 |
| All | 21 / 42 | 65 / 168 | 7 / 41 | 23 / 140 |

- With ten recipes of each dataset's foods as well (`--recipes`), the median over all queries was 38 ms before (CoFID recipes only) and 54 ms after, with both datasets

## Alternatives rejected

- **Branded Foods**: it's 3 GB, and scanning with Open Food Facts covers packets
- **SR Legacy**: the USDA stopped updating it in 2018
- **The CSV downloads**: FNDDS's is 200 MB zipped
- **Keeping the USDA's carbs where fibre is unknown**: they'd include fibre, and not mean what other carbs mean
- **Filling gaps from another food or a calculation of our own**: the figures would no longer be the USDA's
- **A source and tables for each dataset**: twice the columns that link to foods, for no difference anyone sees
- **A full-text index**: it splits and folds words differently from `matcher`, so results could change

## Consequences

- The server holds about 1.9 MB more, and each start takes about half a second longer to load it
- Some Foundation foods show totals as incomplete for carbs, calories or others
- A food that leaves a later release stays in the database, in search, with its portions
- A search for one letter still takes over 100 ms, because thousands of foods match it. Many recipes add to every search
- `match.ts` ranks a food with portions above one without, and nearly every FNDDS food has portions, so USDA foods often come above CoFID ones, for people in the UK too. Ordering by country is a separate change
- A new built-in source with more foods than these would need matching to move into the database
