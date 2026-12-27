## Decisions

Architecture decisions live in `docs/adr/`. Before planning or changing code, run `python3 docs/adr/adr.py find <paths you'll change>` and read the records that bear on the change. For a change to a screen, add the `layout` topic to that command, because its rules reach more files than its paths list.

Keep to the decisions unless the user asks for something different.

When you make a decision that's expensive to reverse, or replace an earlier one, record it in the same PR with `python3 docs/adr/adr.py new` (see `new --help`), then run `python3 docs/adr/adr.py check`.
