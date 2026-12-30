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
import { actions as endActions, load } from './+page.server.ts';
import Page from './+page.svelte';
import { actions as keyActions, load as loadKeyPage } from './new-key/+page.server.ts';
import KeyPage from './new-key/+page.svelte';
import { actions as scaleActions, load as loadScalePage } from './new-scale/+page.server.ts';
import ScalePage from './new-scale/+page.svelte';
import { iftttPrompt, iftttSetup } from './setup.ts';
import { recently } from './when.ts';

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

/** The page each action is on. */
const PAGE_OF = {
	makeKey: '/new-key',
	makeWeightCode: '/new-scale',
	endConnection: '',
	endKey: '',
	endWeightCode: ''
};
const actions = { ...endActions, ...keyActions, ...scaleActions };

interface Reply {
	status?: number;
	data?: { problems: Record<string, string> };
	made?: { id: string; token: string; name: string };
}

/** The headers that the last request set. */
let headers: Record<string, string>;

/** Sends a request through the hook to a page or one of its actions, as a real one goes. */
async function send<T>(run: (event: never) => T, path: string, form?: Record<string, string>) {
	let result: unknown;
	headers = {};
	const setHeaders = (set: Record<string, string>) => Object.assign(headers, set);
	await handle({
		event: { ...device.event(path, form), setHeaders } as never,
		resolve: async (event) => {
			result = await run(event as never);
			return new Response();
		}
	});
	return result as Awaited<T>;
}

const open = async () => (await send(load, '/settings/connections')) as PageData;

const press = async (action: keyof typeof PAGE_OF, form: Record<string, string>) =>
	(await send(actions[action], `/settings/connections${PAGE_OF[action]}?/${action}`, form)) as
		Reply | undefined;

const makeKey = (form: Record<string, string> = {}) =>
	press('makeKey', { name: 'Laptop', scope: 'log:read', password: PASSWORD, ...form });

const html = (page: typeof Page, props: object) =>
	render(page, { props: props as never }).body.replace(/<!--.*?-->/g, '');

/** What each page shows, without Svelte's markers. */
const show = async () => html(Page, { data: await open() });
const showKeyPage = async (form: unknown = null) =>
	html(KeyPage as never, {
		data: await send(loadKeyPage, '/settings/connections/new-key'),
		form
	});
const showScalePage = async (form: unknown = null) =>
	html(ScalePage as never, {
		data: await send(loadScalePage, '/settings/connections/new-scale'),
		form
	});

const GUIDES = 'https://github.com/olimorris/macronaut/blob/main/docs/guide/';

/** The links to other sites, as [words, address, whether it opens in a new tab]. */
const guideLinks = (body: string) =>
	[...body.matchAll(/<a ([^>]*href="https:[^>]*)>(.*?)<\/a>/gs)].map(([, attributes, words]) => [
		words.trim(),
		/href="([^"]*)"/.exec(attributes)![1],
		attributes.includes('target="_blank"') && attributes.includes('rel="noreferrer"')
	]);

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
		expect(body).toContain('No scale is connected.');
		expect(rows[0]).toMatch(/Claude.*Read only.*Added 26 Mar 2027.*Last used just now/s);
		expect(rows.find((row) => row.includes('Unused key'))).toMatch(/Added.*Never used/s);
		expect(rows.find((row) => row.includes('Used key'))).toMatch(/Last used just now/);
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

test('with nothing connected, it offers the guide, a key and a scale', async () => {
	connect(ben, 'Ben’s app');

	const body = await show();

	expect(body).toContain('Nothing is connected');
	const links = [...body.matchAll(/href="([^"]*)"/g)].map(([, href]) => href);
	expect(links).toEqual([
		'/settings',
		'https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-claude.md',
		'https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-chatgpt.md',
		'/settings/connections/new-app',
		'https://github.com/olimorris/macronaut/blob/main/docs/guide/connect-another-app.md',
		'/settings/connections/new-key',
		'/settings/connections/new-scale'
	]);
});

const APP_GUIDES = [
	['How to connect Claude', `${GUIDES}connect-claude.md`, true],
	['How to connect ChatGPT', `${GUIDES}connect-chatgpt.md`, true]
];

test('with nothing connected, the guides open in a new tab', async () => {
	expect(guideLinks(await show())).toEqual([
		...APP_GUIDES,
		['How to connect another app', `${GUIDES}connect-another-app.md`, true]
	]);
});

