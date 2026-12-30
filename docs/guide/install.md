# Install Macronaut

Macronaut runs on your own Linux box with Docker. You can also [try it on your own computer](#try-it-on-your-own-computer) first. You clone the repo, and Docker downloads the released image. You can also [build it from source](#build-from-source).

Macronaut is a calorie and nutrition tracker. You log what you eat and see each day's meals and totals against your targets. Add food by searching or scanning a barcode, create your own foods and recipes, save meals, and invite other people.

Go from here to your first logged food:

1. [Get the code](#get-it)
2. Follow one of the six [ways to run it](#get-it)
3. [Create the admin account](#create-the-admin-account)
4. [Log your first food](#log-your-first-food)

## Before you start

- A Linux box, x64 or arm64
- At least 1 CPU core, 1 GB of memory and 2 GB of free disk space. To [build from source](#build-from-source), 2 GB of memory
- [Docker Engine](https://docs.docker.com/engine/install/) 28 or later, with the Compose plugin. Older versions can let other machines on the same network reach a port that's meant to be local
- git
- A domain you control

To [try it on your own computer](#try-it-on-your-own-computer), you only need Docker 28 or later with Compose, and git. No Linux box or domain.

## Get it

```sh
git clone https://github.com/olimorris/macronaut.git macronaut
cd macronaut
cp .env.example .env
```

If Macronaut is already there, keep its `.env`: don't copy over it.

Then pick one of these six and follow it:

| Setup                                                           | Use it when                                                    |
| --------------------------------------------------------------- | -------------------------------------------------------------- |
| [Caddy with Let's Encrypt](#caddy-with-lets-encrypt)            | Ports 80 and 443 on your box are open to the internet          |
| [Cloudflare Origin Certificate](#cloudflare-origin-certificate) | Your domain is proxied through Cloudflare                      |
| [Cloudflare Tunnel](#cloudflare-tunnel)                         | You don't want to open any ports                               |
| [Your own proxy](#your-own-proxy)                               | You already run nginx, Traefik or another proxy on the box     |
| [Your own proxy in Docker](#your-own-proxy-in-docker)           | You already run Caddy, Traefik or another proxy in a container |
| [On your own computer](#try-it-on-your-own-computer)            | You want to try it, without a domain                           |

Once it's running, [create the admin account](#create-the-admin-account).

To switch from one to another later, run `docker compose down` before you edit `.env`. Your data stays.

## Caddy with Let's Encrypt

1. Point your domain's DNS at the box
2. Open ports 80 and 443 to it
3. In `.env`, set:

   ```sh
   DOMAIN=macronaut.example.com
   ADDRESS_HEADER=x-forwarded-for
   XFF_DEPTH=1
   ```

4. Run `docker compose up -d`
5. Open `https://macronaut.example.com`, then [create the admin account](#create-the-admin-account)

Caddy gets the certificate and renews it. If the page doesn't load, `docker compose logs caddy` says why.

`ADDRESS_HEADER` tells the app to take the visitor's address from Caddy. Without it, every visitor looks like Caddy. It's safe here because the app's port isn't published, so Caddy is the only way in.

If you use Cloudflare for DNS, leave the record on "DNS only". To proxy it through Cloudflare, use the next section.

## Cloudflare Origin Certificate

Cloudflare sits in front of your box and can read all the traffic that passes through it. If you're not happy with that, use [Caddy with Let's Encrypt](#caddy-with-lets-encrypt).

1. In Cloudflare, point your domain at the box and turn the proxy on
2. Set the SSL/TLS encryption mode to "Full (strict)"
3. Under SSL/TLS, Origin Server, create an Origin Certificate for your domain
4. In the repo on your box, make a `certs` folder. Save the certificate as `certs/origin.pem` and the private key as `certs/origin.key`, then run `chmod 600 certs/origin.key`. Save the private key yourself: don't paste it into an AI agent
5. Allow ports 80 and 443 only from [Cloudflare's addresses](https://www.cloudflare.com/ips/). Ports that Docker publishes can bypass `ufw`, so a `ufw` rule may do nothing. Use a firewall that Docker's ports obey, such as your hosting provider's. After step 7, [test it](#test-your-firewall)
6. In `.env`, set:

   ```sh
   DOMAIN=macronaut.example.com
   COMPOSE_FILE=compose.yaml:compose.origin-cert.yaml
   ADDRESS_HEADER=cf-connecting-ip
   ```

7. Run `docker compose up -d`
8. Open `https://macronaut.example.com`, then [create the admin account](#create-the-admin-account)

The visitor's address comes from `cf-connecting-ip` here. `x-forwarded-for` would give you Cloudflare's address, because Caddy replaces what Cloudflare put there.

Set `ADDRESS_HEADER` only when visitors can't reach the app except through Cloudflare, because otherwise they can fake their address. That's what the firewall rule in step 5 is for. `XFF_DEPTH` doesn't apply.

## Cloudflare Tunnel

Cloudflare sits in front of your box and can read all the traffic that passes through it.

1. In `.env`, set:

   ```sh
   COMPOSE_FILE=compose.yaml:compose.no-caddy.yaml
   ADDRESS_HEADER=cf-connecting-ip
   ```

2. Run `docker compose up -d`. The app is now on `127.0.0.1:6227`, which only the box itself can reach. If something else on the box uses that port, [change it](#change-the-port)
3. [Create a tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/) and run `cloudflared` on the box itself, not in a container. The install command Cloudflare shows contains the tunnel's token, so run it yourself rather than giving it to an AI agent
4. Give the tunnel a public hostname, your domain, with the service `http://localhost:6227`
5. Open your domain, then [create the admin account](#create-the-admin-account)

Set `ADDRESS_HEADER` only when visitors can't reach the app except through the tunnel, because otherwise they can fake their address. That's true with the setup above. `XFF_DEPTH` doesn't apply, and you don't need `DOMAIN`.

## Your own proxy

This is for a proxy running directly on the box. For a proxy in a container, see [Your own proxy in Docker](#your-own-proxy-in-docker). A proxy on another machine can't reach the app's port.

1. In `.env`, set:

   ```sh
   COMPOSE_FILE=compose.yaml:compose.no-caddy.yaml
   ADDRESS_HEADER=x-forwarded-for
   XFF_DEPTH=1
   ```

2. Run `docker compose up -d`. The app is now on `127.0.0.1:6227`. If something else on the box uses that port, [change it](#change-the-port)
3. Point your proxy at `http://127.0.0.1:6227`. It has to serve HTTPS, pass the `Host` header on and add the visitor's address to `X-Forwarded-For`. In nginx:

   ```nginx
   location / {
       proxy_pass http://127.0.0.1:6227;
       proxy_set_header Host $http_host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
   }
   ```

4. Open your domain, then [create the admin account](#create-the-admin-account)

Set `ADDRESS_HEADER` only when visitors can't reach the app except through your proxy, because otherwise they can fake their address. `XFF_DEPTH` is the number of proxies a request goes through: 2 if there's a CDN or load balancer in front of yours. You don't need `DOMAIN`.

## Your own proxy in Docker

This is for Caddy, or another proxy, running in a container on the same box. Macronaut joins your proxy's Docker network and answers there as `macronaut:6227`. Macronaut's own Caddy doesn't start, and no port is published on the box. The steps use Caddy. For Traefik, do steps 1 to 3, then go to [With Traefik](#with-traefik).

1. Find your proxy's container name with `docker ps`, then list the networks it's on:

   ```sh
   docker inspect -f '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}} {{end}}' <container>
   ```

   Use a network you created, or one Compose created, such as `caddy_default`. Container names don't work on Docker's built-in `bridge` network. If that's the only one listed, run `docker network create proxy`, add your proxy to that network in its own setup and use `proxy` below. `host` means your proxy isn't on a Docker network, so follow [Your own proxy](#your-own-proxy)

2. In `.env`, set:

   ```sh
   COMPOSE_FILE=compose.yaml:compose.proxy-network.yaml
   PROXY_NETWORK=caddy_default
   ADDRESS_HEADER=x-forwarded-for
   XFF_DEPTH=1
   ```

3. Run `docker compose up -d`. If there's no network with that name, it stops and says so
4. That Caddy may serve other sites, so back up your Caddyfile first. Then add this to it, with your domain:

   ```
   macronaut.example.com {
       reverse_proxy macronaut:6227
   }
   ```

5. Check the Caddyfile:

   ```sh
   docker exec <container> caddy validate --config /etc/caddy/Caddyfile
   ```

   If it reports an error, fix that before you go on. Then reload Caddy:

   ```sh
   docker exec -w /etc/caddy <container> caddy reload
   ```

   This expects the Caddyfile at `/etc/caddy/Caddyfile`, where the official image keeps it. If the change doesn't show up, run `docker restart <container>`: a container that mounts the Caddyfile on its own can go on seeing the old file after an edit

6. Open your domain, then [create the admin account](#create-the-admin-account)

A proxy other than Caddy or Traefik has to do what [Your own proxy](#your-own-proxy) lists, pointed at `http://macronaut:6227`.

Every container on that network can reach Macronaut, and could fake a visitor's address. Share it only with containers you trust. Macronaut also answers to `app` there, its name in `compose.yaml`. If your proxy already reaches something else as `app`, give Macronaut a different network.

`XFF_DEPTH` is the number of proxies a request goes through: 2 if there's a load balancer in front of yours. You don't need `DOMAIN`.

### With Traefik

Do steps 1 to 3 above, with Traefik's container and network. Traefik needs its Docker provider on, an HTTPS entrypoint and a certificate resolver. This was tested with Traefik v3.8.3.

1. In the repo on your box, create `compose.traefik.yaml`, with your domain:

   ```yaml
   services:
     app:
       labels:
         - 'traefik.enable=true'
         - 'traefik.http.routers.macronaut.rule=Host(`macronaut.example.com`)'
         - 'traefik.http.routers.macronaut.entrypoints=websecure'
         - 'traefik.http.routers.macronaut.tls.certresolver=letsencrypt'
         - 'traefik.http.services.macronaut.loadbalancer.server.port=6227'
   ```

   `websecure` and `letsencrypt` are sample names. Change them to the names of your Traefik's HTTPS entrypoint and certificate resolver

2. In `.env`, add the file to the end of `COMPOSE_FILE`:

   ```sh
   COMPOSE_FILE=compose.yaml:compose.proxy-network.yaml:compose.traefik.yaml
   ```

3. Run `docker compose up -d`
4. Open your domain, then [create the admin account](#create-the-admin-account)

### With Cloudflare in front

If your domain is proxied through Cloudflare, your proxy sees Cloudflare's address, not the visitor's. Cloudflare sends the visitor's in its own header, which Caddy passes on. In `.env`, set this instead, then run `docker compose up -d` again:

```sh
ADDRESS_HEADER=cf-connecting-ip
```

`XFF_DEPTH` doesn't apply.

In Cloudflare, set the SSL/TLS encryption mode to "Full (strict)". Caddy may log a failed `tls-alpn-01` challenge, because that method doesn't work through Cloudflare's proxy. That's fine if "certificate obtained successfully" follows.

This is only safe when nothing but Cloudflare can reach your proxy. Otherwise anyone who finds your box's address can send that header themselves and fake their own. Allow your proxy's ports only from [Cloudflare's addresses](https://www.cloudflare.com/ips/), with a firewall that Docker's ports obey, such as your hosting provider's. `ufw` may do nothing. Then [test it](#test-your-firewall). If your proxy also takes visitors directly, for another site, don't limit its ports to Cloudflare, because that cuts the other site off. Leave `ADDRESS_HEADER` unset instead: take it out of `.env`, then run `docker compose up -d` again. The app then sees every visitor as your proxy.

## Try it on your own computer

This runs Macronaut at `http://localhost:6227`, with no domain or certificate. It's for trying it out. I've tested it on a Mac with Docker Desktop and Chrome.

1. In `.env`, set:

   ```sh
   COMPOSE_FILE=compose.yaml:compose.no-caddy.yaml
   ORIGIN=http://localhost:6227
   ```

2. Run `docker compose up -d`
3. Open `http://localhost:6227`, then [create the admin account](#create-the-admin-account)

The address in your browser has to match `ORIGIN` exactly, or every form is refused. `http://127.0.0.1:6227` won't work. If you [change the port](#change-the-port), change `ORIGIN` too.

What doesn't work this way:

- Other devices, including your phone, can't reach it. So you can't put it on your phone
- Safari can't sign in, because it doesn't keep the sign-in cookie without HTTPS. Use Chrome or Firefox
- The [Claude app](connect-claude.md), [ChatGPT](connect-chatgpt.md) and [Gemini](connect-gemini.md) can't connect, because they can't reach your computer

Windows hasn't been tested. Compose separates the files in `COMPOSE_FILE` with `;` there, not `:`.

## Test your firewall

If you've allowed ports 80 and 443 only from Cloudflare, run this from another computer, with your domain and your server's IP address:

```sh
curl -kI --connect-timeout 5 --resolve <domain>:443:<server IP> https://<domain>
```

It should fail to connect. If you get headers back, the port is open. Running it on the server proves nothing, because that traffic doesn't pass through your hosting provider's firewall.

A failure only covers the network you ran it from, so also check your provider's rules for both IPv4 and IPv6. Look at UDP port 443 as well as TCP: Macronaut's Caddy publishes both.

## Create the admin account

While there are no accounts, Macronaut prints a setup code in its log each time it starts. Whoever enters it becomes the admin, so nobody else can claim your install.

1. In the folder you cloned into, run:

   ```sh
   docker compose logs app
   ```

   Look for:

   ```
   Macronaut has no accounts yet. Open it in a browser and enter this setup code:

       5AE16F-3BPC32-P1J0HT-3HBE7W
   ```

   If there's more than one, use the last. A restart makes a new code, and the old one stops working

2. Open your domain in a browser, or `http://localhost:6227` on your own computer. It takes you to the setup page
3. Enter the code, a username and a password of at least 15 characters. The email is optional. It's only another way to sign in
4. Press **Create account**

You're signed in as the admin, and sign-up closes. It's a good idea to [turn on two-factor sign-in](everyday-use.md#turn-on-two-factor-sign-in), also called 2FA. To let others in, [invite them](people.md). Macronaut can email the invites if you [set up a mail service](people.md#set-up-email).

## Log your first food

On a computer, or any wide screen:

1. On Today, type a food in **Search foods**, such as `banana`, and pick a result
2. The meal is above the food's name. Change it if it's wrong
3. Set the amount, or pick a portion such as **1 medium banana**
4. Press the **Add to breakfast** button under the amount (it names the meal you picked)

On a phone:

1. On Today, tap **Add food**
2. The meal is at the top of the screen. Tap it to change it
3. Type a food in **Search foods**, such as `banana`, and tap a result
4. Set the amount, or tap a portion such as **1 medium banana**
5. Tap **Add to breakfast** (it names the meal you picked)

It's now on Today, and counts in the day's totals. Set your daily targets in Settings to see how much you have left.

Next, [put Macronaut on your phone](phone.md). The [guide index](README.md) lists the rest.

## Change the port

With [Cloudflare Tunnel](#cloudflare-tunnel), [Your own proxy](#your-own-proxy) or [on your own computer](#try-it-on-your-own-computer), the app is published on port 6227. To use another, set it in `.env`:

```sh
PUBLISHED_PORT=8080
```

On your own computer, set `ORIGIN=http://localhost:8080` too. Run `docker compose up -d` again, and point your tunnel or proxy at the new port. The other setups publish no port for the app, so this does nothing there, and `macronaut:6227` stays as it is.

## Open Food Facts

When someone scans a barcode that your install hasn't seen, or presses Enter or "Search Open Food Facts" in a food search, your server asks [Open Food Facts](https://world.openfoodfacts.org). It also asks when nothing in Macronaut matches what someone has typed, about a second after they stop. An AI that someone has connected can cause a request too, if it's allowed to add to their log. It works without any setup.

The server calls `world.openfoodfacts.org`. When a search by name is refused or fails there, it asks `search.openfoodfacts.org` as well, so a firewall that limits where the server can connect has to allow both.

Open Food Facts asks apps to say how to reach whoever runs them. If you're happy to, set an email address or a web page in `.env`:

```sh
OPEN_FOOD_FACTS_CONTACT=food@example.com
```

It's sent to Open Food Facts with every request, so use one you don't mind them having. Unset, no contact is sent.

## Settings

All of these go in `.env`. After changing it, run `docker compose up -d` again. If you changed `MACRONAUT_VERSION`, run `docker compose up -d --pull always` instead.

| Setting                   | What it does                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOMAIN`                  | The domain Caddy serves                                                                                                                                                                                 |
| `COMPOSE_FILE`            | Which compose files to use. Unset means Caddy with Let's Encrypt                                                                                                                                        |
| `MACRONAUT_VERSION`       | The version to download. Unset means `1`, the newest 1.x when you upgrade. `1.0.0` stays on that one. See [Choose a version](#choose-a-version)                                                         |
| `PUBLISHED_PORT`          | The port on the box the app is published on, without Macronaut's Caddy. Unset means 6227                                                                                                                |
| `PROXY_NETWORK`           | The Docker network your proxy's container is on                                                                                                                                                         |
| `ADDRESS_HEADER`          | The header your proxy puts the visitor's address in. Unset, the app ignores these headers                                                                                                               |
| `XFF_DEPTH`               | With `x-forwarded-for`, how many proxies you trust. Unset means 1                                                                                                                                       |
| `ORIGIN`                  | The URL people open. Needed for [local use](#try-it-on-your-own-computer) (`http://`), [Claude](connect-claude.md), [ChatGPT](connect-chatgpt.md) and [Gemini](connect-gemini.md), or if `Host` is lost |
| `OPEN_FOOD_FACTS_CONTACT` | How Open Food Facts can reach you. It's sent to them with every request. Unset, nothing is sent. See [Open Food Facts](#open-food-facts)                                                                |
| `SMTP_HOST`               | Your mail service's server, for emailing invites. Email is off unless all five `SMTP_` settings are set. See [Set up email](people.md#set-up-email)                                                     |
| `SMTP_PORT`               | The mail server's port. 465 uses TLS from the start, and on any other the server has to offer STARTTLS                                                                                                  |
| `SMTP_USERNAME`           | The username for the mail server                                                                                                                                                                        |
| `SMTP_PASSWORD`           | The password for the mail server. Put it in single quotes                                                                                                                                               |
| `SMTP_FROM`               | The address invites come from                                                                                                                                                                           |
| `BACKUPS_PATH`            | The folder to keep backups in. Unset means a Docker volume. See [Keep backups in another folder](backups.md#keep-backups-in-another-folder)                                                             |
| `TZ`                      | The time zone for the nightly backup, such as `Europe/London`. Unset means UTC                                                                                                                          |
| `DATABASE_PATH`           | For running from source. Docker ignores it and keeps the database on a volume                                                                                                                           |

## Upgrade

Macronaut doesn't tell you about new versions. To see which one you're running, look at the bottom of the sidebar on a wide screen, or at the bottom of Settings on any screen. The version there links to its release notes on GitHub.

Before you upgrade, read the notes for the newer versions on the [releases page](https://github.com/olimorris/macronaut/releases).

Then, in the folder you cloned into:

```sh
git pull
docker compose up -d --pull always
```

If you build from source, [upgrade that way](#build-from-source) instead.

The `up` command can succeed even when the download failed. If Docker already has an image for that version, as on most upgrades, it keeps running it, so you stay on the old version. If it has none, it can build the code in the folder instead and give it the release's name. To notice, run `docker compose pull app`, which fails with an error when it can't download. Once it works, run the `up` command again.

The app updates the database itself when it starts. It [saves a backup](backups.md) first, and if that fails it stops without changing anything. `docker compose logs app` says why.

Your data and backups are on volumes, so they survive the upgrade. `docker compose down -v` deletes the database, and the backups too unless you [keep them in your own folder](backups.md#keep-backups-in-another-folder), so leave off the `-v`. Then [check it's running](#check-its-running). To go back to the old version, see [Undo an upgrade](backups.md#undo-an-upgrade).

### Choose a version

Upgrading gets the newest 1.x. To stay on one version, set it in `.env`:

```sh
MACRONAUT_VERSION=1.0.0
```

The [releases page](https://github.com/olimorris/macronaut/releases) lists the versions. Leave off the `v`. To go to an older version than the one you're running, stop here and follow [Undo an upgrade](backups.md#undo-an-upgrade), because it may not work with your database.

Otherwise, run:

```sh
docker compose pull app
docker compose up -d --pull always
```

If the first command fails, check the version is right and don't run the second. When Docker can't download a version, `docker compose up` can build the code in the folder instead and give it that version's name.

To get upgrades again, remove `MACRONAUT_VERSION` or change it, then [upgrade](#upgrade).

### Build from source

To run the code in the folder instead of a release, run this to install or upgrade:

```sh
git pull
docker compose up -d --build
```

You don't need to change `.env`. Use `--build` each time you upgrade, because `--pull always` replaces your build with the released image.

#### Switch to the downloaded image

`main` can be newer than the latest release, so your copy can be too. Switching would then take you back to an older version, which may not work with your database. Switch only once a release includes what you're running.

To check, run this before `git pull`, while the folder still has the code you built:

```sh
git fetch --tags
git tag --contains HEAD
```

It lists the releases that include your code. If it lists none, keep building from source. If it lists any, [upgrade](#upgrade) with `--pull always`. If you've set `MACRONAUT_VERSION`, it has to be one of those listed.

## Check it's running

`docker compose ps` shows the app as `healthy` once it's answering. `docker compose logs app` shows what it's doing.

Each container keeps about 30 MB of logs: 3 files of 10 MB. `compose.yaml` sets the `json-file` log driver to do this, which replaces any default log driver you've set in Docker.

`/health` returns `ok`. It shows the server is answering, but doesn't query the database. Open `https://macronaut.example.com/health`, with your domain.

With [Cloudflare Tunnel](#cloudflare-tunnel), [Your own proxy](#your-own-proxy) or [on your own computer](#try-it-on-your-own-computer), you can also ask the app directly, on the machine it runs on. If you set `PUBLISHED_PORT`, use that port instead of 6227:

```sh
curl http://127.0.0.1:6227/health
```

The other setups, including [Your own proxy in Docker](#your-own-proxy-in-docker), publish no port for the app, so that command fails even when the app is fine. Use `docker compose ps` or your domain's `/health` there.

If something isn't right:

- **The app isn't `healthy`, or keeps restarting**: `docker compose logs app` says why, such as a backup that failed before an upgrade
- **The page doesn't load**: if the app is healthy, the problem is in front of it. Check the DNS record, the open ports, and your proxy or tunnel. With Macronaut's Caddy, run `docker compose logs caddy`
- **Every form is refused, with "Cross-site POST form submissions are forbidden"**: the address in the browser doesn't match the one the app sees. If `ORIGIN` is set, it has to match exactly. If it isn't, your proxy has to pass the `Host` header on

The [guide index](README.md#when-something-isnt-working) covers the other parts.

## Back up

The app backs itself up every night, to the same box. [Back up and restore Macronaut](backups.md) covers restoring one and copying them somewhere else.

## Uninstall

1. If you want to keep your backups, [copy them off the box](backups.md#copy-backups-off-the-box) first
2. In the folder you cloned into, run one of these.

   To remove the containers, and keep your data and backups:

   ```sh
   docker compose down
   ```

   The database stays on a Docker volume. So do the backups, unless `BACKUPS_PATH` puts them in a folder of your own.

   To delete the database for good:

   ```sh
   docker compose down -v
   ```

   This deletes the backups too, unless `BACKUPS_PATH` puts them in a folder of your own. That folder stays until you delete it.

3. You can then delete the folder you cloned into. Don't delete it before step 2, because the command needs it
