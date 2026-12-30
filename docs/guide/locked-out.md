# Locked out

There's no "forgot password" link, because the only email Macronaut can send is an invite. Whoever runs the server can get you back in, the admin included.

Run the commands below in the folder Macronaut was cloned into, while it's running. Give each the person's email or username.

## Change your password

If you know your password, you can change it yourself:

1. In Settings, press **Password**
2. Enter your current password
3. If you have two-factor sign-in (2FA) on, enter a code from your authenticator app, or press **Use a recovery code** and enter one of those
4. Enter the new password, which needs at least 15 characters, then press **Change password**

The device you're using stays signed in, and 2FA stays on. Every other device is signed out, and all your connections, keys and weight codes end, and the [apps you added](connect-another-app.md) are removed. So you have to connect [Claude](connect-claude.md), [ChatGPT](connect-chatgpt.md) or [Gemini](connect-gemini.md) again, [add your other apps again](connect-another-app.md#after-a-password-change), [make new keys](connect-claude-code-and-codex.md#make-a-key) and [make new weight codes](scale.md#make-a-weight-code).

If you've forgotten your password, whoever runs the server can [set a new one](#forgotten-password).

Some things aren't possible in the app yet. You can't change your email address, the admin role can't be handed to someone else, and the admin can't remove their own account.

## Forgotten password

```sh
docker compose exec app node scripts/reset-password.ts ann
```

It asks for the new password, which needs at least 15 characters, and doesn't show what you type. Run it yourself, in your own terminal, so that the password never passes through an AI agent.

The person is signed out on every device, and all their connections, keys and weight codes end, and the [apps they added](connect-another-app.md) are removed. So they have to connect [Claude](connect-claude.md), [ChatGPT](connect-chatgpt.md) or [Gemini](connect-gemini.md) again, [add their other apps again](connect-another-app.md#after-a-password-change), [make new keys](connect-claude-code-and-codex.md#make-a-key) and [make new weight codes](scale.md#make-a-weight-code). Any wait after too many wrong passwords for their account is cleared. If they have two-factor sign-in (2FA) on, it stays on.

## Too many wrong guesses

After a few wrong passwords or codes, Macronaut makes you wait: 30 seconds at first, doubling up to 15 minutes. Waiting is enough. For a password, the reset above also clears the account's wait.

## Lost a phone that was signed in to Macronaut

It stays signed in. On another device, in Settings, press **Sign out of all devices**, then sign in again. If the lost phone also had your authenticator app, [start with a recovery code](#lost-the-phone-with-your-authenticator-app).

Signing out doesn't end connections, keys or weight codes. Once you've signed in again, open **Connections** in Settings and end anything you don't recognise: press **End** next to it, then **End** again to confirm.

The lost phone [keeps its saved days](phone.md#who-can-see-the-saved-days) until it next reaches the server.

## Lost the phone with your authenticator app

Sign in with your password, then press **Use a recovery code** and enter one of the codes you saved when you turned 2FA on. Each works once.

Then move 2FA to your new phone:

1. In Settings, press **Two-factor sign-in**, then **Turn it off**
2. Enter your password, press **Use a recovery code** and enter another of your codes. Press **Turn off**
3. Enter your password and press **Set up**, then scan the QR code with the authenticator app on your new phone
4. Enter the six digits the app shows, then press **Turn on**
5. Save the new recovery codes. They're only shown once

If the lost phone was signed in to Macronaut, [sign it out](#lost-a-phone-that-was-signed-in-to-macronaut) too.

## Lost your recovery codes

If you still have your authenticator app, make new ones:

1. In Settings, press **Two-factor sign-in**, then **Make new recovery codes**
2. Enter your password and a code from the app, then press **Make new codes**
3. Save the new codes. The old ones stop working

## Lost both

Whoever runs the server can turn 2FA off for you:

```sh
docker compose exec app node scripts/turn-off-2fa.ts ann
```

It deletes the authenticator key and recovery codes, so you sign in with your password alone. Set 2FA up again in Settings. Devices that are signed in stay signed in.

## Running from source

Use the same `DATABASE_PATH` as the server, from the root of the repo:

```sh
DATABASE_PATH=macronaut.db node scripts/reset-password.ts ann
DATABASE_PATH=macronaut.db node scripts/turn-off-2fa.ts ann
```
