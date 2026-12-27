import { inspect } from 'node:util';
import { isHttpError, type RequestEvent } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { handle } from '../../../hooks.server.ts';
import { createAccount, type User } from '#lib/server/auth/accounts.ts';
import { accountLimit } from '#lib/server/auth/limits.ts';
import { finishSignIn } from '#lib/server/auth/sign-in.ts';
import {
	addAccount,
	Device,
	openTestDatabase,
	PASSWORD,
	redirectOf
} from '#lib/server/auth/testing.ts';
import {
	authenticators,
	connections,
	createdFoods,
	goals,
	invites,
	keys,
	knownDevices,
	logEntries,
	offFixes,
	offFoods,
	pendingSignIns,
	recoveryCodes,
	sessions,
	signInLimits,
	users
} from '#lib/server/db/schema.ts';
import { MAIL_PASSWORD, startMailServer, textOf } from '#lib/server/email/testing.ts';
import { searchFoods } from '#lib/server/foods/search.ts';
import { createInvite, inviteState } from '#lib/server/invites/index.ts';
import { createKey } from '#lib/server/keys/keys.ts';
import { startConnection } from '#lib/server/oauth/connections.ts';
import { actions, load } from './+page.server.ts';
import Page from './+page.svelte';
import { actions as removeActions, load as loadRemove } from './[id]/remove/+page.server.ts';
import { timeOf } from './when.ts';

let db: ReturnType<typeof openTestDatabase>;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

let admin: User;
let ben: User;

beforeEach(async () => {
	db = openTestDatabase();
	const account = { username: 'Ann', email: '', password: PASSWORD, role: 'admin' } as const;
	const created = await createAccount(db, account, () => true);
	if (!('user' in created)) throw new Error('The admin account was refused');
	admin = created.user;
	ben = await addAccount(db, 'Ben');
});

afterEach(() => {
	db.$client.close();
});

function signedIn(user: User) {
	const device = new Device();
	finishSignIn(db, device.cookies, user);
	return device;
}

type Run = (event: never) => unknown;

/** Sends a request through the hook to a load function or action, as a real one goes. */
async function send(
	device: Device,
	path: string,
	run: Run,
	{ form, id }: { form?: Record<string, string>; id?: number } = {}
) {
	const event = device.event(path, form);
	const withParams = { ...event, params: { id: String(id) } } as RequestEvent;
	let data: unknown;
	let status: number | undefined;
	const to = await redirectOf(async () => {
		try {
			await handle({
				event: withParams,
				resolve: async (event) => {
					data = await run(event as never);
					return new Response();
				}
			});
		} catch (error) {
			if (!isHttpError(error)) throw error;
			status = error.status;
		}
	});
	return { to, status, data };
}

const remove = (device: Device, id: number) =>
	send(device, `/settings/people/${id}/remove`, removeActions.default as Run, { form: {}, id });

describe('only the admin can', () => {
	const requests: [string, (device: Device, inviteId: number) => ReturnType<typeof send>][] = [
		['open the People page', (device) => send(device, '/settings/people', load as Run)],
		[
			'make an invite link',
			(device) => send(device, '/settings/people?/invite', actions.invite as Run, { form: {} })
		],
		[
			'email an invite',
			(device) =>
				send(device, '/settings/people?/email', actions.email as Run, {
					form: { to: 'dan@example.com' }
				})
		],
		[
			'cancel an invite link',
			(device, inviteId) =>
				send(device, '/settings/people?/cancel', actions.cancel as Run, {
					form: { id: String(inviteId) }
				})
		],
		[
			'open the page for removing someone',
			(device) =>
				send(device, `/settings/people/${ben.id}/remove`, loadRemove as Run, { id: ben.id })
		],
		['remove someone', (device) => remove(device, ben.id)]
	];

	test.each(requests)('%s', async (_, request) => {
		const { id, token } = createInvite(db);
		const cara = await addAccount(db, 'Cara');

		expect(await request(new Device(), id)).toMatchObject({ to: '/sign-in', data: undefined });
		expect(await request(signedIn(cara), id)).toMatchObject({ status: 403, data: undefined });

		expect(inviteState(db, token)).toBe('open');
		expect(db.select().from(invites).all()).toHaveLength(1);
		expect(db.select().from(users).all()).toHaveLength(3);
		expect((await request(signedIn(admin), id)).status).toBeUndefined();
	});
});

/** What the People page shows, after the given action's reply. */
async function show(form: unknown = null) {
	const { data } = await send(signedIn(admin), '/settings/people', load as Run);
	return render(Page, { props: { data, form } as never }).body;
}

