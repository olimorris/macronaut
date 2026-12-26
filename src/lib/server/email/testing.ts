/** A stand-in mail server on this computer, so that no test contacts a real one. */
import { execFileSync } from 'node:child_process';
import { createServer, type AddressInfo, type Socket } from 'node:net';
import tls from 'node:tls';
import type { MailSettings } from './index.ts';

/** A new certificate that's for these addresses, as in `IP:127.0.0.1`. */
function newCertificate(addresses: string) {
	const key = '-newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes';
	const args = `req -x509 ${key} -days 2 -subj /CN=stand-in -keyout - -out -`.split(' ');
	const pem = execFileSync('openssl', [...args, '-addext', `subjectAltName=${addresses}`], {
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'ignore']
	});
	return { key: pem, cert: pem.slice(pem.indexOf('-----BEGIN CERTIFICATE')) };
}

const trusted = new Map<string, ReturnType<typeof newCertificate>>();

/** One that this process trusts, as it would a real one. */
function trustedCertificate(addresses: string) {
	const made = trusted.get(addresses) ?? newCertificate(addresses);
	if (!trusted.has(addresses)) {
		trusted.set(addresses, made);
		tls.setDefaultCACertificates([...tls.getCACertificates(), made.cert]);
	}
	return made;
}

interface Behaviour {
	/** TLS from the start, as on port 465. */
	tlsFromStart?: boolean;
	noStartTls?: boolean;
	/** What's wrong with its certificate. */
	certificate?: 'untrusted' | 'for another name';
	/** What it says no to. It quotes what it was sent, as a real one might. */
	refuses?: 'sign-in' | 'recipient' | 'message';
	/** It takes connections, then says nothing, or never gets to the end of its first answer. */
	stalls?: 'silent' | 'endless';
}

/** Not `localhost`, because the mail library asks a DNS server for that. */
const HOST = '127.0.0.1';

export const MAIL_USERNAME = 'mail-user';
export const MAIL_PASSWORD = 'mail-password-5150';

export async function startMailServer(behaviour: Behaviour = {}) {
	const { key, cert } =
		behaviour.certificate === 'untrusted'
			? newCertificate(`IP:${HOST}`)
			: trustedCertificate(behaviour.certificate ? 'DNS:mail.example.com' : `IP:${HOST}`);
	const secureContext = tls.createSecureContext({ key, cert });
	const sockets = new Set<Socket>();
	/** The lines that arrived without encryption. */
	const unencrypted: string[] = [];
	const messages: { to: string; signedInAs: string; raw: string }[] = [];

	const secured = (socket: Socket) => new tls.TLSSocket(socket, { isServer: true, secureContext });

	function talk(socket: Socket, encrypted: boolean) {
		const say = (line: string) => socket.write(`${line}\r\n`);
		let input = '';
		let to = '';
		let signedInAs = '';
		let inMessage = false;

		function answer(line: string) {
			const [command, ...rest] = line.split(' ');
			switch (command.toUpperCase()) {
				case 'EHLO':
					say('250-localhost');
					if (!encrypted && !behaviour.noStartTls) say('250-STARTTLS');
					return say('250 AUTH PLAIN');
				case 'STARTTLS': {
					if (behaviour.noStartTls) return say('502 Not here');
					socket.off('data', read);
					say('220 Go ahead');
					return talk(secured(socket), true);
				}
				case 'AUTH': {
					const [, username, password] = atob(rest[1]).split('\0');
					const right = username === MAIL_USERNAME && password === MAIL_PASSWORD;
					if (!right || behaviour.refuses === 'sign-in') return say(`535 No: ${password}`);
					signedInAs = username;
					return say('235 Welcome');
				}
				case 'RCPT':
					if (behaviour.refuses === 'recipient') return say(`550 No: ${line}`);
					to = line.match(/<(.*)>/)![1];
					return say('250 OK');
				case 'DATA':
					inMessage = true;
					return say('354 Go on');
				case 'QUIT':
					say('221 Bye');
					return socket.end();
				default:
					return say('250 OK');
			}
		}

		function read(chunk: Buffer) {
			input += chunk;
			for (;;) {
				const end = input.indexOf(inMessage ? '\r\n.\r\n' : '\r\n');
				if (end < 0) return;
				const part = input.slice(0, end);
				input = input.slice(end + (inMessage ? 5 : 2));
				if (!encrypted) unencrypted.push(part);
				if (!inMessage) {
					answer(part);
					continue;
				}
				inMessage = false;
				if (behaviour.refuses === 'message') {
					say(`554 No: ${textOf(part).replace(/\s+/g, ' ')}`);
				} else {
					messages.push({ to, signedInAs, raw: part });
					say('250 Taken');
				}
			}
		}

		socket.on('error', () => {});
		socket.on('data', read);
	}

	const server = createServer((socket) => {
		sockets.add(socket);
		socket.on('error', () => {});
		if (behaviour.stalls === 'silent') return;
		if (behaviour.stalls === 'endless') {
			const timer = setInterval(() => socket.write('220-Nearly there\r\n'), 200);
			socket.on('close', () => clearInterval(timer));
			return;
		}
		const ready = behaviour.tlsFromStart ? secured(socket) : socket;
		talk(ready, Boolean(behaviour.tlsFromStart));
		ready.write('220 localhost\r\n');
	});
	await new Promise<void>((done) => server.listen(0, HOST, done));

	const { port } = server.address() as AddressInfo;
	const settings: MailSettings = {
		host: HOST,
		port,
		username: MAIL_USERNAME,
		password: MAIL_PASSWORD,
		from: 'macronaut@example.com'
	};
	return {
		settings,
		/** The same settings as they are in `.env`. */
		env: {
			SMTP_HOST: settings.host,
			SMTP_PORT: String(port),
			SMTP_USERNAME: settings.username,
			SMTP_PASSWORD: settings.password,
			SMTP_FROM: settings.from
		},
		unencrypted,
		messages,
		async stop() {
			for (const socket of sockets) socket.destroy();
			if (server.listening) await new Promise((done) => server.close(done));
		}
	};
}

/** The text of an email as the person reads it. */
export function textOf(raw: string) {
	const [headers, ...body] = raw.split('\r\n\r\n');
	const text = body.join('\r\n\r\n');
	if (!/^content-transfer-encoding: quoted-printable/im.test(headers)) return text;
	return text
		.replace(/=\r\n/g, '')
		.replace(/=([0-9A-F]{2})/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
}
