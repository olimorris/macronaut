import tls from 'node:tls';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { sendEmail, type MailSettings } from './index.ts';
import { MAIL_USERNAME, startMailServer, textOf } from './testing.ts';

const servers: Awaited<ReturnType<typeof startMailServer>>[] = [];

async function start(behaviour?: Parameters<typeof startMailServer>[0]) {
	const server = await startMailServer(behaviour);
	servers.push(server);
	return server;
}

beforeEach(() => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(async () => {
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
	await Promise.all(servers.splice(0).map((server) => server.stop()));
});

/** Longer than a line of an email can be before it's wrapped. */
const link = `https://macronaut.a-rather-long-name.example.com/invite?token=${'aB3-_'.repeat(9)}`;
const send = (settings: MailSettings, to = 'ben@example.com') =>
	sendEmail(settings, { to, subject: 'Hello', text: `Open this:\n\n${link}\n` });

test('signs in and sends over STARTTLS, with a long link kept whole', async () => {
	const server = await start();

	expect(await send(server.settings)).toBe(true);

	expect(server.messages).toMatchObject([{ to: 'ben@example.com', signedInAs: MAIL_USERNAME }]);
	expect(textOf(server.messages[0].raw)).toContain(link);
	expect(server.unencrypted).toEqual([expect.stringMatching(/^EHLO /), 'STARTTLS']);
});

test('uses TLS from the start on port 465', async () => {
	const server = await start({ tlsFromStart: true });
	// Only root can listen on 465 on some computers, so this sends that connection to the stand-in.
	const connect = tls.connect as (options: object, done?: () => void) => tls.TLSSocket;
	const ports: unknown[] = [];
	vi.spyOn(tls, 'connect').mockImplementation(((
		options: tls.ConnectionOptions,
		done?: () => void
	) => {
		ports.push(options.port);
		return connect({ ...options, port: server.settings.port }, done);
	}) as typeof tls.connect);

	expect(await send({ ...server.settings, port: 465 })).toBe(true);

	expect(ports).toEqual([465]);
	expect(server.messages).toHaveLength(1);
});

test.each([
	['the server has no STARTTLS', { noStartTls: true }],
	['nobody vouches for the certificate', { certificate: 'untrusted' }],
	['the certificate is for another name', { certificate: 'for another name' }]
] as const)('sends nothing private when %s', async (_, behaviour) => {
	// The check has to hold even where someone has turned it off for all of Node.
	vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
	const server = await start(behaviour);

	expect(await send(server.settings)).toBe(false);

	expect(server.messages).toEqual([]);
	expect(server.unencrypted).toContain('STARTTLS');
	const others = server.unencrypted.filter((line) => !/^(EHLO .*|STARTTLS|QUIT)$/.test(line));
	expect(others).toEqual([]);
});

test('gives up before the browser does on a server that never finishes answering', async () => {
	const stalled = [await start({ stalls: 'silent' }), await start({ stalls: 'endless' })];
	const startedAt = performance.now();

	expect(await Promise.all(stalled.map(({ settings }) => send(settings)))).toEqual([false, false]);

	expect(performance.now() - startedAt).toBeLessThan(9000);
	expect(console.error).toHaveBeenCalledWith(expect.stringContaining('took longer than'));
}, 15_000);

test('sends to nobody when the address holds more than one', async () => {
	const server = await start();

	expect(await send(server.settings, 'ben@example.com, eve@example.com')).toBe(false);

	expect(server.messages).toEqual([]);
});
