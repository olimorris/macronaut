import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { TOTP } from 'otpauth';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { actions as signInActions } from '../../../routes/(auth)/sign-in/+page.server.ts';
import { actions as keyActions } from '../../../routes/settings/connections/new-key/+page.server.ts';
import { resetPassword } from '../auth/reset.ts';
import { finishSignIn } from '../auth/sign-in.ts';
import { addAccount, Device, openTestDatabase, PASSWORD, redirectOf } from '../auth/testing.ts';
import {
	authenticators,
	connections,
	connectionTokens,
	createdFoods,
	offFoods,
	users
} from '../db/schema.ts';
import { isMarkedComplete } from '../log/complete.ts';
import { addLogEntry, entriesForDay } from '../log/entries.ts';
import { replaceRecoveryCodes } from '../two-factor/store.ts';
import { BEANS, standIn } from '../open-food-facts/testing.ts';
import { addWeight } from '../weight/weights.ts';
import { eq, sql } from 'drizzle-orm';
import Provider from 'oidc-provider';
import { endConnection } from './connections.ts';
import { appFetch, ORIGIN, TestApp, visit } from './testing.ts';

let db: ReturnType<typeof openTestDatabase>;
const { apps } = vi.hoisted(() => ({ apps: [] as string[] }));

vi.mock('$app/env', () => ({ dev: false, building: false }));
vi.mock('./apps.ts', () => ({ allowedApps: apps }));
vi.mock(import('../db/index.ts'), async (original) => ({ ...(await original()), getDb: () => db }));

const START = new Date('2026-12-26T12:00:00Z').getTime();
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const after = (ms: number) => vi.setSystemTime(Date.now() + ms);

let app: TestApp;
let outside: ReturnType<typeof vi.fn<typeof fetch>>;
let logs: ReturnType<typeof vi.spyOn>[];
let appNumber = 0;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: START });
	vi.stubEnv('ORIGIN', ORIGIN);
	db = openTestDatabase();
	// A new address each time, because the library remembers the details of ones it has read.
	app = new TestApp(`https://app.example.org/${++appNumber}/details.json`);
	apps.push(app.clientMetadataUrl);
	outside = vi.fn<typeof fetch>(async () => Response.json(app.details));
	vi.stubGlobal('fetch', outside);
	logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
		vi.spyOn(console, level).mockImplementation(() => {})
	);
});

afterEach(() => {
	apps.length = 0;
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	db.$client.close();
});

async function signedIn(name = 'Ann') {
	const device = new Device();
	const user = await addAccount(db, name);
	finishSignIn(db, device.cookies, user);
	return { device, user };
}

const transport = (from = app) =>
	new StreamableHTTPClientTransport(new URL(`${ORIGIN}/mcp`), {
		authProvider: from,
		fetch: appFetch
	});

/** Has the app call `/mcp` with no token, and returns the address it opens in the browser. */
async function ask(from = app) {
	await expect(
		new Client({ name: 'test', version: '1' }).connect(transport(from))
	).rejects.toThrow();
	return from.asked!;
}

const codeIn = (address: string) => new URL(address).searchParams.get('code')!;

/** Goes from no token to a saved one, for a person who allows it. */
async function connect(device: Device, from = app, scope?: string) {
	const { to } = await visit(device, await ask(from), 'allow', scope);
	await transport(from).finishAuth(new URL(to!).searchParams);
	return from.saved!;
}

const post = (path: string, form: Record<string, string>) =>
	appFetch(`${ORIGIN}${path}`, { method: 'POST', body: new URLSearchParams(form) });

const swapCode = (code: string, changes: Record<string, string> = {}) =>
	post('/oauth/token', {
		grant_type: 'authorization_code',
		code,
		client_id: app.clientMetadataUrl,
		redirect_uri: app.redirectUrl,
		code_verifier: app.verifier,
		...changes
	});

const refresh = (token: string, clientId = app.clientMetadataUrl) =>
	post('/oauth/token', { grant_type: 'refresh_token', refresh_token: token, client_id: clientId });

const callTool = (
	token: string | undefined,
	headers: Record<string, string> = {},
	name = 'read_day',
	args = {}
) =>
	appFetch(`${ORIGIN}/mcp`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			'mcp-protocol-version': '2025-11-25',
			...(token && { authorization: `Bearer ${token}` }),
			...headers
		},
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/call',
			params: { name, arguments: args }
		})
	});

const opens = async (token: string) => (await callTool(token)).status;

function eat(userId: number, name: string) {
	const day = '2026-12-26';
	addLogEntry(db, { userId, day, meal: 'lunch', addedBy: 'person', isEstimate: false, name });
}

