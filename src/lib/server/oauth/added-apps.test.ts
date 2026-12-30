import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { actions as appActions } from '../../../routes/settings/connections/apps/[id]/+page.server.ts';
import { actions as addActions } from '../../../routes/settings/connections/new-app/+page.server.ts';
import { actions as listActions } from '../../../routes/settings/connections/+page.server.ts';
import { resetPassword } from '../auth/reset.ts';
import { finishSignIn } from '../auth/sign-in.ts';
import { addAccount, Device, openTestDatabase, PASSWORD } from '../auth/testing.ts';
import { addedApps, connections, connectionTokens, users } from '../db/schema.ts';
import { redirectAddressProblem } from './added-apps.ts';
import { appFetch, ORIGIN, visit } from './testing.ts';

let db: ReturnType<typeof openTestDatabase>;
/** Runs while a password is being checked, to stand for something done at the same time. */
const meanwhile = vi.hoisted(() => ({ run: undefined as (() => void) | undefined }));

vi.mock('$app/env', () => ({ dev: false, building: false }));
vi.mock(import('../db/index.ts'), async (original) => ({ ...(await original()), getDb: () => db }));
vi.mock(import('../auth/passwords.ts'), async (original) => {
	const real = await original();
	return {
		...real,
		verifyPassword: async (...args: Parameters<typeof real.verifyPassword>) => {
			meanwhile.run?.();
			return real.verifyPassword(...args);
		}
	};
});

const DAY = 24 * 60 * 60 * 1000;
const after = (ms: number) => vi.setSystemTime(Date.now() + ms);
const CALLBACK = 'https://oauth-redirect.example.com/r/custom-mcp-1';
const VERIFIER = 'v'.repeat(43);

let outside: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T12:00:00Z') });
	vi.stubEnv('ORIGIN', ORIGIN);
	db = openTestDatabase();
	outside = vi.fn<typeof fetch>();
	vi.stubGlobal('fetch', outside);
});

afterEach(() => {
	meanwhile.run = undefined;
	// Nothing about an added app is ever fetched.
	expect(outside).not.toHaveBeenCalled();
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	db.$client.close();
});

async function signedIn(name = 'Ann') {
	const device = new Device();
	const user = await addAccount(db, name);
	finishSignIn(db, device.cookies, user);
	return { device, user };
}

type Person = Awaited<ReturnType<typeof signedIn>>;

/** Presses a button on one of the Connections pages, as the person. */
async function press<T>(
	action: (event: never) => T,
	{ user, device }: Person,
	form: Record<string, string>,
	params: Record<string, string> = {}
) {
	const headers: Record<string, string> = {};
	const event = {
		...device.event('/settings/connections', form),
		locals: { user },
		params,
		setHeaders: (values: object) => Object.assign(headers, values)
	};
	return { result: (await action(event as never)) as Awaited<T>, headers };
}

async function add(person: Person, redirectUri = CALLBACK, name = 'Gemini') {
	const { result } = await press(addActions.addApp, person, { name, redirectUri });
	return (result as { made: { id: string; secret: string } }).made;
}

type App = Awaited<ReturnType<typeof add>>;

const remove = (person: Person, { id }: App) => press(listActions.removeApp, person, { id });
const saveAddress = (person: Person, { id }: App, redirectUri: string) =>
	press(appActions.saveAddress, person, { redirectUri }, { id });

/** The address an app opens in the browser. */
function request({ id }: App, changes: Record<string, string> = {}) {
	return `/oauth/authorize?${new URLSearchParams({
		client_id: id,
		redirect_uri: CALLBACK,
		response_type: 'code',
		code_challenge: createHash('sha256').update(VERIFIER).digest('base64url'),
		code_challenge_method: 'S256',
		scope: 'log:read',
		state: 'the-state',
		resource: `${ORIGIN}/mcp`,
		...changes
	})}`;
}

async function codeFor(device: Device, app: App) {
	const { to } = await visit(device, request(app), 'allow');
	return new URL(to!).searchParams.get('code')!;
}

type Method = 'client_secret_basic' | 'client_secret_post';

/** A request from the app's server, which proves who it is in one of the two ways. */
function send(
	path: string,
	{ id, secret }: { id: string; secret?: string },
	form: Record<string, string>,
	method: Method = 'client_secret_post'
) {
	const basic = method === 'client_secret_basic' && secret !== undefined;
	return appFetch(`${ORIGIN}${path}`, {
		method: 'POST',
		headers: basic ? { authorization: `Basic ${btoa(`${id}:${secret}`)}` } : {},
		body: new URLSearchParams({
			...form,
			...(!basic && { client_id: id, ...(secret !== undefined && { client_secret: secret }) })
		})
	});
}

