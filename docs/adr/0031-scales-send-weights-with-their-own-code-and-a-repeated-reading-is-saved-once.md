---
date: 2026-12-26
topics: [weight, sign-in]
paths:
  - 'src/routes/api/weight/**'
  - 'src/lib/server/keys/weight-codes.ts'
  - 'src/lib/server/weight/**'
  - 'src/lib/server/auth/limits.ts'
  - 'src/lib/server/auth/reset.ts'
  - 'src/routes/settings/connections/**'
  - 'src/hooks.server.ts'
amends: [6, 13, 17]
amended_by: [51]
---

# Scales send weights with their own code, and a repeated reading is saved once

## Context

People want a weight from their scale to appear without typing it. Withings scales reach other services through IFTTT, which can send a JSON request to any public address. It can't sign in, it keeps whatever secret it's given, and it may send the same reading twice. IFTTT's pages don't say for certain how it writes a time.

## Decision

**The code**

- `POST /api/weight` takes one weight, with a username and a weight code. A session cookie doesn't replace the code
- A weight code can only add weights. It's apart from the keys in [0017](0017-tools-that-cant-sign-in-use-keys-and-a-new-password-ends-every-connection-and-key.md): it has its own table, a `/mcp` key doesn't work here, and a weight code doesn't work at `/mcp`
- It's made, hashed, shown once, listed and ended as keys are. Making one needs the password, and a 2FA code if 2FA is on. A person can have several
- The username is needed too, so a code that's found on its own isn't enough. An email isn't accepted in its place
- The code goes in the `Authorization` header, because URLs end up in logs. The username goes in the body, because it can have characters that a header can't carry
- Every wrong username or code gets the same 401. No reply has any of the person's data

**Wrong attempts**

- They're counted by visitor address only, with the existing limit of 20 and its waits, and apart from sign-in's counts
- A right code takes its own attempt back, even if the weight is then refused. Earlier wrong ones still count

**The reading**

- A time with an offset is changed to the person's saved time zone, from `todayFor`, or UTC if there's none. A time without one is kept as written. ISO 8601 and IFTTT's `July 8, 2020 at 04:17AM` are both read
- The weight's ID is worked out from the person, the moment as it was sent and the kg. If that ID is there already, nothing is saved and the reply is the same success
- Weights from 20 to 500 kg are accepted. That applies only here, not to typed weights

**What this changes**

- [0006](0006-people-sign-in-with-a-password-and-every-route-is-closed-unless-listed.md): the public list gains `/api/weight`. It's the first path under `/api/` that's open without a session
- [0013](0013-log-entry-ids-are-made-on-the-device-and-a-repeated-send-is-stored-once.md): the sender doesn't make the ID here, because IFTTT has none to give. A weight with the same time and value is treated as a repeat, which 0013 rejects for food
- [0017](0017-tools-that-cant-sign-in-use-keys-and-a-new-password-ends-every-connection-and-key.md): a password reset now ends weight codes too, and the Connections page lists them
- [0025](0025-weights-go-through-one-module-are-saved-in-kg-and-the-unit-only-affects-whats-shown.md): still holds. This is the device it expected

## Alternatives rejected

- **A new scope on `/mcp` keys**: a key pasted into IFTTT could then be one that also reads the log. Every place that opens a key would have to remember to check
- **The code in the URL**: IFTTT allows other headers, so there's no need for it
- **Only the code, with no username**: it would work, since a code belongs to one person. The username was asked for as a second thing to know
- **Counting wrong attempts by username**: anyone who knows a username could stop that person's weights. The code has 256 random bits, so guessing it isn't a risk that count would lower
- **Sharing sign-in's count**: without `ADDRESS_HEADER` behind a proxy, a wrong code left in IFTTT would keep everyone on a new device from signing in
- **Comparing the saved date, time and kg to find a repeat**: they have no seconds, and depend on the time zone the person had when it arrived. A unique index on them would also refuse typed weights
- **Making the time optional**: a repeat couldn't be told from a new reading

## Consequences

- IFTTT and Withings see the weights, and IFTTT holds the code. Someone who gets it and the username can add false weights, but can't read any
- A reading sent again after it was deleted is saved again, as in 0013. One that was corrected keeps the correction, because its ID hasn't changed
- The same reading sent once with an offset and once without is saved twice
- The derived IDs can't change form, or a reading sent before the change would no longer be recognised
- If `ADDRESS_HEADER` isn't set behind a proxy, everyone shares one count, as they do for sign-in
- `weight-codes.ts` is part of the reset command, so it has the same import rules as `keys.ts`
