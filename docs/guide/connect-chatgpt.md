# Connect ChatGPT

Tell ChatGPT "I had two eggs and toast" and it's in your log. Ask "how am I doing this month?" and get the answer from your own log. You choose whether ChatGPT can only read your log, add to it, or manage your goals, meals and foods too.

Macronaut has been tested against a stand-in for ChatGPT, not yet against ChatGPT itself. If a step here doesn't match what you see, follow [OpenAI's help page](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt), which changes often.

## Before you start

- You need a ChatGPT plan that allows custom MCP servers. On 30 December 2026, [OpenAI's help page](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) said that's Business and Enterprise/Edu. On Business, only admins and owners can create them. On Enterprise/Edu, admins and owners can, and members they give permission to
- Use ChatGPT on the web to connect. OpenAI says this isn't supported on mobile
- Macronaut has to be reachable from the public internet over HTTPS. ChatGPT connects from OpenAI's servers, not from your computer, so an address that only works at home or over a VPN won't do
- `ORIGIN` has to be set. In `.env`, give it the address people open, then run `docker compose up -d`:

  ```sh
  ORIGIN=https://macronaut.example.com
  ```

  Without it, connecting apps is off, and `docker compose logs app` says so. The rest of Macronaut still works

- What ChatGPT reads is sent to OpenAI. That's the days you ask about, with what you ate, the totals and your goals. If you ask about your weight, it's your weights and their dates too. When it searches, it's also the foods, recipes and saved meals it finds, and any matches from Open Food Facts. OpenAI sees what ChatGPT logs too

## What you can allow

You pick one when you connect:

- **Read only**: ChatGPT can read your log, goals, saved meals and weight, and search the foods in Macronaut. It can't add, change or remove anything
- **Read and add**: ChatGPT can also add to your log, change and remove entries, mark days complete or undo that, create foods, and look products up in Open Food Facts. That includes entries you added yourself. Everyone on your Macronaut can find the foods it creates and the products it picks
- **Read, add and manage**: ChatGPT can also set your daily goals, create saved meals and recipes, and correct foods. Everyone on your Macronaut sees the recipes it creates. They see its changes to foods you created too. If it corrects a food from Open Food Facts, only you see the change

It can't add or change your weight, delete foods, saved meals or recipes, or touch your account with any of them.

When ChatGPT removes an entry, it can't be undone. When you delete one in the app, you can press **Undo**.

## Connect it

1. In ChatGPT on the web, open **Plugins**
2. Select the plus button, then **Add custom MCP server**
3. Enter a name, such as Macronaut
4. Under **Connection**, enter your Macronaut address with `/mcp` on the end:

   ```
   https://macronaut.example.com/mcp
   ```

   Type it exactly, with `https://` and nothing after `/mcp`. A slash on the end stops it working

5. Set up authentication with OAuth. There's no client ID or secret to type in. If ChatGPT asks how to register, pick **CIMD** (Client ID Metadata Document), not dynamic registration (DCR), which Macronaut doesn't have
6. Accept the risk warning, then select **Create as a plugin**
7. When ChatGPT opens Macronaut, sign in with your password, and your 2FA code if you use one. If you're already signed in, you skip this
8. The page asks "Let ChatGPT use Macronaut?". Check that it names your account and `chatgpt.com`
9. Pick **Read only**, **Read and add** or **Read, add and manage**. Read only is selected to start with
10. Enter your password, and a 2FA code if you use one. Allow asks for them even if you've just signed in. A code works once, so if you've just signed in with one, wait for the next
11. Press **Allow** at the bottom

You're sent back to ChatGPT, and it's connected. To use it, start a new chat, type `@` and pick the plugin.

A connection only ever reaches the log and weight of the person who signed in to Macronaut and pressed **Allow**. To let other people in your workspace use the plugin, see OpenAI's help page on publishing it.

## Ask it things

Ask ChatGPT what you'd [ask Claude](connect-claude.md#ask-it-things). What that section says about looking up foods, estimates, completing days and working out averages holds for ChatGPT too. A photo you send goes to OpenAI and not to Macronaut.

## Check the answer

1. Start a new chat, pick the plugin and ask "what have I eaten today?"
2. If ChatGPT asks to use Macronaut, allow it
3. Compare the answer with Today in Macronaut

The answer should say which day it covers. If a food has no value for something, such as salt, ChatGPT should tell you it's unknown and that the total is incomplete.

If it's the wrong day, open Macronaut in a browser once. That's how it learns your time zone.

## Change what ChatGPT can do

A connection keeps the permission you picked. To change it:

1. In Macronaut, open Settings and press **Connections**
2. Find ChatGPT under **Apps**, press **End**, then **End** again to confirm
3. Connect it again in ChatGPT, and pick the permission you want. If ChatGPT doesn't ask you to sign in again, remove the plugin and add it as above

## If it doesn't connect

- **There's no way to add a custom MCP server**: check your plan and your role in the workspace under [Before you start](#before-you-start)
- **ChatGPT can't reach the server**: open `https://macronaut.example.com/.well-known/oauth-protected-resource/mcp` on your phone with Wi-Fi off. You should see a few lines that include your address. If they say connecting apps is turned off, set `ORIGIN`
- **It works in your browser but not in ChatGPT**: a firewall or a Cloudflare rule that blocks bots can stop ChatGPT connecting. Let [OpenAI's addresses](https://openai.com/chatgpt-connectors-oauth.json) through
- **Macronaut says it doesn't know the app**: check that you picked **CIMD**, not another way of registering. Your server also has to be able to reach `chatgpt.com`
- **ChatGPT says it isn't allowed to add, or to change goals, meals or foods**: its permission doesn't cover it. [Change it](#change-what-chatgpt-can-do)
- **The address in ChatGPT is different from `ORIGIN`**: they have to match. Remove the plugin and add it again with the right one

## Stop ChatGPT using your log

1. In Macronaut, open Settings and press **Connections**
2. Find ChatGPT under **Apps**. It says what it can do, when it was added and when it was last used
3. Press **End**. Macronaut says what ChatGPT will no longer be able to do
4. Press **End** again to confirm, or **Cancel** to keep it

ChatGPT is refused from its next request. To use it again, connect it again. What ChatGPT has already read stays in your chats, and what it logged stays in your log.

Removing the plugin in ChatGPT stops you using it there, but Macronaut only ends the connection if ChatGPT tells it to. So end it in Macronaut too.

A connection also ends:

- After 90 days without use, or a year after you allowed it
- When your password is reset. That ends all your connections and keys
- When your account is removed

Signing out of Macronaut doesn't end it, even with "Sign out of all devices".
