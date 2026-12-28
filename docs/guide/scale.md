# Take weights from a scale

Step on your Withings scale and your weight shows up in Macronaut, with nothing typed. [IFTTT](https://ifttt.com) sits in the middle: it notices the new weight and sends it on. Anything else that can send a JSON request can do the same.

**Weights have arrived from a real scale.** Some details are still unconfirmed. The steps follow what IFTTT's pages said in December 2026, and say where those pages weren't clear.

## Before you start

- Macronaut has to be reachable from the public internet over HTTPS. The request comes from IFTTT's servers, so an address that only works at home or over a VPN won't do. To check, open `https://macronaut.example.com/health` on your phone with Wi-Fi off
- You need a Withings scale that already sends weights to the Withings app, and an IFTTT account
- IFTTT's pages disagree about its Free plan. The [plans page](https://ifttt.com/plans) says Webhooks is on every plan. The [rate limits page](https://help.ifttt.com/hc/en-us/articles/1260803229749-IFTTT-Service-Rate-Limits) lists it as not available on Free. See whether yours offers it before you pay for anything
- Withings and IFTTT both see your weight. IFTTT also keeps your username and weight code in its settings. Their privacy terms cover it from there
- If you use a proxy, make sure [`ADDRESS_HEADER` is set](install.md) as its section says. Without it, every visitor looks the same, so someone else's wrong codes can make your scale wait

## Make a weight code

You get a weight code by adding your scale in Macronaut. It can only add weights to your account. It can't read anything or change anything.

If an AI agent is helping you run Macronaut, it doesn't need the code, so do these steps yourself. The one exception is the [setup prompt](#the-quick-way-paste-the-prompt), which contains the code. You can choose to paste that into IFTTT or Claude yourself.

1. Open Macronaut once in a browser, so that it knows your time zone
2. In Settings, press **Connections**
3. Press **Add a scale**
4. Give it a name, such as "Bathroom scale"
5. Enter your password, and a 2FA code if you use one
6. Press **Make weight code**

Leave the page open. It shows the code, a prompt that asks for the whole setup, and a value to copy for each field in IFTTT. **They're only shown once**, and reloading the page or coming back to it doesn't show them again. If you lose the code, end it and make another.

## Set up IFTTT

### The quick way: paste the prompt

1. Under **Set it up with a prompt**, press **Copy prompt**
2. Paste it into IFTTT or Claude. It has every value filled in, and asks for the Applet to be made. If that can't be done, it asks for help with one step at a time
3. Once the Applet is saved, check that IFTTT shows `{{Weight}}`, `{{Unit}}` and `{{DateAndTime}}` in the body as ingredients
4. Step on the scale. When the weight has [had time to arrive](#how-long-it-takes), open **Connections** in Settings. The code under **Scale** should no longer say **Never used**

**The prompt contains your weight code.** Whoever you paste it to can add weights to your account until you [end the code](#end-a-code).

We haven't confirmed how well the prompt works in IFTTT or Claude. If it gets stuck, use the steps below.

### By hand

1. In IFTTT, press **Create**, then add an **If This**
2. Pick **Withings**, then **When I have a new weight**. Connect your Withings account if it asks
3. For **Weight unit**, pick kilograms. Pounds should work too, but we couldn't confirm how IFTTT writes them. Macronaut takes `lb`, `lbs`, `pound` and `pounds`. It shows weights in the unit you picked in Settings either way
4. Add a **Then That**. Pick **Webhooks**, then **Make a web request**
5. Under **Set it up by hand**, copy each value from Macronaut into the field with the same name:

   | Field              | What it looks like                                                                           |
   | ------------------ | -------------------------------------------------------------------------------------------- |
   | URL                | `https://macronaut.example.com/api/weight`                                                   |
   | Method             | `POST`                                                                                       |
   | Content Type       | `application/json`                                                                           |
   | Additional Headers | `Authorization: Bearer <code>`                                                               |
   | Body               | `{"username": "ann", "weight": "{{Weight}}", "unit": "{{Unit}}", "time": "{{DateAndTime}}"}` |

6. Check that IFTTT shows `{{Weight}}`, `{{Unit}}` and `{{DateAndTime}}` in the body as ingredients. We couldn't confirm that it accepts them pasted in. If it doesn't, replace each one using IFTTT's button for adding an ingredient, and keep the quotes around it
7. Save it

The code goes in the header and not the URL, because URLs often end up in logs.

## How long it takes

It isn't instant. IFTTT checks Withings for new weights:

| IFTTT plan   | How often        |
| ------------ | ---------------- |
| Free         | Every hour       |
| Starter      | Every 15 minutes |
| Pro and Pro+ | Every 5 minutes  |

The weight is saved with the time you stepped on the scale, not the time it arrived. If IFTTT sends the same one twice, it's saved once.

## Send a test weight without a scale

Run this on any computer, with your own address, username and code:

```sh
curl -i https://macronaut.example.com/api/weight \
  -H 'Authorization: Bearer <code>' \
  -H 'Content-Type: application/json' \
  -d '{"username": "ann", "weight": "70", "unit": "kg", "time": "2020-07-08T04:17:06+05:00"}'
```

`{"saved":true}` means it worked. The code can stay in your shell's history, so end it afterwards if other people use that computer.

Then delete the test weight:

1. In Macronaut, press your weight on Today
2. Under **History**, press the test weight. This one is from July 2020, so it's near the bottom
3. Press **Delete weight**

This tests Macronaut and your address, but not IFTTT. For that, step on the scale and wait.

## Send weights from something else

Send a `POST` like the one above. All four fields are needed, and any others are ignored.

- `weight`: a number, as a JSON number or as text. It has to be from 20 to 500 kg
- `unit`: `kg` or `lb`
- `time`: when it was taken, like `2020-07-08T04:17:06+05:00` or `July 8, 2020 at 04:17AM`. One with an offset or a `Z` is changed to your time zone. One without is saved as it's written

| Reply | What it means                                                                              |
| ----- | ------------------------------------------------------------------------------------------ |
| 200   | It's saved, or it was already                                                              |
| 400   | Something in the body is wrong. The message says what                                      |
| 401   | The username or the code is wrong, or the code has ended                                   |
| 403   | The `Content-Type` isn't `application/json`, or something in front of Macronaut blocked it |
| 429   | Too many wrong attempts from that address. `Retry-After` says how many seconds to wait     |

## If no weight arrives

1. Wait for as long as your plan takes, and check that the weight is in the Withings app
2. In Settings, press **Connections** and look under **Scale** for when it was last used
3. If it says **Never used**, the request isn't getting through or is being refused. [Send a test weight](#send-a-test-weight-without-a-scale), and look at the activity for your Applet in IFTTT
4. If it was used but nothing was saved, the weight, unit or time was refused. Compare what IFTTT sent with [what Macronaut takes](#send-weights-from-something-else)

The username has to be your current one, or [the one you had when you made the code](#if-you-change-your-username). Your email won't work here.

### If Cloudflare blocks it

If Cloudflare is in front of Macronaut, it can take IFTTT for a bot. A `curl` from home can work while IFTTT is still blocked. These steps follow Cloudflare's docs, read in December 2026.

First see what blocked it. In the Cloudflare dashboard, open your domain's [security events](https://developers.cloudflare.com/waf/analytics/security-events/) and find the request to `/api/weight`. It names the feature that acted.

**If it was Bot Fight Mode**, which is the one on the Free plan, a rule can't make an exception. [Cloudflare says](https://developers.cloudflare.com/bots/get-started/bot-fight-mode/) it can't be skipped. Turn it off: open **Security Settings**, filter by **Bot traffic**, and turn **Bot Fight Mode** off. That's for your whole domain, not only this address. The other choice is a paid plan, where Super Bot Fight Mode can be skipped.

**If it was anything else**, such as Super Bot Fight Mode, managed rules or Browser Integrity Check, [make a rule that skips it](https://developers.cloudflare.com/waf/custom-rules/skip/):

1. Open **Security rules**, then select **Create rule** and **Custom rules**
2. Match only this address: `http.request.uri.path eq "/api/weight"`
3. For the action, pick **Skip**, and select only the feature that blocked it
4. Save it, and send the weight again

Macronaut still checks the username and code on every request.

## If you change your username

Your scale keeps working, and you don't need to change anything in IFTTT. A code accepts two usernames, in any mix of capitals:

- the one you had when you made the code
- your current one

It doesn't accept any you had in between. Say you go from Ann to Beth to Cara: a code you made as Ann accepts Ann and Cara, but not Beth. So if you put Beth into IFTTT yourself, change it to Cara.

## End a code

1. In Settings, press **Connections**
2. Find it under **Scale** and press **End**. Macronaut says what it will no longer be able to do
3. Press **End** again to confirm, or **Cancel** to keep it

It's refused from the next request. Weights it already sent stay. Then delete the Applet in IFTTT, or it goes on sending your weight and being refused.

A code has no end date. It lasts until you end it, your password is reset or your account is removed. A password reset ends all your weight codes. Signing out doesn't.