describe('the People page', () => {
	test('shows a new link, and never again once the reply is gone', async () => {
		const { data } = await send(
			signedIn(admin),
			'/settings/people?/invite',
			actions.invite as Run,
			{ form: {} }
		);
		const { link } = (data as { made: { link: string } }).made;

		expect(link).toMatch(/^http:\/\/localhost\/invite\?token=[\w-]{43}$/);
		const body = await show(data);
		expect(body).toContain(`>${link}<`);
		for (const words of ['only shown once', 'works once', 'expires']) {
			expect(body).toContain(words);
		}
		const later = await show();
		expect(later).toContain('Cancel the link made');
		expect(later).not.toContain('token=');
	});

	test('cancelling a link stops it working and takes it off the list', async () => {
		const { id, token } = createInvite(db);

		await send(signedIn(admin), '/settings/people?/cancel', actions.cancel as Run, {
			form: { id: String(id) }
		});

		expect(inviteState(db, token)).toBe('cancelled');
		expect(await show()).not.toContain('Cancel the link made');
	});

	test.each([
		['used', { usedAt: new Date() }],
		['expired', { expiresAt: new Date(0) }],
		['cancelled', { cancelledAt: new Date() }]
	])('says so after cancelling a link that was already %s', async (_, stopped) => {
		const { id } = createInvite(db);
		db.update(invites).set(stopped).where(eq(invites.id, id)).run();

		const { data } = await send(
			signedIn(admin),
			'/settings/people?/cancel',
			actions.cancel as Run,
			{ form: { id: String(id) } }
		);

		// The page gets what the failure holds, as it does without JavaScript.
		expect(await show((data as { data: unknown }).data)).toContain(
			'That link had already stopped working.'
		);
	});

	test('offers to remove everyone except the admin', async () => {
		const body = await show();

		expect(body).toContain('Ann');
		expect(body.match(/aria-label="Remove [^"]*"/g)).toEqual(['aria-label="Remove Ben"']);
	});
});

describe('emailing an invite', () => {
	type MailServer = Awaited<ReturnType<typeof startMailServer>>;
	let server: MailServer | undefined;

	afterEach(async () => {
		vi.restoreAllMocks();
		vi.unstubAllEnvs();
		await server?.stop();
		server = undefined;
	});

	async function setUp(behaviour?: Parameters<typeof startMailServer>[0]) {
		server = await startMailServer(behaviour);
		for (const [name, value] of Object.entries(server.env)) vi.stubEnv(name, value);
		return server;
	}

	interface Reply {
		made: { link: string; expiresAt: Date };
	}

	async function email(to: string) {
		const path = '/settings/people?/email';
		const { data } = await send(signedIn(admin), path, actions.email as Run, { form: { to } });
		return data as Reply;
	}

	const tokenIn = (text: string) => text.match(/\/invite\?token=([\w-]{43})/)?.[1] ?? '';

	test('sends a link that works, and says who it went to', async () => {
		const { messages } = await setUp();

		const reply = await email(' dan@example.com ');

		expect(messages).toMatchObject([{ to: 'dan@example.com' }]);
		const text = textOf(messages[0].raw);
		expect(inviteState(db, tokenIn(text))).toBe('open');
		expect(text).toContain('works once');
		const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' });
		expect(text).toContain(day.format(reply.made.expiresAt));
		const body = await show(reply);
		expect(body).toContain('Invite sent to dan@example.com.');
		expect(body).toContain(`>${reply.made.link}<`);
	});

	test.each([
		['refuses the sign-in', { refuses: 'sign-in' }],
		['refuses the address', { refuses: 'recipient' }],
		['refuses the message', { refuses: 'message' }],
		['has a certificate that isn’t valid', { certificate: 'untrusted' }],
		['refuses the connection', undefined]
	] as const)('shows a link that works when the mail server %s', async (_, behaviour) => {
		const logged = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
			vi.spyOn(console, level).mockImplementation(() => {})
		);
		const { messages, stop } = await setUp(behaviour);
		if (!behaviour) await stop();

		const reply = await email('dan@example.com');

		expect(messages).toEqual([]);
		const { link } = reply.made;
		const token = tokenIn(link);
		expect(inviteState(db, token)).toBe('open');
		const body = await show(reply);
		expect(body).toContain("The email to dan@example.com wasn't sent.");
		expect(body).toContain(`>${link}<`);

		const log = logged.flatMap(({ mock }) => mock.calls.map((call) => inspect(call))).join();
		expect(log).toContain("wasn't sent");
		expect(log).not.toContain(token);
		expect(log).not.toContain(MAIL_PASSWORD);
		expect(body.replaceAll(link, '')).not.toContain(token);
		expect(body).not.toContain(MAIL_PASSWORD);
	});

	test('an address that isn’t one is refused, and makes no invite', async () => {
		const { messages } = await setUp();

		const { data } = (await email('dan@example.com,eve@example.com')) as unknown as {
			data: unknown;
		};

		expect(await show(data)).toContain('Enter an email like ann@example.com.');
		expect(messages).toEqual([]);
		expect(db.select().from(invites).all()).toEqual([]);
	});

	test('is offered beside making a link, and only when every setting has a value', async () => {
		const { env } = await setUp();
		const withMail = await show();
		expect(withMail).toContain('type="email"');
		expect(withMail).toContain('Make a link instead');

		for (const name of Object.keys(env)) {
			vi.stubEnv(name, '');
			const without = await show();
			expect(without, name).not.toContain('type="email"');
			expect(without, name).toContain('Make an invite link');
			vi.stubEnv(name, env[name as keyof typeof env]);
		}
	});
});

