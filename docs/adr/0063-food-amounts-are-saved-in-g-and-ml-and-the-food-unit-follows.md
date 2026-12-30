---
date: 2026-12-30
topics: ["log", "foods", "offline"]
paths: ["src/lib/ui/food-unit.ts", "src/lib/server/food-unit/**"]
amends: [20]
---

# Food amounts are saved in g and ml, and the food unit follows the country until it's picked

## Context

People in the US weigh food in ounces and pour drinks in fluid ounces. Labels, CoFID, the USDA's foods and everything already logged are in grams and millilitres. An amount shown in ounces is rounded, so saving what's on screen would slowly change it. Weights have the same problem (see [0025](0025-weights-go-through-one-module-are-saved-in-kg-and-the-unit-only-affects-whats-shown.md)).

## Decision

**What's saved**

- Amounts of food are always saved in g and ml, and never rounded to what's shown
- The unit only affects what's shown and typed in the app. Values per 100 g and per 100 ml, food forms, nutrients, the CSV export and MCP stay in g, ml and mg

**The unit**

- It's `users.food_unit`, `g` or `oz`. `oz` means ounces for a food measured in g, and US fluid ounces for one measured in ml
- Null means the person hasn't picked. It's then read as `oz` if their country is US and `g` otherwise, and never saved, so it follows the country (see [0062](0062-search-puts-a-persons-own-countrys-foods-first-among-names.md))
- `src/lib/server/food-unit/` is the one place on the server that reads and sets it

**Conversions**

- 1 oz is 28.349523125 g, the avoirdupois ounce. 1 fl oz is 29.5735 ml
- `src/lib/ui/food-unit.ts` is the one place that converts, and every screen uses it
- A form sends the unit its field was in and what the field showed. If the field still says that, the saved amount is left alone
- An amount that wasn't typed, such as a chip, a portion or the last amount, is used as its exact g or ml

**Devices**

- The unit goes to the device with the day data, as `foodUnit`

This changes [0020](0020-the-last-7-days-are-kept-on-the-device-for-one-account-at-a-time.md): `foodUnit` was added without raising `FORMAT`. Days saved before it have no unit and read as grams, which shows nothing wrongly. Raising `FORMAT` would throw them away, and someone offline straight after an update would have no days at all. Any other change to what Today loads still raises it.

## Alternatives rejected

- **Saving the amount in the unit it was typed in**: totals, the export and MCP would all have to convert, and one person's log would be in two units
- **Rounding to what's shown before saving**: opening an entry and saving it would change it
- **Setting the unit from the country when it's first read or changed**: it would fix a unit nobody picked
- **A column that isn't null, filled in by the migration**: nobody's country would move it afterwards
- **A CHECK on the column**: as in [0025](0025-weights-go-through-one-module-are-saved-in-kg-and-the-unit-only-affects-whats-shown.md), drizzle-kit would rebuild `users`

## Consequences

- A new screen that shows or takes an amount has to use `food-unit.ts`
- Small amounts read coarsely in ounces, which have one decimal: 1 g shows as "0 oz"
- Days saved on a device show the old unit until Today next loads
