import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { handle } from './hooks.server.ts';
import { finishSignIn } from './lib/server/auth/sign-in.ts';
import { addAccount, Device, openTestDatabase, redirectOf } from './lib/server/auth/testing.ts';

let db: ReturnType<typeof openTestDatabase>;

vi.mock(import('./lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

beforeEach(() => {
	db = openTestDatabase();
});

afterEach(() => {
	db.$client.close();
});

/** Sends a request through the hook. `reached` is whether it got past it to the route. */
async function send(
	device: Device,
	path: string,
	options: { form?: object; remote?: boolean } = {}
) {
	const event = device.event(path, options.form && {});
	const request = { ...event, isRemoteRequest: options.remote ?? false };
	let reached = false;
	let status: number | undefined;
	const redirectedTo = await redirectOf(async () => {
		const response = await handle({
			event: request as typeof event,
			resolve: async () => {
				reached = true;
				return new Response();
			}
		});
		status = response.status;
	});
	return { reached, status, redirectedTo };
}

describe('signed out', () => {
	// Neither of these exists, and neither is on the public list. So this fails if routes are ever
	// open unless someone remembers to close them.
	test('a made-up page is closed', async () => {
		expect(await send(new Device(), '/made-up-page')).toEqual({
			reached: false,
			redirectedTo: '/sign-in'
		});
	});

	test('a made-up API route is closed', async () => {
		expect(await send(new Device(), '/api/made-up')).toEqual({ reached: false, status: 401 });
	});

	test.each(['/', '/settings', '/sign-in/more', '/setup-2', '/invite/anything', '/%73ign-in'])(
		'%s is closed',
		async (path) => {
			expect((await send(new Device(), path)).reached).toBe(false);
		}
	);

	test('a form action is closed', async () => {
		expect(await send(new Device(), '/settings?/signOut', { form: {} })).toEqual({
			reached: false,
			redirectedTo: '/sign-in'
		});
	});

	// SvelteKit takes a remote call's path from a header, so anyone can say it came from /sign-in.
	test('a remote function is closed, even when called from a public page', async () => {
		expect((await send(new Device(), '/sign-in', { remote: true })).reached).toBe(false);
	});

	test.each([
		'/setup',
		'/sign-in',
		'/invite',
		'/invite?token=made-up',
		'/health',
		'/mcp',
		'/.well-known/oauth-protected-resource',
		'/.well-known/oauth-protected-resource/mcp',
		'/.well-known/oauth-authorization-server',
		'/oauth/token',
		'/oauth/revoke',
		'/api/weight',
		'/offline'
	])('%s is open', async (path) => {
		expect((await send(new Device(), path)).reached).toBe(true);
	});

	test.each([
		'/mcp/more',
		'/oauth',
		'/oauth/token/more',
		'/.well-known/made-up',
		'/api/weight/more',
		'/api/weights'
	])('%s is closed', async (path) => {
		expect((await send(new Device(), path)).reached).toBe(false);
	});

	test("an app's request to connect is remembered while they sign in", async () => {
		expect(await send(new Device(), '/oauth/authorize?client_id=app&state=x')).toEqual({
			reached: false,
			redirectedTo: '/sign-in?return=%2Foauth%2Fauthorize%3Fclient_id%3Dapp%26state%3Dx'
		});
	});

	test('a made-up session cookie is no use', async () => {
		const device = new Device();
		device.jar.set('session', 'made-up');

		expect((await send(device, '/')).reached).toBe(false);
	});
});

test('signed in, a page and an API route can be reached', async () => {
	const device = new Device();
	finishSignIn(db, device.cookies, await addAccount(db));

	expect((await send(device, '/settings')).reached).toBe(true);
	expect((await send(device, '/api/made-up')).reached).toBe(true);
});

test('a reply says whose it is, and is only kept by the browser when nobody is signed in', async () => {
	const headers = async (device: Device, path: string) => {
		const { headers } = await handle({
			event: device.event(path) as never,
			resolve: async () => new Response()
		});
		return [headers.get('x-macronaut-account'), headers.get('cache-control')];
	};
	const device = new Device();
	expect(await headers(device, '/sign-in')).toEqual(['none', null]);
	expect(await headers(device, '/api/days')).toEqual(['none', null]);

	const { id } = await addAccount(db);
	finishSignIn(db, device.cookies, { id } as never);
	expect(await headers(device, '/')).toEqual([String(id), 'private, no-store']);
});

describe('a form from another site', () => {
	const form = 'application/x-www-form-urlencoded';

	/** Whether a request gets past the hook, for someone who's signed in. */
	async function reaches(path: string, headers: Record<string, string>, remote = false) {
		const device = new Device();
		finishSignIn(db, device.cookies, await addAccount(db));
		const event = device.event(path);
		let reached = false;
		const response = await handle({
			event: {
				...event,
				isRemoteRequest: remote,
				request: new Request(event.url, { method: 'POST', headers })
			} as typeof event,
			resolve: async () => {
				reached = true;
				return new Response();
			}
		});
		expect(response.status).toBe(reached ? 200 : 403);
		return reached;
	}

	test.each([
		['an address elsewhere', { 'content-type': form, origin: 'https://evil.example' }],
		['no address', { 'content-type': form }],
		['a hidden address', { 'content-type': form, origin: 'null' }],
		['a file upload', { 'content-type': 'multipart/form-data; boundary=x' }],
		['plain text', { 'content-type': 'Text/Plain; charset=utf-8' }],
		['no type', {}]
	])('is refused with %s', async (_, headers) => {
		expect(await reaches('/settings', headers as Record<string, string>)).toBe(false);
	});

	test.each(['/oauth/token', '/oauth/revoke'])('is let through to %s', async (path) => {
		expect(await reaches(path, { 'content-type': form })).toBe(true);
	});

	test.each(['/oauth/authorize', '/oauth/token/more', '/mcp'])('is refused at %s', async (path) => {
		expect(await reaches(path, { 'content-type': form })).toBe(false);
	});

	test('is refused for a remote function that says it was called from the token endpoint', async () => {
		expect(await reaches('/oauth/token', { 'content-type': form }, true)).toBe(false);
	});

	test('a form from here is let through', async () => {
		const origin = 'http://localhost';
		expect(await reaches('/settings', { 'content-type': form, origin })).toBe(true);
	});
});
