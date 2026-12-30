# Connect Claude

Tell Claude "I had two eggs and toast" and it's in your log. Ask "how am I doing this month?" and get the answer from your own log. You choose whether Claude can only read your log, add to it, or manage your goals, meals and foods too.

## Before you start

- Macronaut has to be reachable from the public internet over HTTPS. Claude connects from Anthropic's servers, not from your phone or computer, so an address that only works at home or over a VPN won't do
- `ORIGIN` has to be set. In `.env`, give it the address people open, then run `docker compose up -d`:

  ```sh
  ORIGIN=https://macronaut.example.com
  ```

  Without it, connecting apps is off, and `docker compose logs app` says so. The rest of Macronaut still works

- What Claude reads is sent to Anthropic. That's the days you ask about, with what you ate, the totals and your goals. If you ask about your weight, it's your weights and their dates too. When it searches, it's also the foods, recipes and saved meals it finds, and any matches from Open Food Facts. Anthropic sees what Claude logs too

## What you can allow

You pick one when you connect:

- **Read only**: Claude can read your log, goals, saved meals and weight, and search the foods in Macronaut. It can't add, change or remove anything
- **Read and add**: Claude can also add to your log, change and remove entries, mark days complete or undo that, create foods, and look products up in Open Food Facts. That includes entries you added yourself. Everyone on your Macronaut can find the foods it creates and the products it picks
- **Read, add and manage**: Claude can also set your daily goals, create saved meals and recipes, and correct foods. Everyone on your Macronaut sees the recipes it creates. They see its changes to foods you created too. If it corrects a food from Open Food Facts, only you see the change

It can't add or change your weight, delete foods, saved meals or recipes, or touch your account with any of them.

When Claude removes an entry, it can't be undone. When you delete one in the app, you can press **Undo**.

## Add it on the web

These steps are for the Free, Pro, Max and Ultra plans. On Team and Enterprise, an Owner adds the connector for everyone first, then each person connects their own account.

