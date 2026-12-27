import { eq } from 'drizzle-orm';
import { TOTP } from 'otpauth';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { handle } from '../../../hooks.server.ts';
import type { User } from '#lib/server/auth/accounts.ts';
import { finishSignIn } from '#lib/server/auth/sign-in.ts';
import { addAccount, Device, openTestDatabase, PASSWORD } from '#lib/server/auth/testing.ts';
import { authenticators, connections, keys, weightCodes } from '#lib/server/db/schema.ts';
import { createKey, openWithKey } from '#lib/server/keys/keys.ts';
import {
	createWeightCode,
	listWeightCodes,
	openWithWeightCode
} from '#lib/server/keys/weight-codes.ts';
import { startConnection } from '#lib/server/oauth/connections.ts';
import type { PageData } from './$types';
import { actions, load } from './+page.server.ts';
import Page from './+page.svelte';
import { iftttSetup } from './setup.ts';

let db: ReturnType<typeof openTestDatabase>;
let ann: User;
let ben: User;
let device: Device;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

const DAY = 24 * 60 * 60 * 1000;
const after = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T12:00:00Z') });
	vi.stubEnv('ORIGIN', 'https://food.example.com');
	db = openTestDatabase();
	ann = await addAccount(db, 'Ann');
	ben = await addAccount(db, 'Ben');
	device = new Device();
	finishSignIn(db, device.cookies, ann);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	db.$client.close();
});

interface Reply {
	status?: number;
	data?: { problems: Record<string, string> };
	made?: { id: string; token: string; name: string };
}

/** Sends a request through the hook to the page or one of its actions, as a real one goes. */
async function send<T>(run: (event: never) => T, path: string, form?: Record<string, string>) {
	let result: unknown;
	await handle({
		event: { ...device.event(path, form), setHeaders: () => {} } as never,
		resolve: async (event) => {
			result = await run(event as never);
			return new Response();
		}
	});
	return result as Awaited<T>;
}

const open = async () => (await send(load, '/settings/connections')) as PageData;

const press = async (action: keyof typeof actions, form: Record<string, string>) =>
	(await send(actions[action], `/settings/connections?/${action}`, form)) as Reply | undefined;

const makeKey = (form: Record<string, string> = {}) =>
	press('makeKey', { name: 'Laptop', scope: 'log:read', password: PASSWORD, ...form });

/** What the page shows, without Svelte's markers. */
const show = async (form: unknown = null) =>
	render(Page, { props: { data: await open(), form } as never }).body.replace(/<!--.*?-->/g, '');

const connect = (user: User, appName: string) =>
	startConnection(db, { userId: user.id, appId: 'app', appName, scope: 'log:read' });

const allKeys = () => db.select().from(keys).all();

/** Turns 2FA on for Ann. Returns the code her app shows now. */
function turnOnTwoFactor() {
	const key = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
	db.insert(authenticators).values({ userId: ann.id, key, enabledAt: new Date() }).run();
	return () => new TOTP({ secret: key }).generate();
}

