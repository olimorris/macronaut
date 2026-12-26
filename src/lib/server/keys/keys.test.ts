import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { User } from '../auth/accounts.ts';
import { resetPassword } from '../auth/reset.ts';
import { addAccount, openTestDatabase, PASSWORD } from '../auth/testing.ts';
import { keys, users } from '../db/schema.ts';
import { addLogEntry } from '../log/entries.ts';
import { appFetch, ORIGIN } from '../oauth/testing.ts';
import { createKey, endOwnKey, listKeys } from './keys.ts';

let db: ReturnType<typeof openTestDatabase>;
let ann: User;
let ben: User;
let logs: ReturnType<typeof vi.spyOn>[];

vi.mock('$app/env', () => ({ dev: false, building: false }));
vi.mock(import('../db/index.ts'), async (original) => ({ ...(await original()), getDb: () => db }));

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T12:00:00Z') });
	db = openTestDatabase();
	ann = await addAccount(db, 'Ann');
	ben = await addAccount(db, 'Ben');
	logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
		vi.spyOn(console, level).mockImplementation(() => {})
	);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	db.$client.close();
});

const makeKey = (user = ann, scope = 'log:read') =>
	createKey(db, { userId: user.id, name: 'Laptop', scope });

/** Asks for a day, as a tool with this token would. */
const call = (token?: string, body?: string, version = '2025-11-25') =>
	appFetch(`${ORIGIN}/mcp`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			'mcp-protocol-version': version,
			...(token && { authorization: `Bearer ${token}` })
		},
		body:
			body ??
			JSON.stringify({
				jsonrpc: '2.0',
				id: 1,
				method: 'tools/call',
				params: { name: 'read_day', arguments: {} }
			})
	});

const opens = async (token: string) => (await call(token)).status;

describe.each([
	['set', ORIGIN],
	['unset', undefined]
])('with ORIGIN %s', (_, origin) => {
	beforeEach(() => {
		vi.stubEnv('ORIGIN', origin);
	});

	test("an MCP client with a key reads its owner's day and nobody else's", async () => {
		const day = { day: '2026-12-26', meal: 'lunch', addedBy: 'person', isEstimate: false } as const;
		addLogEntry(db, { ...day, userId: ann.id, name: 'Porridge' });
		addLogEntry(db, { ...day, userId: ben.id, name: 'Secret cake' });
		const client = new Client({ name: 'test', version: '1' });
		await client.connect(
			new StreamableHTTPClientTransport(new URL(`${ORIGIN}/mcp`), {
				requestInit: { headers: { authorization: `Bearer ${makeKey().token}` } },
				fetch: appFetch
			})
		);

		const { structuredContent } = await client.callTool({
			name: 'read_day',
			arguments: { userId: ben.id }
		});

		expect(structuredContent).toMatchObject({ meals: { lunch: [{ name: 'Porridge' }] } });
		expect(JSON.stringify(structuredContent)).not.toContain('Secret cake');
	});

	test('an ended key is refused from its next request, and so is a made-up one', async () => {
		const { id, token } = makeKey();
		const kept = makeKey();
		expect(await opens(token)).toBe(200);

		endOwnKey(db, ann.id, id);

		expect(await opens(token)).toBe(401);
		expect(await opens(`macronaut_${'a'.repeat(43)}`)).toBe(401);
		expect(await opens('made-up')).toBe(401);
		expect(await opens(kept.token)).toBe(200);
	});

	test('a key without the read scope is refused', async () => {
		expect(await opens(makeKey(ann, 'other').token)).toBe(403);
	});
});

test('a key opens no page or API route', async () => {
	const headers = { authorization: `Bearer ${makeKey().token}` };

	await expect(appFetch(`${ORIGIN}/`, { headers })).rejects.toMatchObject({ location: '/sign-in' });
	expect((await appFetch(`${ORIGIN}/api/log`, { headers })).status).toBe(401);
});

test('when a key was last used is kept to the minute', async () => {
	const { token } = makeKey();
	const lastUsed = () => listKeys(db, ann.id)[0].lastUsedAt;
	expect(lastUsed()).toBeNull();

	await call(token);
	expect(lastUsed()).toEqual(new Date());

	vi.setSystemTime(Date.now() + 60_000);
	await call(token);
	expect(lastUsed()).toEqual(new Date());
});

test('the database has only the hash, and the logs never have the key', async () => {
	const { id, token } = makeKey();
	const logged = () => JSON.stringify(logs.map((log) => log.mock.calls));

	await call(token);
	// These fail, with the key where someone might put it by mistake.
	await call(token, token);
	await call(token, JSON.stringify({ [token]: token }));
	// The library quotes this header in its error.
	await call(token, undefined, token);
	db.$client.exec('ALTER TABLE log_entries RENAME TO gone');
	await call(token);
	endOwnKey(db, ann.id, id);
	await call(token);

	expect(JSON.stringify(db.$client.prepare('SELECT * FROM keys').all())).not.toContain(token);
	expect(logged()).toContain('[key]');
	expect(logged()).not.toMatch(/macronaut_[\w-]/);
});

test('if ending the keys fails, the password stays the same', async () => {
	makeKey();
	db.$client.exec(
		`CREATE TRIGGER broken BEFORE DELETE ON keys BEGIN SELECT RAISE(ABORT, 'broken'); END`
	);

	await expect(resetPassword(db, ann, `${PASSWORD} again`)).rejects.toThrow();

	expect(db.select().from(users).all()).toEqual([ann, ben]);
	expect(db.select().from(keys).all()).toHaveLength(1);
});
