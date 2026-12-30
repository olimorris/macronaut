# Privacy

Macronaut runs on a box that you, or someone you trust, control. This page says what it stores, where, and what leaves that box.

Macronaut sends no usage statistics and no crash reports. Nothing goes to the people who wrote it. The only email it can send is an invite, and only if whoever runs the server [sets up a mail service](#sent-to-a-mail-service).

## Who can see what

- **You** see your own log, days marked complete, weights, targets, saved meals and fixes to scanned foods
- **Everyone on your install** can find the foods and recipes anyone creates, and the products anyone has looked up
- **The admin** sees each person's username and when they joined, and can remove them. The app shows them nobody's log or weights
- **Whoever runs the server** can read everything. The database and backups aren't encrypted

## What's stored on the server

It's all in one SQLite database file on your box. With Docker it's on a volume called `data`.

- **Your account:** username, email if you gave one, a hash of your password, when you joined, your time zone, which number you like to see first and the unit you see weights in
- **Your log:** what you ate, how much, the nutrition, which day and meal, and whether an AI added it. Also your targets, saved meals and fixes to scanned foods
- **Days marked complete:** which days you, or an AI you connected, marked complete
- **Your weights:** each weight, its date and time, and whether it was typed in or sent by a device such as a scale
- **Foods and recipes:** the generic foods that ship with the app, products looked up in Open Food Facts, and foods and recipes people create, with who created them. A saved meal or recipe that an AI created also has the random ID it sent, so that sending it twice doesn't make two
- **Signing in:** which devices are signed in or have signed in before, and counts of wrong guesses. Devices, and the usernames and addresses that guesses are counted against, are stored as hashes
- **Two-factor sign-in:** the key your authenticator app uses, **unencrypted**, and hashes of your unused recovery codes
- **Invites, connected apps and keys:** hashes of the links, codes, tokens and keys, so a copy of the database can't be used to get in. Also each app's or key's name, what it may do, and when it was added and last used
- **Apps you add:** for each [app you add yourself](guide/connect-another-app.md), the name you gave it, its redirect address, the ID it was given, a hash of its secret (never the secret itself) and when you added it
- **Weight codes:** a hash of each code that lets a scale send weights, never the code itself. Also its name, the username you had when you made it, and when it was made and last used

Macronaut keeps no log of requests. Its own log, which `docker compose logs app` shows, has the setup code before the first account exists, backup messages and errors. Errors can include details of what went wrong. The bundled Caddy keeps no access log, though its error messages can include a visitor's address.

## Backups

- A full copy of the database is saved every night, and the last 14 are kept
- Another is saved before an upgrade changes the database. These are kept until you delete them
- They're on your box: on a Docker volume called `backups`, or in the folder you set in `BACKUPS_PATH`. From source, they're in `backups/` next to the database
- They aren't encrypted, and hold everything above for everyone

Copies you make yourself, such as [copies off the box](guide/backups.md#copy-backups-off-the-box), are yours to look after.

## Removing someone

Removing a person deletes their account, log, days marked complete, weights, targets, saved meals, fixes, sign-ins, connections, added apps, keys and weight codes from the database. Foods and recipes they created stay, without their name. Backups taken before still hold their data: nightly ones until 14 newer ones replace them, and pre-upgrade ones until you delete them.

## What's stored on your phone or computer

- **Cookies** that keep you signed in, remember that this device has signed in before (up to 400 days, even after signing out), and hold your time zone
- **Your last 7 days**, including which are marked complete, your latest weight, and the foods you often log and saved meals, so that the app works without a connection. They're removed when you sign out, or someone else signs in
- **Food waiting to be sent**, if you logged it offline. It stays until it's sent or you sign out
- **The app's own files**, and your Light or Dark choice

The camera's picture is read in the browser to find a barcode. It's never stored or sent.

## Sent to Open Food Facts

Your server, not your phone, asks [Open Food Facts](https://world.openfoodfacts.org), and only when:

- someone scans or types a barcode that your install doesn't have, as a saved product or a created food
- someone searches for a food by name, and presses Enter or **Search Open Food Facts**
- someone types at least 3 characters that nothing in Macronaut matches, and stops for about a second. Nothing is sent while they are still typing
- someone presses **Refresh from Open Food Facts**
- an AI that someone connected searches it, or looks up a barcode that your install doesn't have. That needs **Read and add** or **Read, add and manage**

It sends the barcode or the words searched for, which details it wants back, Macronaut's name and version, and your `OPEN_FOOD_FACTS_CONTACT` if you set one. They also see your server's address, as any site would. They don't get anyone's name, account or log.

A search by name may also go to `search.openfoodfacts.org`, when the first address refuses it or doesn't answer. It's Open Food Facts' own service, and it gets the same things.

If you press a link to Open Food Facts in the app, your browser visits their site like any other.

## Sent to a mail service

Nothing, unless whoever runs the server has [set one up](guide/people.md#set-up-email). Even then, it's only used when the admin emails an invite. Making a link to copy sends nothing.

For each invite, the mail service sees:

- the recipient's email address
- the address it's sent from
- your server's address
- the whole message, including the invite link. Anyone holding that link can join with it until it's used, cancelled or expires

The connection to the mail service is always encrypted, but the service can read what it delivers, and so can the recipient's email provider. Their privacy terms cover it from there. Macronaut doesn't save the recipient's address.

## Sent through a scale

Nothing, unless you [set up a scale](guide/scale.md). If you set one up through IFTTT, your weights are shared with Withings, which makes the scale, and with IFTTT, which passes them on to your server. IFTTT also keeps your username and weight code in its settings. Their privacy terms cover it from there.

## Sent to an AI company

Nothing, until someone connects one to their own account. Then what the AI reads or adds goes to the company that runs it: Anthropic for Claude and Claude Code, OpenAI for ChatGPT and Codex, Google for Gemini, the company that runs an app you [added](guide/connect-another-app.md), or whoever runs the model behind another tool. Their privacy terms cover it from there.

Depending on what you ask, that's:

- the days you ask about: what you ate, how much, the nutrition, your targets and whether an AI added it or it's an estimate
- summaries of a period, including which days are marked complete and the foods you log most
- your weights: the latest, or those in a period with the change between them. Each has its date and time, in the unit you picked
- searches: matching foods and recipes, including ones other people on your install created, and your own saved meals
- the matches it gets when it searches Open Food Facts, and the products it looks up by barcode
- what it adds or changes in your log, the days it marks complete or unmarks, and foods it creates
- goals it sets, saved meals and recipes it creates, and foods it corrects, with the old and new values
- what you type to the AI itself

Any connection or key can read your weights, including a **Read only** one. None can add, change or delete a weight.

The log, days marked complete, targets, saved meals and weights it gets are only those of the person who connected it. It also gets foods and recipes that everyone on your install can find. It isn't given your username, email or password. A **Read and add** connection can change your log and mark days complete. A **Read, add and manage** one can also set your targets, create saved meals and recipes, and correct foods. Everyone on your install sees the recipes, and corrections to foods you created. To move to it, [approve Claude](guide/connect-claude.md#change-what-claude-can-do), [ChatGPT](guide/connect-chatgpt.md#change-what-chatgpt-can-do) or [Gemini](guide/connect-gemini.md#change-what-gemini-can-do) again, or [make a new key](guide/connect-claude-code-and-codex.md#change-what-a-tool-can-do). You can end any connection or key in Settings, under Connections, and remove an app you added there. That stops new reading, but what was already read stays with the company.

When someone connects the Claude app or ChatGPT, your server also fetches a description of that app, from `claude.ai` or `chatgpt.com`. The request says nothing about you.

When someone connects Gemini, your server fetches its description from `accountlinking.google.com`. The address it asks for contains an ID that Google made for that connection or person, so Google can tell which one the request is for.

## What Cloudflare can see

Some ways of installing put Cloudflare in front of your box. Cloudflare then decrypts the traffic on the way through, so it **can read all of it**: passwords and codes, your sign-in cookie, your food log, your weights, invite links, keys, weight codes, and what an AI reads.

| Setup                                                                                                                                                          | What Cloudflare sees                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| [Cloudflare Origin Certificate](guide/install.md#cloudflare-origin-certificate)                                                                                | All traffic                                     |
| [Cloudflare Tunnel](guide/install.md#cloudflare-tunnel)                                                                                                        | All traffic                                     |
| [Your own proxy](guide/install.md#your-own-proxy) or [proxy in Docker](guide/install.md#your-own-proxy-in-docker), with your domain proxied through Cloudflare | All traffic                                     |
| [Caddy with Let's Encrypt](guide/install.md#caddy-with-lets-encrypt), with Cloudflare DNS set to "DNS only"                                                    | That your domain was looked up, not the traffic |

Without Cloudflare, it sees nothing. Any other proxy, CDN or tunnel service you put in front can see the same as Cloudflare would.

## Getting a certificate

With the Let's Encrypt setup, Caddy asks a certificate authority for a certificate for your domain. Domains with certificates are listed publicly.
