import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { handle } from '../../../hooks.server.ts';
import { actions as settingsActions } from '../../../routes/settings/+page.server.ts';
import {
	actions as setupActions,
	load as loadSetup
} from '../../../routes/(auth)/setup/+page.server.ts';
import {
	actions as signInActions,
	load as loadSignIn
} from '../../../routes/(auth)/sign-in/+page.server.ts';
import { knownDevices, sessions, signInLimits, users } from '../db/schema.ts';
import { findUser } from './accounts.ts';
import { printSetupCode } from './setup.ts';
import { addAccount, Device, openTestDatabase, PASSWORD, redirectOf } from './testing.ts';

let db: ReturnType<typeof openTestDatabase>;

// Cookies as they are in production, and a new database for each test.
vi.mock('$app/env', () => ({ dev: false, building: false }));
vi.mock(import('../db/index.ts'), async (original) => ({ ...(await original()), getDb: () => db }));

const START = new Date('2026-12-26T12:00:00Z').getTime();
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: START });
	db = openTestDatabase();
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	db.$client.close();
});

const after = (ms: number) => vi.setSystemTime(Date.now() + ms);

interface Reply {
	/** Where it sent the person. */
	to?: string;
	status?: number;
	error?: string;
}

/** Posts a form to an action, and says what came back. */
async function post(
	action: (event: never) => unknown,
	device: Device,
	path: string,
	form: Record<string, string>
): Promise<Reply> {
	let failure: { status: number; data: { error?: string } } | undefined;
	const to = await redirectOf(async () => {
		failure = (await action(device.event(path, form) as never)) as typeof failure;
	});
	return to ? { to } : { status: failure?.status, error: failure?.data.error };
}

const signIn = (device: Device, login = 'ann', password = PASSWORD) =>
	post(signInActions.password, device, '/sign-in', { login, password });

const SIGNED_IN = { to: '/' };
const WRONG = { status: 400, error: "That account and password don't match." };
const waiting = (time: string) => ({
	status: 429,
	error: `Too many wrong guesses. Try again in ${time}.`
});

/** Whether the server lets this device open a page. */
async function isSignedIn(device: Device) {
	const respond = async () => new Response('page');
	return (
		(await redirectOf(() => handle({ event: device.event('/'), resolve: respond }))) === undefined
	);
}

/** Presses a button on the settings page, coming through the hook as a real request does. */
async function press(device: Device, button: 'signOut' | 'signOutEverywhere') {
	const event = device.event(`/settings?/${button}`, {});
	return redirectOf(() =>
		handle({
			event,
			resolve: async () => {
				await settingsActions[button](event as never);
				return new Response();
			}
		})
	);
}

describe('first run', () => {
	const account = { username: 'Ann', email: '', password: PASSWORD };
	const setUp = (device: Device, form: Record<string, string>) =>
		post(setupActions.default, device, '/setup', { ...account, ...form });

	/** Starts the server, and returns the setup code from its log, if it printed one. */
	function start() {
		const log = vi.spyOn(console, 'log').mockImplementation(() => {});
		printSetupCode(db);
		const printed = log.mock.calls.flat().join('\n');
		log.mockRestore();
		return /^ {4}([0-9A-Z-]+)$/m.exec(printed)?.[1];
	}

	test('sign-in leads to setup, where a wrong code creates nothing', async () => {
		const code = start()!;
		const device = new Device();

		expect(await redirectOf(() => loadSignIn(device.event('/sign-in') as never))).toBe('/setup');
		for (const wrong of ['', 'AAAAAA-AAAAAA-AAAAAA-AAAAAA', code.slice(0, -1)]) {
			expect(await setUp(device, { code: wrong })).toMatchObject({ status: 400 });
		}
		expect(db.select().from(users).all()).toEqual([]);
	});

	test('the right code creates one admin and signs them in, then setup is closed', async () => {
		const code = start()!;
		const [device, other] = [new Device(), new Device()];

		expect(await setUp(device, { code: code.toLowerCase() })).toEqual(SIGNED_IN);

		expect(await isSignedIn(device)).toBe(true);
		expect(await setUp(other, { code, username: 'Ben' })).toEqual({ to: '/sign-in' });
		expect(await redirectOf(() => loadSetup(other.event('/setup') as never))).toBe('/sign-in');
		expect(db.select().from(users).all()).toMatchObject([{ username: 'Ann', role: 'admin' }]);
		expect(start()).toBeUndefined();
	});

	test('two sign-ups at once with the right code create one account', async () => {
		const code = start()!;

		const replies = await Promise.all([
			setUp(new Device(), { code }),
			setUp(new Device(), { code, username: 'Ben' })
		]);

		expect(replies.map(({ to }) => to).sort()).toEqual(['/', '/sign-in']);
		expect(db.select().from(users).all()).toHaveLength(1);
	});

	test('a refused account can be corrected and sent again with the same code', async () => {
		const code = start()!;

		expect(await setUp(new Device(), { code, password: 'x'.repeat(14) })).toMatchObject({
			status: 400
		});
		expect(await setUp(new Device(), { code, username: 'ann@home' })).toMatchObject({
			status: 400
		});
		expect(db.select().from(users).all()).toEqual([]);
		expect(await setUp(new Device(), { code })).toEqual(SIGNED_IN);
	});
});

