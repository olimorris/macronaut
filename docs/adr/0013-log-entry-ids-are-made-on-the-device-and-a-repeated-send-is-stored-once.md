---
date: 2026-12-26
topics: [log, offline]
paths:
  - 'src/lib/server/log/**'
  - 'src/lib/ui/sender.ts'
  - 'src/lib/ui/log.svelte.ts'
  - 'src/routes/add/**'
amended_by: [31, 39]
---

# Log entry IDs are made on the device, and a repeated send is stored once

## Context

A phone can send an entry, lose the connection before the answer comes back, and not know whether it was saved. Sending it again mustn't log the food twice. Offline logging, which is still to come, will queue adds on the device and send them later, perhaps more than once, so it will rely on this.

## Decision

- Whoever adds a log entry makes its ID, a UUID, before sending it. That includes each entry of a copied meal
- A retry sends the same ID. The browser keeps the ID of an add until the server answers it, so pressing the button again after a failure is a retry too
- The log module keeps the first entry saved with an ID, ignores later ones, and reports success for both
- Removing an entry that's already gone is also a success

## Alternatives rejected

- **The server making the ID**: it can't tell a retry from a second helping
- **Refusing a repeat with an error**: the device would have to treat one error as success
- **Treating entries with the same food, amount and time as repeats**: people do log the same thing twice
- **Overwriting with the latest send**: a late retry would undo a change made since the first one

## Consequences

- A new way of adding entries has to take the ID from its caller
- A retry that arrives after its entry has been removed saves it again
- The browser only keeps unanswered IDs while the page is open. A queue that outlasts it has to store them
