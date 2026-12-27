---
date: 2026-12-26
topics: [sign-in, deployment]
paths:
  - 'src/lib/server/email/**'
  - 'src/lib/server/invites/**'
  - 'src/routes/settings/people/**'
  - 'compose.yaml'
amends: [9]
---

# Invites can be emailed over encrypted SMTP when mail is set up

## Context

In [0009](0009-people-join-through-one-time-invite-links-and-removing-someone-keeps-the-foods-they-created.md), the admin makes an invite link and always sends it themselves. Emailing invites was rejected, because a self-hosted install may not have a mail server. Some still won't. But an admin who has a mail service shouldn't have to copy the link into another app.

## Decision

**What this changes in 0009**

- If the install has mail set up, Macronaut can email the link. The admin no longer always sends it themselves, and sending invites by email is no longer rejected
- 0009's other rules stand. An emailed invite is the same invite: it works once, expires after 3 days, always creates a member and isn't tied to an email. The recipient's address isn't saved, and the token is never logged

**Sending**

- Email is on only when `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `SMTP_FROM` all have a value. Otherwise the People page only makes links to copy
- `src/lib/server/email/` is the only code that sends email. It uses Nodemailer
- The admin is always shown the link as well. If sending fails the page says so, and the link still works
- It gives up after 7 seconds in all, before the browser's 10

**Encryption**

- The connection is always encrypted: TLS from the start on port 465, and STARTTLS required on any other. The certificate has to be valid. If not, sending fails before the username, password or message is sent
- There's no setting that turns this off

**Errors**

- Only error codes are logged, never an error's message. It can include the mail server's reply, which can quote the password or the email

## Alternatives rejected

- **MailerSend's own API**: it would tie every install to one company. SMTP works with any mail service, MailerSend included
- **Using STARTTLS only when the server offers it**: someone on the network in between can hide the offer. The password and a working invite link would then be sent in the clear
- **A setting that allows no encryption, or an invalid certificate**: it would expose the same two things, and an admin could turn it on just to get past an error
- **Cancelling the invite when sending fails**: the admin would have to make another, when this one can be copied

## Consequences

- The mail service can read the whole message, so it holds a link that anyone can join with until it's used, cancelled or expires
- A mail service that tracks clicks replaces the link with its own, unless that's turned off
- A mail server with a self-signed certificate doesn't work, unless Node is told to trust it
- "Sent" means the mail server took the email, not that it arrived
- If the server is slow to confirm, the page can say an email wasn't sent when it was. The link on the page is the one in the email, so there's still only one invite