describe('the list', () => {
	test("has the person's live connections and keys, and nobody else's", async () => {
		after(90 * DAY);
		finishSignIn(db, device.cookies, ann);
		const { id } = connect(ann, 'Expired app');
		connect(ann, 'Claude');
		connect(ben, 'Ben’s app');
		// Making a connection deletes expired ones, so this expires after the last is made.
		const lastUsedAt = new Date(Date.now() - 90 * DAY);
		db.update(connections).set({ lastUsedAt }).where(eq(connections.id, id)).run();
		createKey(db, { userId: ben.id, name: 'Ben’s key', scope: 'log:read' });
		createKey(db, { userId: ann.id, name: 'Unused key', scope: 'log:read' });
		openWithKey(db, createKey(db, { userId: ann.id, name: 'Used key', scope: 'log:read' }).token);

		const body = await show();

		const rows = [...body.matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map(([, row]) =>
			row.replace(/<[^>]*>/g, ' ')
		);
		expect(rows).toHaveLength(3);
		expect(rows[0]).toMatch(/Claude.*Read only.*Added 26 Mar 2027.*Last used 26 Mar 2027/s);
		expect(rows.find((row) => row.includes('Unused key'))).toMatch(/Added.*Never used/s);
		expect(rows.find((row) => row.includes('Used key'))).toMatch(/Last used 26 Mar 2027/);
	});

	test('ends a connection or key, but not one that belongs to someone else', async () => {
		const mine = connect(ann, 'Claude');
		const theirs = connect(ben, 'Claude');
		const myKey = createKey(db, { userId: ann.id, name: 'Mine', scope: 'log:read' });
		const theirKey = createKey(db, { userId: ben.id, name: 'Theirs', scope: 'log:read' });

		expect(await press('endConnection', { id: theirs.id })).toMatchObject({ status: 404 });
		expect(await press('endKey', { id: theirKey.id })).toMatchObject({ status: 404 });
		expect(db.select().from(connections).all()).toHaveLength(2);
		expect(allKeys()).toHaveLength(2);

		await press('endConnection', { id: mine.id });
		await press('endKey', { id: myKey.id });
		expect(db.select().from(connections).all()).toEqual([theirs]);
		expect(allKeys()).toMatchObject([{ id: theirKey.id }]);
	});
});

describe('making a key', () => {
	test('shows it once, with the setup for each tool', async () => {
		const made = await makeKey({ name: ' Laptop ' });
		const { token } = made!.made!;

		expect(openWithKey(db, token)).toMatchObject({
			userId: ann.id,
			name: 'Laptop',
			scope: 'log:read'
		});
		const body = (await show(made)).replaceAll('&quot;', '"').replaceAll('&lt;', '<');
		const mcp = 'https://food.example.com/mcp';
		for (const text of [
			`>${token}<`,
			`claude mcp add --transport http --scope user macronaut ${mcp} --header "Authorization: Bearer ${token}"`,
			`export MACRONAUT_KEY="${token}"\ncodex mcp add macronaut --url ${mcp} --bearer-token-env-var MACRONAUT_KEY`,
			`[mcp_servers.macronaut]\nurl = "${mcp}"\nbearer_token_env_var = "MACRONAUT_KEY"`
		]) {
			expect(body).toContain(text);
		}
		expect(await show()).not.toContain('macronaut_');
	});

	test('offers each permission with the least selected, and gives the one picked', async () => {
		const checked = (body: string) =>
			[...body.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map(([input]) => [
				/value="([^"]*)"/.exec(input)![1],
				input.includes(' checked')
			]);
		expect(checked(await show())).toEqual([
			['log:read', true],
			['log:read log:add', false],
			['log:read log:add log:manage', false]
		]);

		const made = await makeKey({ scope: 'log:read log:add' });

		expect(allKeys()).toMatchObject([{ scope: 'log:read log:add' }]);
		expect(await show(made)).toMatch(/Read and add\. Added/);
		// A slip elsewhere in the form doesn't change what was picked.
		const failed = await makeKey({ scope: 'log:read log:add', password: 'wrong' });
		expect(checked(await show(failed!.data))).toEqual([
			['log:read', false],
			['log:read log:add', true],
			['log:read log:add log:manage', false]
		]);
	});

	test('the warning says what a managing key can do, and only for one', async () => {
		const warning = async (scope: string) =>
			(await show(await makeKey({ scope }))).match(/Anyone who has it.*?<\/p>/s)![0];

		expect(await warning('log:read log:add')).not.toContain('goals');
		expect(await warning('log:read log:add log:manage')).toMatch(/set your goals.*edit foods/s);
	});

	test('without ORIGIN, the setup has the address the page was opened at', async () => {
		vi.stubEnv('ORIGIN', undefined);
		expect(await show(await makeKey())).toContain('--url http://localhost/mcp ');
	});

	test.each([
		['no name', { name: ' ' }, 'name'],
		['a name that is too long', { name: 'x'.repeat(51) }, 'name'],
		['a wrong password', { password: 'wrong' }, 'password']
	])('%s makes no key', async (_, form, field) => {
		const reply = await makeKey(form as Record<string, string>);

		expect(reply).toMatchObject({ status: 400 });
		expect(Object.keys(reply!.data!.problems)).toEqual([field]);
		expect(allKeys()).toEqual([]);
	});

	test.each(['', 'log:write', 'log:read log:write'])('the scope "%s" is refused', async (scope) => {
		expect(await makeKey({ scope })).toMatchObject({ status: 400 });
		expect(allKeys()).toEqual([]);
	});

	test('wrong passwords count towards the wait, even for the right one', async () => {
		for (let i = 0; i < 5; i++) await makeKey({ password: 'wrong' });

		expect((await makeKey())?.data?.problems.password).toMatch(/Too many wrong guesses/);
		expect(allKeys()).toEqual([]);
	});

	test('with 2FA on it needs a code, and wrong codes count towards the wait', async () => {
		expect(await show()).not.toContain('name="code"');
		const code = turnOnTwoFactor();
		expect(await show()).toContain('name="code"');

		expect((await makeKey())?.data?.problems).toHaveProperty('code');
		expect(allKeys()).toEqual([]);
		expect(await makeKey({ code: code() })).toHaveProperty('made');

		after(60_000);
		for (let i = 0; i < 5; i++) await makeKey({ code: 'wrong' });
		expect((await makeKey({ code: code() }))?.data?.problems.code).toMatch(
			/Too many wrong guesses/
		);
		expect(allKeys()).toHaveLength(1);
	});

	test('a slip in the name does not use the code up', async () => {
		const code = turnOnTwoFactor()();
		await makeKey({ name: '', code });
		expect(await makeKey({ code })).toHaveProperty('made');
	});
});

