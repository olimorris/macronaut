#!/bin/sh
# An empty ORIGIN stops the server starting, and an empty XFF_DEPTH breaks the address lookup.
# `ORIGIN=` in .env means the same as leaving it out.
[ -n "${ORIGIN:-}" ] || unset ORIGIN
[ -n "${XFF_DEPTH:-}" ] || unset XFF_DEPTH
exec "$@"
