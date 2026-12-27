---
date: 2026-12-26
topics: [layout]
paths:
  - 'src/app.css'
  - 'src/app.html'
  - 'src/lib/ui/navigation.ts'
  - 'src/lib/ui/appearance.ts'
  - 'src/routes/**/+page.svelte'
---

# Screens are built from the shared tokens and components in src/lib/ui/

## Context

Every screen comes from mockups that repeat the same colours, type and parts, in light and dark, on phone and desktop. Macronaut is self-hosted, so a page shouldn't depend on anyone else's server.

## Decision

- Colours, type, spacing and corner shapes are tokens in `src/app.css`. Each colour is defined once, for both themes. Components use the tokens, not their own values for colour. The logo is the exception
- Screens are built from the shared components in `src/lib/ui/`
- Navigation links come from one list, `src/lib/ui/navigation.ts`
- The Appearance choice (Light, Dark or Match device) is stored on the device, and applied before the first paint
- Fonts ship with the app, so loading a page makes no request to another host

## Alternatives rejected

- **Colours and parts written into each screen, as in the mockups**: the themes and screens would drift apart
- **Fonts from Google Fonts, as the mockups do**: every page load would call another host
- **Storing the theme on the server**: there's no sign-in, and the choice is about one device

## Consequences

- A new colour is added as a token with both its light and dark values
- A new page is linked by adding an entry to the navigation list
- The theme follows a choice only on the device where it was made
- The server can't know the choice, so the Appearance switch shows its selection once the page has loaded
