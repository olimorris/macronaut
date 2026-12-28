import { Secret, TOTP } from 'otpauth';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { handle } from '../../../hooks.server.ts';
import {
	actions as signInActions,
	load as loadSignIn
} from '../../../routes/(auth)/sign-in/+page.server.ts';
import { load as loadSettings } from '../../../routes/settings/+page.server.ts';
import {
	actions as twoFactorActions,
	load as loadTwoFactor
} from '../../../routes/settings/two-factor/+page.server.ts';
import {
	actions as renewActions,
	load as loadRenew
} from '../../../routes/settings/two-factor/recovery-codes/+page.server.ts';
import { actions as turnOffActions } from '../../../routes/settings/two-factor/turn-off/+page.server.ts';
import type { User } from '../auth/accounts.ts';
import { resetPassword } from '../auth/reset.ts';
import { addAccount, Device, openTestDatabase, PASSWORD, redirectOf } from '../auth/testing.ts';
import { authenticators, recoveryCodes, users } from '../db/schema.ts';
import { checkCode } from './check.ts';

let db: ReturnType<typeof openTestDatabase>;

vi.mock('$app/env', () => ({ dev: false, building: false }));
vi.mock(import('../db/index.ts'), async (original) => ({ ...(await original()), getDb: () => db }));

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

let ann: User;

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T12:00:00Z') });
	db = openTestDatabase();
	ann = await addAccount(db, 'Ann');
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
	db.$client.close();
});

const after = (ms: number) => vi.setSystemTime(Date.now() + ms);

/** What an authenticator app holding this key shows. */
const appCode = (key: string) => new TOTP({ secret: Secret.fromBase32(key) }).generate();
/** A code the app isn't showing now, or 30 seconds either side. */
function wrongCode(key: string) {
	const totp = new TOTP({ secret: Secret.fromBase32(key) });
	const near = [-30, 0, 30].map((s) => totp.generate({ timestamp: Date.now() + s * SECOND }));
	return ['000000', '111111', '222222', '333333'].find((code) => !near.includes(code))!;
}

interface Reply {
	/** Where it sent the person. */
	to?: string;
	status?: number;
	recoveryCodes?: string[];
	/** Everything it said was wrong. */
	problem?: string;
}

type Action = (event: never) => unknown;

/** Sends a form to an action, through the hook as a real request does. */
async function post(
	action: Action,
	device: Device,
	path: string,
	form: Record<string, string> = {}
): Promise<Reply> {
	const event = device.event(path, form);
	let result: { status?: number; data?: object; recoveryCodes?: string[] } | undefined;
	const to = await redirectOf(() =>
		handle({
			event,
			resolve: async () => {
				result = (await action(event as never)) as typeof result;
				return new Response();
			}
		})
	);
	if (to) return { to };
	return {
		status: result?.status,
		recoveryCodes: result?.recoveryCodes,
		problem: result?.data && JSON.stringify(result.data)
	};
}

/** Opens a page, through the hook. Returns its data, or where it sent the person. */
async function open<T>(load: (event: never) => T, device: Device, path: string) {
	const event = { ...device.event(path), setHeaders: () => {} };
	let data: Awaited<T> | undefined;
	const to = await redirectOf(() =>
		handle({
			event,
			resolve: async () => {
				data = await load(event as never);
				return new Response();
			}
		})
	);
	return { to, data: data! as Exclude<Awaited<T>, void> };
}

const enterPassword = (device: Device, login = 'ann', password = PASSWORD) =>
	post(signInActions.password, device, '/sign-in?/password', { login, password });
const enterCode = (device: Device, code: string) =>
	post(signInActions.code, device, '/sign-in?/code', { code });
const start = (device: Device, password = PASSWORD) =>
	post(twoFactorActions.start, device, '/settings/two-factor?/start', { password });
const turnOn = (device: Device, code: string) =>
	post(twoFactorActions.turnOn, device, '/settings/two-factor?/turnOn', { code });
const turnOff = (device: Device, code: string, password = PASSWORD) =>
	post(turnOffActions.default, device, '/settings/two-factor/turn-off', { password, code });
