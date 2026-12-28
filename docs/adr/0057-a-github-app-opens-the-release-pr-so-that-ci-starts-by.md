---
date: 2026-12-28
topics: ["deployment"]
paths: [".github/workflows/release.yml"]
amends: [47]
---

# A GitHub App opens the release PR, so that CI starts by itself

## Context

release-please opened the release PR with the built-in `GITHUB_TOKEN` (0047). GitHub holds back CI on such a PR until someone approves it, so the user had to approve it each time the PR changed.

## Decision

- The `release-pr` job gets a short-lived token from a GitHub App and gives it to release-please, so CI starts by itself. The app is installed on this repo only, with write access to contents, pull requests and issues
- The `release`, `image` and `publish` jobs keep using `GITHUB_TOKEN`, so a problem with the app can't stop a release's image
- This replaces the consequence in 0047 that CI on the release PR waits for the user to approve it. The rest of 0047 still applies, including that only the user merges the release PR

## Alternatives rejected

- **A personal access token**: it acts as the user and lasts until it expires or is revoked. The app's token is short-lived and has only the app's permissions
- **Approving CI by hand**: it's needed again every time more work merges

## Consequences

- There's a private key to look after. `docs/development.md` says how to replace it
- If the app or its key stops working, the release PR isn't opened or updated until it's fixed