1. In Claude, open [Connectors](https://claude.ai/customize/connectors)
2. Select **Add**, then **Add custom connector**
3. Enter your Macronaut address with `/mcp` on the end, then select **Continue**:

   ```
   https://macronaut.example.com/mcp
   ```

   Type it exactly, with `https://` and nothing after `/mcp`. A slash on the end stops it working

4. Keep the sign-in settings Claude picked, and select **Add**
5. Select **Connect**. Claude opens Macronaut
6. Sign in with your password, and your 2FA code if you use one. If you're already signed in, you skip this
7. The page asks "Let Claude use Macronaut?". Check that it names your account and `claude.ai`
8. Pick **Read only**, **Read and add** or **Read, add and manage**. Read only is selected to start with
9. Enter your password, and a 2FA code if you use one. Allow asks for them even if you've just signed in. A code works once, so if you've just signed in with one, wait for the next
10. Press **Allow** at the bottom

You're sent back to Claude, and it's connected. Each person who uses your Macronaut does this with their own Claude account, and only ever sees their own log and weight.

## Use it on your phone

There's nothing more to set up. Sign in to the Claude app with the same Claude account, and the connector is there.

## Change what Claude can do

A connection keeps the permission you picked. One from before there was a choice can only read, and one with Read and add can't set goals, save meals or correct foods. Approve it again to change that:

1. In Claude, open [Connectors](https://claude.ai/customize/connectors) and disconnect Macronaut
2. Select **Connect**. Claude opens Macronaut
3. Pick **Read and add** or **Read, add and manage**, enter your password, and a 2FA code if you use one, then press **Allow**. You're asked for them even if you've just signed in
4. In Macronaut, open Settings and press **Connections**. Claude may be listed twice under **Apps**. Press **End** on the one with the old permission, then **End** again to confirm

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
- "I had a double espresso, about 120 mg of caffeine"

If the label doesn't show calories, protein, carbs or fat, the food it creates has that value as unknown, not zero.

You can also send a photo of a meal and say "add this to my food log". You get a line for each food, such as turkey, potatoes and gravy. The amounts are guesses, even when the food came from Macronaut, so check them. The photo goes to Anthropic and not to Macronaut.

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
- "How much alcohol did I have yesterday?"
- "How is my weight going this month?"
- "Is what I'm eating showing in my weight?"

Claude is told to look for what you ate in three steps:

1. In Macronaut
2. In [Open Food Facts](https://world.openfoodfacts.org), by barcode or by brand and name
3. If neither has it, it logs its own estimate

When it finds the food, Macronaut works out the numbers.

Looking in Open Food Facts needs **Read and add** or **Read, add and manage**. Your server sends them the barcode or the words Claude searches for, and nothing about you. The product it picks is saved for everyone on your Macronaut. The other matches aren't saved.

Anyone can edit Open Food Facts, so check a product's numbers against the packet. If Open Food Facts is down or has had too many requests, Claude should tell you and ask before it estimates.

Sometimes the name matches something that isn't what you ate. Macronaut shows Claude the matches first, and saves nothing. Claude can only log the estimate once it has seen them and says none fit.

Everything it adds has a star beside it on Today, and an estimate says it's one. Check what it logged, because it can pick the wrong food or amount. You can change or remove any of it in Macronaut.

Claude can read and log alcohol, in grams, and caffeine, in milligrams. Most foods don't list them, so a total can be lower than what you really had. Claude should mention that only when you ask about one of them.

New goals start today, and past days keep the ones they had. Correcting a food doesn't change what you've already logged. Claude is told to give you the old and new values before it changes a goal or a food, so check them. It can only change foods you created and foods from Open Food Facts.

For a week or a month, Macronaut gives Claude each logged day's calories, protein, carbs and fat, your goals for it, and whether you marked it complete. It lists up to 31 days, the most recent ones. A longer period still counts in full in the averages.

Macronaut works out the averages, and how often you were over or under your goals, twice: for all the days you logged, and for only the ones you marked complete. Days with nothing logged don't lower them.

Today counts once you mark it complete. Until then it's left out of the averages, and Claude gets it separately.

Marking a day complete needs **Read and add** or **Read, add and manage**. Claude should only do it when you say you've finished, not because it thinks you have. It's the same mark as the button on Today, so you can undo it there too. You can still add food to a day that's marked.

For your weight, it works out the change from the first to the last one in the period. Today's counts. It uses the unit you picked in Settings. With fewer than two weights, there's no change to show.

## Check the answer

1. Start a new chat and ask "what have I eaten today?"
2. If Claude asks to use Macronaut, allow it
3. Compare the answer with Today in Macronaut

The answer should say which day it covers. If a food has no value for something, such as salt, Claude should tell you it's unknown and that the total is incomplete.

If it's the wrong day, open Macronaut in a browser once. That's how it learns your time zone.

## If it doesn't connect

- **Claude can't reach the server**: open `https://macronaut.example.com/.well-known/oauth-protected-resource/mcp` on your phone with Wi-Fi off. You should see a few lines that include your address. If they say connecting apps is turned off, set `ORIGIN`
- **It works in your browser but not in Claude**: a firewall or a Cloudflare rule that blocks bots can stop Claude connecting. Let [Anthropic's addresses](https://platform.claude.com/docs/en/api/ip-addresses) through
- **Macronaut says the app can't connect**: of the Claude apps, only the web, desktop and phone ones can connect this way. Claude Code [uses a key](connect-claude-code-and-codex.md) instead. [ChatGPT](connect-chatgpt.md) and [Gemini](connect-gemini.md) can sign in too, and each has its own guide
- **Claude says it isn't allowed to add, or to change goals, meals or foods**: its permission doesn't cover it. [Approve it again](#change-what-claude-can-do)
- **The address in Claude is different from `ORIGIN`**: they have to match. Remove the connector and add it again with the right one

## Stop Claude using your log

1. In Macronaut, open Settings and press **Connections**
2. Find Claude under **Apps**. It says what it can do, when it was added and when it was last used
3. Press **End**. Macronaut says what Claude will no longer be able to do
4. Press **End** again to confirm, or **Cancel** to keep it

Claude is refused from its next request. To use it again, connect it again. What Claude has already read stays in your chats, and what it logged stays in your log.

Removing the connector in Claude stops you using it there, but Macronaut only ends the connection if Claude tells it to. So end it in Macronaut too.

A connection also ends:

- After 90 days without use, or a year after you allowed it
- When your password is reset. That ends all your connections and keys
- When your account is removed

Signing out of Macronaut doesn't end it, even with "Sign out of all devices".
