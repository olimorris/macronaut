# CoFID data

Generic foods from McCance and Widdowson's [Composition of Foods Integrated Dataset (CoFID) 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid). Crown copyright.

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

## Files

- `foods.json`: all 2,887 foods, made from the spreadsheet by a script. Don't edit it by hand.
- `portions.json`: common portions, written by hand. Its weights aren't from CoFID. Each names its own published source.

## Changes made to the data

`foods.json` is adapted from CoFID:

- Only the code, name, unit (from the food group), energy, protein, carbohydrate, fat, saturated fat, total sugars, AOAC fibre, sodium and alcohol are kept.
- Sodium is turned into salt (mg × 2.5 ÷ 1000, in grams).
- `Tr` (a trace) is kept. `N` and blank cells are both `null`, meaning unknown.
- Alcohol is CoFID's own figure in grams, per 100g, or per 100ml for alcoholic drinks. A trace is `Tr`, and the 992 foods with a blank cell are `null`.
- CoFID has no figures for caffeine, so `foods.json` has none, and it's unknown for every CoFID food.
- Alcoholic drinks are marked as per 100ml, and everything else as per 100g.
- Floating-point noise is removed, so `4.5999999999999996` is `4.6`.
- CoFID gives the code `13-669` to two foods. They're `13-669-aubergine` and `13-669-watercress`.

## Make `foods.json` again

Download the [2021 spreadsheet](https://assets.publishing.service.gov.uk/media/60538b91e90e07527df82ae4/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx) (not the separate "old foods" file), then from the root of the repo run:

```sh
bun run data:cofid path/to/the-spreadsheet.xlsx
```

Don't commit the spreadsheet. The same spreadsheet always gives the same file. The one used has this SHA-256:

```
436e9445ef2adb2a75f3d7edd51302de3adad25385f9795fc94ba58bd030e97d
```

## Add a portion

Add an entry to `portions.json` with the food's `code` and name, the weight in grams, a `source` link and a `quote` of what it says there. The weight has to be of the food as CoFID describes it: a banana without its skin, an egg without its shell. The data is built into the app, so it's picked up when you next restart `bun run dev`, or rebuild.
