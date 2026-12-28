---
date: 2026-12-28
topics: ["deployment"]
paths: ["compose*.yaml", "Caddyfile", "docker/**", ".env.example"]
amends: [4, 47]
---

# Installs download the released image, and compose files work with every image of the major version

## Context

Each release publishes a Docker image (0047), but installs still built whatever was on `main`. People should get the versions the user has released. They still clone the repo, because the compose files and the files those mount are in it. `git pull` brings those files from `main`, so they can be newer than the image they run.

## Decision

- `compose.yaml` runs `ghcr.io/olimorris/macronaut`. `MACRONAUT_VERSION` in `.env` picks the tag, and unset means `1`
- Upgrading is `git pull` then `docker compose up -d --pull always`
- Building from source stays. `build: .` is kept beside `image:`, and `docker compose up -d --build` runs the code in the folder
- **The compose files, and the files they mount, must work with every published image of the current major version.** A change that can't waits for the next major version. Otherwise a `git pull` could break an install whose image is older, such as one that stays on `1.0.0`
- No `pull_policy` is set
- This replaces two things in 0004: the rule that compose builds the image on the person's box, which 0047 had kept, and upgrading with `--build`. The rest of 0004 still applies, including that people clone the repo

## Alternatives rejected

- **Checking out the release's tag, so the files match the image exactly**: it adds a step to find the newest tag to every upgrade, and there are no tags before 1.0.0
- **Removing `build:`**: installs would fail until 1.0.0 is published, and building from source would need a compose file of its own

## Consequences

- If the image can't be downloaded and there's no local one of that name, `up` builds the folder's code under that version's name and exits 0. `docker compose pull app` does fail, so going back to an older version runs that first
- A build from source takes the release's name, such as `:1`. A plain `up -d` keeps using it, so upgrading needs `--pull always`
- Someone who builds from `main` can be ahead of the latest release. The guide tells them to switch only once a release includes what they're running
- The guide tells a download from a local build by the Compose project label on the image, which is `macronaut-smoke-test` on releases. Changing the project name in `docker/smoke-test.sh` means changing the guide
- How installs move from 1.x to 2 isn't decided
