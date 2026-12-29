---
date: 2026-12-29
topics: ["layout"]
paths: ["src/app.html"]
amends: [45]
---

# Losing the right-hand safe area at the same width while typing means a move to the left half

## Context

[0045](0045-the-left-half-of-an-open-folding-phone-is-recognised-by-elimination.md) recognises the left half by a bottom safe area above 0, and while a field has the focus it treats a shorter page or a lost bottom safe area as the on-screen keyboard. So an app moved from the right half to the left while typing could keep its strip on the right, or get the ordinary phone layout, until the keyboard closed.

Nobody has measured a real folding phone with the keyboard open. This rests on the unmeasured assumption that the keyboard leaves the right-hand safe area alone.

## Decision

While a field has the focus and the width is unchanged, losing the right-hand safe area means the app has moved to the left half, even with a bottom safe area of 0 or a shortened page. All of these must be true:

- The layout showing is `column` with its strip on the right
- The top, right and left safe areas are now 0
- It's the installed app
- The page is as wide as the left half, and was as tall as one before the keyboard opened

It then keeps `data-layout="column"`, gets `data-side="left"`, and keeps the page size it had before the keyboard.

This adds an exception to 0045's rule that the left half has a bottom safe area above 0.

## Alternatives rejected

- **Waiting for the keyboard to close**: the strip stays on the wrong side, or the navigation changes, while someone is typing

## Consequences

- If a keyboard does remove the right-hand safe area on some device, opening it in the right half would wrongly move the strip to the left
