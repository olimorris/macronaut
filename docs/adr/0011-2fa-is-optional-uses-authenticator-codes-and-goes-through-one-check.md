---
date: 2026-12-26
topics: [auth, security, database]
paths:
  [
    'src/lib/server/two-factor/**',
    'src/lib/server/auth/**',
    'src/routes/(auth)/**',
    'src/routes/settings/two-factor/**',
    'scripts/turn-off-2fa.ts'
  ]
---

# 2FA is optional, uses authenticator codes, and goes through one shared check

## Context

A Macronaut install can be open to the internet, where a stolen or guessed password is enough to sign in (see 0006). Macronaut never sends email, and has no outside service to send a text. The sign-in page isn't the only place that needs a code: settings does too, and sign-in for the Claude app will later.

## Decision

**What people get**

- The second step is a six-digit code from an authenticator app. A one-time recovery code works anywhere an authenticator code does
- Each person chooses whether to turn it on. Nobody can require it, including the admin
- It's asked for at sign-in only. A device that's signed in stays signed in when 2FA is turned on, off or reset
- Turning it off and making new recovery codes both need the password and a code
- Whoever runs the server can turn it off for one account with `scripts/turn-off-2fa.ts`. There's no reset on screen

**One check**

- `checkCode` in `src/lib/server/two-factor/check.ts` is the only way to accept a code from someone with 2FA on. It needs a person, a code and the request's cookies and address, so it works without the sign-in page. Setup's first code goes through the same counting and reuse rules
- Each code works once. The database keeps the 30-second period of the last authenticator code accepted, and refuses that period and earlier ones. A recovery code is deleted when it's used
- Codes from one period either side of now are accepted, for clocks that differ
- Wrong codes have the same limits as wrong passwords, including a known device's own limit. They're counted separately, so the right password doesn't clear them. An account has one count for codes, whether its username or email was typed

**Between the password and the code**

- `finishSignIn` creates no session for someone with 2FA on. It stores a pending sign-in, which lasts 10 minutes and has its own cookie. Only its hash is in the database. It opens no page or API route
- Resetting the password or turning 2FA off deletes the account's pending sign-ins

**What's stored**

- The authenticator key is stored as it is, without encryption
- Recovery codes are 80 random bits each, ten to a set. Only their SHA-256 hashes are stored, and they're shown once
- Turning 2FA off deletes the key and the recovery codes

**Libraries**

- `otpauth` makes keys and checks codes. `uqr` works out the QR code on the server, and the page draws it as SVG. The key never goes to another service

## Alternatives rejected

- **Codes by SMS or email**: Macronaut would need an outside service to send them
- **Passkeys**: they were left out of this piece of work. This doesn't rule them out later
- **Making 2FA compulsory**: each person decides for their own account
- **Encrypting the key**: the server needs to read it, so the encryption key would have to be kept beside the database. That's one more thing for self-hosters to keep safe, and to lose
- **Argon2 for recovery codes**: it protects secrets that people choose. 80 random bits can't be guessed from a fast hash
- **A session marked as "waiting for a code"**: every route would have to check the mark, and one that forgot would be open
- **Writing the code algorithm or QR drawing ourselves**: small, well-kept libraries already do both
- **`otplib` for codes**: it does the same job with six packages where `otpauth` has one dependency
- **`qrcode` for the QR code**: it brings a command-line parser and a PNG encoder that aren't needed. `uqr` has no dependencies

## Consequences

- Anyone who gets the database or a backup can make codes for everyone with 2FA on. They'd still need the passwords, which are hashed
- Someone who has just used a code has to wait up to 30 seconds for the next one before changing 2FA settings
- Someone who loses both their phone and their recovery codes needs whoever runs the server
- A new place that asks for a code calls `checkCode`, and gets the limits and reuse rules with it
- The reset command runs on plain Node, so `src/lib/server/two-factor/store.ts` and what it imports can't use `$app/...`
