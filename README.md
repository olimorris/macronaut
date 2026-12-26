# Macronaut

A self-hosted nutrition and calorie tracker, to be installed with Docker.

**In development.** So far it's an empty app: one page showing its name. There's no tracking or Docker image yet.

## Run it locally

You need [Node](https://nodejs.org) 24 or later and [Bun](https://bun.sh) (the version in `packageManager` in `package.json`).

```sh
bun install
bun run dev
```

Then open the address it prints, usually <http://localhost:5173>.

To run the built app instead:

```sh
bun run build
node build
```

It serves on <http://localhost:3000>.

## Checks

```sh
bun run check   # types
bun run lint    # formatting and lint rules (`bun run format` fixes formatting)
bun run test
bun run build
```