describe('removing someone', () => {
	const lunch = { day: '2026-12-26', meal: 'lunch', addedBy: 'person', isEstimate: false } as const;
	const goal = { startsOn: '2026-01-01', calories: 2000, protein: 150, carbs: 200, fat: 60 };
	const twoFactor = [authenticators, recoveryCodes, pendingSignIns];
	const personal = [
		users,
		sessions,
		knownDevices,
		goals,
		logEntries,
		offFixes,
		...twoFactor,
		connections,
		keys
	];

	/** Gives both people some data. Ann has eaten the food that Ben created. */
	function addData() {
		const soup = { name: 'Leek soup', per: 'g', calories: 50, createdBy: ben.id } as const;
		const { id: createdFoodId } = db.insert(createdFoods).values(soup).returning().get();
		const oatBar = { barcode: '1', name: 'Oat bar', per: 'g' } as const;
		const { id: foodId } = db.insert(offFoods).values(oatBar).returning().get();
		for (const { id: userId } of [admin, ben]) {
			db.insert(goals)
				.values({ ...goal, userId })
				.run();
			db.insert(logEntries)
				.values({ ...lunch, userId, name: 'Leek soup', calories: 100, createdFoodId })
				.run();
			db.insert(offFixes).values({ userId, foodId, calories: 400 }).run();
			db.insert(authenticators).values({ userId, key: 'KEY' }).run();
			db.insert(recoveryCodes).values({ userId, codeHash: 'hash' }).run();
			startConnection(db, { userId, appId: 'app', appName: 'App', scope: 'log:read' });
			createKey(db, { userId, name: 'Laptop', scope: 'log:read' });
			db.insert(pendingSignIns)
				.values({ userId, tokenHash: `pending-${userId}` })
				.run();
		}
		return { createdFoodId };
	}

	const everything = () => personal.map((table) => db.select().from(table).all());

	test('deletes what is theirs, and leaves everyone else’s alone', async () => {
		addData();
		const [annsDevice, phone, laptop] = [signedIn(admin), signedIn(ben), signedIn(ben)];
		const isAnns = (row: object) =>
			('userId' in row ? row.userId : 'id' in row && row.id) === admin.id;
		const anns = everything().map((rows) => (rows as object[]).filter(isAnns));

		expect(await remove(annsDevice, ben.id)).toMatchObject({ to: '/settings/people' });

		expect(everything()).toEqual(anns);
		expect(anns.map((rows) => rows.length)).toEqual(personal.map(() => 1));
		for (const device of [phone, laptop]) {
			expect((await send(device, '/', () => 'reached')).to).toBe('/sign-in');
		}
	});

	test('keeps the foods they created, and others can still find them', async () => {
		const { createdFoodId } = addData();

		await remove(signedIn(admin), ben.id);

		expect(searchFoods(db, admin.id, 'leek soup')).toMatchObject([
			{ source: 'created', id: createdFoodId, calories: 50 }
		]);
		expect(db.select().from(createdFoods).get()?.createdBy).toBeNull();
	});

	test('deletes nothing if any of it fails', async () => {
		addData();
		const device = signedIn(admin);
		signedIn(ben);
		db.insert(signInLimits)
			.values({ key: accountLimit('ben').key, wrongGuesses: 1, lastGuessAt: new Date() })
			.run();
		const all = () => [everything(), db.select().from(signInLimits).all()];
		const before = all();
		db.$client.exec(
			`CREATE TRIGGER broken AFTER DELETE ON users BEGIN SELECT RAISE(ABORT, 'broken'); END`
		);

		await expect(remove(device, ben.id)).rejects.toThrow();

		expect(all()).toEqual(before);
		expect(db.select().from(createdFoods).get()?.createdBy).toBe(ben.id);
	});

	test('the admin is refused when it’s their own account', async () => {
		const device = signedIn(admin);
		const path = `/settings/people/${admin.id}/remove`;

		expect((await send(device, path, loadRemove as Run, { id: admin.id })).status).toBe(403);
		expect((await remove(device, admin.id)).status).toBe(403);
		expect(db.select().from(users).where(eq(users.id, admin.id)).get()).toBeDefined();
	});
});

test.each([
	['2026-12-26T00:05:00', 'today at 00:05'],
	['2026-12-25T23:55:00', 'yesterday at 23:55'],
	['2026-12-24T23:55:00', '24 December at 23:55'],
	['2025-12-26T12:00:00', '26 December 2025 at 12:00'],
	['2027-01-01T12:00:00', '1 January 2027 at 12:00']
])('%s, at noon on 26 December 2026, is %s', (moment, said) => {
	expect(timeOf(new Date(moment), new Date('2026-12-26T12:00:00'))).toBe(said);
});