const swap = (app: App, code: string, method?: Method) =>
	send(
		'/oauth/token',
		app,
		{ grant_type: 'authorization_code', code, redirect_uri: CALLBACK, code_verifier: VERIFIER },
		method
	);

const refresh = (app: App, token: string, method?: Method) =>
	send('/oauth/token', app, { grant_type: 'refresh_token', refresh_token: token }, method);

async function connect(device: Device, app: App) {
	const reply = await swap(app, await codeFor(device, app));
	expect(reply.status).toBe(200);
	return (await reply.json()) as { access_token: string; refresh_token: string };
}

const opens = async (token: string) =>
	(
		await appFetch(`${ORIGIN}/mcp`, {
			method: 'POST',
			headers: {
				authorization: `Bearer ${token}`,
				'content-type': 'application/json',
				accept: 'application/json, text/event-stream'
			},
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
		})
	).status;

const saved = () => db.select().from(addedApps).all();
const allConnections = () => db.select().from(connections).all();

describe('adding', () => {
	test('shows a 256-bit secret once, uncached, and stores only its hash', async () => {
		const ann = await signedIn();

		const { result, headers } = await press(addActions.addApp, ann, {
			name: ' Gemini ',
			redirectUri: ` ${CALLBACK} `
		});

		const { made } = result as { made: App };
		expect(Buffer.from(made.secret, 'base64url')).toHaveLength(32);
		expect(headers['cache-control']).toBe('no-store');
		expect(saved()).toMatchObject([
			{ id: made.id, userId: ann.user.id, name: 'Gemini', redirectUri: CALLBACK }
		]);
		expect(saved()[0].secretHash).toBe(createHash('sha256').update(made.secret).digest('hex'));
		expect(JSON.stringify(saved())).not.toContain(made.secret);
	});

	test.each([
		'http://example.com/callback',
		'https://example.com/callback#',
		'https://ann@example.com/callback',
		'https://:secret@example.com/callback',
		'https://@example.com/callback',
		'https:///ann:secret@example.com/callback',
		'https:///example.com/callback',
		'https:example.com/callback',
		'https://exa mple.com/callback',
		'https://',
		'myapp://callback'
	])('%s is refused as a redirect address, when adding and when changing', async (address) => {
		const ann = await signedIn();
		const app = await add(ann);

		const added = await press(addActions.addApp, ann, { name: 'Other', redirectUri: address });
		const changed = await saveAddress(ann, app, address);

		expect(added.result).toMatchObject({
			status: 400,
			data: { problems: { redirectUri: expect.any(String) } }
		});
		expect(changed.result).toMatchObject({ status: 400 });
		expect(saved()).toMatchObject([{ redirectUri: CALLBACK }]);
	});

	test.each([CALLBACK, 'https://example.com:8443/a@b?c=d'])('%s is accepted', (address) => {
		expect(redirectAddressProblem(address)).toBeUndefined();
	});

	test('with ORIGIN unset, nothing is added', async () => {
		const ann = await signedIn();
		vi.stubEnv('ORIGIN', '');

		await expect(add(ann)).rejects.toMatchObject({ status: 503 });

		expect(saved()).toEqual([]);
	});

	test('with no address yet, connecting says to add it, and then works with the same secret', async () => {
		const ann = await signedIn();
		const app = await add(ann, '');

		const before = await visit(ann.device, request(app));
		expect(before).toMatchObject({ status: 400 });
		expect(before.message).toContain('still needs its redirect address. Add it');

		await saveAddress(ann, app, CALLBACK);
		expect(await opens((await connect(ann.device, app)).access_token)).toBe(200);
	});
});