describe('the whole flow', () => {
	test.each([
		['2025-11-25', 'legacy' as const],
		['2026-07-28', { pin: '2026-07-28' }]
	])('from the first 401 to a tool result and a refresh, on MCP %s', async (version, mode) => {
		const { device, user } = await signedIn();
		eat(user.id, 'Porridge');
		const read = async () => {
			const client = new Client({ name: 'test', version: '1' }, { versionNegotiation: { mode } });
			await client.connect(transport());
			expect(client.getNegotiatedProtocolVersion()).toBe(version);
			const { tools } = await client.listTools();
			const result = await client.callTool({ name: 'read_day', arguments: {} });
			return { tools, day: result.structuredContent as Record<string, unknown> };
		};

		const first = await connect(device);
		const { tools, day } = await read();

		expect(day).toMatchObject({ date: '2026-12-26', meals: { lunch: [{ name: 'Porridge' }] } });
		expect(tools[0].name).toBe('read_day');
		expect(tools[0].annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
		expect(Object.keys(tools[0].inputSchema.properties!)).toEqual(['date']);

		// The client gets a 401 for the old token and swaps its refresh token by itself.
		after(HOUR);
		await read();
		expect(app.saved!.access_token).not.toBe(first.access_token);
	});

	test('with 2FA on, signing in asks for the code and then returns to the same request', async () => {
		const user = await addAccount(db);
		const key = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
		db.insert(authenticators).values({ userId: user.id, key, enabledAt: new Date() }).run();
		const device = new Device();
		const asked = await ask();

		const signIn = (await visit(device, asked)).to!;
		expect(signIn).toMatch(/^\/sign-in\?return=/);
		expect(outside).not.toHaveBeenCalled();

		const send = (action: 'password' | 'code', form: Record<string, string>) =>
			redirectOf(() => signInActions[action](device.event(signIn, form) as never));
		expect(await send('password', { login: 'ann', password: PASSWORD })).toBe(signIn);
		expect((await visit(device, asked)).to).toBe(signIn);
		const back = await send('code', { code: new TOTP({ secret: key }).generate() });

		expect(new URL(back!, ORIGIN).href).toBe(asked.href);
		expect((await visit(device, back!)).page).toMatchObject({ username: 'Ann' });
		// The code that signed in doesn't work again.
		after(MINUTE);
		const proof = { password: PASSWORD, code: new TOTP({ secret: key }).generate() };
		const { to } = await visit(device, asked, 'allow', undefined, proof);
		expect(new URL(to!).searchParams.has('code')).toBe(true);
	});

	test('without 2FA, the password alone returns to the request', async () => {
		await addAccount(db);
		const device = new Device();
		const asked = await ask();
		const signIn = (await visit(device, asked)).to!;

		const back = await redirectOf(() =>
			signInActions.password(device.event(signIn, { login: 'ann', password: PASSWORD }) as never)
		);

		expect(new URL(back!, ORIGIN).href).toBe(asked.href);
	});

	test.each([
		'https://evil.example/oauth/authorize',
		'//evil.example/oauth/authorize',
		'/\\evil.example/oauth/authorize',
		'/settings',
		'javascript:alert(1)'
	])('sign-in never returns to %s', async (address) => {
		await addAccount(db);
		const page = `/sign-in?${new URLSearchParams({ return: address })}`;
		const event = new Device().event(page, { login: 'ann', password: PASSWORD });
		expect(await redirectOf(() => signInActions.password(event as never))).toBe('/');
	});
});

describe('the 401', () => {
	test("points to details that use this install's own address, whatever host was asked", async () => {
		const reply = await callTool(undefined);
		expect(reply.status).toBe(401);
		const [, details] = /resource_metadata="([^"]+)"/.exec(reply.headers.get('www-authenticate')!)!;

		const mcp = await (await appFetch(details)).json();
		expect(mcp).toMatchObject({ resource: `${ORIGIN}/mcp`, authorization_servers: [ORIGIN] });
		const oauth = await (await appFetch(`${ORIGIN}/.well-known/oauth-authorization-server`)).json();
		expect(oauth).toMatchObject({
			issuer: ORIGIN,
			authorization_endpoint: `${ORIGIN}/oauth/authorize`,
			token_endpoint: `${ORIGIN}/oauth/token`,
			revocation_endpoint: `${ORIGIN}/oauth/revoke`,
			client_id_metadata_document_supported: true,
			token_endpoint_auth_methods_supported: ['none', 'client_secret_basic', 'client_secret_post'],
			revocation_endpoint_auth_methods_supported: [
				'none',
				'client_secret_basic',
				'client_secret_post'
			],
			code_challenge_methods_supported: ['S256']
		});
		expect(oauth).not.toHaveProperty('registration_endpoint');
	});

	test('with ORIGIN unset, connecting is off everywhere', async () => {
		const { device } = await signedIn();
		const asked = await ask();
		vi.stubEnv('ORIGIN', undefined);

		expect((await callTool(undefined)).status).toBe(503);
		expect((await refresh('made-up')).status).toBe(503);
		expect(await visit(device, asked)).toMatchObject({ status: 503 });
	});
});

test('the only apps listed are Claude and ChatGPT', async () => {
	const { allowedApps } = await vi.importActual<typeof import('./apps.ts')>('./apps.ts');

	expect(allowedApps).toEqual([
		'https://claude.ai/oauth/mcp-oauth-client-metadata',
		'https://chatgpt.com/oauth/client.json'
	]);
});