const renew = (device: Device, code: string, password = PASSWORD) =>
	post(renewActions.default, device, '/settings/two-factor/recovery-codes', { password, code });

const openTwoFactor = async (device: Device) =>
	(await open(loadTwoFactor, device, '/settings/two-factor')).data;
const isSignedIn = async (device: Device) =>
	(await open(loadSettings, device, '/settings')).to === undefined;

const SIGNED_IN = { to: '/' };
const ASKED_FOR_CODE = { to: '/sign-in' };
const waiting = (time: string) => expect.stringContaining(`Try again in ${time}`);

/** Signs in on a new device and turns 2FA on, then waits for the app to show an unused code. */
async function withTwoFactor(login = 'ann') {
	const device = new Device('192.0.2.100');
	await enterPassword(device, login);
	await start(device);
	const key = (await openTwoFactor(device)).setup!.key;
	const codes = (await turnOn(device, appCode(key))).recoveryCodes!;
	after(MINUTE);
	return { device, key, codes };
}

describe('turning it on', () => {
	let device: Device;

	beforeEach(async () => {
		device = new Device();
		await enterPassword(device);
	});

	test('needs a valid code, and until then nothing changes about signing in', async () => {
		expect((await openTwoFactor(device)).setup).toBeUndefined();

		await start(device);
		const { setup } = await openTwoFactor(device);
		expect(setup!.key).toMatch(/^[A-Z2-7]{32}$/);
		expect(setup!.qrCode.path).not.toBe('');
		expect(await turnOn(device, wrongCode(setup!.key))).toMatchObject({ status: 400 });
		expect((await openTwoFactor(device)).on).toBe(false);
		expect(await enterPassword(new Device())).toEqual(SIGNED_IN);

		expect((await turnOn(device, appCode(setup!.key))).recoveryCodes).toHaveLength(10);
		expect(await openTwoFactor(device)).toMatchObject({ on: true, codesLeft: 10 });
		expect(await enterPassword(new Device())).toEqual(ASKED_FOR_CODE);
	});

	test.each([
		['no password', {}],
		['a wrong password', { password: 'wrong' }]
	])('%s starts no setup', async (_, form) => {
		const reply = await post(twoFactorActions.start, device, '/settings/two-factor?/start', form);

		expect(reply.status).toBe(400);
		expect(JSON.parse(reply.problem!)).toEqual({
			problems: { password: "That isn't your password." }
		});
		expect(db.select().from(authenticators).all()).toEqual([]);
		expect((await openTwoFactor(device)).setup).toBeUndefined();
	});

	test('wrong passwords make even the right one wait', async () => {
		for (let i = 0; i < 5; i++) await start(device, 'wrong');

		expect(await start(device)).toMatchObject({ status: 400, problem: waiting('30 seconds') });
		expect((await openTwoFactor(device)).setup).toBeUndefined();

		after(30 * SECOND);
		await start(device);
		expect((await openTwoFactor(device)).setup).toBeDefined();
	});

	test('starting again makes a new key, and the first one no longer works', async () => {
		await start(device);
		const first = (await openTwoFactor(device)).setup!.key;
		await start(device);
		const second = (await openTwoFactor(device)).setup!.key;

		expect(await turnOn(device, appCode(first))).toMatchObject({ status: 400 });
		expect(await turnOn(device, appCode(second))).toHaveProperty('recoveryCodes');
	});

	test('a setup left for an hour has to be started again', async () => {
		await start(device);
		const { key } = (await openTwoFactor(device)).setup!;

		after(HOUR);

		expect((await openTwoFactor(device)).setup).toBeUndefined();
		expect(await turnOn(device, appCode(key))).toEqual({ to: '/settings/two-factor' });
		expect((await openTwoFactor(device)).on).toBe(false);
	});

	test('starting setup while it is on changes nothing', async () => {
		const { device: owner, key } = await withTwoFactor();
		const before = db.select().from(authenticators).all();

		expect(await start(owner)).toEqual({ to: '/settings/two-factor' });

		expect(db.select().from(authenticators).all()).toEqual(before);
		expect(await openTwoFactor(owner)).toMatchObject({ on: true, setup: undefined });
		const other = new Device();
		await enterPassword(other);
		expect(await enterCode(other, appCode(key))).toEqual(SIGNED_IN);
	});

	test('the key and recovery codes are never logged, and pages show neither afterwards', async () => {
		const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
			vi.spyOn(console, level).mockImplementation(() => {})
		);

		const { device: owner, key, codes } = await withTwoFactor();
		await enterPassword(new Device());

		const seen = JSON.stringify([
			logs.map((log) => log.mock.calls),
			await openTwoFactor(owner),
			(await open(loadRenew, owner, '/settings/two-factor/recovery-codes')).data
		]);
		const stored = JSON.stringify(db.select().from(recoveryCodes).all());
		for (const code of codes) {
			for (const form of [code, code.replaceAll('-', '')]) {
				expect(seen).not.toContain(form);
				expect(stored).not.toContain(form);
			}
		}
		expect(seen).not.toContain(key);
	});
});

