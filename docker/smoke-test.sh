#!/bin/bash
# Checks that the Docker install works: the image builds, the app gets healthy, data outlives its
# container, it's reachable the way compose.yaml (through Caddy), compose.no-caddy.yaml and
# compose.proxy-network.yaml promise, it works behind Traefik set up as docs/guide/install.md says,
# and it upgrades from the last release. CI runs it on every pull request, and the release workflow
# runs it before publishing.
#
#     bash docker/smoke-test.sh
#
# It uses a compose project and a network of its own, ignores .env, and deletes both, with their
# volumes, when it ends. It needs port 6227 free, and the Docker socket at
# /var/run/docker.sock, which Traefik reads.
#
# It downloads caddy:2-alpine, Traefik and the last release, ghcr.io/olimorris/macronaut:latest, and
# leaves them on the machine. The image it leaves behind as macronaut-smoke-test-app, which the release
# workflow publishes, is always the one it built, never the downloaded one.
set -euo pipefail
cd "$(dirname "$0")/.."

# Compose labels the image with this name, so it's on every release. docs/guide/README.md uses the
# label to tell a downloaded image from one built on the box.
export COMPOSE_PROJECT_NAME=macronaut-smoke-test
# No release has this version, so the build can't replace a release's image on this machine.
export MACRONAUT_VERSION=smoke-test
export PUBLISHED_PORT=6227
export PROXY_NETWORK=macronaut-smoke-test-proxy
export BACKUPS_PATH=backups

image=ghcr.io/olimorris/macronaut:$MACRONAUT_VERSION
address=http://127.0.0.1:$PUBLISHED_PORT
username=smoke
password='only for the smoke test'
# The version docs/guide/install.md names as tested.
traefik_version=v3.8.3
traefik=$COMPOSE_PROJECT_NAME-traefik
# Holds the compose file copied out of the guide, so one of yours in this folder is left alone.
scratch=$(mktemp -d)

# What's in the shell beats .env, but .env could still set something this doesn't.
compose() {
	docker compose --env-file /dev/null "$@"
}
plain() {
	compose -f compose.yaml "$@"
}
# Forms are refused over plain HTTP unless ORIGIN is the address used.
no_caddy() {
	ORIGIN=$address compose -f compose.yaml -f compose.no-caddy.yaml "$@"
}
proxy_network() {
	compose -f compose.yaml -f compose.proxy-network.yaml "$@"
}
# Something else on the machine may hold ports 80 or 443, so Caddy's HTTPS port goes on one that
# Docker picks. Without !override, Compose would add it to the ports in compose.yaml.
caddy_on_free_port() {
	printf '%s\n' 'services:' '  caddy:' '    ports: !override' "      - '127.0.0.1::443'" \
		>"$scratch/compose.caddy-port.yaml"
	compose -f compose.yaml -f "$scratch/compose.caddy-port.yaml" "$@"
}

# Starts the app, and any other services named, with one of the functions above. Waits until the
# app's container is healthy, and fails if it doesn't get there.
start() {
	local files=$1
	shift
	"$files" up -d --no-build --pull never --wait --wait-timeout 120 app "$@"
}

# The part of the guide that the Traefik check follows.
guide_section() {
	sed -n '/^## Your own proxy in Docker$/,/^## Try it on your own computer$/p' docs/guide/install.md
}

# The value the guide gives a setting in .env. Takes the setting's name, and text the value has to
# contain if the guide sets it more than once.
guide_setting() {
	local value
	# `sed -n 1p` reads to the end. `head` would stop early, which can fail the pipe.
	value=$(guide_section | sed -n "s/^ *$1=//p" | grep -F -- "${2:-}" | sed -n 1p) || true
	if [ -z "$value" ]; then
		echo "docs/guide/install.md doesn't set $1${2:+ with $2}" >&2
		return 1
	fi
	echo "$value"
}

# The first yaml block in that part of the guide, without the indent it has inside its list. It reads
# to the end for the same reason as above.
guide_compose_file() {
	guide_section | awk '
		inside && /^ *```$/ { inside = 0 }
		inside { print substr($0, indent + 1) }
		/^ *```yaml$/ && !seen { inside = seen = 1; indent = index($0, "`") - 1 }'
}

# Asks for /health from a new container on a network.
health_from() {
	docker run --rm --pull never --network "$1" "$image" node -e \
		"fetch('$2/health', { signal: AbortSignal.timeout(10000) }).then((r) => process.exit(r.ok ? 0 : 1), (e) => { console.error(e); process.exit(1); })"
}

# Sends a form as a browser does, and prints the status and where it redirects to.
send() {
	local path=$1
	shift
	curl --silent --show-error --max-time 30 --output /dev/null \
		--write-out '%{http_code} %{redirect_url}' \
		--header "origin: $address" --header 'accept: text/html' "$@" "$address$path"
}

