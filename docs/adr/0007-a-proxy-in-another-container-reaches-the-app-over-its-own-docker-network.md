---
date: 2026-12-26
topics: [deployment]
paths:
  - 'compose*.yaml'
  - '.env.example'
amends: [4]
---

# A proxy in another container reaches the app over that proxy's Docker network

## Context

Many people already run Caddy or another proxy in Docker. [0004](0004-self-hosters-install-with-docker-compose-behind-an-optional-caddy.md) publishes the app on loopback when Caddy is left out, which another container can't reach.

## Decision

- `compose.proxy-network.yaml`, picked with `COMPOSE_FILE`, joins the app to the existing network named in `PROXY_NETWORK`, as `macronaut`. Caddy doesn't start and no port is published
- The network is external: compose never creates or removes it, and a wrong name stops `docker compose up`

This adds to 0004, and replaces its consequence that a proxy in a container can't reach the app without changing the compose setup. A proxy on another machine still can't.

## Alternatives rejected

- **Publishing the port on every address**: it would open the app to anyone who can reach the box, without HTTPS
- **Having the person connect their proxy to Macronaut's network**: it means changing their proxy's setup, and the connection is lost when its container is recreated unless they edit its compose file
- **Compose creating the network**: a mistyped name would make a new, empty network and the proxy would fail with no clear reason

## Consequences

- Every container on the shared network can reach the app directly and fake a proxy header
- Compose also gives the app the alias `app`, its service name, on the shared network
