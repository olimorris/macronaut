# Add and remove people

One Macronaut install can have several people on it. Each has their own log and targets. Foods and recipes they create are shared with everyone.

Only the admin, the person who [set it up](install.md#create-the-admin-account), can invite or remove people. Nobody can sign up without an invite. Every page needs you to sign in, apart from a short list such as sign-in itself and the health check.

## Invite someone

1. In Settings, press **People**
2. Press **Make an invite link**
3. Copy the link and send it yourself. It's only shown once
4. They open it, create their own account and are signed in straight away

If you've [set up email](#set-up-email), you can type their address and press **Email an invite** instead. To make a link without emailing it, press **Make a link instead**. The page says whether an email was sent, and shows the link too. If it wasn't sent, copy the link and send it yourself.

A link works once and expires after 3 days. Until then you can cancel it on the same page. If you lose a link, cancel it and make another.

The person needs to be able to reach your Macronaut address.

With the invite, you could send them the guide index, which shows where to start:

```
https://github.com/olimorris/macronaut/blob/main/docs/guide/README.md
```

## Set up email

This is optional. With a mail service set up, Macronaut can email invites for you. It sends no other email. Any service that takes mail over SMTP with a username and password works, as long as the connection is encrypted.

These steps use [MailerSend](https://www.mailersend.com). They follow its help pages, and haven't been tested with a real MailerSend account.

1. In MailerSend, open **Domains**, press **Add domain** and enter a domain you control
2. Add the DNS records it shows you, then finish the verification. New records can take a day or two to work. [MailerSend's guide](https://www.mailersend.com/help/how-to-verify-and-authenticate-a-sending-domain) covers this step
3. Create an SMTP user. In **Domains**, press **Manage** for your domain, scroll down to **SMTP** and press **Generate new user**. Copy the password now, because it's only shown once
4. Go to **Domains** and **Manage** again, and turn off click tracking. It replaces the links in an email with MailerSend's own, so the invite link would go through their server first
5. In `.env` on your server, set:

   ```sh
   SMTP_HOST=smtp.mailersend.net
   SMTP_PORT=587
   SMTP_USERNAME=the-generated-username
   SMTP_PASSWORD='the-generated-password'
   SMTP_FROM=macronaut@example.com
   ```

   `SMTP_FROM` has to be an address on the domain you verified. Keep the single quotes around the password, because a `$` or `#` in it could be misread without them

   Type the password yourself, in an editor such as `nano .env`. If an AI agent is helping, it can add the other lines and leave `SMTP_PASSWORD=''` for you to fill in. Don't paste the password into the chat

6. Run `docker compose up -d`
7. In Settings, press **People**, and email an invite to an address of your own. Check that it arrives, and that its link starts with your Macronaut address. Then cancel the invite

All five settings are needed. If one is missing, the People page only offers links to copy.

For another service, use the server, port, username and password it gives you. Port 465 uses TLS from the start. On any other port, the server has to offer STARTTLS. Macronaut won't send without encryption, or if the server's certificate isn't valid.

### If an email isn't sent

`docker compose logs app` says why, with a code:

| Code                      | What to check                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `EAUTH`                   | The username and password                                                                                                                     |
| `EENVELOPE` or `EMESSAGE` | The mail service refused the address or the message. Check that `SMTP_FROM` is on a verified domain, and what your account is allowed to send |
| `ETLS`                    | Whether the server offers STARTTLS on that port                                                                                               |
| A certificate error       | The mail server's certificate isn't valid. The host and port aren't the problem                                                               |
| Anything else             | The host and port                                                                                                                             |

It's a certificate error if the line has `CERT` in it, or one of these codes:

- `UNABLE_TO_VERIFY_LEAF_SIGNATURE`
- `UNABLE_TO_DECODE_ISSUER_PUBLIC_KEY`
- `INVALID_CA`
- `INVALID_PURPOSE`
- `PATH_LENGTH_EXCEEDED`
- `HOSTNAME_MISMATCH`
- `UNSPECIFIED`

If it says the mail server took longer than 7 seconds, check the host and port. Some hosting providers block outgoing mail ports.

"Sent" means the mail service took the email. If it doesn't arrive, look in the spam folder, then in the mail service's own log.

[Privacy](../privacy.md#sent-to-a-mail-service) says what the mail service sees.

## Remove someone

1. In Settings, press **People**
2. Press **Remove** next to their name, then confirm

That deletes their account, log, weights, targets, saved meals and fixes to scanned foods, and ends their sign-ins, connections, keys and weight codes. Foods and recipes they created stay for everyone else, and nobody can edit them any more.

Backups taken before then still hold their data. See [Privacy](../privacy.md#removing-someone).
