# USDA data

US generic foods from the U.S. Department of Agriculture's [FoodData Central](https://fdc.nal.usda.gov/).

The data is in the public domain, published under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The USDA asks for FoodData Central to be named as the source.

Two of its datasets are used, both from the [download page](https://fdc.nal.usda.gov/download-datasets/):

- **FNDDS 2021-2023** (survey foods), with 5,432 foods.
- **Foundation Foods**, October 2026, with 424 foods.

## Files

- `foods.json`: 5,833 foods and their portions, made from the downloads by a script. Don't edit it by hand.

## Changes made to the data

`foods.json` is adapted from FoodData Central:

- Only the code, name, energy, protein, carbohydrate, fat, saturated fat, total sugars, fibre, sodium, alcohol, caffeine and portions are kept. Every value is per 100 g, drinks included.
- Each food's code is its dataset and then the number the USDA keeps between releases: `fndds-` and the FNDDS food code, or `foundation-` and the NDB number.
- **Carbs** are the USDA's "Carbohydrate, by difference" minus fibre, and never below 0, because the USDA's figure includes fibre and CoFID's doesn't. Without a fibre figure they're unknown, unless the USDA's figure is 0 (or just below it), which is 0.
- **Fibre** is nutrient 291, or else 293. **Sugars** are 269, or else 269.3.
- **Energy** is the USDA's own figure: `Energy` (208), or else Atwater specific factors (958), or else Atwater general factors (957).
- **Salt** is sodium (mg) × 2.5 ÷ 1000, in grams.
- **Alcohol** is in grams and **caffeine** in milligrams. Foundation Foods has neither, so both are unknown for its foods.
- A value the download doesn't give is `null`, meaning unknown. It's never 0.
- A Foundation food with the same name as an FNDDS food, ignoring case, is left out. That's 23 foods.
- Portions are FNDDS's only, with the USDA's names. "Quantity not specified" and any that weigh 0 g are left out.
- Floating-point noise is removed.

## Make `foods.json` again

Download the two JSON files from the [download page](https://fdc.nal.usda.gov/download-datasets/), then from the root of the repo run:

```sh
bun run data:usda path/to/FoodData_Central_survey_food_json_2024-10-31.zip path/to/FoodData_Central_foundation_food_json_2026-10-29.zip
```

Don't commit the downloads. The same downloads always give the same file. The ones used have these SHA-256s:

```
dfb06ae7ddc397ccd570b91c14b75438ab2ba39f64f22d321f61d4a52a77f3eb  FoodData_Central_survey_food_json_2024-10-31.zip
dd414cc9f1a132626bad354ef6655972c78b44aff14f16114dc899708663c579  FoodData_Central_foundation_food_json_2026-10-29.zip
```

The data is built into the app, so it's picked up when you next restart `bun run dev`, or rebuild.