expect() {
	if [ "$2" != "$3" ]; then
		echo "$1: expected '$3', got '$2'" >&2
		exit 1
	fi
}

# Creates the first account, with the setup code from the log. Needs compose.no-caddy.yaml.
create_account() {
	local code
	code=$(no_caddy logs app | grep -oE '[0-9A-Z]{6}(-[0-9A-Z]{6}){3}' | tail -n 1)
	expect 'Creating the account' "$(send /setup \
		--data-urlencode "code=$code" \
		--data-urlencode "username=$username" \
		--data-urlencode "password=$password")" "303 $address/"
}

# Signs in to that account. Takes what's being checked, for the message if it fails.
sign_in() {
	expect "$1" "$(send '/sign-in?/password' \
		--data-urlencode "login=$username" \
		--data-urlencode "password=$password")" "303 $address/"
}

# Signs in with a wrong password from a new container on the proxy's network, through Traefik and
# with a made-up X-Forwarded-For. Prints the container's address and Traefik's. Takes the domain and
# the made-up address.
guess_through_traefik() {
	local traefik_address
	traefik_address=$(docker inspect --format \
		"{{(index .NetworkSettings.Networks \"$PROXY_NETWORK\").IPAddress}}" "$traefik")
	# Traefik makes its own certificate, hence NODE_TLS_REJECT_UNAUTHORIZED. It may not have seen the
	# app yet, so retry until /health answers.
	docker run --rm --pull never --network "$PROXY_NETWORK" \
		--env NODE_TLS_REJECT_UNAUTHORIZED=0 "$image" node --no-warnings -e '
		const [domain, madeUp, traefik] = process.argv.slice(1);
		const address = `https://${domain}`;
		const request = (path, options) =>
			fetch(address + path, { ...options, signal: AbortSignal.timeout(10000) });
		(async () => {
			for (let tries = 1; ; tries++) {
				try {
					const health = await request("/health");
					const body = await health.text();
					if (health.ok && body === "ok") break;
					throw new Error(`/health answered ${health.status}: ${body}`);
				} catch (error) {
					if (tries === 30) throw error;
					await new Promise((resolve) => setTimeout(resolve, 1000));
				}
			}
			await request("/sign-in?/password", {
				method: "POST",
				headers: { origin: address, accept: "text/html", "x-forwarded-for": madeUp },
				body: new URLSearchParams({ login: "nobody", password: "a wrong guess" })
			});
			const own = Object.values(require("os").networkInterfaces())
				.flat()
				.find((i) => i.family === "IPv4" && !i.internal).address;
			console.log(own, traefik);
		})().catch((error) => {
			console.error(error);
			process.exit(1);
		});' "$1" "$2" "$traefik_address"
}

# Whether the app has counted wrong guesses against an address. It stores only a hash of each, made
# as src/lib/server/auth/limits.ts does. Prints yes or no.
counted() {
	proxy_network exec -T app node --no-warnings -e '
		const { createHash } = require("crypto");
		const { DatabaseSync } = require("node:sqlite");
		const key = createHash("sha256").update(`address:${process.argv[1]}`).digest("hex");
		const db = new DatabaseSync(process.env.DATABASE_PATH, { readOnly: true });
		const row = db.prepare("select 1 from sign_in_limits where key = ? and wrong_guesses > 0").get(key);
		console.log(row ? "yes" : "no");' "$1"
}

clean_up() {
	local status=$?
	if [ "$status" -ne 0 ]; then
		echo '--- The check failed. The logs:' >&2
		plain logs app caddy >&2 || true
		docker logs "$traefik" >&2 || true
	fi
	docker rm --force --volumes "$traefik" >/dev/null 2>&1 || true
	rm -rf "$scratch"
	proxy_network down --volumes >/dev/null 2>&1 || true
	plain down --volumes >/dev/null 2>&1 || true
	docker network rm "$PROXY_NETWORK" >/dev/null 2>&1 || true
	docker image rm "$image" >/dev/null 2>&1 || true
}
trap clean_up EXIT

echo '--- Build the image'
plain build app

echo "--- The image has no .git, and the app has the commit's hash"
docker run --rm --pull never "$image" sh -c 'test ! -e /app/.git'
# In a worktree or a zip download there's no commit the build can read.
if [ -d .git ]; then
	docker run --rm --pull never "$image" grep -rqF "$(git rev-parse HEAD)" /app/build
fi

echo '--- Start it: the container gets healthy and answers on port 6227'
start plain
health_from "${COMPOSE_PROJECT_NAME}_default" http://app:6227

