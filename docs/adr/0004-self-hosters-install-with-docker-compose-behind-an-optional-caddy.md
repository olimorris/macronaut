---
date: 2026-12-26
topics: [deployment]
paths:
  - 'Dockerfile'
  - '.dockerignore'
  - 'compose*.yaml'
  - 'Caddyfile'
  - 'docker/**'
  - '.env.example'
amended_by: [7, 47, 49]
---

# Self-hosters install with Docker Compose, with Caddy by default and proxy headers untrusted

## Context

People install Macronaut on their own box, often without knowing the code. It needs HTTPS. Some already have a proxy or use a Cloudflare Tunnel. Sign-in will limit attempts by the visitor's address, which a proxy hides and a visitor can fake.

## Decision

- One app container runs `node build` as a non-root user. The database is on a volume
- `compose.yaml` runs the app with Caddy, which gets the certificate. The app's port isn't published
- Caddy is optional. A compose file picked with `COMPOSE_FILE` in `.env` leaves it out and publishes the app on loopback only. Another gives Caddy a Cloudflare Origin Certificate. No route needs a tracked file edited
- Proxy headers are trusted only when the self-hoster sets `ADDRESS_HEADER`, including behind the bundled Caddy. The lookup is the one built into `@sveltejs/adapter-node`
- The image isn't published. People clone the repo and compose builds it on their box

## Alternatives rejected

- **Trusting proxy headers by default**: whoever can reach the app without the proxy could fake their address
- **Caddy always on**: it would get in the way of a Cloudflare Tunnel or a proxy the person already runs
- **Our own code to read the visitor's address**: the adapter already does it
- **Publishing the image to a registry**: the reason isn't known. It was left out of the first install

## Consequences

- Upgrading is `git pull` then `docker compose up -d --build`
- Self-hosters behind Caddy have to set `ADDRESS_HEADER` to see real addresses
- A proxy in a container or on another machine can't reach the app without changing the compose setup