// ChatGPT only uses its one listed ID with a server that does all of this. See ADR 0060.
describe('saying who issued an answer', () => {
	const read = async (path: string) => (await appFetch(`${ORIGIN}${path}`)).json();
	const issuer = async (): Promise<string> =>
		(await read('/.well-known/oauth-authorization-server')).issuer;

	test('the server says it does, under the name the protected resource gives', async () => {
		const server = await read('/.well-known/oauth-authorization-server');
		const resource = await read('/.well-known/oauth-protected-resource/mcp');

		expect(server.authorization_response_iss_parameter_supported).toBe(true);
		expect(resource.authorization_servers).toEqual([server.issuer]);
	});

	test.each([
		['a code', 'allow', {}, null],
		['a refusal', 'refuse', {}, 'access_denied'],
		['no PKCE challenge', undefined, { code_challenge: null }, 'invalid_request'],
		['a wrong resource', undefined, { resource: 'https://a.example/mcp' }, 'invalid_target'],
		['an invalid scope', undefined, { scope: 'log:write' }, 'invalid_scope'],
		['a token asked for', undefined, { response_type: 'token' }, 'unsupported_response_type'],
		['being told not to ask', undefined, { prompt: 'none' }, 'login_required']
	] as const)('the redirect for %s has it', async (_, press, changes, error) => {
		const { device } = await signedIn();
		const asked = await ask();
		for (const [name, value] of Object.entries(changes)) {
			if (value === null) asked.searchParams.delete(name);
			else asked.searchParams.set(name, value);
		}

		const { to } = await visit(device, asked, press);

		const { origin, pathname, search, hash } = new URL(to!);
		expect(origin + pathname).toBe(app.redirectUrl);
		// Asking for a token gets the answer after a #, where a token would have gone.
		const answer = new URLSearchParams(search || hash.slice(1));
		expect(answer.get('error')).toBe(error);
		expect(answer.has('code')).toBe(error === null);
		expect(answer.getAll('iss')).toEqual([await issuer()]);
	});
});

describe('the approval page', () => {
	test('says who is asking, where it leads and what it allows, and refuses to be framed', async () => {
		const { device } = await signedIn();

		const { page, headers } = await visit(device, await ask());

		expect(page).toMatchObject({
			appName: 'Test App',
			returnsTo: 'app.example.org',
			username: 'Ann',
			permissions: [
				{ label: 'Read only', scope: 'log:read' },
				{ label: 'Read and add', scope: 'log:read log:add' },
				{ label: 'Read, add and manage', scope: 'log:read log:add log:manage' }
			]
		});
		expect(headers).toMatchObject({
			'Content-Security-Policy': "frame-ancestors 'none'",
			'X-Frame-Options': 'DENY'
		});
		expect(db.select().from(connections).all()).toEqual([]);
	});

	test('refusing sends access_denied and creates nothing', async () => {
		const { device } = await signedIn();

		const { to } = await visit(device, await ask(), 'refuse');

		const { origin, pathname, searchParams } = new URL(to!);
		expect(origin + pathname).toBe(app.redirectUrl);
		expect(Object.fromEntries(searchParams)).toMatchObject({
			error: 'access_denied',
			state: 'the-state',
			iss: ORIGIN
		});
		expect(db.select().from(connections).all()).toEqual([]);
	});

	test('allowing stores whose it is, which app, what it can do and when', async () => {
		const { device, user } = await signedIn();

		await connect(device);

		expect(db.select().from(connections).all()).toMatchObject([
			{
				userId: user.id,
				appId: app.clientMetadataUrl,
				appName: 'Test App',
				scope: 'log:read',
				createdAt: new Date(START)
			}
		]);
	});

	// With the same password again, the one that's typed is still right. So only the check that it
	// hasn't been reset since the request came in can stop it.
	test.each([
		[
			'another long password',
			{ failed: { scope: 'log:read', problems: { password: "That isn't your password." } } }
		],
		[PASSWORD, { status: 400, message: 'Your password has just changed. Sign in and try again.' }]
	])(
		'a password reset to "%s" while the app is being checked stops the connection',
		async (password, expected) => {
			const { device, user } = await signedIn();
			const asked = await ask();
			outside.mockImplementation(async () => {
				await resetPassword(db, user, password);
				return Response.json(app.details);
			});

			const { to, status, message, failed } = await visit(device, asked, 'allow');

			expect({ to, status, message, failed }).toEqual(expected);
			expect(db.select().from(connections).all()).toEqual([]);
		}
	);

	test.each([
		['an unknown app', { client_id: 'https://other.example/app.json' }],
		['an app that is not an address', { client_id: 'claude' }],
		['another address', { redirect_uri: 'https://evil.example/callback' }],
		['an address with more on the end', { redirect_uri: 'https://app.example.org/callback/more' }],
		['another port', { redirect_uri: 'https://app.example.org:444/callback' }]
	])('%s gets an error page and is never redirected', async (_, changes) => {
		const { device } = await signedIn();
		const asked = await ask();
		for (const [name, value] of Object.entries(changes)) asked.searchParams.set(name, value);

		for (const press of [undefined, 'allow', 'refuse'] as const) {
			const shown = await visit(device, asked, press);
			expect(shown).toMatchObject({ status: 400 });
			expect(shown.to).toBeUndefined();
		}
		expect(db.select().from(connections).all()).toEqual([]);
	});

	test('a request without PKCE is refused', async () => {
		const { device } = await signedIn();
		const asked = await ask();
		asked.searchParams.delete('code_challenge');

		const { to } = await visit(device, asked, 'allow');

		expect(new URL(to!).searchParams.get('error')).toBe('invalid_request');
		expect(db.select().from(connections).all()).toEqual([]);
	});

	test('a request for a token for somewhere else is refused', async () => {
		const { device } = await signedIn();
		const asked = await ask();
		asked.searchParams.set('resource', 'https://other.example/mcp');

		const { to } = await visit(device, asked, 'allow');

		expect(new URL(to!).searchParams.get('error')).toBe('invalid_target');
	});
});

