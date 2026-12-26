---
date: 2026-12-26
topics: [database, time]
paths:
  [
    'src/lib/server/weight/**',
    'src/lib/ui/weight.ts',
    'src/lib/ui/WeightChart.svelte',
    'src/routes/weight/**'
  ]
---

# Weights go through one module, are saved in kg, and the unit only affects what's shown

## Context

People type in their weight, and each picks kg, pounds, or stone and pounds. A scale will send weights later, and Claude will read them. All of these need the same rules about whose weight it is, and which one is the latest. A weight shown in another unit is rounded, so saving what's on screen would slowly change it.

## Decision

**The module**

- `src/lib/server/weight/` is the one place that reads and writes weights, and the unit each person picked
- It works like the log module: it knows nothing about pages or requests, callers pass in the user, and another person's weight ID finds nothing

**What's saved**

- The weight is in kg, as a decimal number that isn't rounded
- The date and time are the person's own, where they were: `YYYY-MM-DD` and `HH:MM`, with no time zone. They don't move when the person does
- Each weight says whether it was typed in or sent by a device. Correcting one doesn't change that
- The latest weight is the one with the latest date and time. If two have the same minute, it's the one added last

**The unit**

- It's a column on `users`, and only affects what's shown and typed in. Changing it changes no weight
- A form sends the unit its fields were in, so a page opened before the unit changed is still read correctly
- A form also sends what each weight field showed. If the fields still say that, the saved weight is left alone
- Stone and pounds are rounded to a tenth of a pound before they're split, so 14 lb never shows

## Alternatives rejected

- **Saving the moment in UTC**: a weight taken late in the evening could move to another day after travelling
- **Saving the weight in the unit it was typed in**: everything that reads weights would have to convert them, and a person's weights could be in several units
- **Rounding to what's shown before saving**: opening a weight in another unit and saving it would change it
- **A CHECK on the unit's column**: drizzle-kit would rebuild `users` to add it, with SQL that has to be fixed by hand

## Consequences

- A device that sends a UTC time needs it changed to the person's local time before it's saved
- Weights taken in different time zones are put in order by local time, which can differ from the order they were taken in
- A saved time has no seconds
- Today's data includes the latest weight, so what devices keep changed format (see [0020](0020-the-last-7-days-are-kept-on-the-device-for-one-account-at-a-time.md))