describe('who can approve it', () => {
	test('its owner sees the name they gave it, and the connection keeps it', async () => {
		const ann = await signedIn();
		const app = await add(ann);

		const { page } = await visit(ann.device, request(app));
		await connect(ann.device, app);

		expect(page).toMatchObject({ appName: 'Gemini', returnsTo: 'oauth-redirect.example.com' });
		expect(allConnections()).toMatchObject([{ appId: app.id, appName: 'Gemini' }]);
	});

	test.each([
		['as it should be', {}],
		['without PKCE', { code_challenge: '', code_challenge_method: '' }],
		['asking for no permission we have', { scope: 'other' }],
		['for another address', { redirect_uri: 'https://evil.example/' }],
		['with another kind of answer', { response_type: 'token' }]
	] as [string, Record<string, string>][])(
		'anyone else, with a request %s, sees what they would for an unknown app',
		async (_, changes) => {
			const ann = await signedIn('Ann');
			const ben = await signedIn('Ben');
			const app = await add(ann);
			const unknown = { ...app, id: '6f0f5c0e-54cb-4d55-8f0c-000000000000' };

			const shown = await visit(ben.device, request(app, changes));
			const expected = await visit(ben.device, request(unknown, changes));

			expect(shown.to).toBeUndefined();
			expect(shown).toMatchObject({ status: 400, message: expected.message });
		}
	);

	test('nor can anyone else allow it, or learn that it has no address', async () => {
		const ann = await signedIn('Ann');
		const ben = await signedIn('Ben');
		const app = await add(ann);
		const waiting = await add(ann, '');

		const allowed = await visit(ben.device, request(app), 'allow');
		const told = await visit(ben.device, request(waiting));

		expect(allowed.to).toBeUndefined();
		expect(allowed.message).toContain("doesn't know this app");
		expect(told.message).toContain("doesn't know this app");
		expect(allConnections()).toEqual([]);
	});

	test.each([
		`${CALLBACK}/`,
		`${CALLBACK}?a=1`,
		CALLBACK.replace('oauth-redirect', 'OAuth-redirect'),
		CALLBACK.replace('.com', '.com:443'),
		''
	])('the redirect address "%s" is not the saved one', async (address) => {
		const ann = await signedIn();
		const app = await add(ann);

		const shown = await visit(ann.device, request(app, { redirect_uri: address }));

		expect(shown.to).toBeUndefined();
		expect(shown.status).toBe(400);
	});

	test('PKCE is still required', async () => {
		const ann = await signedIn();
		const app = await add(ann);
		const without = request(app, { code_challenge: '', code_challenge_method: '' });

		const { page, to } = await visit(ann.device, without);

		expect(page).toBeUndefined();
		expect(new URL(to!).searchParams.get('error')).toBe('invalid_request');
	});
});

describe('the secret', () => {
	test.each(['client_secret_basic', 'client_secret_post'] as const)(
		'sent by %s, gets tokens, refreshes and revokes',
		async (method) => {
			const ann = await signedIn();
			const app = await add(ann);

			const reply = await swap(app, await codeFor(ann.device, app), method);
			expect(reply.status).toBe(200);
			const tokens = await reply.json();
			expect((await refresh(app, tokens.refresh_token, method)).status).toBe(200);
			expect(await opens(tokens.access_token)).toBe(200);

			const revoked = await send('/oauth/revoke', app, { token: tokens.refresh_token }, method);

			expect(revoked.status).toBe(200);
			expect(await opens(tokens.access_token)).toBe(401);
		}
	);

	test.each(['client_secret_basic', 'client_secret_post'] as const)(
		'missing, wrong or from another app, sent by %s, is refused',
		async (method) => {
			const ann = await signedIn();
			const app = await add(ann);
			const other = await add(ann);
			const tokens = await connect(ann.device, app);
			const code = await codeFor(ann.device, app);
			const hash = saved().find(({ id }) => id === app.id)!.secretHash;

			for (const secret of [undefined, 'wrong', other.secret, hash]) {
				const impostor = { id: app.id, secret: secret! };
				for (const reply of [
					await swap(impostor, code, method),
					await refresh(impostor, tokens.refresh_token, method),
					await send('/oauth/revoke', impostor, { token: tokens.refresh_token }, method)
				]) {
					expect(reply.status).toBe(401);
					expect(await reply.json()).toMatchObject({ error: 'invalid_client' });
				}
			}
			// Another app, with its own secret, can't use these.
			expect((await refresh(other, tokens.refresh_token, method)).status).toBe(400);
			await send('/oauth/revoke', other, { token: tokens.refresh_token }, method);
			expect(await opens(tokens.access_token)).toBe(200);
		}
	);
});