describe('proving who is pressing Allow', () => {
	const KEY = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
	const WRONG_PASSWORD = "That isn't your password.";
	const WRONG_CODE = "That code didn't work. Each code works once, so try a new one.";
	const WAIT = 'Too many wrong guesses. Try again in 30 seconds.';
	const rightCode = () => new TOTP({ secret: KEY }).generate();

	/** Someone signed in, with 2FA on if asked for. */
	async function asking({ twoFactor = false } = {}) {
		const signed = await signedIn();
		const userId = signed.user.id;
		if (twoFactor) {
			db.insert(authenticators).values({ userId, key: KEY, enabledAt: new Date() }).run();
		}
		return { ...signed, asked: await ask() };
	}

	const made = () => db.select().from(connections).all();

	test.each([false, true])('the page wants a code only with 2FA on: %s', async (twoFactor) => {
		const { device, asked } = await asking({ twoFactor });
		expect((await visit(device, asked)).page).toMatchObject({ twoFactor });
	});

	test.each([
		['no password', false, {}, { password: WRONG_PASSWORD }],
		['a wrong password', false, { password: 'wrong' }, { password: WRONG_PASSWORD }],
		['no code', true, { password: PASSWORD }, { code: WRONG_CODE }],
		['a wrong code', true, { password: PASSWORD, code: '000000' }, { code: WRONG_CODE }]
	])(
		'%s connects nothing, keeps the request and choice, and can be put right',
		async (_, twoFactor, proof, problems) => {
			const { device, asked } = await asking({ twoFactor });

			const shown = await visit(device, asked, 'allow', 'log:read log:add', proof);

			expect(shown.to).toBeUndefined();
			expect(shown.failed).toEqual({ scope: 'log:read log:add', problems });
			expect(shown.page).toMatchObject({
				appName: 'Test App',
				query: asked.searchParams.toString()
			});
			expect(made()).toEqual([]);

			const right = { password: PASSWORD, code: twoFactor ? rightCode() : '' };
			const { to } = await visit(device, asked, 'allow', 'log:read log:add', right);
			expect(new URL(to!).searchParams.has('code')).toBe(true);
			expect(made()).toMatchObject([{ scope: 'log:read log:add' }]);
		}
	);

	test('a recovery code will do', async () => {
		const { device, user, asked } = await asking({ twoFactor: true });
		const [code] = replaceRecoveryCodes(db, user.id);

		await visit(device, asked, 'allow', undefined, { password: PASSWORD, code });

		expect(made()).toHaveLength(1);
	});

	test('a request that cannot be allowed does not use up the code', async () => {
		const { device, asked } = await asking({ twoFactor: true });
		const proof = { password: PASSWORD, code: rightCode() };

		const refused = await visit(device, asked, 'allow', 'log:other', proof);
		expect(refused).toMatchObject({ status: 400 });
		await visit(device, asked, 'allow', undefined, proof);

		expect(made()).toHaveLength(1);
	});

	test('wrong guesses count with those for making a key, and both say to wait', async () => {
		const { device, user, asked } = await asking();
		const wrong = { password: 'wrong' };
		const makeKey = async (password: string) => {
			const form = { name: 'Laptop', scope: 'log:read', password };
			const event = device.event('/settings/connections/new-key?/makeKey', form);
			Object.assign(event, { locals: { user }, setHeaders: () => {} });
			return keyActions.makeKey(event as never);
		};

		for (let guess = 0; guess < 3; guess++) {
			await visit(device, asked, 'allow', undefined, wrong);
		}
		for (let guess = 0; guess < 2; guess++) await makeKey('wrong');

		// Even the right password now has to wait, in both places.
		const shown = await visit(device, asked, 'allow');
		expect(shown.failed!.problems).toEqual({ password: WAIT });
		expect(await makeKey(PASSWORD)).toMatchObject({ data: { problems: { password: WAIT } } });
		expect(made()).toEqual([]);
	});

	test('refusing needs neither, even with 2FA on', async () => {
		const { device, asked } = await asking({ twoFactor: true });

		const { to } = await visit(device, asked, 'refuse', undefined, {});

		expect(new URL(to!).searchParams.get('error')).toBe('access_denied');
		expect(made()).toEqual([]);
	});
});