test.each([
	['an app', () => connect(ann, 'Claude')],
	['a key', () => createKey(db, { userId: ann.id, name: 'Laptop', scope: 'log:read' })],
	['a scale', () => createWeightCode(db, ann.id, 'Scale')]
])('with %s connected, the Apps section still links to the guides', async (_, add) => {
	add();

	const apps = (await show()).match(/<section[^>]*>(.*?)<\/section>/s)![1];

	expect(apps).toContain('>Apps</h2>');
	expect(guideLinks(apps)).toEqual(APP_GUIDES);
	// Make a key is the main button now, so this isn't styled as one.
	expect(apps).not.toMatch(/class="[^"]*\bguide\b/);
});

test.each([
	[
		'Make a key',
		showKeyPage,
		'How to connect Claude Code or Codex',
		'connect-claude-code-and-codex.md'
	],
	['Add a scale', showScalePage, 'How to connect a scale', 'scale.md']
])('the %s form links to its guide above the fields', async (_, showForm, words, file) => {
	const body = await showForm();

	expect(guideLinks(body.slice(0, body.indexOf('<form')))).toEqual([[words, GUIDES + file, true]]);
});

test.each([
	['2026-12-26T11:59:30', 'just now'],
	['2026-12-26T11:59:00', '1 minute ago'],
	['2026-12-26T11:00:01', '59 minutes ago'],
	['2026-12-26T11:00:00', 'today at 11:00'],
	['2026-12-26T00:00:00', 'today at 00:00'],
	['2026-12-25T23:59:00', 'yesterday at 23:59'],
	['2026-12-24T23:59:00', '24 Dec 2026, 23:59']
])('something used at %s, at noon on the 26th, was used %s', (used, said) => {
	expect(recently(new Date(used), new Date('2026-12-26T12:00:00'))).toBe(said);
});

