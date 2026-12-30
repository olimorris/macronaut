# Macronaut guides

Macronaut is a nutrition and calorie tracker you host yourself. These guides cover installing it, looking after it and using it.

**Were you invited?** Start with [Put it on your phone](https://github.com/olimorris/macronaut/blob/main/docs/guide/phone.md), [Everyday use](https://github.com/olimorris/macronaut/blob/main/docs/guide/everyday-use.md) and, to log by chatting, [Connect Claude](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-claude.md), [Connect ChatGPT](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-chatgpt.md), [Connect Gemini](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-gemini.md) or [another app](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-another-app.md).

These guides describe the newest code, so a feature may not be in the latest release yet.

## If you're an AI agent

These apply to every job:

- **Read this page and any guide you follow in full.** A web tool may summarise a page and drop a warning. Use `curl`, or read from the cloned folder, whose guides can be older than the ones online. The github.com links on this page return a large HTML page to `curl`, so fetch the raw text instead: `https://github.com/olimorris/macronaut/blob/main/<path>` becomes `https://raw.githubusercontent.com/olimorris/macronaut/main/<path>`, without any `#section`
- **Look first.** Check the machine and what's already running: the operating system, Docker, any proxy, ports in use and any Macronaut already installed
- **Ask only what you can't find out**, such as the domain and whether Cloudflare is in front. Then pick the matching [setup](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#get-it), which includes [trying it on the person's own computer](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#try-it-on-your-own-computer)
- **Get a yes** before you install software, delete or overwrite data, restart the app, or change anything that was already there, including another site's proxy config and firewall rules
- **Before an upgrade, find out if the app was [downloaded or built from source](https://github.com/olimorris/macronaut/blob/main/docs/guide/README.md#downloaded-or-built-from-source).** Keep to that way unless the person asks to switch
- **Finish by checking** that the app is [healthy](#check-its-healthy). After an install, also say which address to open and [how to get the setup code](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#create-the-admin-account)
- **Never ask for a password or a 2FA code.** The person creates the admin account themselves
- **Leave the setup code to the person.** They run the command that shows it, and you don't read it, because whoever has it can become the admin. `docker compose logs app` prints it while there are no accounts, so don't run that command until the admin account exists

The same goes for other secrets, such as `SMTP_PASSWORD`, keys, weight codes and private keys. The person types them in themselves. Don't print them either: the whole of `.env` and `docker compose config` both show the mail password. If a command asks for a password, such as `sudo` or `ssh`, the person runs it.

## Where things are

With Docker, run the `docker compose` commands from the folder Macronaut was cloned into.

| What     | Where                                                                                                                        |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Settings | `.env` in the cloned folder. See [Settings](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#settings) |
| Data     | `/data/macronaut.db` in the container, on the `data` volume                                                                  |
| Backups  | `/backups` in the container, on the `backups` volume or the folder in `BACKUPS_PATH`                                         |
| Log      | `docker compose logs app`, and `docker compose logs caddy` if Macronaut's Caddy is running                                   |

To find a Macronaut that's already installed, run `docker compose ls -a`, which shows each project's folder. Also run `docker volume ls`, because the data stays after the containers have gone. Docker names volumes after the folder, such as `macronaut_data`, so a new copy in a folder with the same name picks up the old data.

## Downloaded or built from source

Run this in the folder Macronaut was cloned into, before you upgrade:

```sh
docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' $(docker inspect -f '{{.Image}}' $(docker compose ps -aq app))
```

It prints the name of the Compose project that built the image:

- `macronaut-smoke-test` means it was downloaded, because releases are built under that name. Follow [Upgrade](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#upgrade)
- This install's own project name, usually the name of its folder, means it was built from source. Follow [Build from source](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#build-from-source)
- For anything else, ask the person

Don't go by the image's name, because a build from source can have the same name as a download.

If the person asks to switch from source to the download, first check that [a release includes what they're running](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#switch-to-the-downloaded-image).

## Check it's healthy

`docker compose ps` shows the app as `healthy` once it's answering. The `/health` address returns `ok`, which shows the server is answering but doesn't query the database. See [Check it's running](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#check-its-running).

## When something isn't working

Start with [Check it's running](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#check-its-running), which covers the app, its log and the page not loading. Then go to the part that's failing:

- Can't sign in: [Locked out](https://github.com/olimorris/macronaut/blob/main/docs/guide/locked-out.md)
- Claude won't connect: [If it doesn't connect](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-claude.md#if-it-doesnt-connect)
- ChatGPT won't connect: [If it doesn't connect](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-chatgpt.md#if-it-doesnt-connect)
- Gemini won't connect: [If it doesn't connect](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-gemini.md#if-it-doesnt-connect)
- Another app you added won't connect: [If it doesn't connect](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-another-app.md#if-it-doesnt-connect)
- Claude Code or Codex won't connect: [If it doesn't connect](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-claude-code-and-codex.md#if-it-doesnt-connect)
- No weight arrives: [If no weight arrives](https://github.com/olimorris/macronaut/blob/main/docs/guide/scale.md#if-no-weight-arrives)
- An invite email doesn't arrive: [If an email isn't sent](https://github.com/olimorris/macronaut/blob/main/docs/guide/people.md#if-an-email-isnt-sent)
- A backup failed: [Check they're working](https://github.com/olimorris/macronaut/blob/main/docs/guide/backups.md#check-theyre-working)
- The camera is blocked: [Allow the camera](https://github.com/olimorris/macronaut/blob/main/docs/guide/phone.md#allow-the-camera)
- Food waiting to send, or refused: [Log food without a connection](https://github.com/olimorris/macronaut/blob/main/docs/guide/offline.md)

## The guides

### Set it up

- [Install](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md): read it to install Macronaut, change how it's served or look up a setting
- [Upgrade](https://github.com/olimorris/macronaut/blob/main/docs/guide/install.md#upgrade): read it to get the newest version
- [Back up and restore](https://github.com/olimorris/macronaut/blob/main/docs/guide/backups.md): read it to check backups, restore one, undo an upgrade or copy backups off the box

### People

- [Add and remove people](https://github.com/olimorris/macronaut/blob/main/docs/guide/people.md): read it to invite or remove someone
- [Set up email](https://github.com/olimorris/macronaut/blob/main/docs/guide/people.md#set-up-email): read it to have Macronaut send your invites
- [Locked out](https://github.com/olimorris/macronaut/blob/main/docs/guide/locked-out.md): read it for a forgotten password, a lost phone or lost recovery codes

### Use it

- [Everyday use](https://github.com/olimorris/macronaut/blob/main/docs/guide/everyday-use.md): read it for moving, changing, copying and deleting food, typing in calories, creating foods, saved meals, recipes, fixing scanned foods, completing a day, weight, alcohol and caffeine, changing your username, turning on 2FA and Open Food Facts
- [Put it on your phone](https://github.com/olimorris/macronaut/blob/main/docs/guide/phone.md): read it to add it to a home screen or scan barcodes
- [Log food without a connection](https://github.com/olimorris/macronaut/blob/main/docs/guide/offline.md): read it to see what works offline
- [Take weights from a scale](https://github.com/olimorris/macronaut/blob/main/docs/guide/scale.md): read it to set up a Withings scale through IFTTT, or anything that can send JSON
- [Connect Claude](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-claude.md): read it for the Claude app on the web, desktop and phone
- [Connect ChatGPT](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-chatgpt.md): read it to log food from ChatGPT
- [Connect Gemini](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-gemini.md): read it to log food from Gemini
- [Connect another app](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-another-app.md): read it to connect any other app that takes a client ID and secret
- [Connect Claude Code](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-claude-code-and-codex.md#set-up-claude-code): read it to log food from Claude Code
- [Connect Codex](https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-claude-code-and-codex.md#set-up-codex): read it to log food from Codex, or another tool that sends a bearer token

### Change the code

- [Work on Macronaut](https://github.com/olimorris/macronaut/blob/main/docs/development.md): read it to run Macronaut from source, change the database or run the checks

### Know what's stored

- [Privacy](https://github.com/olimorris/macronaut/blob/main/docs/privacy.md): read it to see what's stored, and what leaves your box
