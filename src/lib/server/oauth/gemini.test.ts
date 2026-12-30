import { createHash } from 'node:crypto';
import { TOTP } from 'otpauth';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { actions as signInActions } from '../../../routes/(auth)/sign-in/+page.server.ts';
import Page from '../../../routes/oauth/authorize/+page.svelte';
import { actions as listActions } from '../../../routes/settings/connections/+page.server.ts';
import { actions as passwordActions } from '../../../routes/settings/password/+page.server.ts';
import { resetPassword } from '../auth/reset.ts';
import { finishSignIn } from '../auth/sign-in.ts';
import { addAccount, Device, openTestDatabase, PASSWORD, redirectOf } from '../auth/testing.ts';
import { authenticators, connections } from '../db/schema.ts';
import { addApp } from './added-apps.ts';
import { appFetch, ORIGIN, visit } from './testing.ts';

let db: ReturnType<typeof openTestDatabase>;

vi.mock('$app/env', () => ({ dev: false, building: false }));
vi.mock(import('../db/index.ts'), async (original) => ({ ...(await original()), getDb: () => db }));

const DAY = 24 * 60 * 60 * 1000;
const START = new Date('2026-12-30T12:00:00Z').getTime();
const after = (ms: number) => vi.setSystemTime(Date.now() + ms);
const VERIFIER = 'v'.repeat(43);
const NEW_PASSWORD = 'another long password';
const UNKNOWN = "Macronaut doesn't know this app";
const HOST = 'https://accountlinking.google.com';
const FOLDER = '/clientidmetadata/user_bound_provider';
const NAME = 'user_bound_custom-mcp-';

let hex: string;
let id: string;
let callback: string;
let outside: ReturnType<typeof vi.fn<typeof fetch>>;
let number = 0;

/** One of the six addresses in Gemini's document. */
const address = (host: string, kind: string, ending = hex) =>
	`https://${host}.googleusercontent.com/${kind}/${NAME}${ending}`;

/** What Google publishes at an ID, as it was read on 30 December 2026. */
const details = () => ({
	client_id: id,
	client_name: 'Google',
	logo_uri: 'https://www.gstatic.com/made-up/logo.png',
	redirect_uris: ['oauth-redirect', 'oauth-redirect-sandbox', 'oauth-redirect-test'].flatMap(
		(host) => ['r', 'a'].map((kind) => address(host, kind))
	),
	grant_types: ['authorization_code', 'refresh_token'],
	response_types: ['code'],
	scope: 'log:read log:add log:manage',
	token_endpoint_auth_method: 'none'
});

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: START });
	vi.stubEnv('ORIGIN', ORIGIN);
	db = openTestDatabase();
	// A new ID each time, because the library remembers the details of ones it has read.
	hex = `0123456789abcdef0000${(++number).toString(16).padStart(4, '0')}`;
	id = `${HOST}${FOLDER}/${NAME}${hex}`;
	callback = address('oauth-redirect', 'r');
	outside = vi.fn<typeof fetch>(async () => Response.json(details()));
	vi.stubGlobal('fetch', outside);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	db.$client.close();
});

async function signedIn() {
	const device = new Device();
	const user = await addAccount(db, 'Ann');
	finishSignIn(db, device.cookies, user);
	return { device, user };
}

type Person = Awaited<ReturnType<typeof signedIn>>;

/** The address Gemini opens in the browser. `undefined` leaves a part out. */
function request(changes: Record<string, string | undefined> = {}) {
	const asked = {
		client_id: id,
		redirect_uri: callback,
		response_type: 'code',
		code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
		code_challenge_method: 'S256',
		scope: 'log:read log:add log:manage',
		state: 'the-state',
		resource: `${ORIGIN}/mcp`,
		...changes
	};
	const sent = Object.entries(asked).filter((pair): pair is [string, string] => !!pair[1]);
	return `/oauth/authorize?${new URLSearchParams(sent)}`;
}

