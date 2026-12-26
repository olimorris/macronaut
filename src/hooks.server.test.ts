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

	test.each(['/setup', '/sign-in', '/invite', '/invite?token=made-up', '/health'])(
		'%s is open',
		async (path) => {
			expect((await send(new Device(), path)).reached).toBe(true);
		}
	);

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
