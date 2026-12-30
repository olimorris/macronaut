---
date: 2026-12-26
topics: [offline, sign-in]
paths:
  - 'src/service-worker/**'
  - 'src/lib/offline/**'
  - 'src/lib/server/offline/**'
  - 'src/routes/api/days/**'
  - 'src/routes/offline/**'
  - 'src/hooks.server.ts'
  - 'vite.config.ts'
amends: [6]
amended_by: [23, 63]
---

# The last 7 days are kept on the device, for one account at a time

## Context

People look at their log where there's no signal, and a home server is sometimes down. What they eat is private, a device can be shared, and every route needs sign-in (see [0006](0006-people-sign-in-with-a-password-and-every-route-is-closed-unless-listed.md)). Adding food offline comes later.

## Decision

**What's kept, and where**

- The 7 days ending on the person's today, in full, in IndexedDB. `/api/days` sends them, and the service worker saves them each time Today loads
- `src/lib/offline/store.ts` is the only code that touches them. The service worker writes and pages only read
- The app's built files, everything in `static/`, and one empty page, in a cache for each version. These are the same for everyone

**What the service worker may cache**

- Only what's in that list. It never stores a reply to a page, so a new route is safe without doing anything
- Pages always come from the network first. If there's no connection, no answer in 10 seconds, or a gateway error from a proxy, it opens the empty page. That page starts the app, which shows the saved day or says what needs a connection

**Whose days they are**

- Every reply that goes through `src/hooks.server.ts` has an `x-macronaut-account` header with the account's ID, or `none`. The service worker reads it before the page gets the reply. If it isn't the account that owns the saved days, they're removed first
- They're also removed after any redirect whose target the browser hides, such as the one after signing out, and after any reply from a sign-in form
- Each change of owner is counted in the same database. An update that started before a change is refused, in the same transaction that would have saved it
- Replies to someone who's signed in are `no-store`, so the browser's own cache doesn't outlast signing out

**Versions**

- A new service worker waits until no page is using the old one, then deletes the old files. Online, the new version's pages are used straight away
- Saved days carry a format number, `FORMAT` in `src/lib/offline/format.ts`. Another number means they're thrown away and fetched again. The database's own version doesn't change
- `/service-worker.js` is served with `no-cache`. The adapter has no option for that, so `vite.config.ts` adds it to the adapter's file list, and the build fails if it can't

**Where the queue will go**

- In `src/lib/offline/`, beside `store.ts` and in its own database. Saved days can be thrown away at any time, and queued entries can't. It has to record whose entries they are, and decide what signing out does with them. Entry IDs are already made on the device (see [0013](0013-log-entry-ids-are-made-on-the-device-and-a-repeated-send-is-stored-once.md))

**Changes to 0006**

- The public list gains `/offline`, the empty page. It's the only prerendered page. It's built with nobody signed in, so it holds nothing personal

## Alternatives rejected

- **Caching pages as they're visited**: days nobody opened would be missing, and each new page would need a decision about whether it's safe to keep
- **Saving the days from the page**: a tab could write after another had signed out, and the service worker would still have to remove them
- **Clearing the days from the Sign out button**: it misses sessions the server ended, and someone else signing in
- **Swapping to a new service worker straight away**: it would delete files that open pages still need
- **A library such as Workbox**: it caches replies by address. The rules here are about who a reply is for

## Consequences

- Changing what Today loads means raising `FORMAT`
- A redirect that has nothing to do with signing out also removes the days. The next look at Today saves them again
- A device that's offline can't know its session has ended. Its days stay until it next reaches the server
- A reply without the header, such as a proxy's own page, says nothing about who's signed in
- Links to built files are absolute, because the empty page opens at any address
- The tests build the app and run it in Google Chrome, so they need it installed