describe('the permissions an app asks for', () => {
	const askFor = async (changes: Record<string, string>) => {
		const asked = await ask();
		for (const [name, value] of Object.entries(changes)) asked.searchParams.set(name, value);
		return asked;
	};

	test.each([
		['openid', { scope: 'openid log:read' }],
		['openid and what goes with it', { scope: 'openid log:read', nonce: 'n', max_age: '60' }],
		['offline_access', { scope: 'log:read offline_access', prompt: 'consent' }],
		['a made-up one', { scope: 'log:write log:read' }],
		['the name of something every object has', { scope: 'constructor log:read' }]
	])('with %s as well, it gets only the one Macronaut has', async (_, changes) => {
		const { device } = await signedIn();
		const asked = await askFor(changes);

		const { page } = await visit(device, asked);
		expect(page!.permissions).toMatchObject([{ label: 'Read only', scope: 'log:read' }]);
		const { to } = await visit(device, asked, 'allow');

		const tokens = await (await swapCode(codeIn(to!))).json();
		expect(tokens.scope).toBe('log:read');
		expect(tokens).not.toHaveProperty('id_token');
		expect(await opens(tokens.access_token)).toBe(200);
		const next = await (await refresh(tokens.refresh_token)).json();
		expect(next.scope).toBe('log:read');
		expect(await opens(next.access_token)).toBe(200);
		expect(db.select().from(connections).all()).toMatchObject([{ scope: 'log:read' }]);
	});

	test.each(['openid', 'log:write', 'constructor', 'log:add', 'log:manage'])(
		'asking only for %s is refused with invalid_scope',
		async (scope) => {
			const { device } = await signedIn();
			const asked = await askFor({ scope });

			for (const press of [undefined, 'allow'] as const) {
				const { to } = await visit(device, asked, press);
				const { origin, pathname, searchParams } = new URL(to!);
				expect(origin + pathname).toBe(app.redirectUrl);
				expect(searchParams.get('error')).toBe('invalid_scope');
				expect(searchParams.get('state')).toBe('the-state');
			}
			expect(db.select().from(connections).all()).toEqual([]);
		}
	);

	test.each([
		['asks for all of them', 'log:read log:add log:manage'],
		['does not say what it wants', undefined]
	])('an app that %s gets only what the person picks', async (_, scope) => {
		const { device } = await signedIn();
		const asked = await ask();
		if (scope) asked.searchParams.set('scope', scope);
		else asked.searchParams.delete('scope');

		const choices = ['log:read', 'log:read log:add', 'log:read log:add log:manage'];
		for (const picked of choices) {
			const { to } = await visit(device, asked, 'allow', picked);
			const tokens = await (await swapCode(codeIn(to!))).json();
			const next = await (await refresh(tokens.refresh_token)).json();

			expect(tokens.scope).toBe(picked);
			expect(next.scope).toBe(picked);
			const canAdd = picked.includes('add');
			for (const token of [tokens.access_token, next.access_token]) {
				expect((await callTool(token)).status).toBe(200);
				const added = await callTool(token, {}, 'remove_entry', { entryId: 'x' });
				expect(added.status).toBe(canAdd ? 200 : 403);
				const managed = await callTool(token, {}, 'set_goals', { protein: 100 });
				expect(managed.status).toBe(picked.includes('manage') ? 200 : 403);
			}
		}
		const scopes = db.select().from(connections).all();
		expect(scopes.map(({ scope }) => scope)).toEqual(choices);
	});

	test.each([
		['more than the app asked for', 'log:read', 'log:read log:add'],
		['managing, for an app that asked to add', 'log:read log:add', 'log:read log:add log:manage'],
		['something that is not a choice', 'log:read log:add', 'log:add']
	])('picking %s is refused', async (_, scope, picked) => {
		const { device } = await signedIn();
		const asked = await askFor({ scope });

		expect(await visit(device, asked, 'allow', picked)).toMatchObject({ status: 400 });

		expect(db.select().from(connections).all()).toEqual([]);
	});

	test('a read-only connection is refused by every tool that adds, and nothing changes', async () => {
		const { device, user } = await signedIn();
		const requests = standIn();
		const openFoodFacts = globalThis.fetch;
		vi.stubGlobal('fetch', (...[address, init]: Parameters<typeof fetch>) =>
			String(address).startsWith('https://world.openfoodfacts.org/')
				? openFoodFacts(address, init)
				: outside(address, init)
		);
		eat(user.id, 'Porridge');
		const food = { name: 'Rice', per: 'g', calories: 130 } as const;
		const { id } = db.insert(createdFoods).values(food).returning().get();
		const saved = () => ({
			entries: entriesForDay(db, user.id, '2026-12-26'),
			foods: db.select().from(createdFoods).all(),
			products: db.select().from(offFoods).all(),
			// Searching saves nothing, so this is what shows that it was refused.
			requests: requests.length,
			complete: isMarkedComplete(db, user.id, '2026-12-26')
		});
		const before = saved();
		const [{ id: entryId }] = before.entries;
		const calls: [string, object][] = [
			['log_food', { callId: 'call-0001', id: `created-${id}`, amount: 100, meal: 'lunch' }],
			['log_estimate', { callId: 'call-0002', name: 'Stew', calories: 300, meal: 'lunch' }],
			['mark_day_complete', { complete: true }],
			[
				'create_food',
				{ name: 'Oat bar', unit: 'g', calories: 400, protein: 8, carbs: 60, fat: 'unknown' }
			],
			['search_open_food_facts', { query: 'heinz beanz' }],
			['look_up_barcode', { barcode: BEANS }],
			['edit_entry', { entryId, meal: 'dinner' }],
			['remove_entry', { entryId }]
		];

		const readOnly = await connect(device);
		for (const [name, args] of calls) {
			expect((await callTool(readOnly.access_token, {}, name, args)).status, name).toBe(403);
			expect(saved(), name).toEqual(before);
		}

		// The same calls work with the other permission, so that was why they were refused.
		const other = new TestApp(app.clientMetadataUrl);
		const canAdd = await connect(device, other, 'log:read log:add');
		for (const [name, args] of calls) {
			const last = saved();
			expect((await callTool(canAdd.access_token, {}, name, args)).status, name).toBe(200);
			expect(saved(), name).not.toEqual(last);
		}
	});

	test.each(['log:read', 'log:read log:add'])(
		"with %s an app reads the person's weight, and nobody else's",
		async (scope) => {
			const { device, user } = await signedIn();
			const other = await addAccount(db, 'Ben');
			const weigh = (userId: number, kg: number, time: string) =>
				addWeight(db, { userId, kg, day: '2026-12-26', time, source: 'typed' });
			weigh(user.id, 80.5, '07:00');
			weigh(other.id, 60.5, '08:00');
			const { access_token } = await connect(device, app, scope);

			for (const args of [{}, { from: '2026-12-01', to: '2026-12-31' }]) {
				const reply = await (await callTool(access_token, {}, 'read_weight', args)).text();
				expect(reply).toContain('80.5 kg');
				expect(reply).not.toContain('60.5');
			}
		}
	);

	test('approving again lets a read-only app add', async () => {
		const { device, user } = await signedIn();
		const entry = {
			callId: 'call-0001',
			meal: 'lunch',
			name: 'Stew',
			calories: 300
		};
		// As every connection made before there was a choice.
		const { access_token } = await connect(device);
		const refused = await callTool(access_token, {}, 'log_estimate', entry);
		expect(refused.status).toBe(403);
		// This is what tells the app which permissions to ask for.
		expect(refused.headers.get('www-authenticate')).toContain('scope="log:read log:add"');

		const again = await connect(device, new TestApp(app.clientMetadataUrl), 'log:read log:add');

		expect((await callTool(again.access_token, {}, 'log_estimate', entry)).status).toBe(200);
		expect(entriesForDay(db, user.id, '2026-12-26')).toMatchObject([{ name: 'Stew' }]);
	});
});