describe('weight codes', () => {
	interface CodeReply {
		status?: number;
		data?: { weightCode: { problems: Record<string, string> } };
		madeWeightCode?: { id: string; token: string };
	}

	const makeCode = async (form: Record<string, string> = {}) =>
		(await press('makeWeightCode', { name: 'Scale', password: PASSWORD, ...form })) as
			CodeReply | undefined;

	const allCodes = () => db.select().from(weightCodes).all();

	test('a new one is shown once, with a value for each IFTTT field', async () => {
		const made = await makeCode();
		const { token } = made!.madeWeightCode!;

		expect(openWithWeightCode(db, 'ann', token)).toBe(ann.id);
		const body = (await show(made)).replaceAll('&quot;', '"').replaceAll('&lt;', '<');
		for (const text of [
			token,
			'https://food.example.com/api/weight',
			'POST',
			'application/json',
			`Authorization: Bearer ${token}`,
			'{"username": "Ann", "weight": "{{Weight}}", "unit": "{{Unit}}", "time": "{{DateAndTime}}"}'
		]) {
			expect(body).toContain(`>${text}<`);
		}
		expect(await show()).not.toContain('macronaut_');
	});

	test('without ORIGIN, the URL has the address the page was opened at', async () => {
		vi.stubEnv('ORIGIN', undefined);
		expect(await show(await makeCode())).toContain('>http://localhost/api/weight<');
	});

	test.each(['Ann "the \\ scale" O\'Neil', '{{Weight}} <<<x>>>', 'Zoë 🏋️'])(
		'the body is valid JSON once IFTTT fills it in, for the username %s',
		(username) => {
			const filled = iftttSetup('https://food.example.com', username, 'code')
				.body.replaceAll('{{Weight}}', '70')
				.replaceAll('{{Unit}}', 'kg')
				.replaceAll('{{DateAndTime}}', 'July 8, 2020 at 04:17AM')
				.replace(/<<<|>>>/g, '');

			expect(JSON.parse(filled)).toEqual({
				username,
				weight: '70',
				unit: 'kg',
				time: 'July 8, 2020 at 04:17AM'
			});
		}
	);

	test("are listed apart from keys, and nobody can see or end someone else's", async () => {
		const mine = createWeightCode(db, ann.id, 'My scale');
		const unused = createWeightCode(db, ann.id, 'Spare');
		const theirs = createWeightCode(db, ben.id, 'Ben’s scale');
		openWithWeightCode(db, 'ann', mine.token);

		const body = await show();
		expect(body).toContain('You have no keys.');
		expect(body).toMatch(/My scale.*?Added 26 Dec 2026.*?Last used 26 Dec 2026/s);
		expect(body).toMatch(/Spare.*?Never used/s);
		expect(body).not.toContain('Ben’s scale');

		expect(await press('endWeightCode', { id: theirs.id })).toMatchObject({ status: 404 });
		await press('endWeightCode', { id: mine.id });
		expect(listWeightCodes(db, ann.id).map(({ id }) => id)).toEqual([unused.id]);
		expect(listWeightCodes(db, ben.id)).toHaveLength(1);
	});

	test.each([
		['no name', { name: ' ' }, 'name'],
		['a wrong password', { password: 'wrong' }, 'password']
	])('%s makes none, and the problem shows on its own form', async (_, form, field) => {
		const reply = await makeCode(form as Record<string, string>);

		expect(reply?.status).toBe(400);
		expect(Object.keys(reply!.data!.weightCode.problems)).toEqual([field]);
		expect(allCodes()).toEqual([]);
		const [keyForm, codeForm] = (await show(reply!.data)).split('Make a weight code');
		expect(keyForm).not.toContain('aria-invalid="true"');
		expect(codeForm).toContain('aria-invalid="true"');
	});

	test('with 2FA on, making one needs a code', async () => {
		const code = turnOnTwoFactor();

		expect((await makeCode())?.data?.weightCode.problems).toHaveProperty('code');
		expect(allCodes()).toEqual([]);
		expect(await makeCode({ code: code() })).toHaveProperty('madeWeightCode');
	});
});