const post = (path: string, form: Record<string, string>) =>
	appFetch(`${ORIGIN}${path}`, {
		method: 'POST',
		body: new URLSearchParams({ client_id: id, ...form })
	});

const swap = (code: string) =>
	post('/oauth/token', {
		grant_type: 'authorization_code',
		code,
		redirect_uri: callback,
		code_verifier: VERIFIER
	});

const refresh = (token: string) =>
	post('/oauth/token', { grant_type: 'refresh_token', refresh_token: token });

async function connect(device: Device) {
	const { to } = await visit(device, request(), 'allow');
	const reply = await swap(new URL(to!).searchParams.get('code')!);
	expect(reply.status).toBe(200);
	return (await reply.json()) as { access_token: string; refresh_token: string };
}

/** The status of a tool call. */
async function callTool(token: string) {
	const reply = await appFetch(`${ORIGIN}/mcp`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${token}`,
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream'
		},
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: 1,
			method: 'tools/call',
			params: { name: 'read_day', arguments: {} }
		})
	});
	return reply.status;
}

const saved = () => db.select().from(connections).all();
const fetched = () => outside.mock.calls.map(([address]) => String(address));

describe('connecting', () => {
	test.each(['Google', 'Claude', undefined])(
		'it is called Gemini when its document says %s, and offers every permission',
		async (client_name) => {
			const { device } = await signedIn();
			outside.mockImplementation(async () => Response.json({ ...details(), client_name }));

			const { page } = await visit(device, request());
			await connect(device);

			expect(page).toMatchObject({
				appName: 'Gemini',
				returnsTo: 'oauth-redirect.googleusercontent.com',
				permissions: [
					{ scope: 'log:read' },
					{ scope: 'log:read log:add' },
					{ scope: 'log:read log:add log:manage' }
				]
			});
			expect(saved()).toMatchObject([{ appId: id, appName: 'Gemini', scope: 'log:read' }]);
		}
	);

	test('Allow needs the password and the 2FA code', async () => {
		const { device, user } = await signedIn();
		const key = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
		db.insert(authenticators).values({ userId: user.id, key, enabledAt: new Date() }).run();
		const code = new TOTP({ secret: key }).generate();
		const allow = (proof: object) => visit(device, request(), 'allow', undefined, proof);

		expect((await allow({ code })).failed!.problems).toHaveProperty('password');
		expect((await allow({ password: PASSWORD })).failed!.problems).toHaveProperty('code');
		expect(saved()).toEqual([]);

		const { to } = await allow({ password: PASSWORD, code });
		expect(new URL(to!).searchParams.has('code')).toBe(true);
	});

	test('a long state comes back unchanged after signing in', async () => {
		await addAccount(db, 'Ann');
		const device = new Device();
		const state = 'Ab1+/=&%20 _-~'.repeat(120);
		const signIn = (await visit(device, request({ state }))).to!;
		expect(signIn).toMatch(/^\/sign-in\?return=/);

		const back = await redirectOf(() =>
			signInActions.password(device.event(signIn, { login: 'ann', password: PASSWORD }) as never)
		);
		const { to } = await visit(device, back!, 'allow');

		expect(state.length).toBeGreaterThanOrEqual(1500);
		expect(new URL(to!).searchParams.get('state')).toBe(state);
	});
});

describe('what counts as Gemini', () => {
	const HEX = '0123456789abcdef01234567';
	const RIGHT = `${HOST}${FOLDER}/${NAME}${HEX}`;

	test.each([
		['http', RIGHT.replace('https', 'http')],
		['another host', RIGHT.replace('accountlinking', 'accounts')],
		['a lookalike host', RIGHT.replace('google.com', 'google.com.evil.example')],
		['a character in place of a dot', RIGHT.replace('accountlinking.', 'accountlinking-')],
		['a port', RIGHT.replace('google.com', 'google.com:443')],
		['a username', RIGHT.replace('accountlinking', 'ann@accountlinking')],
		['another path', RIGHT.replace('user_bound_provider', 'other')],
		['an extra path part', `${RIGHT}/more`],
		['an extra path part before', RIGHT.replace(FOLDER, `/more${FOLDER}`)],
		['a query', `${RIGHT}?a=1`],
		['a fragment', `${RIGHT}#a`],
		['a trailing slash', `${RIGHT}/`],
		['a trailing newline', `${RIGHT}\n`],
		['a space before it', ` ${RIGHT}`],
		['percent-encoding', RIGHT.replace(HEX, `%30${HEX.slice(1)}`)],
		['uppercase', RIGHT.replace(HEX, HEX.toUpperCase())],
		['23 characters', RIGHT.slice(0, -1)],
		['25 characters', `${RIGHT}8`],
		['a letter past f', `${RIGHT.slice(0, -1)}g`]
	])('an ID with %s is an unknown app, and nothing is fetched', async (_, client_id) => {
		const { device } = await signedIn();

		for (const press of [undefined, 'allow'] as const) {
			const shown = await visit(device, request({ client_id }), press);
			expect(shown).toMatchObject({ status: 400, message: expect.stringContaining(UNKNOWN) });
			expect(shown.to).toBeUndefined();
		}
		expect(outside).not.toHaveBeenCalled();
	});

	test.each([
		['oauth-redirect', 'a', undefined],
		['oauth-redirect-sandbox', 'r', undefined],
		['oauth-redirect-sandbox', 'a', undefined],
		['oauth-redirect-test', 'r', undefined],
		['oauth-redirect-test', 'a', undefined],
		['oauth-redirect', 'r', 'f'.repeat(24)]
	])('%s /%s/ %s is never redirected to, whatever else is wrong', async (host, kind, ending) => {
		const { device } = await signedIn();
		const redirect_uri = address(host, kind, ending);
		// Even if Google's document listed another ID's address.
		outside.mockImplementation(async () =>
			Response.json({ ...details(), redirect_uris: [callback, redirect_uri] })
		);

		for (const fault of [
			{},
			{ code_challenge: undefined, code_challenge_method: undefined },
			{ scope: 'other' },
			{ response_type: 'token' },
			{ resource: 'https://other.example/mcp' },
			{ prompt: 'none' }
		]) {
			for (const press of [undefined, 'allow', 'refuse'] as const) {
				const shown = await visit(device, request({ redirect_uri, ...fault }), press);
				expect(shown.status).toBe(400);
				expect(shown.to).toBeUndefined();
			}
		}
		expect(saved()).toEqual([]);
	});

	test('PKCE is still required', async () => {
		const { device } = await signedIn();

		const { to } = await visit(device, request({ code_challenge: undefined }), 'allow');

		expect(to).toContain(callback);
		expect(new URL(to!).searchParams.get('error')).toBe('invalid_request');
	});
});

