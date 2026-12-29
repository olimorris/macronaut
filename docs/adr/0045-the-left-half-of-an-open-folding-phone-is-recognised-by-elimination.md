---
date: 2026-12-27
topics: ["layout"]
paths: ["src/app.html", "src/app.css", "src/routes/+layout.svelte", "src/lib/ui/SideColumn.svelte", "src/lib/ui/Panel.svelte", "src/lib/ui/Message.svelte"]
amends: [24]
amended_by: [59]
---

# The left half of an open folding phone is recognised by elimination and has its strip on the left

## Context

[0024](0024-folding-phone-layouts-are-chosen-from-the-space-and-safe-areas-never-the-model.md) was written before a folding phone could be tested on. One has now been measured: an iPhone Duo, open on its side, with Macronaut opened from the home screen and sharing the screen with another app.

| Half  | Page      | Top | Right | Bottom | Left |
| ----- | --------- | --- | ----- | ------ | ---- |
| Left  | 469 x 669 | 0   | 0     | 34     | 0    |
| Right | 469 x 669 | 0   | 84    | 34     | 0    |

By 0024's table, the right half gets the `column` layout and the left half gets the ordinary phone layout. Both should look and work like the closed phone, with the navigation strip on the outer edge. iOS makes no room for a strip in the left half, and `window.screenX` (0) and `screen` (466 x 678) are the same in both.

## Decision

The left half is recognised by not being anything else, and Macronaut makes its own room for the strip there. The page is the left half when all of these are true:

- It's the installed app: `navigator.standalone`, or `display-mode: standalone`
- It's 441 to 599px wide. An ordinary iPhone held upright is at most 440px
- It's 500 to 720px tall. An iPhone wide enough to match is over 900px. No limit has been measured, so 720px is a choice that leaves room above 669px
- The top, left and right safe areas are 0, and the bottom one is above 0

It then gets `data-layout="column"`, and `data-side="left"` on `<html>` as well. CSS moves the same elements, so the links keep their order for screen readers and the Tab key.

While a field has the focus in the left half, the bottom safe area going to 0 changes nothing, because that's the on-screen keyboard. A right-hand safe area still moves the strip to the right.

This changes two of 0024's rules, and the rest still apply:

- Its layout table: `column` is also the left half, which has no right-hand safe area
- The navigation is always in the right-hand safe area: in the left half it's on the left, in room of its own

## Alternatives rejected

- **`window.screenX` or the screen's size**: they're the same in both halves
- **The phone's model or user agent**: 0024's reasons still hold, and neither says which half the app is in
- **A `data-layout` value of its own**: every `column` style would have to name it too, and a missed one would only show in the left half
- **Leaving the left half with the phone layout**: the navigation would change each time the app swapped halves

## Consequences

- Any other installed app window with that size and those safe areas gets the strip on the left too
- A Safari tab in the left half keeps the phone layout
- A folding phone with halves of another size, or a version of iOS that reports other safe areas, gets the phone layout in the left half until these limits are changed
- A new style that makes room for the strip on the right needs its mirror for `data-side="left"`