describe('signing in with it on', () => {
	test('a right password alone opens nothing', async () => {
		await withTwoFactor();
		const device = new Device();

		expect(await enterPassword(device)).toEqual(ASKED_FOR_CODE);

		expect(await isSignedIn(device)).toBe(false);
		const api = await handle({
			event: device.event('/api/anything'),
			resolve: async () => new Response()
		});
		expect(api.status).toBe(401);
		expect((await open(loadSignIn, device, '/sign-in')).data).toEqual({ needsCode: true });
	});

	test('an authenticator code finishes it', async () => {
		const { key } = await withTwoFactor();
		const device = new Device();
		await enterPassword(device);
		const code = appCode(key);

		expect(await enterCode(device, `${code.slice(0, 3)} ${code.slice(3)}`)).toEqual(SIGNED_IN);
		expect(await isSignedIn(device)).toBe(true);
	});

	test('a recovery code finishes it, however it is typed, and only once', async () => {
		const { device: owner, codes } = await withTwoFactor();
		const [first, second] = [new Device(), new Device()];
		await enterPassword(first);
		await enterPassword(second);

		expect(await enterCode(first, codes[0].toLowerCase().replaceAll('-', ' '))).toEqual(SIGNED_IN);

		expect(await enterCode(second, codes[0])).toMatchObject({ status: 400 });
		expect(await isSignedIn(second)).toBe(false);
		expect((await openTwoFactor(owner)).codesLeft).toBe(9);
	});

	test('codes from a clock 30 seconds out work, and older ones do not', async () => {
		const { key } = await withTwoFactor();
		const code = appCode(key);
		const [early, late] = [new Device(), new Device()];
		await enterPassword(early);
		await enterPassword(late);

		after(MINUTE);
		expect(await enterCode(late, code)).toMatchObject({ status: 400 });
		after(-30 * SECOND);
		expect(await enterCode(early, code)).toEqual(SIGNED_IN);
	});

	test('someone without it signs in with only a password', async () => {
		await withTwoFactor();
		await addAccount(db, 'Ben');

		expect(await enterPassword(new Device(), 'ben')).toEqual(SIGNED_IN);
	});

	test("one person's codes don't work for another", async () => {
		await addAccount(db, 'Ben');
		const { codes, key } = await withTwoFactor('ben');
		await withTwoFactor('ann');
		const device = new Device();
		await enterPassword(device, 'ann');

		expect(await enterCode(device, codes[0])).toMatchObject({ status: 400 });
		expect(await enterCode(device, appCode(key))).toMatchObject({ status: 400 });
	});

	test('a device that is signed in is not asked', async () => {
		const other = new Device();
		await enterPassword(other);

		const { device } = await withTwoFactor();
		after(24 * HOUR);

		expect(await isSignedIn(other)).toBe(true);
		expect(await isSignedIn(device)).toBe(true);
	});

	test('a code is no use without the password', async () => {
		const { key } = await withTwoFactor();
		const device = new Device();

		expect(await enterCode(device, appCode(key))).toEqual({ to: '/sign-in' });
		expect(await isSignedIn(device)).toBe(false);
	});

	test('the password has to be entered again after 10 minutes', async () => {
		const { key } = await withTwoFactor();
		const device = new Device();
		await enterPassword(device);

		after(10 * MINUTE);

		expect((await open(loadSignIn, device, '/sign-in')).data).toEqual({ needsCode: false });
		expect(await enterCode(device, appCode(key))).toEqual({ to: '/sign-in' });
		expect(await isSignedIn(device)).toBe(false);
	});

	test('resetting the password leaves it on, and stops a sign-in that used the old one', async () => {
		const { key } = await withTwoFactor();
		const [before, later] = [new Device(), new Device()];
		await enterPassword(before);

		await resetPassword(db, ann, 'another long password');

		await enterCode(before, appCode(key));
		expect(await isSignedIn(before)).toBe(false);
		expect(await enterPassword(later, 'ann', 'another long password')).toEqual(ASKED_FOR_CODE);
	});
});