describe('signing in', () => {
	beforeEach(async () => {
		await addAccount(db, 'Ann');
	});

	test.each(['ann', ' ANN ', 'Ann@Example.com'])('works with %j', async (login) => {
		expect(await signIn(new Device(), login)).toEqual(SIGNED_IN);
	});

	test('a wrong password and an unknown account get the same reply', async () => {
		expect(await signIn(new Device(), 'ann', 'wrong')).toEqual(WRONG);
		expect(await signIn(new Device(), 'nobody', 'wrong')).toEqual(WRONG);
		expect(await signIn(new Device(), 'nobody@example.com', PASSWORD)).toEqual(WRONG);
	});

	test('the session cookie is locked down, and the database has only its hash', async () => {
		const device = new Device();

		await signIn(device);

		const token = device.jar.get('__Host-session')!;
		expect(device.attributes.get('__Host-session')).toMatchObject({
			httpOnly: true,
			secure: true,
			sameSite: 'lax',
			path: '/'
		});
		const stored = [db.select().from(sessions).all(), db.select().from(knownDevices).all()];
		expect(token).toHaveLength(43);
		expect(JSON.stringify(stored)).not.toContain(token);
		expect(JSON.stringify(stored)).not.toContain(device.jar.get('__Host-device'));
	});
});

describe('sessions', () => {
	beforeEach(async () => {
		await addAccount(db, 'Ann');
	});

	test('end after 90 days without use', async () => {
		const device = new Device();
		await signIn(device);

		after(90 * DAY - 1);
		expect(await isSignedIn(device)).toBe(true);
		after(90 * DAY);
		expect(await isSignedIn(device)).toBe(false);
	});

	test('end a year after sign-in, however much they are used', async () => {
		const device = new Device();
		await signIn(device);

		for (let day = 0; day < 364; day += 52) {
			after(52 * DAY);
			expect(await isSignedIn(device)).toBe(true);
		}
		after(DAY);
		expect(await isSignedIn(device)).toBe(false);
	});

	test('"Sign out" ends only this device\'s session, and a copied cookie with it', async () => {
		const [phone, laptop] = [new Device(), new Device()];
		await signIn(phone);
		await signIn(laptop);
		const copied = phone.copy();

		expect(await press(phone, 'signOut')).toBe('/sign-in');

		expect(await isSignedIn(copied)).toBe(false);
		expect(await isSignedIn(laptop)).toBe(true);
	});

	test('"Sign out of all devices" ends every session the person has, and nobody else\'s', async () => {
		await addAccount(db, 'Ben');
		const [phone, laptop, bens] = [new Device(), new Device(), new Device()];
		await signIn(phone);
		await signIn(laptop);
		await signIn(bens, 'ben');
		const copied = phone.copy();

		expect(await press(phone, 'signOutEverywhere')).toBe('/sign-in');

		expect(await isSignedIn(copied)).toBe(false);
		expect(await isSignedIn(laptop)).toBe(false);
		expect(await isSignedIn(bens)).toBe(true);
	});
});