describe('when Allow ends without a code, no connection is left', () => {
	test.each([
		[
			'the code cannot be saved',
			sql`CREATE TRIGGER broken BEFORE INSERT ON connection_tokens
				BEGIN SELECT RAISE(ABORT, 'broken'); END`
		],
		[
			'the library wants to ask again',
			sql`CREATE TRIGGER broken AFTER INSERT ON connections
				BEGIN UPDATE connections SET scope = 'other' WHERE id = NEW.id; END`
		]
	])('because %s', async (_, trigger) => {
		const { device } = await signedIn();
		const asked = await ask();
		db.run(trigger);

		const { to } = await visit(device, asked, 'allow');

		expect(to && new URL(to, ORIGIN).searchParams.has('code')).toBeFalsy();
		expect(db.select().from(connections).all()).toEqual([]);
	});

	test('because something throws', async () => {
		const { device } = await signedIn();
		const asked = await ask();
		vi.spyOn(Provider.prototype, 'interactionResult').mockRejectedValue(new Error('broken'));

		await expect(visit(device, asked, 'allow')).rejects.toThrow('broken');

		expect(db.select().from(connections).all()).toEqual([]);
	});
});

describe('requests to other servers', () => {
	test("only a signed-in person's approval page makes one, and it follows no redirect", async () => {
		const { device } = await signedIn();
		const asked = await ask();
		await visit(new Device(), asked);
		await swapCode('made-up');
		await refresh('made-up');
		await post('/oauth/revoke', { token: 'made-up', client_id: app.clientMetadataUrl });
		expect(outside).not.toHaveBeenCalled();

		await visit(device, asked);

		expect(outside).toHaveBeenCalledOnce();
		const [address, options] = outside.mock.calls[0];
		expect(String(address)).toBe(app.clientMetadataUrl);
		expect(options).toMatchObject({ redirect: 'manual' });
	});

	test('an app off the list is never fetched', async () => {
		const { device } = await signedIn();
		const asked = await ask();
		asked.searchParams.set('client_id', 'https://other.example/app.json');

		await visit(device, asked);

		expect(outside).not.toHaveBeenCalled();
	});

	test('details that redirect somewhere else are refused', async () => {
		const { device } = await signedIn();
		outside.mockResolvedValue(
			new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/' } })
		);

		expect(await visit(device, await ask())).toMatchObject({ status: 400 });
		const asked = new Set(outside.mock.calls.map(([address]) => String(address)));
		expect([...asked]).toEqual([app.clientMetadataUrl]);
	});
});

