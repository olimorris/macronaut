# Connect Claude Code and Codex

Tell Claude Code or Codex "I had two eggs and toast" and it's in your log. Ask "how am I doing this month?" and get the answer from your own log. They use a key that you make in Macronaut. You choose whether a key can add to your log or only read it.

Any other tool works too, if it can use an MCP server over HTTP and send a fixed bearer token.

For Claude on the web, on the desktop or on your phone, follow [Connect Claude](connect-claude.md) instead. Those don't take a key.

## Before you start

- The computer you run the tool on has to be able to reach Macronaut. The internet doesn't. An address that only works at home or over a VPN is fine
- `ORIGIN` doesn't have to be set
- What the tool reads is sent to the company that runs its model: Anthropic for Claude Code, OpenAI for Codex. That's the days you ask about, with what you ate, the totals and your goals. If you ask about your weight, it's your weights and their dates too. When it searches, it's also the foods, recipes and saved meals it finds. The same company sees what the tool logs

## What you can allow

You pick one when you make a key:

- **Read only**: the tool can read your log, goals, saved meals and weight, and search the foods in Macronaut. It can't add, change or remove anything
- **Read and add**: the tool can also add to your log, change and remove entries, and create foods. That includes entries you added yourself. Everyone on your Macronaut can find the foods it creates

It can't add or change your weight, change your goals, delete foods or touch your account with either.

## Make a key

1. In Macronaut, open Settings and press **Manage connections**
2. Under **Make a key**, give it a name that tells you where it's used, such as "Codex on my laptop"
3. Pick **Read only** or **Read and add**. Read only is selected to start with
4. Enter your password, and a 2FA code if you use one
5. Press **Make key**

The page shows the key, and the setup for each tool with your address and key filled in. Each has a copy button. **The key is only shown once.** If you lose it, end it and make another.

Make one key for each tool and computer. Then you can end one without breaking the others.

Anyone who has a key can read your log and weight until you end it. With Read and add, they can change your log too. So treat it like a password. Pasting a command that contains it can leave it in your shell's history.

## Set up Claude Code

Copy the Claude Code setup from the page and run it in a terminal. It looks like this:

```sh
claude mcp add --transport http --scope user macronaut https://macronaut.example.com/mcp --header "Authorization: Bearer <key>"
```

`--scope user` makes it work in every project. Claude Code saves the key, unencrypted, in its own settings file: `~/.claude.json`.

## Set up Codex

Copy the Codex setup from the page and run it in a terminal. It looks like this:

```sh
export MACRONAUT_KEY="<key>"
codex mcp add macronaut --url https://macronaut.example.com/mcp --bearer-token-env-var MACRONAUT_KEY
```

Codex saves the name `MACRONAUT_KEY`, not the key. So the variable has to be set whenever Codex runs. `export` only sets it in that terminal, so add that line to your shell's startup file too, such as `~/.zshrc`.

If you'd rather edit `~/.codex/config.toml` yourself, set the variable and add this in place of the second command:

```toml
[mcp_servers.macronaut]
url = "https://macronaut.example.com/mcp"
bearer_token_env_var = "MACRONAUT_KEY"
```

## Check that it works

1. Start Claude Code or Codex. If it was already running, restart it
2. Type `/mcp`. `macronaut` should be in the list, and connected
3. Ask "what have I eaten today?" and allow it to use Macronaut if it asks
4. Compare the answer with Today in Macronaut

The Connections page then says when the key was last used.

If it's the wrong day, open Macronaut in a browser once. That's how it learns your time zone.

## Let a tool add to your log

A key keeps the permission it was made with. One made with Read only, or before there was a choice, can only read. To allow adding, approve it again with a new key:

1. [Make a key](#make-a-key), and pick **Read and add**
2. Take the old setup out of the tool, with the command under [End a key](#end-a-key)
3. Set the tool up with the new key, and restart it. For Codex, change `MACRONAUT_KEY` in your shell's startup file too
4. On the Connections page, end the old key

To go back to reading only, do the same with **Read only**.

## Ask it things

To log food:

- "I had two eggs and toast for breakfast"
- "Log my usual lunch", if you have a saved meal called that
- "I ate out last night. Burger and chips, log your best guess"
- "Here's the packet. Create this food and log 40 g of it"
- "That was 200 g of rice, not 150 g"

To look back:

- "What have I eaten today?"
- "How am I doing this month?"
- "How often did I go over my calories last week?"
- "What do I eat most?"
- "How is my weight going this month?"
- "Is what I'm eating showing in my weight?"

The tool looks for what you ate in Macronaut first, and Macronaut works out the numbers. If nothing matches, it can log its own estimate. Everything it adds says "Added by AI" on Today, and an estimate says so too. Check what it logged, because it can pick the wrong food or amount. You can change or remove any of it in Macronaut.

Macronaut also works out the averages for a week or a month. Today is left out of them, because it isn't finished. Days with nothing logged don't lower them.

For your weight, it works out the change from the first to the last one in the period. Today's counts. It uses the unit you picked in Settings. With fewer than two weights, there's no change to show.

## If it doesn't connect

- **It can't reach the server**: open `https://macronaut.example.com/health` in a browser on the same computer. If that doesn't load, the tool can't get through either
- **It's refused, or asks you to sign in**: the key is wrong or has ended. Check that it's still on the Connections page. If it is, make a new one and set the tool up again
- **It works in one terminal but not in another**: with Codex, `MACRONAUT_KEY` isn't set in the second one
- **It can read but not add**: its key is Read only. [Let it add](#let-a-tool-add-to-your-log) with a new one
- **Claude Code says `macronaut` already exists**: run `claude mcp remove --scope user macronaut`, then the setup again

## End a key

1. In Macronaut, open Settings and press **Manage connections**
2. Find the key under **Keys**
3. Press **End**

The tool is refused from its next request. Then take the setup out of the tool:

```sh
claude mcp remove --scope user macronaut
codex mcp remove macronaut
```

For Codex, delete the `MACRONAUT_KEY` line from your shell's startup file too.

A key has no end date. It lasts until you end it, your password is reset or your account is removed. A password reset ends all your keys and connections. Signing out of Macronaut doesn't end any, even with "Sign out of all devices".
