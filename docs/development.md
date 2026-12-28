# Work on Macronaut

## Run it locally

You need [Node](https://nodejs.org) 24.7 or later and [Bun](https://bun.sh) (the version in `packageManager` in `package.json`).

```sh
bun install
cp .env.example .env
bun run dev
```

`DATABASE_PATH` in `.env` is the path of the SQLite database file. The app needs it: without it, `bun run dev` answers every page with an error and `bun run start` exits. The app creates the file if it's missing, but not the folder it's in.

Then open the address it prints, usually <http://localhost:5173>. The first time, it asks you to [create the admin account](guide/install.md#create-the-admin-account). The setup code is in the terminal, and `bun run dev` prints it when you open the first page.

To run the built app instead:

```sh
bun run build
DATABASE_PATH=macronaut.db ORIGIN=http://localhost:6227 bun run start
```

It serves on <http://localhost:6227>. Set `PORT` to use another port, and change `ORIGIN` to match. Without `ORIGIN` it expects HTTPS, and refuses every form sent over plain HTTP. Use Chrome or Firefox, because Safari doesn't keep the sign-in cookie without HTTPS. Unlike `bun run dev`, `bun run start` doesn't read `.env`, so set these on the command line as above. Run it from the root of the repo, because it reads the migrations from `drizzle/`.

To retake the screenshots in the README after a design change:

```sh
bun run screenshots
```

It builds the app, fills a temporary database with a made-up week and saves the images in `docs/screenshots/`. It needs Google Chrome, as some tests do (see [Checks](#checks)).

## Version and commit

The sidebar and Settings show the version and the short hash of the commit the app was built from, after a GitHub icon that links to the repository. The version is the one in `package.json`, which only release-please changes. `vite.config.ts` reads the commit with `git` when it builds, or when `bun run dev` starts, so restart it to see a newer one.

The Docker build reads it from `.git`, which is never copied into the final image. Where no commit can be read, such as a zip download or a Docker build in a git worktree, only the icon and version show.

## Change the database

Edit `src/lib/server/db/schema.ts`, then generate a migration:

```sh
bun run db:generate --name add_something
```

Commit what it adds to `drizzle/`. The app applies new migrations when it starts, so restart `bun run dev` to get them. If the database already exists, the app first saves a copy in `backups/` next to it. `bun run dev` doesn't take nightly backups.

A new table or column also needs made-up rows in `src/lib/server/db/upgrade/rows/`, in a new file named after its migration, such as `0016_add_entry_place.sql`. Every new column needs a value in at least one row, and an `UPDATE` of an existing row is enough. Never copy rows from a real install. `bun run check:migrations` fails without them. [ADR 0002](adr/0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md#checking-that-an-install-can-upgrade) has the rest.

If main has gained a migration since you generated yours, [redo yours](adr/0002-data-lives-in-one-sqlite-database-accessed-through-drizzle.md#redoing-a-branchs-migration).

## Checks

CI runs these on every pull request, and [tests the Docker install](#test-the-docker-install) too:

```sh
bun run check                  # types
bun run lint                   # formatting and lint rules (`bun run format` fixes formatting)
git fetch origin main          # check:migrations compares with your copy of origin/main
bun run check:migrations       # migrations, and existing data survives them
python3 docs/adr/adr.py check  # decision records
bun run test
bun run build
```

Some tests run the built app in Google Chrome, in a separate headless copy with its own profile. If Chrome isn't in the usual place, set `CHROME_PATH`.

## Where code goes

- `src/routes/`: pages and endpoints
- `src/lib/server/`: server code, with a folder for each area, such as `foods` or `log`
- `src/lib/ui/`: shared components
- `src/lib/offline/`: what works without a connection
- `src/service-worker/`: the service worker

Tests sit next to the code, as `*.test.ts`.

## Pull request titles

Write them as `type: what changed`, such as `fix: limit how big the container logs can grow`. The types in use are `feat`, `fix`, `docs`, `test`, `ci`, `refactor` and `chore`. release-please builds the version and changelog from them, and [Release](#release) says what each type does.

## Decision records

Architecture decisions are recorded in [`docs/adr/`](adr/). Before changing code, find the records about the paths you'll change and read what applies:

```sh
python3 docs/adr/adr.py find <paths>
```

If you make a decision that's expensive to reverse, or replace an earlier one, record it in the same pull request with `python3 docs/adr/adr.py new`. `new --help` shows how.

## Test the Docker install

```sh
bash docker/smoke-test.sh
```

It needs Docker with Compose, ports 80, 443 and 6227 free, and the Docker socket at `/var/run/docker.sock`, which Traefik reads. It checks that the image builds and the app gets healthy, keeps its data when the container is recreated, and can be reached through Caddy over HTTPS, with `compose.no-caddy.yaml` and with `compose.proxy-network.yaml`, and that it works behind Traefik set up as the [install guide](guide/install.md) says. It also creates an account on the last release and upgrades it to your code, then signs in.

It downloads Caddy, Traefik and the last release, so Docker Hub and ghcr.io have to be reachable. It ignores `.env` and uses volumes of its own, which it deletes when it ends. CI runs it on every pull request, and the Release workflow runs it before publishing an image.

## Release

Merging to `main` doesn't release anything. [release-please](https://github.com/googleapis/release-please) keeps a PR open called `chore(main): release 1.2.3`, with the next version and its changelog. A [GitHub App](#the-github-app-that-opens-the-release-pr) opens it, so CI runs on it by itself. Merging that PR is the release.

A `fix` raises the last number, a `feat` the middle one and a breaking change (`feat!`) the first. Only changes that people using Macronaut would notice are listed, so `docs`, `test`, `ci` and `refactor` PRs aren't. If only those have merged since the last release, there's no release PR.

1. Try what's on `main`.
2. Wait for CI to pass on the release PR. It must pass before you merge. CI runs again if the PR changes, which it does when more work merges.
3. Merge the PR. Don't change its title or remove its labels, because release-please finds it by them.

The [Release workflow](../.github/workflows/release.yml) then creates the `v1.2.3` tag and the GitHub release. It tests the Docker image on x64 and arm64 and publishes it as `ghcr.io/olimorris/macronaut`, tagged `1.2.3`, `1.2`, `1` and `latest`. You'll also see `1.2.3-amd64` and `1.2.3-arm64`, which are the two images behind those tags.

### The GitHub App that opens the release PR

GitHub holds back CI on a PR opened with a workflow's own token, so the `release-pr` job uses a token from a GitHub App instead. The other jobs don't use the app, so a problem with it can't stop a release's image.

- The app has read and write access to **Contents**, **Pull requests** and **Issues**.
- It's installed on this repo only.
- Its client ID is in the repository variable `RELEASE_APP_CLIENT_ID`.
- Its private key is in the repository secret `RELEASE_APP_PRIVATE_KEY`.

To replace the key:

1. In the app's settings, under **Private keys**, select **Generate a private key**. It downloads a `.pem` file.
2. Put the whole file in the secret, for example with `gh secret set RELEASE_APP_PRIVATE_KEY < key.pem`, then delete the file.
3. Once `release-pr` has passed with the new key, delete the old key in the app's settings.

### After the first release

GitHub makes a new image private, so nobody else can pull it. Open the `macronaut` package from your GitHub profile's **Packages** tab, then **Package settings** > **Change visibility** > **Public**. You only do this once, and it can't be undone.

### If the image isn't published

The tag and the GitHub release already exist by then, so open the failed run of the Release workflow and select **Re-run jobs** > **Re-run failed jobs**.

- Don't use **Re-run all jobs**. It finds nothing left to release and skips the image.
- GitHub allows a re-run for 30 days.
- Don't re-run an old release once a newer one is out, because it moves `latest` back to the old one.
- If it fails because of a bug in the released code, a re-run can't help. Fix the bug on `main` and release the next version.

If the `release` job itself failed after making the tag, a re-run won't publish the image either. Delete the GitHub release and its tag. The tag ruleset named `releases` blocks deleting the tag, so disable the ruleset first and turn it back on straight afterwards. Then make sure the merged release PR is labelled `autorelease: pending` and not `autorelease: tagged`, then use **Re-run all jobs**.