describe('a code', () => {
	let code: string;

	beforeEach(async () => {
		const { device } = await signedIn();
		code = codeIn((await visit(device, await ask(), 'allow')).to!);
	});

	test('works once, and a second use ends the connection', async () => {
		const reply = await swapCode(code);
		expect(reply.status).toBe(200);
		const { access_token, expires_in } = await reply.json();
		expect(expires_in).toBe(3600);

		const again = await swapCode(code);

		expect(again.status).toBe(400);
		expect(await again.json()).toMatchObject({ error: 'invalid_grant' });
		expect(await opens(access_token)).toBe(401);
	});

	test('two uses at the same moment give one set of tokens at most', async () => {
		const replies = await Promise.all([swapCode(code), swapCode(code)]);
		expect(replies.filter(({ ok }) => ok).length).toBeLessThanOrEqual(1);
	});

	test('expires within 10 minutes', async () => {
		after(10 * MINUTE);
		expect((await swapCode(code)).status).toBe(400);
	});

	test('needs the matching verifier, app and redirect address', async () => {
		const other = new TestApp('https://other.example/details.json');
		apps.push(other.clientMetadataUrl);
		for (const changes of [
			{ code_verifier: 'x'.repeat(43) },
			{ client_id: other.clientMetadataUrl },
			{ redirect_uri: other.redirectUrl }
		] as Record<string, string>[]) {
			expect((await swapCode(code, changes)).status).toBe(400);
		}
		const withoutAddress = await post('/oauth/token', {
			grant_type: 'authorization_code',
			code,
			client_id: app.clientMetadataUrl,
			code_verifier: app.verifier
		});
		expect(withoutAddress.status).toBe(400);

		expect((await swapCode(code)).status).toBe(200);
	});
});

describe('tokens', () => {
	test('an access token lasts an hour', async () => {
		const { device } = await signedIn();
		const { access_token } = await connect(device);

		after(HOUR - MINUTE);
		expect(await opens(access_token)).toBe(200);
		after(MINUTE);
		expect(await opens(access_token)).toBe(401);
	});

	test('a refresh token is replaced when used. Using the old one is refused', async () => {
		const { device } = await signedIn();
		const { refresh_token } = await connect(device);

		const next = await (await refresh(refresh_token!)).json();
		expect(next.refresh_token).not.toBe(refresh_token);
		expect(await opens(next.access_token)).toBe(200);

		const again = await refresh(refresh_token!);
		expect(again.status).toBe(400);
		expect(await again.json()).toMatchObject({ error: 'invalid_grant' });
	});

	test('two refreshes at the same moment give one set of tokens at most', async () => {
		const { device } = await signedIn();
		const { refresh_token } = await connect(device);

		const replies = await Promise.all([refresh(refresh_token!), refresh(refresh_token!)]);

		expect(replies.filter(({ ok }) => ok).length).toBeLessThanOrEqual(1);
	});

	test('a connection ends after 90 days without use', async () => {
		const { device } = await signedIn();
		const first = await connect(device);
		after(89 * DAY);
		const reply = await refresh(first.refresh_token!);
		expect(reply.status).toBe(200);
		const next = await reply.json();

		after(90 * DAY);
		const late = await refresh(next.refresh_token);

		expect(late.status).toBe(400);
		expect(await late.json()).toMatchObject({ error: 'invalid_grant' });
	});

	test('a connection ends a year after approval, however much it is used', async () => {
		const { device } = await signedIn();
		let tokens = await connect(device);
		for (let day = 80; day <= 360; day += 80) {
			after(80 * DAY);
			tokens = await (await refresh(tokens.refresh_token!)).json();
		}
		vi.setSystemTime(START + 365 * DAY - 30 * MINUTE);
		tokens = await (await refresh(tokens.refresh_token!)).json();
		expect(await opens(tokens.access_token)).toBe(200);

		after(30 * MINUTE);

		expect(await opens(tokens.access_token)).toBe(401);
		expect((await refresh(tokens.refresh_token!)).status).toBe(400);
	});

	test('the database has only hashes, and the logs have none of them', async () => {
		const { device } = await signedIn();
		const code = codeIn((await visit(device, await ask(), 'allow')).to!);
		const first = await (await swapCode(code)).json();
		const second = await (await refresh(first.refresh_token)).json();
		await opens(second.access_token);
		await refresh(first.refresh_token);
		const { to } = await visit(device, await ask(), 'allow');
		await transport().finishAuth(new URL(to!).searchParams);

		const stored = JSON.stringify([
			db.select().from(connections).all(),
			db.select().from(connectionTokens).all()
		]);
		const logged = JSON.stringify(logs.map((log) => log.mock.calls));
		const secrets = [code, first.access_token, first.refresh_token];
		secrets.push(second.access_token, second.refresh_token);
		secrets.push(codeIn(to!), app.saved!.access_token, app.saved!.refresh_token);
		expect(db.select().from(connectionTokens).all().length).toBeGreaterThan(0);
		for (const secret of secrets) {
			expect(secret).toHaveLength(43);
			expect(stored).not.toContain(secret);
			expect(logged).not.toContain(secret);
		}
	});

	test('a token opens nothing but /mcp, and a session cookie does not open /mcp', async () => {
		const { device } = await signedIn();
		const { access_token } = await connect(device);
		const authorization = `Bearer ${access_token}`;

		await expect(appFetch(`${ORIGIN}/`, { headers: { authorization } })).rejects.toMatchObject({
			location: '/sign-in'
		});
		expect((await appFetch(`${ORIGIN}/api/log`, { headers: { authorization } })).status).toBe(401);
		const cookie = [...device.jar].map((pair) => pair.join('=')).join('; ');
		expect((await callTool(undefined, { cookie })).status).toBe(401);
	});

	test('a token from another install is refused', async () => {
		const { device } = await signedIn();
		const { access_token } = await connect(device);
		vi.stubEnv('ORIGIN', 'https://moved.example.com');
		expect(await opens(access_token)).toBe(401);
	});

	test('a token without the read scope is refused, by its own scope or the connection', async () => {
		const { device } = await signedIn();
		const { access_token } = await connect(device);
		const [row] = db
			.select()
			.from(connectionTokens)
			.where(eq(connectionTokens.kind, 'access'))
			.all();
		const setToken = (scope: string) =>
			db
				.update(connectionTokens)
				.set({ details: { ...row.details, scope } })
				.where(eq(connectionTokens.kind, 'access'))
				.run();

		setToken('other');
		const refused = await callTool(access_token);
		expect(refused.status).toBe(403);
		expect(refused.headers.get('www-authenticate')).toContain('insufficient_scope');

		setToken('log:read');
		expect(await opens(access_token)).toBe(200);
		db.update(connections).set({ scope: 'other' }).run();
		expect(await opens(access_token)).toBe(403);
	});
});

