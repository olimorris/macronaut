---
date: 2026-12-27
topics: [log, layout]
paths:
  - 'src/lib/ui/Bowl.svelte'
  - 'src/lib/ui/DaySummary.svelte'
  - 'src/lib/ui/MacroBar.svelte'
  - 'src/lib/ui/WeekChart.svelte'
amends: [32]
amended_by: [43, 46]
---

# An incomplete total shows a + explained once, and stripes mean over a target

## Context

A food can have unknown values, and an unknown value is never counted as 0 without saying so. The day summary used to put the word "incomplete" beside each total, which is long for a small tile and doesn't say which way the number is out. The chart striped its incomplete days, while nothing marked a total over its target. `docs/mockups/v2` uses stripes for that instead.

## Decision

**An incomplete total**

- In the day summary, it has a + after it, such as `85+`, and screen readers hear "or more". This covers the macros, the other nutrients and the 7 day average
- A total where every value is unknown is `0+`, never a plain 0
- The bowl uses words: "at most" for calories left, and "at least" for calories eaten or over
- While any of these show, the page explains the + once, where it's visible with More nutrients closed. The explanation is general, because the page isn't sent enough to count the foods for every nutrient
- On the chart, an incomplete day has a + by its letter, and is read out as "at least"

**Over a target**

- Stripes mean over a target, and nothing else. The bowl stripes the share that's over, and a macro stripes its whole bar
- The words always say it too, such as "240 kcal over 2,400" or "50 g over"

**Changes to 0032**

- This replaces how [0032](0032-alcohol-and-caffeine-are-nutrients-whose-gaps-are-shown-quietly.md) words alcohol and caffeine in the day view. They have a + like the rest, in place of "Unknown" and a line of their own. The rest of 0032 still applies, including how recipes and the MCP tools word them

A meal's own total still says "incomplete", and so does everything outside the day summary.

## Alternatives rejected

- **"Incomplete" beside each number**: it doesn't fit the tiles, and it doesn't say that the real total can only be higher
- **A + with no explanation**: nobody would know what it means
- **A + after calories left**: the real number is lower, so a + would say the opposite
- **Leaving stripes on the chart's incomplete days**: the same pattern would mean two things on one page
- **Showing over a target by colour alone**: not everyone can tell the colours apart

## Consequences

- Caffeine is missing from most foods, so the + and its explanation show on most days
- A new total in the day summary needs the +, and has to be counted when deciding whether to explain it
- Stripes can't be used for anything else on Today
