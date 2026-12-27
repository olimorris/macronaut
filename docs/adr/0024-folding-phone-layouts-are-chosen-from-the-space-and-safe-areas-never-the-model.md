---
date: 2026-12-26
topics: [layout]
paths:
  - 'src/app.html'
  - 'src/app.css'
  - 'src/routes/+layout.svelte'
  - 'src/lib/ui/SideColumn.svelte'
  - 'src/lib/ui/BottomBar.svelte'
  - 'src/lib/ui/SplitDay.svelte'
  - 'src/lib/ui/viewport-gap.ts'
amended_by: [45]
---

# Folding phone layouts are chosen from the space and the safe areas, never the model

## Context

A folding phone can be closed, open on its side or open upright, and changes between them while someone is halfway through typing. Open on its side it's 951px wide, so width alone would give it the desktop layout and sidebar. No folding phone has been available to test on.

## Decision

The layout follows the page's size and the browser's safe areas. Never the phone's model or user agent.

| Layout         | `data-layout` | Right-hand safe area | Page                                     |
| -------------- | ------------- | -------------------- | ---------------------------------------- |
| Closed         | `column`      | Above 0              | Under 768px wide, at least 500px tall    |
| Open           | `split`       | Above 0              | At least 768px wide, at least 500px tall |
| Upright        | `upright`     | None                 | 600 to 767px wide, at least 500px tall   |
| Phone, desktop | not set       | Anything else        |                                          |

- A script in `src/app.html` sets `data-layout` on `<html>` before the first paint, and again when the size or safe area changes. CSS can't read a safe area in a media query
- A layout change is CSS only, on the same elements, so nothing reloads and nothing typed is lost
- While a field has the focus, a page that only gets shorter keeps its layout, because that's the on-screen keyboard
- `split` is wider than 768px but uses the phone's styles. Every `@media (min-width: 768px)` rule starts with `:global(:where(:root:not([data-layout='split'])))`, or the same selector without `:global` in `src/app.css`
- In `column` and `split` the navigation is a column in the right-hand safe area, with nothing above it where the clock and camera are

## Alternatives rejected

- **Detecting the model or user agent**: every new phone would need adding, browsers can hide or fake it, and it says nothing about whether the phone is open or closed
- **Media queries alone**: they can't tell a safe area, so an open phone looks the same as a small desktop window
- **Separate markup or routes for each layout**: folding would rebuild the screen and lose what was typed

## Consequences

- A desktop window narrowed to 600 to 767px gets the upright layout, and a tablet of that width does too
- If a folding phone reports no right-hand safe area, it gets the upright, phone or desktop layout for its size
- A new desktop rule without the guard shows up on an open folding phone