describe('a used code is refused', () => {
	test('at sign-in, after it turned 2FA on', async () => {
		const owner = new Device();
		await enterPassword(owner);
		await start(owner);
		const code = appCode((await openTwoFactor(owner)).setup!.key);
		await turnOn(owner, code);
		const device = new Device();
		await enterPassword(device);

		expect(await enterCode(device, code)).toMatchObject({ status: 400 });
	});

	test('in settings, after it was used to sign in', async () => {
		const { key, codes } = await withTwoFactor();
		for (const code of [appCode(key), codes[0]]) {
			const device = new Device();
			await enterPassword(device);
			expect(await enterCode(device, code)).toEqual(SIGNED_IN);

			expect(await renew(device, code)).toMatchObject({ status: 400 });
			expect(await turnOff(device, code)).toMatchObject({ status: 400 });
		}
	});

	test.each(['authenticator', 'recovery'])(
		'when two requests send the same %s code at once',
		async (kind) => {
			const { device, key, codes } = await withTwoFactor();
			const code = kind === 'recovery' ? codes[0] : appCode(key);

			const replies = await Promise.all([renew(device, code), renew(device, code)]);

			expect(replies.filter(({ recoveryCodes }) => recoveryCodes)).toHaveLength(1);
			expect(replies.filter(({ status }) => status === 400)).toHaveLength(1);
		}
	);
});

describe('wrong codes', () => {
	/** Gets past the password on a device of its own, then sends a wrong code. */
	async function guessFrom(address: string, key: string, login = 'ann') {
		const device = new Device(address);
		await enterPassword(device, login);
		return enterCode(device, wrongCode(key));
	}

	test('make everyone at a new device wait, even with the right password again', async () => {
		const { key, codes } = await withTwoFactor();
		// The username and the email share one count, and every guess is from another address.
		for (let i = 0; i < 5; i++) {
			const login = i % 2 ? 'ann' : 'ann@example.com';
			expect(await guessFrom(`198.51.100.${i}`, key, login)).toMatchObject({ status: 400 });
		}

		const device = new Device('198.51.100.99');
		expect(await enterPassword(device)).toEqual(ASKED_FOR_CODE);

		const reply = { status: 429, problem: waiting('30 seconds') };
		expect(await enterCode(device, appCode(key))).toMatchObject(reply);
		expect(await enterCode(device, codes[0])).toMatchObject(reply);
		after(30 * SECOND);
		expect(await enterCode(device, appCode(key))).toEqual(SIGNED_IN);
	});

	test('from one address are limited across accounts', async () => {
		for (let i = 0; i < 5; i++) {
			const login = `person${i}`;
			await addAccount(db, login);
			const { key } = await withTwoFactor(login);
			for (let j = 0; j < 4; j++) {
				expect(await guessFrom('192.0.2.1', key, login)).toMatchObject({ status: 400 });
			}
		}
		const { key } = await withTwoFactor();

		// Setting up took minutes, so the first wait is over. One more guess starts a longer one.
		await guessFrom('192.0.2.1', key);
		expect(await guessFrom('192.0.2.1', key)).toMatchObject({ status: 429 });
		expect(await guessFrom('192.0.2.2', key)).toMatchObject({ status: 400 });
	});

	test('from elsewhere never keep the owner out on a device they have used', async () => {
		const { device, key } = await withTwoFactor();
		for (let i = 0; i < 5; i++) await guessFrom(device.address, key);

		expect(await renew(device, appCode(key))).toHaveProperty('recoveryCodes');
	});

	test('in setup, turning off and new recovery codes are limited', async () => {
		const { device, key } = await withTwoFactor();
		await turnOff(device, wrongCode(key));
		await renew(device, wrongCode(key));
		await turnOff(device, wrongCode(key));
		await renew(device, wrongCode(key));
		await turnOff(device, wrongCode(key));

		const reply = { problem: waiting('30 seconds') };
		expect(await turnOff(device, appCode(key))).toMatchObject(reply);
		expect(await renew(device, appCode(key))).toMatchObject(reply);

		await addAccount(db, 'Ben');
		const other = new Device();
		await enterPassword(other, 'ben');
		await start(other);
		const setup = (await openTwoFactor(other)).setup!.key;
		for (let i = 0; i < 5; i++) await turnOn(other, wrongCode(setup));
		expect(await turnOn(other, appCode(setup))).toMatchObject(reply);
	});
});