describe('wrong guesses', () => {
	/** Each guess comes from a different address, so only the account's limit applies. */
	let nextAddress = 0;
	const stranger = () => new Device(`198.51.100.${nextAddress++}`);
	const guessAt = (login: string, device = stranger()) => signIn(device, login, 'wrong');

	async function guess(times: number, login: string, device?: Device) {
		for (let i = 0; i < times; i++) expect(await guessAt(login, device)).toEqual(WRONG);
	}

	beforeEach(async () => {
		nextAddress = 0;
		await addAccount(db, 'Ann');
	});

	test.each(['ann', 'nobody'])('at the account %j make everyone wait', async (login) => {
		await guess(5, login);

		expect(await guessAt(login)).toEqual(waiting('30 seconds'));
		// The right password has to wait too, or the wait would tell a guesser when they'd got it.
		expect(await signIn(stranger(), login)).toEqual(waiting('30 seconds'));
	});

	test('a wait counts down however many guesses are made during it, then doubles', async () => {
		await guess(5, 'ann');

		after(20 * SECOND);
		for (let i = 0; i < 10; i++) expect(await guessAt('ann')).toEqual(waiting('10 seconds'));
		after(10 * SECOND);
		await guess(1, 'ann');

		expect(await guessAt('ann')).toEqual(waiting('1 minute'));
	});

	test('waits stop growing at 15 minutes', async () => {
		await guess(5, 'ann');
		for (let i = 0; i < 10; i++) {
			after(15 * MINUTE);
			await guess(1, 'ann');
		}

		expect(await guessAt('ann')).toEqual(waiting('15 minutes'));
	});

	test('sent all at once are still counted', async () => {
		const replies = await Promise.all(Array.from({ length: 12 }, () => guessAt('ann')));

		expect(replies.filter(({ status }) => status === 400)).toHaveLength(5);
	});

	test('from one address are limited across accounts, without affecting other addresses', async () => {
		const attacker = new Device();
		for (let i = 0; i < 20; i++) await guess(1, `person${i}`, attacker);

		expect(await guessAt('someone-else', attacker)).toEqual(waiting('30 seconds'));
		expect(await signIn(stranger())).toEqual(SIGNED_IN);
	});

	test("signing in to your own account doesn't clear your address's count", async () => {
		await addAccount(db, 'Mallory');
		for (let i = 0; i < 19; i++) await guess(1, `person${i}`, new Device());

		expect(await signIn(new Device(), 'mallory')).toEqual(SIGNED_IN);
		await guess(1, 'person19', new Device());

		expect(await guessAt('person20', new Device())).toEqual(waiting('30 seconds'));
	});

	test("signing in restarts the 24 hours until your address's count is forgotten", async () => {
		await addAccount(db, 'Mallory');
		for (let i = 0; i < 19; i++) await guess(1, `person${i}`, new Device());
		after(DAY - MINUTE);
		expect(await signIn(new Device(), 'mallory')).toEqual(SIGNED_IN);

		after(DAY - MINUTE);
		await guess(1, 'person19', new Device());

		expect(await guessAt('person20', new Device())).toEqual(waiting('30 seconds'));
	});

	test('from elsewhere never keep the owner out on a device they have used', async () => {
		const owner = new Device('192.0.2.50');
		await signIn(owner);
		await press(owner, 'signOut');
		// The attacker shares the owner's address too, as everyone does behind some proxies.
		for (let i = 0; i < 20; i++) await guess(1, `person${i}`, new Device(owner.address));
		after(MINUTE);
		await guess(5, 'ann');

		expect(await signIn(new Device(owner.address))).toMatchObject({ status: 429 });
		expect(await signIn(owner)).toEqual(SIGNED_IN);
		expect(await guessAt('ann')).toEqual(waiting('30 seconds'));
	});

	test('from a device the account has used are limited too', async () => {
		const device = new Device();
		await signIn(device);

		await guess(5, 'ann', device);

		expect(await signIn(device)).toEqual(waiting('30 seconds'));
	});

	test("having used one account doesn't help with guessing at another", async () => {
		await addAccount(db, 'Mallory');
		const device = new Device();
		await signIn(device, 'mallory');
		await guess(5, 'ann');

		expect(await guessAt('ann', device)).toEqual(waiting('30 seconds'));
	});

	test('are forgotten after signing in', async () => {
		await guess(4, 'ann');
		await signIn(stranger());

		await guess(4, 'ann');

		expect(await signIn(stranger())).toEqual(SIGNED_IN);
	});

	test('are stored without what was typed', async () => {
		await guessAt('my-password-in-the-wrong-box');

		expect(JSON.stringify(db.select().from(signInLimits).all())).not.toContain('my-password');
	});
});

test('the session of someone whose account is gone stops working', async () => {
	await addAccount(db, 'Ann');
	const device = new Device();
	await signIn(device);

	db.delete(users).run();

	expect(findUser(db, 'ann')).toBeUndefined();
	expect(await isSignedIn(device)).toBe(false);
});
