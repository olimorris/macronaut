---
date: 2026-12-28
topics: ["deployment"]
paths: ["Dockerfile", ".dockerignore", "vite.config.ts"]
---

# The build reads the commit from .git, which is never in the final image

## Context

People want to see which version and commit their server runs. They update with `git pull` then `docker compose up -d --build`, and nothing else, so the build has to find the commit by itself. The `node:24-slim` base has no `git`, and a zip download has no `.git`.

## Decision

- `vite.config.ts` reads the commit's hash and subject with `git`, from this folder's `.git`, and puts them in the built files with the version from `package.json`
- `.git` is in the Docker build context. Only the build stage gets it, and installs `git` to read it. It is never copied into the final image, which `docker/smoke-test.sh` checks
- A build that can't read a commit still succeeds, and shows only the version. That covers a zip download, and a Docker build in a git worktree, whose `.git` points outside the folder

## Alternatives rejected

- **A build argument**: someone would have to set it on each update, in the command or in `.env`, and people update with `git pull` then `docker compose up -d --build`, and nothing else
- **Reading the files in `.git` without `git`**: a clone keeps its commits packed, and reading those means writing part of git ourselves
- **`COPY .git` on its own in the Dockerfile**: the build would fail where there's no `.git`

## Consequences

- The build context is bigger by the repo's history
- A change to anything in `.git` makes the next Docker build run the app's build again
- The final image must go on copying only what it names. A `COPY . .` there would ship the repo's history
