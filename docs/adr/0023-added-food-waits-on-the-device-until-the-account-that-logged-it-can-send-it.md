---
date: 2026-12-26
topics: [offline, log]
paths:
  - 'src/lib/offline/**'
  - 'src/lib/server/log/**'
  - 'src/lib/ui/log.svelte.ts'
  - 'src/routes/add/**'
  - 'src/routes/meals/**'
  - 'src/routes/api/entries/**'
  - 'src/routes/api/lists/**'
amends: [20, 16]
amended_by: [39, 40]
---

# Added food waits on the device until the account that logged it can send it

## Context

People log food where there's no signal, or when their server is down. The answer to a send can be lost, the app can close at any moment, and the session that sends an entry may not be the one that logged it. This builds on two decisions:

- [0013](0013-log-entry-ids-are-made-on-the-device-and-a-repeated-send-is-stored-once.md) has the device make each entry's ID, and stores a repeat once. It left keeping unanswered IDs to a queue
- [0020](0020-the-last-7-days-are-kept-on-the-device-for-one-account-at-a-time.md) keeps days on the device, removes them when the account changes, and says where a queue would go

## Decision

**What's kept**

- Often-logged foods and saved meals are saved on the device with their IDs before the first send, online too. There's one path, so a connection that drops halfway needs nothing special
- They're in a database of their own, `macronaut-waiting`. Only `src/lib/offline/queue.ts` touches it. Clearing the saved days doesn't
- An entry holds the account, day, meal, food and amount, or the typed-in values, and what to show meanwhile. A saved meal becomes one entry for each food, with no link back to the meal
- This changes [0016](0016-saved-meals-link-to-foods-and-are-private.md): the app sends each food of a saved meal separately, so its "Logging is all or nothing" no longer holds there, and part of a meal can save
- The database's version never changes, and fields are only ever added. Other versions of the app may have written what's there
- Any other add still goes straight to the server through the actions on `/add`

**What can be added offline**

- `/api/lists` sends the often-logged foods and saved meals. They're kept in 0020's database, so they go when the days do, and carry the owner's change count
- A page saves them, not the service worker. This changes 0020's rule that pages only read. The write is refused if the owner has changed, by the same check in the same transaction

**Sending**

- The open page sends, one entry at a time, to `/api/entries`: when the app opens or comes to the front, when the connection returns, and after an add. One tab sends at once
- Only a 422 from Macronaut itself is a refusal. After anything else, such as a 5xx, a timeout, a redirect or a proxy's page, the entry goes on waiting
- The server checks whether the ID is stored before it looks up the food, which may have been deleted since. The `add` action does too
- A sent entry is kept, without its label, until the days on the device are newer than the answer

**Removing**

- An entry that was never sent is just deleted. After a first send the server may have it, so it's hidden and a delete is sent, in the same queue

**Whose they are**

- Each request names the account that logged the entry. If it isn't the one signed in, the server changes nothing and answers 409, and the entry waits for its owner. The page filters by account too, but isn't trusted to
- The session ending leaves the queue alone. Signing out asks first, and clears that person's entries only once the server has signed them out

## Alternatives rejected

- **Sending from the service worker with Background Sync**: Safari doesn't have it, so iPhones would need this path anyway
- **Keeping the queue with the saved days**: those are thrown away when the format or the account changes, and nothing else has these entries
- **Queueing only after a send fails**: the app could close before it finds out
- **Queueing each request as it was sent**: a saved meal can change before it's sent, and an update could change what the server accepts
- **Sending every entry in one request**: one that the server fails on would hold up the rest
- **Checking the account only on the page**: another tab can change the session between the check and the send
- **Clearing the queue when the session ends**: the person didn't ask for that, and would lose what they logged
- **Dropping an entry as soon as it's sent**: if the connection went before the days were saved again, it would vanish from Today

## Consequences

- Entries wait for as long as the app stays closed
- Nutrition is worked out when the entry arrives, so it can differ slightly from what was shown
- `/api/entries` has to go on accepting what older versions of the app saved
- A send that reaches the server after its own removal would store the entry again. The page waits for a send to finish or time out before it removes the entry, which makes that unlikely
- The chart leaves out an entry on another day if the day's total might already have it
