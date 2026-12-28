import { isRedirect } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { handle } from '../../../hooks.server.ts';
import { findUser, type User } from '#lib/server/auth/accounts.ts';
import { signedInUser } from '#lib/server/auth/sessions.ts';
import { checkPassword, finishSignIn } from '#lib/server/auth/sign-in.ts';
import { addAccount, Device, openTestDatabase, PASSWORD } from '#lib/server/auth/testing.ts';
import { createKey, openWithKey } from '#lib/server/keys/keys.ts';
import { openWithAccessToken, saveToken, startConnection } from '#lib/server/oauth/connections.ts';
import { actions } from './+page.server.ts';
import Page from './+page.svelte';

let db: ReturnType<typeof openTestDatabase>;
let ann: User;
let ben: User;
let device: Device;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

beforeEach(async () => {
	db = openTestDatabase();
	ann = await addAccount(db, 'Ann');
	ben = await addAccount(db, 'Ben');
	device = signedIn(ann);
});

afterEach(() => db.$client.close());

function signedIn(user: User) {
	const device = new Device();
	finishSignIn(db, device.cookies, user);
	return device;
}

/** Sends the form through the hook, as a browser does. Returns where it led, or what came back. */
async function save(form: Record<string, string>, query = '') {
	let reply: unknown;
	try {
		await handle({
			event: device.event(`/settings/username${query}`, form),
			resolve: async (event) => {
				reply = await actions.default(event as never);
				return new Response();
			}
		});
	} catch (thrown) {
		if (isRedirect(thrown)) return thrown.location;
		throw thrown;
	}
	return reply;
}

const idFor = async (login: string) => {
	const result = await checkPassword(db, new Device().event('/sign-in'), login, PASSWORD);
	return 'user' in result ? result.user.id : undefined;
};

test('the new username and the email sign in, and the old username does not', async () => {
	expect(await save({ username: 'Beth' })).toBe('/settings');

	expect(await idFor('beth')).toBe(ann.id);
	expect(await idFor('ann@example.com')).toBe(ann.id);
	expect(await idFor('ann')).toBeUndefined();
});

test('every device, connected app and key goes on working', async () => {
	const other = signedIn(ann);
	const key = createKey(db, { userId: ann.id, name: 'Laptop', scope: 'log:read' });
	const app = { userId: ann.id, appId: 'https://app.example.com', appName: 'App' };
	const connection = startConnection(db, { ...app, scope: 'log:read' });
	saveToken(db, 'access', {
		kind: 'access',
		connectionId: connection.id,
		expiresAt: new Date(Date.now() + 60_000),
		details: {}
	});

	await save({ username: 'Beth' });

	for (const { cookies } of [device, other]) {
		expect(signedInUser(db, cookies)).toMatchObject({ id: ann.id, username: 'Beth' });
	}
	expect(openWithKey(db, key.token)?.userId).toBe(ann.id);
	expect(openWithAccessToken(db, 'access')?.connection.userId).toBe(ann.id);
});

test('an account ID sent with the form is ignored, even from an admin', async () => {
	db.$client.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(ann.id);
	const id = String(ben.id);

	await save({ username: 'Beth', id, userId: id, account: id }, `?id=${id}`);

	expect(findUser(db, 'beth')?.id).toBe(ann.id);
	expect(findUser(db, 'ben')).toEqual(ben);
});

test('a refused name shows why by the field, and keeps what was typed', async () => {
	const reply = (await save({ username: 'BEN' })) as { status: number; data: object };
	expect(reply.status).toBe(400);

	const props = { data: { username: 'Ann' }, form: reply.data, params: {} };
	const { body } = render(Page, { props: props as never });

	expect(body).toMatch(/<input[^>]*aria-invalid="true"[^>]*value="BEN"/);
	expect(body).toContain('That username is taken.');
	expect(findUser(db, 'ann')).toEqual(ann);
});
