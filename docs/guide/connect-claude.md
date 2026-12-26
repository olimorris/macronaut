# Connect Claude

Ask Claude "what have I eaten today?" and get the answer from your own log. Claude can read your log and your goals. It can't add or change anything.

This hasn't been tested with the real Claude app yet. It's been tested with a stand-in that follows Claude's published requirements.

## Before you start

- Macronaut has to be reachable from the public internet over HTTPS. Claude connects from Anthropic's servers, not from your phone or computer, so an address that only works at home or over a VPN won't do
- `ORIGIN` has to be set. In `.env`, give it the address people open, then run `docker compose up -d`:

  ```sh
  ORIGIN=https://macronaut.example.com
  ```

  Without it, connecting apps is off, and `docker compose logs app` says so. The rest of Macronaut still works

- The food log data Claude reads is sent to Anthropic. That's the day you ask about: what you ate, the totals and your goals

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
7. Check that the page names Claude, your account and `claude.ai`, then press **Allow**

You're sent back to Claude, and it's connected. Each person who uses your Macronaut does this with their own Claude account, and only ever sees their own log.

## Use it on your phone

There's nothing more to set up. Sign in to the Claude app with the same Claude account, and the connector is there.

## Check the answer

1. Start a new chat and ask "what have I eaten today?"
2. If Claude asks to use Macronaut, allow it
3. Compare the answer with Today in Macronaut

The answer should say which day it covers. If a food has no value for something, such as salt, Claude should tell you it's unknown and that the total is incomplete.

If it's the wrong day, open Macronaut in a browser once. That's how it learns your time zone.

## If it doesn't connect

- **Claude can't reach the server**: open `https://macronaut.example.com/.well-known/oauth-protected-resource/mcp` on your phone with Wi-Fi off. You should see a few lines that include your address. If they say connecting apps is turned off, set `ORIGIN`
- **It works in your browser but not in Claude**: a firewall or a Cloudflare rule that blocks bots can stop Claude connecting. Let [Anthropic's addresses](https://platform.claude.com/docs/en/api/ip-addresses) through
- **Macronaut says the app can't connect**: only Claude's web, desktop and phone apps can. Claude Code [uses a key](connect-claude-code-and-codex.md) instead
- **The address in Claude is different from `ORIGIN`**: they have to match. Remove the connector and add it again with the right one

## Stop Claude reading your log

1. In Macronaut, open Settings and press **Manage connections**
2. Find Claude under **Apps**. It says when it was added and when it was last used
3. Press **End**

Claude is refused from its next request. To use it again, connect it again. What Claude has already read stays in your chats.

Removing the connector in Claude stops you using it there, but Macronaut only ends the connection if Claude tells it to. So end it in Macronaut too.

A connection also ends:

- After 90 days without use, or a year after you allowed it
- When your password is reset. That ends all your connections and keys
- When your account is removed

Signing out of Macronaut doesn't end it, even with "Sign out of all devices".