echo '--- With Caddy: /health answers on https://localhost'
plain pull caddy
# For localhost, Caddy signs a certificate itself instead of asking Let's Encrypt for one.
DOMAIN=localhost start caddy_on_free_port caddy
published=$(caddy_on_free_port port caddy 443)
# curl doesn't trust that certificate, hence --insecure. Caddy may not be listening yet, so retry.
# The body is checked because Caddy answers 200 with nothing if it has nowhere to send a request.
# The URL says localhost, as Caddy picks the site and certificate by name. The port is IPv4 only.
expect '/health through Caddy' "$(curl --fail --silent --show-error --insecure --max-time 10 \
	--retry 30 --retry-delay 1 --retry-all-errors --ipv4 "https://localhost:${published##*:}/health")" ok
# Only compose.yaml counts Caddy as a service, so remove it before using the other files.
plain down

echo '--- With compose.no-caddy.yaml: it answers on 127.0.0.1'
start no_caddy
curl --fail --silent --show-error --max-time 10 "$address/health" >/dev/null

echo '--- Save an account in the database'
create_account

echo '--- Recreate the container: the account is still there'
no_caddy down
start no_caddy
sign_in 'Signing in after recreating the container'

echo '--- With compose.proxy-network.yaml: it answers as macronaut:6227 on the other network'
no_caddy down
docker network create "$PROXY_NETWORK" >/dev/null
start proxy_network
health_from "$PROXY_NETWORK" http://macronaut:6227

echo "--- With Traefik $traefik_version, set up as docs/guide/install.md says"
grep -qF "tested with Traefik $traefik_version." <(guide_section) || {
	echo "docs/guide/install.md doesn't say it was tested with Traefik $traefik_version" >&2
	exit 1
}
guide_compose_file >"$scratch/compose.traefik.yaml"
domain=$(sed -n 's/.*Host(`\([^`]*\)`).*/\1/p' "$scratch/compose.traefik.yaml")
# The guide's .env, with PROXY_NETWORK from above and the compose file from where it was just put.
files=$(guide_setting COMPOSE_FILE compose.traefik.yaml)
address_header=$(guide_setting ADDRESS_HEADER)
xff_depth=$(guide_setting XFF_DEPTH)
COMPOSE_FILE=${files/compose.traefik.yaml/$scratch\/compose.traefik.yaml} \
	ADDRESS_HEADER=$address_header XFF_DEPTH=$xff_depth ORIGIN='' \
	compose up -d --no-build --pull never --wait --wait-timeout 120
# Traefik as someone might already run it, with the guide's sample names. The certificate resolver
# can't reach a certificate authority, so Traefik serves a certificate of its own. The constraint
# keeps it to this check's containers.
docker run --detach --name "$traefik" --network "$PROXY_NETWORK" --network-alias "$domain" \
	--volume /var/run/docker.sock:/var/run/docker.sock:ro "traefik:$traefik_version" \
	--providers.docker=true \
	--providers.docker.exposedbydefault=false \
	"--providers.docker.constraints=Label(\`com.docker.compose.project\`,\`$COMPOSE_PROJECT_NAME\`)" \
	--entrypoints.websecure.address=:443 \
	--certificatesresolvers.letsencrypt.acme.tlschallenge=true \
	--certificatesresolvers.letsencrypt.acme.storage=/acme.json \
	--certificatesresolvers.letsencrypt.acme.caserver=https://ca.invalid/directory >/dev/null

echo "--- The app counts a wrong guess against the visitor's own address, whatever they claim"
made_up=203.0.113.9
addresses=$(guess_through_traefik "$domain" "$made_up")
read -r visitor proxy <<<"$addresses"
expect "A guess counted against the visitor's address, $visitor" "$(counted "$visitor")" yes
expect "A guess counted against the made-up address" "$(counted "$made_up")" no
expect "A guess counted against Traefik's address, $proxy" "$(counted "$proxy")" no
expect "A guess counted against no address" "$(counted unknown)" no
# A resolver that Traefik doesn't have still gets its own certificate, so only the log shows it.
if docker logs "$traefik" 2>&1 | grep -i 'nonexistent certificate resolver' >&2; then
	exit 1
fi
docker rm --force --volumes "$traefik" >/dev/null

echo '--- Upgrade: create an account on the last release, on fresh volumes'
plain down --volumes
# `pull` fails if it can't download. `up --pull always` would build this code under the release's name.
MACRONAUT_VERSION=latest plain pull app
MACRONAUT_VERSION=latest start no_caddy
create_account

echo '--- Swap to this build on the same volumes: it gets healthy and the account signs in'
start no_caddy
sign_in 'Signing in after upgrading'

docker tag "$image" "${COMPOSE_PROJECT_NAME}-app"
echo '--- The Docker install works'