describe('making a key', () => {
	test('shows it once, with the setup for each tool', async () => {
		const made = await makeKey({ name: ' Laptop ' });
		expect(headers).toEqual({ 'cache-control': 'no-store' });
		const { token } = made!.made!;

		expect(openWithKey(db, token)).toMatchObject({
			userId: ann.id,
			name: 'Laptop',
			scope: 'log:read'
		});
		const body = (await showKeyPage(made)).replaceAll('&quot;', '"').replaceAll('&lt;', '<');
		const mcp = 'https://food.example.com/mcp';
		for (const text of [
			`>${token}<`,
			`claude mcp add --transport http --scope user macronaut ${mcp} --header "Authorization: Bearer ${token}"`,
			`export MACRONAUT_KEY="${token}"\ncodex mcp add macronaut --url ${mcp} --bearer-token-env-var MACRONAUT_KEY`,
			`>${mcp}<`,
			`>Authorization: Bearer ${token}<`,
			`[mcp_servers.macronaut]\nurl = "${mcp}"\nbearer_token_env_var = "MACRONAUT_KEY"`
		]) {
			expect(body).toContain(text);
		}
		expect(await showKeyPage()).not.toContain('macronaut_');
		expect(await show()).not.toContain('macronaut_');
	});

	test('says that what a tool reads, weight included, goes to the AI company', async () => {
		const body = (await showKeyPage()).replace(/\s+/g, ' ');
		expect(body).toContain(
			'What a tool reads, your weight included, is sent to the company that runs its AI'
		);
	});

	test('offers each permission with the least selected, and gives the one picked', async () => {
		const checked = (body: string) =>
			[...body.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map(([input]) => [
				/value="([^"]*)"/.exec(input)![1],
				input.includes(' checked')
			]);
		expect(checked(await showKeyPage())).toEqual([
			['log:read', true],
			['log:read log:add', false],
			['log:read log:add log:manage', false]
		]);

		await makeKey({ scope: 'log:read log:add' });

		expect(allKeys()).toMatchObject([{ scope: 'log:read log:add' }]);
		expect(await show()).toMatch(/Read and add\. Added/);
		// A slip elsewhere in the form doesn't change what was picked.
		const failed = await makeKey({ scope: 'log:read log:add', password: 'wrong' });
		expect(checked(await showKeyPage(failed!.data))).toEqual([
			['log:read', false],
			['log:read log:add', true],
			['log:read log:add log:manage', false]
		]);
	});

	test('the warning says what a managing key can do, and only for one', async () => {
		const warning = async (scope: string) =>
			(await showKeyPage(await makeKey({ scope }))).match(/Anyone who has it(.*?)<\/div>/s)![0];

		expect(await warning('log:read log:add')).not.toContain('goals');
		expect(await warning('log:read log:add log:manage')).toMatch(/set your goals.*edit foods/s);
	});

	test('without ORIGIN, the setup has the address the page was opened at', async () => {
		vi.stubEnv('ORIGIN', undefined);
		expect(await showKeyPage(await makeKey())).toContain('--url http://localhost/mcp ');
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
		expect(await showKeyPage()).not.toContain('name="code"');
		const code = turnOnTwoFactor();
		expect(await showKeyPage()).toContain('name="code"');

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
		data?: { problems: Record<string, string> };
		made?: { id: string; token: string };
	}

	const makeCode = async (form: Record<string, string> = {}) =>
		(await press('makeWeightCode', { name: 'Scale', password: PASSWORD, ...form })) as
			CodeReply | undefined;

	const allCodes = () => db.select().from(weightCodes).all();

	test('a new one is shown once, with a value for each IFTTT field', async () => {
		const made = await makeCode();
		expect(headers).toEqual({ 'cache-control': 'no-store' });
		const { token } = made!.made!;

		expect(openWithWeightCode(db, 'ann', token)).toBe(ann.id);
		const body = (await showScalePage(made)).replaceAll('&quot;', '"').replaceAll('&lt;', '<');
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
		expect(await showScalePage()).not.toContain('macronaut_');
		expect(await show()).not.toContain('macronaut_');
	});

	test('the prompt says it has the weight code in it, and what someone with it can do', async () => {
		const body = await showScalePage(await makeCode());
		const section = body
			.split('<section')
			.find((part) => part.includes('Set it up with a prompt'))!
			.split('</section>')[0];
		// Not the prompt itself, or its button.
		const said = section.replace(/<(pre|button)\b.*?<\/\1>/gs, '').replace(/\s+/g, ' ');

		expect(said).toMatch(/contains your weight code/i);
		expect(said).toMatch(/who(m|ever)\b[^.]*can add weights/i);
	});

	test.each(['Ann', 'Ann "the \\ scale" O\'Neil', '{{Weight}} <<<x>>>'])(
		'the prompt comes before the separate values and has each of them, for the username %s',
		async (username) => {
			const { made } = (await makeCode())!;
			const setup = iftttSetup('https://food.example.com', username, made!.token);

			const body = await showScalePage({ made: { ...made, username } });
			const shown = [...body.matchAll(/<pre[^>]*><code[^>]*>(.*?)<\/code>/gs)].map(([, text]) =>
				text.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&amp;', '&')
			);

			expect(shown).toEqual([made!.token, iftttPrompt(setup), ...Object.values(setup)]);
			const lines = shown[1].split('\n');
			for (const [name, value] of [
				['URL:', setup.url],
				['Method:', setup.method],
				['Content Type:', setup.contentType],
				['Additional Headers:', setup.headers],
				['Body:', setup.body]
			]) {
				expect(lines[lines.indexOf(name) + 1]).toBe(value);
			}
		}
	);

	test('without ORIGIN, the URL has the address the page was opened at', async () => {
		vi.stubEnv('ORIGIN', undefined);
		expect(await showScalePage(await makeCode())).toContain('>http://localhost/api/weight<');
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

	test("are listed as scales, apart from keys, and nobody can see or end someone else's", async () => {
		const mine = createWeightCode(db, ann.id, 'My scale');
		const unused = createWeightCode(db, ann.id, 'Spare');
		const theirs = createWeightCode(db, ben.id, 'Ben’s scale');
		openWithWeightCode(db, 'ann', mine.token);

		const body = await show();
		expect(body).toContain('You have no keys.');
		expect(body).toMatch(
			/My scale.*?Can only add weights\. Added 26 Dec 2026.*?Last used just now/s
		);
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
	])('%s makes none, and the problem shows', async (_, form, field) => {
		const reply = await makeCode(form as Record<string, string>);

		expect(reply?.status).toBe(400);
		expect(Object.keys(reply!.data!.problems)).toEqual([field]);
		expect(allCodes()).toEqual([]);
		expect(await showScalePage(reply!.data)).toContain('aria-invalid="true"');
	});

	test('with 2FA on, making one needs a code', async () => {
		const code = turnOnTwoFactor();

		expect((await makeCode())?.data?.problems).toHaveProperty('code');
		expect(allCodes()).toEqual([]);
		expect(await makeCode({ code: code() })).toHaveProperty('made');
	});
});
