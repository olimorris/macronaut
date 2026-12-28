#!/bin/bash
# Checks that the Docker install works: the image builds, the app gets healthy, data outlives its
# container, it's reachable the way compose.yaml (through Caddy), compose.no-caddy.yaml and
# compose.proxy-network.yaml promise, and it upgrades from the last release. CI runs it on every pull
# request, and the release workflow runs it before publishing.
#
#     bash docker/smoke-test.sh
#
# It uses a compose project and a network of its own, ignores .env, and deletes both, with their
# volumes, when it ends. It needs ports 80, 443 and 6227 free.
#
# It downloads caddy:2-alpine and the last release, ghcr.io/olimorris/macronaut:latest, and leaves
# both on the machine. The image it leaves behind as macronaut-smoke-test-app, which the release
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

# Starts the app, and any other services named, with one of the functions above. Waits until the
# app's container is healthy, and fails if it doesn't get there.
start() {
	local files=$1
	shift
	"$files" up -d --no-build --pull never --wait --wait-timeout 120 app "$@"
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

clean_up() {
	local status=$?
	if [ "$status" -ne 0 ]; then
		echo '--- The check failed. The logs:' >&2
		plain logs app caddy >&2 || true
	fi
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
DOMAIN=localhost start plain caddy
# curl doesn't trust that certificate, hence --insecure. Caddy may not be listening yet, so retry.
# The body is checked because Caddy answers 200 with nothing if it has nowhere to send a request.
expect '/health through Caddy' "$(curl --fail --silent --show-error --insecure --max-time 10 \
	--retry 30 --retry-delay 1 --retry-all-errors https://localhost/health)" ok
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
