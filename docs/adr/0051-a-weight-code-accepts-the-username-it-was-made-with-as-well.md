---
date: 2026-12-28
topics: [weight, sign-in]
paths:
  - 'src/lib/server/keys/weight-codes.ts'
  - 'src/lib/server/auth/accounts.ts'
  - 'src/routes/settings/username/**'
  - 'src/routes/api/weight/**'
amends: [31]
---

# A weight code accepts the username it was made with as well as the current one

## Context

People can change their username. A scale's service, such as IFTTT, sends a username with its weight code, and goes on sending the old one after a rename. [0031](0031-scales-send-weights-with-their-own-code-and-a-repeated-reading-is-saved-once.md) compared it with the current username only, so every weight would be refused and nobody would be told.

Sessions, connected apps, keys and food waiting on a device all go by the account's ID, so a rename doesn't affect them.

## Decision

- Each weight code keeps the username its owner had when it was made, with case ignored
- `/api/weight` accepts a code with that username or the owner's current one, and no other. Someone who goes from Ann to Beth to Cara can use a code made as Ann with Ann or Cara, but not Beth
- Codes from before this keep the username their owner had when the database was upgraded
- An old username is free for someone else to take

This changes one rule of 0031: the username sent with a code no longer has to be the current one. The rest stays, including that an email isn't accepted and that every wrong username or code gets the same 401.

## Alternatives rejected

- **Only the current username**: a rename would stop the scale without a word
- **Ending weight codes on a rename**: the scale would stop just the same, and need setting up again
- **Only the code, with no username**: 0031 asks for the username as a second thing to know, so that a code found on its own isn't enough
- **Every username the person has had**: it needs a history of names, for a name that was only sent if someone typed it into the service between two renames

## Consequences

- Nothing has to change in IFTTT after a rename
- Someone else can take an old username that a code still accepts. That's safe, because a code belongs to one account and only ever adds weights to that one
- The database keeps an old username for as long as a code made with it lasts
- Someone who updated the service to a name in between has to update it again after the next rename
- Anything new that a service sends a username to needs the same care. What goes by the account's ID doesn't
