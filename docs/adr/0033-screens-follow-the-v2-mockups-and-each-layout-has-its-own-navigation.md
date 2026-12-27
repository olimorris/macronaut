---
date: 2026-12-26
topics: [layout]
paths:
  - 'src/app.css'
  - 'src/routes/+layout.svelte'
  - 'src/lib/ui/navigation.ts'
  - 'src/lib/ui/NavLinks.svelte'
  - 'src/lib/ui/Sidebar.svelte'
  - 'src/lib/ui/BottomBar.svelte'
  - 'src/lib/ui/SideColumn.svelte'
  - 'static/manifest.webmanifest'
amended_by: [37]
---

# Screens follow the v2 mockups, and each layout has its own navigation

## Context

The first screens came from mockups that have been replaced by `docs/mockups/v2`, which is kept out of git. Those cover 61 screens and states, and several tasks build them at the same time. [0003](0003-screens-are-built-from-shared-tokens-and-components.md) says where colours and parts live, but not which ones, or what the navigation holds.

## Decision

This adds to [0003](0003-screens-are-built-from-shared-tokens-and-components.md), and all of it still applies.

**The look**

- `docs/mockups/v2` is the reference for how a screen looks. Its README has every colour, size and part. Its code isn't copied
- A colour token is `--color-` and the README's name, such as `--color-main` for `--main`, with the README's light and dark values
- The names from before, such as `--color-accent` and `--font-display`, point at the new values until no screen uses them. New code doesn't use them
- All text is in DM Sans, from `@fontsource-variable/dm-sans`
- Coral (`--color-add`) is for the main button on a screen and for Add food, and nothing else. The main colour is green in light and violet in dark

**The navigation**

| Where                                                 | Links, in order                                   |
| ----------------------------------------------------- | ------------------------------------------------- |
| Bottom bar: phone, and folding phone upright          | Today, Foods, Add food, Scan, Settings            |
| Side strip: folding phone closed, or open on its side | Today, Scan, Add food                             |
| Sidebar: desktop                                      | Add food, Today, Foods, Recipes, Weight, Settings |

- `src/lib/ui/navigation.ts` has the one list of links, and the order of each place. A link is the same on every page that has the place
- Scan stays where it is without a connection, crossed out, and says it needs one
- Where the side strip shows, Settings is a button beside the date
- Saved meals is reached from Add food, and so is Recipes on a phone

## Alternatives rejected

- **The mockups' own names for tokens, without `--color-`**: `--text`, `--line` and `--bar` don't say they're colours, and there are sizes for text and lines too
- **Replacing the old names everywhere at once**: every screen is about to be rebuilt by its own task, and they would all have clashed with it
- **Scan only on Today, and hidden without a connection, as before**: the links moved about as someone went from page to page
- **Settings in the side strip**: there's no room for a fourth button below the clock and camera

## Consequences

- A new page isn't in the navigation unless one of the three orders names it
- The two themes have different main colours, so a picture or a drawn icon has to work with both
- DM Sans has no fixed-width numbers, so columns of numbers are aligned to the right
- The old names have to be deleted once the last screen has moved off them
