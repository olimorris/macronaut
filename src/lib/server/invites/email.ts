import { mailSettings, sendEmail } from '../email/index.ts';

/** Says which time zone it's in, because the server can't know the recipient's. */
const formatExpiry = new Intl.DateTimeFormat('en-GB', {
	weekday: 'long',
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	hour: '2-digit',
	minute: '2-digit',
	timeZoneName: 'short'
});

/** The email someone was given if it can be sent to, or undefined. */
export function readRecipient(typed: unknown): string | undefined {
	const address = String(typed ?? '').trim();
	const isOne = /^[^\s@,;:<>()[\]"\\]+@[^\s@,;:<>()[\]"\\]+$/.test(address);
	return isOne && address.length <= 254 ? address : undefined;
}

/** Emails someone their invite link. Returns false if it wasn't sent, and the link still works. */
export async function emailInvite(
	to: string,
	{ link, expiresAt }: { link: string; expiresAt: Date }
) {
	const settings = mailSettings();
	if (!settings) return false;
	return sendEmail(settings, {
		to,
		subject: "You're invited to Macronaut",
		text: `You've been invited to Macronaut, an app for logging what you eat.

Open this link to create your account:

${link}

It works once, and expires on ${formatExpiry.format(expiresAt)}.

If you weren't expecting this, you can ignore it.
`
	});
}