describe('requests to Google', () => {
	test('only an approval makes one, and only for the document', async () => {
		const { device } = await signedIn();
		await visit(new Device(), request());
		await swap('made-up');
		await refresh('made-up');
		await post('/oauth/revoke', { token: 'made-up' });
		expect(outside).not.toHaveBeenCalled();

		const { access_token, refresh_token } = await connect(device);
		await refresh(refresh_token);
		await post('/oauth/revoke', { token: refresh_token });

		expect(await callTool(access_token)).toBe(401);
		expect(fetched()).toEqual([id]);
		expect(outside.mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
	});

	test.each([
		[
			'a redirect',
			() => new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/' } })
		],
		['a 404', () => Response.json(details(), { status: 404 })],
		['something that is not JSON', () => new Response('<html>')],
		['no redirect addresses', () => Response.json({ ...details(), redirect_uris: undefined })],
		[
			'no address that is accepted',
			() => Response.json({ ...details(), redirect_uris: [address('oauth-redirect', 'a')] })
		],
		['the ID of another app', () => Response.json({ ...details(), client_id: `${id}0` })]
	])('%s in answer gets the unknown-app page', async (_, answer) => {
		const { device } = await signedIn();
		outside.mockImplementation(async () => answer());

		const shown = await visit(device, request());

		expect(shown).toMatchObject({ status: 400, message: expect.stringContaining(UNKNOWN) });
		expect(new Set(fetched())).toEqual(new Set([id]));
	});
});

describe('staying connected', () => {
	test('refreshing gives back the same token, which works again for up to a year', async () => {
		const { device } = await signedIn();
		const { refresh_token } = await connect(device);
		const again = async () => {
			const reply = await refresh(refresh_token);
			expect(reply.status).toBe(200);
			const tokens = await reply.json();
			expect(tokens.refresh_token).toBe(refresh_token);
			expect(await callTool(tokens.access_token)).toBe(200);
		};

		await again();
		await again();
		// 89 days at a time, to past the 91 that a replaced token lasts, and on to near a year.
		for (let day = 89; day < 365; day += 89) {
			after(89 * DAY);
			await again();
		}

		vi.setSystemTime(START + 365 * DAY);
		expect((await refresh(refresh_token)).status).toBe(400);
	});

	test('it is refused after 90 days without use', async () => {
		const { device } = await signedIn();
		const { refresh_token } = await connect(device);

		after(90 * DAY);

		expect((await refresh(refresh_token)).status).toBe(400);
	});

	test.each<[string, (person: Person) => unknown]>([
		[
			'ending it in Settings',
			({ device, user }) =>
				listActions.endConnection({
					...device.event('/settings/connections', { id: saved()[0].id }),
					locals: { user }
				} as never)
		],
		['resetting the password', ({ user }) => resetPassword(db, user, NEW_PASSWORD)],
		[
			'changing the password',
			async ({ device, user }) => {
				const form = { password: PASSWORD, newPassword: NEW_PASSWORD };
				const event = { ...device.event('/settings/password', form), locals: { user } };
				expect(await redirectOf(() => passwordActions.default(event as never))).toBe('/settings');
			}
		]
	])('%s refuses its next tool call and refresh', async (_, end) => {
		const person = await signedIn();
		const { access_token, refresh_token } = await connect(person.device);
		expect(await callTool(access_token)).toBe(200);

		await end(person);

		expect(await callTool(access_token)).toBe(401);
		const reply = await refresh(refresh_token);
		expect(reply.status).toBe(400);
		expect(await reply.json()).toMatchObject({ error: 'invalid_grant' });
	});
});

describe('the warning about links from other people', () => {
	const WARNING = "Only allow this if you've just added Macronaut in your own Gemini";
	const USUAL = 'Only allow this if you started it yourself, in Gemini.';

	async function show(device: Device, asked: string) {
		const { page } = await visit(device, asked);
		const { body } = render(Page, { props: { data: page } as never });
		return body.replaceAll(/<!--.*?-->/g, '').replaceAll(/\s+/g, ' ');
	}

	test('is above the password for Gemini, in place of the usual sentence', async () => {
		const { device } = await signedIn();

		const body = await show(device, request());

		expect(body).toContain(WARNING);
		expect(body.indexOf(WARNING)).toBeLessThan(body.indexOf('Your password'));
		expect(body).toContain('If someone sent you the link, press Refuse.');
		expect(body).not.toContain(USUAL);
	});

	test('is not shown for an added app that someone named Gemini', async () => {
		const { device, user } = await signedIn();
		const app = addApp(db, { userId: user.id, name: 'Gemini', redirectUri: callback });

		const body = await show(device, request({ client_id: app.id }));

		expect(body).toContain('Let Gemini use Macronaut?');
		expect(body).toContain(USUAL);
		expect(body).not.toContain(WARNING);
	});
});
