---
date: 2026-12-26
topics: [deployment]
paths:
  - 'Dockerfile'
  - 'compose*.yaml'
  - 'Caddyfile'
  - 'package.json'
  - '.env.example'
---

# Macronaut listens on port 6227 by default

## Context

Self-hosters point tunnels and proxies at Macronaut's port. So many self-hosted apps use 3000 that it often clashes.

## Decision

- The app listens on 6227 by default, in the container and with `bun run start`. `PORT` overrides it from source
- `PUBLISHED_PORT` in `.env` changes only the port published on the box. The port inside the container stays 6227, so proxies on a Docker network always use `macronaut:6227`

## Alternatives rejected

- **Keeping 3000, the adapter's default**: too many other apps use it
- **`PORT` as the Docker setting**: `PORT` is already the port the app listens on when it runs from source, so one name would mean two things

## Consequences

- An install made before this has to repoint its tunnel or proxy from 3000 to 6227 when it upgrades
