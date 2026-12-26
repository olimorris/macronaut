/**
 * The only code that sends email. It goes over SMTP to the mail service set in the environment, and
 * nothing is sent to one unless all of the settings are there.
 */
import { createTransport } from 'nodemailer';

/** The browser gives up after 10 seconds, so this has to give up first. */
const TIMEOUT = 7000;

export interface MailSettings {
	host: string;
	port: number;
	username: string;
	password: string;
	/** Who emails come from. */
	from: string;
}

export interface Email {
	to: string;
	subject: string;
	text: string;
}

/** Undefined unless every setting has a value, which turns email off. */
export function mailSettings(): MailSettings | undefined {
	const { SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, SMTP_FROM } = process.env;
	const host = SMTP_HOST?.trim();
	const port = SMTP_PORT?.trim();
	const username = SMTP_USERNAME?.trim();
	const from = SMTP_FROM?.trim();
	if (!host || !port || !username || !SMTP_PASSWORD || !from) return;
	return { host, port: Number(port), username, password: SMTP_PASSWORD, from };
}

/**
 * Sends one email, and returns whether the mail server took it. It never throws, and logs why an
 * email wasn't sent.
 */
export async function sendEmail(settings: MailSettings, { to, subject, text }: Email) {
	const { host, port, username, password, from } = settings;
	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		console.error("An email wasn't sent, because SMTP_PORT isn't a port number.");
		return false;
	}

	try {
		const transport = createTransport({
			host,
			port,
			// TLS from the start on 465. Anywhere else, nothing is sent until STARTTLS has worked.
			secure: port === 465,
			requireTLS: true,
			// Already the default, but NODE_TLS_REJECT_UNAUTHORIZED could turn it off.
			tls: { rejectUnauthorized: true },
			auth: { user: username, pass: password }
		});
		await transport.sendMail({
			from,
			// As an object it can only be one address, whatever is in it.
			to: { name: '', address: to },
			subject,
			text,
			// One limit for all of it. The library's own limits are for each step.
			signal: AbortSignal.timeout(TIMEOUT)
		});
		return true;
	} catch (error) {
		console.error(`An email wasn't sent. ${reasonFor(error)}`);
		return false;
	}
}

/**
 * Why sending failed, for the log. An error's message can quote what the mail server said, and that
 * can quote the password or the email. So this only uses the codes.
 */
function reasonFor(error: unknown) {
	const { name, code, originalCode, responseCode } = error as Record<string, unknown>;
	if (name === 'AbortError' || name === 'TimeoutError') {
		return `The mail server took longer than ${TIMEOUT / 1000} seconds.`;
	}
	// The original one says more, such as ECONNREFUSED.
	const codes = [code, originalCode, responseCode].filter((value) =>
		/^[A-Z0-9_]+$/.test(String(value ?? ''))
	);
	return `Error: ${codes.join(' ') || 'unknown'}.`;
}
