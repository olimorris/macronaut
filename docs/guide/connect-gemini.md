# Connect Gemini

Tell Gemini "I had two eggs and toast" and it's in your log. Ask "how am I doing this month?" and get the answer from your own log. You choose whether Gemini can only read your log, add to it, or manage your goals, meals and foods too.

**This hasn't been confirmed with the real Gemini yet.** On 30 December 2026, connecting this way was tried with the real Gemini, and Macronaut refused it. That's been fixed, but the fix has only been tested against a stand-in for Gemini. If a step here doesn't match what you see, follow [Google's help page](https://support.google.com/gemini/answer/17209137), which may have changed.

## Before you start

- On 30 December 2026, [Google's help page](https://support.google.com/gemini/answer/17209137) said you have to be 18 or over, in the US, and using a personal Google Account, not a work or school one. **History** has to be on in Gemini
- Use Gemini on the web to connect. Once it's connected, it works in the Gemini mobile app too
- Macronaut has to be reachable from the public internet over HTTPS. Gemini connects from Google's servers, not from your computer, so an address that only works at home or over a VPN won't do
- Your server has to be able to reach `accountlinking.google.com`, where Google describes Gemini
- `ORIGIN` has to be set. In `.env`, give it the address people open, then run `docker compose up -d`:

  ```sh
  ORIGIN=https://macronaut.example.com
  ```

  Without it, connecting apps is off, and `docker compose logs app` says so. The rest of Macronaut still works

- What Gemini reads is sent to Google. That's the days you ask about, with what you ate, the totals and your goals. If you ask about your weight, it's your weights and their dates too. When it searches, it's also the foods, recipes and saved meals it finds, and any matches from Open Food Facts. Google sees what Gemini logs too

## Connect it

1. On [gemini.google.com](https://gemini.google.com), open **Settings**, then **Connected Apps**
2. Under **Custom apps**, add a custom app
3. Enter your Macronaut address with `/mcp` on the end:

   ```
   https://macronaut.example.com/mcp
   ```

   Type it exactly, with `https://` and nothing after `/mcp`. A slash on the end stops it working

4. Leave **Advanced features** alone. There's no ID or secret to type in
5. Press **Next**
6. When Gemini opens Macronaut, sign in with your password, and your 2FA code if you use one. If you're already signed in, you skip this
7. The page asks "Let Gemini use Macronaut?". Check that it names your account and `oauth-redirect.googleusercontent.com`, which is Google's
8. Pick **Read only**, **Read and add** or **Read, add and manage**. They mean the same as [for Claude](connect-claude.md#what-you-can-allow). Read only is selected to start with
9. Enter your password, and a 2FA code if you use one. Allow asks for them even if you've just signed in. A code works once, so if you've just signed in with one, wait for the next
10. Press **Allow** at the bottom

You're sent back to Gemini, and it's connected.

### If someone sent you the link

**Press Refuse.** Only allow Gemini if you've just added Macronaut in your own Gemini, as above.

Anyone with a Google Account can start connecting their Gemini to your Macronaut, then send you the page that asks you to allow it. If you allowed it, their Gemini could use your log and weight. Macronaut can't tell whose Gemini is asking.

If you've already allowed one, [end it](#stop-gemini-using-your-log).

## Ask it things

Type `@` and pick the app, so that Gemini uses it. Then ask what you'd [ask Claude](connect-claude.md#ask-it-things). What that section says about looking up foods, estimates, completing days and working out averages holds for Gemini too. A photo you send goes to Google and not to Macronaut.

Google says Gemini asks you to confirm before it adds or changes anything.

To check that it works, ask "what have I eaten today?" and compare the answer with Today in Macronaut. If it's the wrong day, open Macronaut in a browser once. That's how it learns your time zone.

## Change what Gemini can do

A connection keeps the permission you picked. To change it:

1. In Macronaut, open Settings and press **Connections**
2. Find Gemini under **Apps**, press **End**, then **End** again to confirm
3. In Gemini, remove the custom app and add it again as above. Pick the permission you want

## If it doesn't connect

- **There's no way to add a custom app**: check Google's limits under [Before you start](#before-you-start)
- **Gemini can't reach the server**: open `https://macronaut.example.com/.well-known/oauth-protected-resource/mcp` on your phone with Wi-Fi off. You should see a few lines that include your address. If they say connecting apps is turned off, set `ORIGIN`
- **It works in your browser but not in Gemini**: a firewall or a Cloudflare rule that blocks bots can stop Gemini connecting. Let Google's servers through
- **Macronaut says it doesn't know the app, or couldn't read its details**: check that your server can reach `accountlinking.google.com`, and that **Advanced features** was left alone. If both are right, Google may have changed how Gemini identifies itself, which stops new connections until Macronaut is updated. [Upgrade](install.md#upgrade), then try again
- **Macronaut says it asked to send you to an address that isn't one of its own**: Google may have changed the address too. [Upgrade](install.md#upgrade), then try again
- **Gemini says it isn't allowed to add, or to change goals, meals or foods**: its permission doesn't cover it. [Change it](#change-what-gemini-can-do)
- **The address in Gemini is different from `ORIGIN`**: they have to match. Remove the custom app and add it again with the right one

## Stop Gemini using your log

1. In Macronaut, open Settings and press **Connections**
2. Find Gemini under **Apps**. It says what it can do, when it was added and when it was last used
3. Press **End**. Macronaut says what Gemini will no longer be able to do
4. Press **End** again to confirm, or **Cancel** to keep it

Gemini is refused from its next request. To use it again, connect it again. What Gemini has already read stays with Google, and what it logged stays in your log.

Removing the app in Gemini stops you using it there, but Macronaut only ends the connection if Gemini tells it to. So end it in Macronaut too.

A connection also ends:

- After 90 days without use, or a year after you allowed it
- When your password is changed or reset. That ends all your connections and keys
- When your account is removed

Signing out of Macronaut doesn't end it, even with "Sign out of all devices".
