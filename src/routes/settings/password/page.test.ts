import { isRedirect } from '@sveltejs/kit';
import { Secret, TOTP } from 'otpauth';
import { render } from 'svelte/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { handle } from '../../../hooks.server.ts';
import type { User } from '#lib/server/auth/accounts.ts';
import { signedInUser } from '#lib/server/auth/sessions.ts';
import { checkPassword, finishSignIn } from '#lib/server/auth/sign-in.ts';
import { addAccount, Device, openTestDatabase, PASSWORD } from '#lib/server/auth/testing.ts';
import {
	authenticators,
	connections,
	keys,
	pendingSignIns,
	sessions,
	users,
	weightCodes
} from '#lib/server/db/schema.ts';
import { createKey } from '#lib/server/keys/keys.ts';
import { createWeightCode } from '#lib/server/keys/weight-codes.ts';
import { startConnection } from '#lib/server/oauth/connections.ts';
import { newKey } from '#lib/server/two-factor/authenticator.ts';
import { actions, load } from './+page.server.ts';
import Page from './+page.svelte';

let db: ReturnType<typeof openTestDatabase>;
let ann: User;
let ben: User;
let device: Device;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

const NEW_PASSWORD = 'a new password, with spaces ';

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
async function send(form: Record<string, string>, query = '') {
	let reply: unknown;
	try {
		await handle({
			event: device.event(`/settings/password${query}`, form),
			resolve: async (event) => {
				reply = await actions.default(event as never);
				return new Response();
			}
		});
	} catch (thrown) {
		if (isRedirect(thrown)) return thrown.location;
		throw thrown;
	}
	return reply as { status: number; data: { problems: Record<string, string> } };
}

const change = (form: Record<string, string> = {}) =>
	send({ password: PASSWORD, newPassword: NEW_PASSWORD, ...form });

/** Turns 2FA on for Ann. Returns what her authenticator app shows. */
function turnOnTwoFactor() {
	const key = newKey();
	db.insert(authenticators).values({ userId: ann.id, key, enabledAt: new Date() }).run();
	return new TOTP({ secret: Secret.fromBase32(key) }).generate();
}

const signsIn = async (login: string, password: string) =>
	'user' in (await checkPassword(db, new Device().event('/sign-in'), login, password));

/** What a change could alter, apart from the counts of guesses. */
const everything = () =>
	[users, sessions, pendingSignIns, connections, keys, weightCodes].map((table) =>
		db.select().from(table).all()
	);

/** Gives someone one of each thing that a new password ends. */
function giveEverything({ id: userId }: User) {
	db.insert(pendingSignIns)
		.values({ tokenHash: `pending ${userId}`, userId })
		.run();
	startConnection(db, { userId, appId: 'app', appName: 'App', scope: 'log:read' });
	createKey(db, { userId, name: 'Laptop', scope: 'log:read' });
	createWeightCode(db, userId, 'Scale');
}

test('the new password signs in and the old one does not', async () => {
	expect(await change()).toBe('/settings');

	expect(await signsIn('ann', NEW_PASSWORD)).toBe(true);
	expect(await signsIn('ann@example.com', NEW_PASSWORD)).toBe(true);
	expect(await signsIn('ann', PASSWORD)).toBe(false);
});

test("this device stays signed in, and everything else of Ann's ends, but nothing of Ben's", async () => {
	const other = signedIn(ann);
	const bens = signedIn(ben);
	giveEverything(ann);
	giveEverything(ben);

	await change();

	expect(signedInUser(db, device.cookies)?.id).toBe(ann.id);
	expect(signedInUser(db, other.cookies)).toBeNull();
	expect(signedInUser(db, bens.cookies)?.id).toBe(ben.id);
	expect(db.select().from(sessions).all()).toHaveLength(2);
	for (const table of [pendingSignIns, connections, keys, weightCodes]) {
		expect(db.select({ userId: table.userId }).from(table).all()).toEqual([{ userId: ben.id }]);
	}
});

test('with 2FA on, a right code changes the password and 2FA stays on', async () => {
	const code = turnOnTwoFactor();

	expect(await change({ code })).toBe('/settings');

	expect(await signsIn('ann', NEW_PASSWORD)).toBe(true);
	expect(db.select().from(authenticators).get()?.enabledAt).toBeInstanceOf(Date);
});

test.each([
	['a wrong password', { password: 'wrong' }, 'password', "That isn't your password."],
	['a wrong code', { code: 'wrong' }, 'code', "That code didn't work."],
	['a short new password', { newPassword: 'too short' }, 'newPassword', '15 characters'],
	['a long new password', { newPassword: 'a'.repeat(1001) }, 'newPassword', 'at most 1000']
])('%s shows why by its field and changes nothing', async (_, wrong, field, message) => {
	const code = turnOnTwoFactor();
	signedIn(ann);
	giveEverything(ann);
	const before = everything();

	const reply = await change({ code, ...wrong });

	expect(reply).toMatchObject({ status: 400 });
	const { data } = reply as Exclude<typeof reply, string>;
	expect(Object.keys(data.problems)).toEqual([field]);
	const props = { data: { twoFactor: true }, form: data, params: {} };
	const { body } = render(Page, { props: props as never });
	const invalid = body.match(/<input[^>]*aria-invalid="true"[^>]*>/g);
	expect(invalid).toHaveLength(1);
	expect(invalid![0]).toContain(`name="${field}"`);
	expect(body.replaceAll('&#39;', "'")).toContain(message);
	expect(everything()).toEqual(before);
});

test('wrong passwords count towards the limit', async () => {
	for (let i = 0; i < 5; i++) await change({ password: 'wrong' });

	const reply = await change();

	expect(reply).toMatchObject({
		data: { problems: { password: expect.stringContaining('Too many wrong guesses') } }
	});
	expect(await signsIn('ben', PASSWORD)).toBe(true);
	expect(db.select().from(users).all()).toContainEqual(ann);
});

test('wrong codes count towards the limit', async () => {
	const code = turnOnTwoFactor();
	for (let i = 0; i < 5; i++) await change({ code: 'wrong' });

	const reply = await change({ code });

	expect(reply).toMatchObject({
		data: { problems: { code: expect.stringContaining('Too many wrong guesses') } }
	});
	expect(db.select().from(users).all()).toContainEqual(ann);
});

test("a refused new password doesn't use up the code", async () => {
	const code = turnOnTwoFactor();

	await change({ code, newPassword: 'too short' });

	expect(await change({ code })).toBe('/settings');
});

test("an account sent with the form is ignored, and only the signed-in person's changes", async () => {
	db.$client.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(ann.id);
	const id = String(ben.id);

	await send(
		{ password: PASSWORD, newPassword: NEW_PASSWORD, id, userId: id, username: 'Ben' },
		`?id=${id}`
	);

	expect(await signsIn('ann', NEW_PASSWORD)).toBe(true);
	expect(await signsIn('ben', PASSWORD)).toBe(true);
});

test.each([false, true])(
	'the page asks for a code only with 2FA on (%s), and says what ends above the button',
	async (on) => {
		if (on) turnOnTwoFactor();
		const data = await load({ locals: { user: ann } } as never);

		const { body } = render(Page, { props: { data, form: null, params: {} } as never });

		expect(body.includes('name="code"')).toBe(on);
		const words = body.replace(/\s+/g, ' ');
		const button = words.indexOf('type="submit"');
		for (const said of ['This device stays signed in.', 'keys and weight codes end']) {
			expect(words.indexOf(said)).toBeGreaterThan(-1);
			expect(words.indexOf(said)).toBeLessThan(button);
		}
	}
);