test('the refresh token stays the same, and works long after approval while in use', async () => {
	const ann = await signedIn();
	const app = await add(ann);
	const { refresh_token } = await connect(ann.device, app);

	// 89 days at a time, to past the 91 that a replaced token lasts, and on to near a year.
	for (let day = 89; day < 365; day += 89) {
		after(89 * DAY);
		const reply = await refresh(app, refresh_token);
		expect(reply.status).toBe(200);
		const tokens = await reply.json();
		expect(tokens.refresh_token).toBe(refresh_token);
		expect(await opens(tokens.access_token)).toBe(200);
	}

	after(10 * DAY);
	expect((await refresh(app, refresh_token)).status).toBe(400);
});

test('the refresh token stops when the connection has had 90 days without use', async () => {
	const ann = await signedIn();
	const app = await add(ann);
	const { refresh_token } = await connect(ann.device, app);

	after(90 * DAY);

	expect((await refresh(app, refresh_token)).status).toBe(400);
});

describe('removing', () => {
	test('deletes the app, its connections and their tokens, and refuses it from then on', async () => {
		const ann = await signedIn();
		const app = await add(ann);
		const kept = await add(ann);
		const first = await connect(ann.device, app);
		const second = await connect(ann.device, app);
		const others = await connect(ann.device, kept);

		await remove(ann, app);

		for (const tokens of [first, second]) {
			expect(await opens(tokens.access_token)).toBe(401);
			expect((await refresh(app, tokens.refresh_token)).status).toBe(401);
		}
		expect(saved()).toMatchObject([{ id: kept.id }]);
		expect(allConnections()).toMatchObject([{ appId: kept.id }]);
		const [{ id }] = allConnections();
		const left = db.select().from(connectionTokens).all();
		expect(left.every(({ connectionId }) => connectionId === id)).toBe(true);
		expect(await opens(others.access_token)).toBe(200);
	});

	test('ending a connection leaves the app, which can connect again', async () => {
		const ann = await signedIn();
		const app = await add(ann);
		const { access_token } = await connect(ann.device, app);

		await press(listActions.endConnection, ann, { id: allConnections()[0].id });

		expect(await opens(access_token)).toBe(401);
		expect(await opens((await connect(ann.device, app)).access_token)).toBe(200);
	});

	test('while an approval is being checked, stops it making a connection', async () => {
		const ann = await signedIn();
		const app = await add(ann);
		meanwhile.run = () => db.delete(addedApps).where(eq(addedApps.id, app.id)).run();

		const shown = await visit(ann.device, request(app), 'allow');

		expect(shown).toMatchObject({ status: 400, message: 'This app has just been removed.' });
		expect(allConnections()).toEqual([]);
	});

	test('nobody else can remove, change or see it by sending its ID', async () => {
		const ann = await signedIn('Ann');
		const ben = await signedIn('Ben');
		const app = await add(ann);

		const removed = await remove(ben, app);
		expect(removed.result).toMatchObject({ status: 404 });
		await expect(saveAddress(ben, app, 'https://evil.example/')).rejects.toMatchObject({
			status: 404
		});
		const { load } = await import('../../../routes/settings/connections/apps/[id]/+page.server.ts');
		expect(() => load({ locals: { user: ben.user }, params: { id: app.id } } as never)).toThrow();

		expect(saved()).toMatchObject([{ id: app.id, redirectUri: CALLBACK }]);
	});

	test('a new password removes that person’s apps and connections, and nobody else’s', async () => {
		const ann = await signedIn('Ann');
		const ben = await signedIn('Ben');
		const app = await add(ann);
		const { access_token, refresh_token } = await connect(ann.device, app);
		const bens = await add(ben);

		await resetPassword(db, ann.user, 'another long password');

		expect(saved()).toMatchObject([{ id: bens.id }]);
		expect(await opens(access_token)).toBe(401);
		expect((await refresh(app, refresh_token)).status).toBe(401);

		db.delete(users).where(eq(users.id, ben.user.id)).run();
		expect(saved()).toEqual([]);
	});

	test('a password changed while the form is arriving stops the app being added', async () => {
		const ann = await signedIn();
		const event = ann.device.event('/settings/connections/new-app', { name: 'Late' });
		const form = await event.request.formData();
		const slow = {
			formData: async () => {
				await resetPassword(db, ann.user, PASSWORD);
				return form;
			}
		};

		await expect(
			addActions.addApp({ ...event, locals: { user: ann.user }, request: slow } as never)
		).rejects.toMatchObject({ status: 403 });

		expect(saved()).toEqual([]);
	});
});
