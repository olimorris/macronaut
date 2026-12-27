---
date: 2026-12-26
topics: [log]
paths:
  - 'src/lib/server/log/**'
  - 'src/lib/server/goals/**'
  - 'src/lib/ui/time-zone.ts'
  - 'src/lib/ui/TimeZone.svelte'
---

# Log entries go through one module, and today follows the person's time zone

## Context

The Today screen reads and changes log entries, and Add food and MCP will write them too. Each needs the same rules about whose entry it is and how its values scale. The server is often in another time zone from the person, and MCP has no browser to ask (see 0002 for the tables).

## Decision

**The log module**

- `src/lib/server/log/` is the one place that reads and writes log entries. Pages and other callers don't query the log tables
- It knows nothing about pages or requests. Callers pass in the user and the day
- Every read and write is limited to that user, so another person's entry ID finds nothing

**Today**

- The browser reports its IANA time zone in the `time-zone` cookie
- `todayFor` in `src/lib/server/goals/today.ts` is the one place that works out a person's today. It saves the reported zone on their account, and uses the saved one when none is reported
- Until any zone has been reported, today is UTC's
- A day is stored as a plain date, YYYY-MM-DD, and doesn't move when the person does

## Alternatives rejected

- **Each page querying the log tables**: the owner check and the scaling rules would be repeated, and could be forgotten
- **The server's time zone**: the day would change at the wrong time for anyone elsewhere
- **A time zone chosen in settings**: the browser already knows it, and it would be wrong after travelling
- **Only the cookie, with nothing saved**: callers without a browser couldn't work out the day

## Consequences

- On someone's first visit, a page can show UTC's date until the browser has reported its zone and the page has loaded again
- With devices in different zones, a caller without a browser gets the zone of whichever was used last
- Saving a goal removes any goal that starts after today, which only travelling west can leave behind
