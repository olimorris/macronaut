---
date: 2026-12-26
topics: [stack]
paths:
  - 'package.json'
  - 'vite.config.ts'
  - 'tsconfig.json'
---

# Macronaut is a TypeScript SvelteKit app, built with Bun and run on Node

## Context

Macronaut is a self-hosted nutrition and calorie tracker that people install with Docker. Every later piece of work builds on the choice of language, framework and tooling.

## Decision

- The app is written in TypeScript with `strict` on
- It's a SvelteKit app using `@sveltejs/adapter-node`, so it can run as one Node server in a single Docker container
- Bun installs packages and runs scripts. `packageManager` in `package.json` pins its version
- Node runs the built app (`node build`)

## Alternatives rejected

- **Another language or framework, such as Rails or Django** (reasons written down on 2026-12-27, after the choice was made):
  - Most of the hard work happens in the browser: logging offline, scanning barcodes, dragging, swiping and the folding phone layouts. With Rails or Django that would still be JavaScript or TypeScript, so there would be two languages
  - The browser and server can share code, such as how nutrition is added up, so they're less likely to disagree
- **npm, pnpm or Yarn for packages and scripts**: the reason isn't known
- **Running the app on Bun**: the reason isn't known
- **TypeScript 7**: `typescript-eslint` only supports TypeScript below 6.1, so the app stays on 6.0 for now

## Consequences

- Contributors need both Bun and Node installed
- Code that runs in the app must work on Node, so it can't rely on Bun-only APIs
- Moving to TypeScript 7 waits for `typescript-eslint` to support it
- Sign-in is the app's own security code to look after. Django includes accounts and an admin site, and Rails can generate basic sign-in
- SvelteKit changes faster than Rails or Django, which are older