describe('managing it', () => {
	test.each([
		['turning it off', turnOff],
		['making new recovery codes', renew]
	])('%s needs both the password and a code', async (_, change) => {
		const { device, key, codes } = await withTwoFactor();
		const before = [db.select().from(authenticators).all(), db.select().from(recoveryCodes).all()];

		expect(await change(device, appCode(key), 'wrong')).toMatchObject({ status: 400 });
		expect(await change(device, wrongCode(key))).toMatchObject({ status: 400 });
		expect(await change(device, '')).toMatchObject({ status: 400 });
		expect(await change(new Device(), codes[0])).toEqual({ to: '/sign-in' });

		expect([db.select().from(authenticators).all(), db.select().from(recoveryCodes).all()]).toEqual(
			before
		);
		// The wrong password didn't use up the code.
		expect(await change(device, appCode(key))).not.toMatchObject({ status: 400 });
	});

	test('new recovery codes cancel the old ones', async () => {
		const { device, codes } = await withTwoFactor();

		const { recoveryCodes: renewed } = await renew(device, codes[0]);

		const other = new Device();
		await enterPassword(other);
		expect(await enterCode(other, codes[1])).toMatchObject({ status: 400 });
		expect(await enterCode(other, renewed![0])).toEqual(SIGNED_IN);
	});

	test('turning it off deletes the key and recovery codes, and leaves other people alone', async () => {
		const ben = await addAccount(db, 'Ben');
		await withTwoFactor('ben');
		const { device, key } = await withTwoFactor();
		const [waitingForCode, other] = [new Device(), new Device()];
		await enterPassword(waitingForCode);

		expect(await turnOff(device, appCode(key))).toEqual({ to: '/settings/two-factor' });

		expect(db.select().from(authenticators).all()).toMatchObject([{ userId: ben.id }]);
		const owners = db.select().from(recoveryCodes).all();
		expect(new Set(owners.map(({ userId }) => userId))).toEqual(new Set([ben.id]));
		expect(await isSignedIn(device)).toBe(true);
		expect(await enterPassword(other)).toEqual(SIGNED_IN);
		after(MINUTE);
		expect(await enterCode(waitingForCode, appCode(key))).toEqual({ to: '/sign-in' });
		expect(await isSignedIn(waitingForCode)).toBe(false);
	});
});

test('the check works on its own, for someone with no cookies', async () => {
	const { key } = await withTwoFactor();
	const visitor = new Device();
	const check = (code: string) => checkCode(db, visitor.event('/api/token'), ann.id, code);
	const code = appCode(key);

	expect(check(code)).toEqual({ accepted: true });
	expect(check(code)).toEqual({ wrong: true });
	for (let i = 0; i < 4; i++) check(wrongCode(key));
	expect(check(wrongCode(key))).toEqual({ wait: 30 * SECOND });
	expect(db.select().from(users).all()).toHaveLength(1);
});
