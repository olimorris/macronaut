# Connect Claude Code and Codex

Tell Claude Code or Codex "I had two eggs and toast" and it's in your log. Ask "how am I doing this month?" and get the answer from your own log. They use a key that you make in Macronaut. You choose whether a key can only read your log, add to it, or manage your goals, meals and foods too.

Any other tool works too, if it can use an MCP server over HTTP and send a fixed bearer token.

For Claude on the web, on the desktop or on your phone, follow [Connect Claude](connect-claude.md) instead. For ChatGPT, follow [Connect ChatGPT](connect-chatgpt.md), and for Gemini, [Connect Gemini](connect-gemini.md). Those don't take a key.

## Before you start

- The computer you run the tool on has to be able to reach Macronaut. The internet doesn't. An address that only works at home or over a VPN is fine
- `ORIGIN` doesn't have to be set
- What the tool reads is sent to the company that runs its model: Anthropic for Claude Code, OpenAI for Codex. That's the days you ask about, with what you ate, the totals and your goals. If you ask about your weight, it's your weights and their dates too. When it searches, it's also the foods, recipes and saved meals it finds, and any matches from Open Food Facts. The same company sees what the tool logs

## What you can allow

You pick one when you make a key:

- **Read only**: the tool can read your log, goals, saved meals and weight, and search the foods in Macronaut. It can't add, change or remove anything
- **Read and add**: the tool can also add to your log, change and remove entries, mark days complete or undo that, create foods, and look products up in Open Food Facts. That includes entries you added yourself. Everyone on your Macronaut can find the foods it creates and the products it picks
- **Read, add and manage**: the tool can also set your daily goals, create saved meals and recipes, and correct foods. Everyone on your Macronaut sees the recipes it creates. They see its changes to foods you created too. If it corrects a food from Open Food Facts, only you see the change

It can't add or change your weight, delete foods, saved meals or recipes, or touch your account with any of them.

When the tool removes an entry, it can't be undone. When you delete one in the app, you can press **Undo**.

## Make a key

1. In Macronaut, open Settings and press **Connections**
2. Press **Make an API key**
3. Give it a name that tells you where it's used, such as "Codex on my laptop"
4. Pick **Read only**, **Read and add** or **Read, add and manage**. Read only is selected to start with
5. Enter your password, and a 2FA code if you use one
6. Press **Make key**

The page shows the key. Under **Set it up**, pick **Claude Code**, **Codex** or **Something else** to see the setup for it, with your address and key filled in. Everything has a copy button. **The key is only shown once**, and reloading the page or coming back to it doesn't show it again. If you lose it, end it and make another.

Make one key for each tool and computer. Then you can end one without breaking the others.

Anyone who has a key can read your log and weight until you end it. With Read and add, they can change your log too. With Read, add and manage, they can also change your goals and foods, and create saved meals and recipes. So treat it like a password. Run the setup commands yourself, in your own terminal, and don't paste the key into an AI chat, even one that's helping you set this up. Pasting a command that contains it can leave it in your shell's history.

## Set up Claude Code

Under **Set it up**, pick **Claude Code**. Press **Copy command** and run it in a terminal. It looks like this:

```sh
claude mcp add --transport http --scope user macronaut https://macronaut.example.com/mcp --header "Authorization: Bearer <key>"
```

`--scope user` makes it work in every project. Claude Code saves the key, unencrypted, in its own settings file: `~/.claude.json`.

## Set up Codex

Under **Set it up**, pick **Codex**. Press **Copy commands** and run them in a terminal. They look like this:

```sh
export MACRONAUT_KEY="<key>"
codex mcp add macronaut --url https://macronaut.example.com/mcp --bearer-token-env-var MACRONAUT_KEY
```

Codex saves the name `MACRONAUT_KEY`, not the key. So the variable has to be set whenever Codex runs. `export` only sets it in that terminal, so add that line to your shell's startup file too, such as `~/.zshrc`.

If you'd rather edit `~/.codex/config.toml` yourself, set the variable, then press **Copy config** and add this in place of the second command:

```toml
[mcp_servers.macronaut]
url = "https://macronaut.example.com/mcp"
bearer_token_env_var = "MACRONAUT_KEY"
```

## Set up something else

Under **Set it up**, pick **Something else**. It shows the two things a tool needs:

- **Address**: `https://macronaut.example.com/mcp`
- **Header**: `Authorization: Bearer <key>`, sent with every request

## Check that it works

1. Start Claude Code or Codex. If it was already running, restart it
2. Type `/mcp`. `macronaut` should be in the list, and connected
3. Ask "what have I eaten today?" and allow it to use Macronaut if it asks
4. Compare the answer with Today in Macronaut

The Connections page then says when the key was last used.

If it's the wrong day, open Macronaut in a browser once. That's how it learns your time zone.

## Change what a tool can do

A key keeps the permission it was made with. One from before there was a choice can only read, and one with Read and add can't set goals, save meals or correct foods. To change that, make a new key:

1. [Make a key](#make-a-key), and pick **Read and add** or **Read, add and manage**
2. Take the old setup out of the tool, with the command under [End a key](#end-a-key)
3. Set the tool up with the new key, and restart it. For Codex, change `MACRONAUT_KEY` in your shell's startup file too
4. On the Connections page, end the old key

To let it do less, do the same and pick a smaller one.

## Ask it things

To log food:

- "I had two eggs and toast for breakfast"
- "Log my usual lunch", if you have a saved meal called that
- "I ate out last night. Burger and chips, log your best guess"
- "Add 50 g of Sainsbury's houmous"
- "Here's the packet. Log 40 g of it"
- "Nobody has this one. Create it from the label"
- "That was 200 g of rice, not 150 g"

If the label doesn't show calories, protein, carbs or fat, the food it creates has that value as unknown, not zero.

You can also send a photo of a meal and say "add this to my food log". You get a line for each food, such as turkey, potatoes and gravy. The amounts are guesses, even when the food came from Macronaut, so check them. The photo goes to the company that runs the tool's model and not to Macronaut.

To say you've finished logging a day:

- "That's me done for today"
- "Mark yesterday complete"
- "Undo that, I've got a snack to add"

To set things up, with Read, add and manage:

- "Save this as my usual turkey mince lunch: 150 g of turkey mince, 200 g of rice and 80 g of peas". From then on, "log my usual turkey mince lunch" is enough
- "Create a chilli recipe from these ingredients. It makes 4 portions"
- "Set my protein goal to 150 g"
- "The label says this bread has 240 kcal per 100 g. Correct it"

To look back:

- "What have I eaten today?"
- "How am I doing this month?"
- "How often did I go over my calories last week?"
- "What do I eat most?"
- "Show me each day last week"
- "What do I average on the days I marked complete?"
- "How is my weight going this month?"
- "Is what I'm eating showing in my weight?"

The tool is told to look for what you ate in three steps:

1. In Macronaut
2. In [Open Food Facts](https://world.openfoodfacts.org), by barcode or by brand and name
3. If neither has it, it logs its own estimate

When it finds the food, Macronaut works out the numbers.

Looking in Open Food Facts needs **Read and add** or **Read, add and manage**. Your server sends them the barcode or the words the tool searches for, and nothing about you. The product it picks is saved for everyone on your Macronaut. The other matches aren't saved.

Anyone can edit Open Food Facts, so check a product's numbers against the packet. If Open Food Facts is down or has had too many requests, the tool should tell you and ask before it estimates.

Sometimes the name matches something that isn't what you ate. Macronaut shows the tool the matches first, and saves nothing. The tool can only log the estimate once it has seen them and says none fit.

Everything it adds has a star beside it on Today, and an estimate says it's one. Check what it logged, because it can pick the wrong food or amount. You can change or remove any of it in Macronaut.

The tool can read and log alcohol, in grams, and caffeine, in milligrams. Most foods don't list them, so a total can be lower than what you really had. The tool should mention that only when you ask about one of them.

New goals start today, and past days keep the ones they had. Correcting a food doesn't change what you've already logged. The tool is told to give you the old and new values before it changes a goal or a food, so check them. It can only change foods you created and foods from Open Food Facts.

For a week or a month, Macronaut gives the tool each logged day's calories, protein, carbs and fat, your goals for it, and whether you marked it complete. It lists up to 31 days, the most recent ones. A longer period still counts in full in the averages.

Macronaut works out the averages, and how often you were over or under your goals, twice: for all the days you logged, and for only the ones you marked complete. Days with nothing logged don't lower them.

Today counts once you mark it complete. Until then it's left out of the averages, and the tool gets it separately.

Marking a day complete needs **Read and add** or **Read, add and manage**. The tool should only do it when you say you've finished, not because it thinks you have. It's the same mark as the button on Today, so you can undo it there too. You can still add food to a day that's marked.

For your weight, it works out the change from the first to the last one in the period. Today's counts. It uses the unit you picked in Settings. With fewer than two weights, there's no change to show.

## If it doesn't connect

- **It can't reach the server**: open `https://macronaut.example.com/health` in a browser on the same computer. If that doesn't load, the tool can't get through either
- **It's refused, or asks you to sign in**: the key is wrong or has ended. Check that it's still on the Connections page. If it is, make a new one and set the tool up again
- **It works in one terminal but not in another**: with Codex, `MACRONAUT_KEY` isn't set in the second one
- **It can read but not add, or can't change goals, meals or foods**: its key doesn't allow it. [Change what it can do](#change-what-a-tool-can-do) with a new one
- **Claude Code says `macronaut` already exists**: run `claude mcp remove --scope user macronaut`, then the setup again

## End a key

1. In Macronaut, open Settings and press **Connections**
2. Find the key under **API keys** and press **End**. Macronaut says what it will no longer be able to do
3. Press **End** again to confirm, or **Cancel** to keep it

The tool is refused from its next request. Then take the setup out of the tool:

```sh
claude mcp remove --scope user macronaut
codex mcp remove macronaut
```

For Codex, delete the `MACRONAUT_KEY` line from your shell's startup file too.

A key has no end date. It lasts until you end it, your password is reset or your account is removed. A password reset ends all your keys and connections. Signing out of Macronaut doesn't end any, even with "Sign out of all devices".
