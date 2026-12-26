# Locked out

Macronaut never sends email, so there's no "forgot password" link. Whoever runs the server can get you back in, the admin included.

Run the commands below in the folder Macronaut was cloned into, while it's running. Give each the person's email or username.

## Forgotten password

```sh
docker compose exec app node scripts/reset-password.ts ann
```

It asks for the new password, which needs at least 15 characters.

The person is signed out on every device, and all their connections and keys end, so they have to [connect Claude](connect-claude.md) again and [make new keys](connect-claude-code-and-codex.md#make-a-key). Any wait after too many wrong passwords for their account is cleared. If they have two-factor sign-in (2FA) on, it stays on.

## Too many wrong guesses

After a few wrong passwords or codes, Macronaut makes you wait: 30 seconds at first, doubling up to 15 minutes. Waiting is enough. For a password, the reset above also clears the account's wait.

## Lost the phone with your authenticator app

Sign in with your password, then press **Use a recovery code** and enter one of the codes you saved when you turned 2FA on. Each works once.

Then move 2FA to your new phone:

1. In Settings, press **Manage two-factor**, then **Turn it off**. Enter your password and another recovery code
2. Press **Set up two-factor**, then **Set up**, and scan the new code with the new phone
3. Save the new recovery codes

A lost phone that was signed in to Macronaut stays signed in. In Settings, press **Sign out of all devices**, then sign in again.

## Lost your recovery codes

If you still have your authenticator app, make new ones:

1. In Settings, press **Manage two-factor**, then **Make new recovery codes**
2. Enter your password and a code from the app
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
