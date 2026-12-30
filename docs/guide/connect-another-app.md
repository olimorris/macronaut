# Connect another app

Claude and ChatGPT are built in. Any other app can connect too, if it speaks MCP, signs in with OAuth and lets you type in a client ID and secret. You add it in Macronaut first, which gives you the ID and secret to paste into the app. This guide uses Google's Gemini as the example.

**This is untested with the real Gemini.** Macronaut has been tested with a stand-in that behaves as the standards say. If a step here doesn't match what you see, follow [Google's help page](https://support.google.com/gemini/answer/17209137), which may have changed.

## Before you start

- For Gemini, Google's [help page](https://support.google.com/gemini/answer/17209137) says you have to be 18 or over, in the US, and using a personal Google Account (work and school accounts aren't supported), with History turned on. You add a custom app in the Gemini web app, and can then use it in the mobile app too
- Macronaut has to be reachable from the public internet over HTTPS. Gemini connects from Google's servers, not from your computer, so an address that only works at home or over a VPN won't do
- `ORIGIN` has to be set. In `.env`, give it the address people open, then run `docker compose up -d`:

  ```sh
  ORIGIN=https://macronaut.example.com
  ```

  Without it, connecting apps is off, and Macronaut says so when you try to add an app

- What the app reads is sent to the company that runs it, which is Google for Gemini. That's the days you ask about, with what you ate, the totals and your goals. If you ask about your weight, it's your weights and their dates too. When it searches, it's also the foods, recipes and saved meals it finds, and any matches from Open Food Facts. The company sees what the app logs too

## Add it

The app has a **redirect address**, which is where Macronaut sends you back after you allow it. Macronaut only ever sends you to the exact address you give it. Some apps show it before they ask for an ID, and some only after. Either order works.

In the app, start adding a custom app. For Gemini, on [gemini.google.com](https://gemini.google.com):

1. Open **Settings**, then **Connected Apps**
2. Press **Add a custom app**
3. Enter your Macronaut address with `/mcp` on the end:

   ```
   https://macronaut.example.com/mcp
   ```

4. Press **Show more** next to "Advanced features", which is where the ID and secret go

Google's help page doesn't say where Gemini shows its redirect address. People using it with other servers have reported a **Copy redirect URI** button in this dialog that works before anything else is filled in, and an address that's different for each Google account. Neither is Google's own documentation.

### If you can copy the redirect address first

1. In Macronaut, open Settings, press **Connections**, then **Add another app**
2. Enter a name, such as Gemini, and paste the redirect address
3. Press **Add app**
4. Copy the **ID** and **Secret** into the app. The secret is only shown once
5. Carry on in the app. For Gemini, press **Next**

### If the app only shows it after you enter an ID

1. In Macronaut, open Settings, press **Connections**, then **Add another app**
2. Enter a name, leave **Redirect address** blank and press **Add app**
3. Copy the **ID** and **Secret** into the app. The secret is only shown once
4. Copy the redirect address the app now shows
5. In Macronaut, press **add the address here** under the ID, or go to **Connections** and press **Add its redirect address** under the app. Paste it and press **Save address**
6. Carry on in the app

Until the address is saved, trying to connect shows a page that says it's missing. You can change it later with **Change its redirect address**. The ID and secret stay the same.

If you lose the secret, remove the app and add it again.

## Allow it

1. When the app opens Macronaut, sign in with your password, and your 2FA code if you use one. If you're already signed in, you skip this
2. The page asks to let the app use Macronaut, under the name you gave it. Check that it names your account, and where you go next
3. Pick **Read only**, **Read and add** or **Read, add and manage**. They mean the same as [for Claude](connect-claude.md#what-you-can-allow)
4. Enter your password, and a 2FA code if you use one. A code works once, so if you've just signed in with one, wait for the next
5. Press **Allow**

Only you can allow an app you added. Anyone else who opens its request is told Macronaut doesn't know it. To let someone else use the same kind of app, they add their own.

## Change what it can do

Under **Apps** in **Connections**, press **End** next to it, then **End** again. Connect it again from the app, and pick the permission you want.

## Stop it using your log

- **End** a connection under **Apps** to stop that connection. The app stays under **Apps you added**, so you can connect it again with the same ID and secret
- **Remove** it under **Apps you added**, then **Remove** again, to delete the app along with its connections. It's refused from its next request. To use it again, add it again and paste in a new ID and secret

Removing Macronaut from the app doesn't necessarily tell Macronaut, so remove or end it here too. What the app has already read stays with the company that runs it.

A connection also ends after 90 days without use, or a year after you allowed it.

## After a password change

Changing or resetting your password ends every connection, and **removes every app you added**. Add the app again, and put the new ID and secret into it. You may need to remove the old one in the app first.

## If it doesn't connect

- **Macronaut says the app still needs its redirect address**: add it under **Apps you added**
- **Macronaut says it asked to send you to an address that isn't one of its own**: the saved redirect address differs from the app's. Copy it again and use **Change its redirect address**. Two people, or two Google accounts, can have different ones
- **Macronaut says it doesn't know the app**: check the ID, and that you're signed in to Macronaut as the person who added it
- **The app says the ID or secret is wrong**: paste them again, or remove the app and add it again
- **The app can't reach the server**: open `https://macronaut.example.com/.well-known/oauth-protected-resource/mcp` on your phone with Wi-Fi off. You should see a few lines that include your address
- **The app says it has to register itself**: Macronaut doesn't support Dynamic Client Registration. The app has to accept a typed-in ID and secret