describe('ending a connection', () => {
	test('refuses its tokens from the next request, and leaves other connections alone', async () => {
		const { device } = await signedIn();
		const { access_token, refresh_token } = await connect(device);
		const [{ id }] = db.select().from(connections).all();
		const other = new TestApp(app.clientMetadataUrl);
		const kept = await connect(device, other);

		endConnection(db, id);

		expect(await opens(access_token)).toBe(401);
		const reply = await refresh(refresh_token!);
		expect(await reply.json()).toMatchObject({ error: 'invalid_grant' });
		expect(await opens(kept.access_token)).toBe(200);
	});

	test.each(['access_token', 'refresh_token'] as const)(
		'the app can do it with its %s, and another app cannot',
		async (kind) => {
			const { device } = await signedIn();
			const tokens = await connect(device);
			const other = new TestApp('https://other.example/details.json');
			apps.push(other.clientMetadataUrl);
			const revoke = (client: string) =>
				post('/oauth/revoke', { token: tokens[kind]!, client_id: client });

			await revoke(other.clientMetadataUrl);
			expect(await opens(tokens.access_token)).toBe(200);

			expect((await revoke(app.clientMetadataUrl)).status).toBe(200);
			expect(await opens(tokens.access_token)).toBe(401);
			expect((await refresh(tokens.refresh_token!)).status).toBe(400);
			expect(db.select().from(connections).all()).toEqual([]);
		}
	);

	test("deleting a user deletes their connections, codes and tokens, and nobody else's", async () => {
		const ann = await signedIn('Ann');
		const ben = await signedIn('Ben');
		await connect(ann.device);
		await visit(ann.device, await ask(new TestApp(app.clientMetadataUrl)), 'allow');
		const bens = await connect(ben.device, new TestApp(app.clientMetadataUrl));

		db.delete(users).where(eq(users.id, ann.user.id)).run();

		const left = db.select().from(connections).all();
		expect(left).toMatchObject([{ userId: ben.user.id }]);
		const tokens = db.select().from(connectionTokens).all();
		expect(tokens.every(({ connectionId }) => connectionId === left[0].id)).toBe(true);
		expect(await opens(bens.access_token)).toBe(200);
	});
});

test("one person's connection reads only their own day", async () => {
	const ann = await signedIn('Ann');
	const ben = await signedIn('Ben');
	eat(ann.user.id, 'Porridge');
	eat(ben.user.id, 'Secret cake');
	const { access_token } = await connect(ann.device);

	// Saying whose day to read makes no difference.
	const reply = await appFetch(`${ORIGIN}/mcp`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			authorization: `Bearer ${access_token}`
		},
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/call',
			params: { name: 'read_day', arguments: { userId: ben.user.id, user: 'Ben' } }
		})
	});

	const text = await reply.text();
	expect(text).toContain('Porridge');
	expect(text).not.toContain('Secret cake');
});
