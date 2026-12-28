---
date: 2026-12-27
topics: ["deployment"]
paths: [".github/workflows/release.yml", "release-please-config.json", ".release-please-manifest.json"]
amends: [4]
amended_by: [49, 57]
---

# Releases are made by merging release-please's PR, and each one publishes a Docker image

## Context

Orbit merges to `main` by itself several times a day. There were no versions, so anyone who installed Macronaut got whatever had merged last. The user wants to try the changes, then decide when other people get them.

## Decision

- release-please keeps one release PR open, with the next version and a changelog made from the commits on `main`
- Merging that PR is the release, and nothing else is. The user merges it. No workflow, agent or auto-merge setting does
- The merge creates a `v1.2.3` tag and a GitHub release, and publishes `ghcr.io/olimorris/macronaut` for x64 and arm64 as `1.2.3`, `1.2`, `1` and `latest`
- The image is built from the released commit, in the workflow run that made the release. Those four tags are published only after `docker/smoke-test.sh` passes on both kinds of machine, and they point to the images it tested
- This replaces the rule in ADR 0004 that the image isn't published. Its rule that compose builds the image on the person's box still applies, as do the rest

## Alternatives rejected

- **A release on every merge**: Orbit merges several times a day, so people would get versions the user hasn't tried
- **A personal access token, so that the tag starts a workflow of its own**: it's another secret to look after. Building in the same run works with the default token
- **`release-as` in the config to get 1.0.0**: it holds every later release at 1.0.0 until someone removes it. `initial-version` only applies before the first release

## Consequences

- PR titles are the release notes. `feat` and `fix` are listed, while `docs`, `test`, `ci` and `refactor` aren't
- With the default token, CI on the release PR waits for the user to approve it
- If publishing the image fails, only the failed jobs can be run again. A run of the whole workflow finds nothing to release
- Each release also leaves `1.2.3-amd64` and `1.2.3-arm64` tags on the registry, which the shared tags are made from
