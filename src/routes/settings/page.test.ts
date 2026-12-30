import { render } from 'svelte/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { handle } from '../../hooks.server.ts';
import { Device, redirectOf } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import { authenticators } from '#lib/server/db/schema.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { goalForDay } from '#lib/server/goals/goals.ts';
import { mainNumber } from '#lib/server/goals/preferences.ts';
import { cancelInvite, createInvite } from '#lib/server/invites/index.ts';
import { createKey } from '#lib/server/keys/keys.ts';
import { createWeightCode } from '#lib/server/keys/weight-codes.ts';
import { startConnection } from '#lib/server/oauth/connections.ts';
import { weightUnit } from '#lib/server/weight/unit.ts';
import { countryFor } from '#lib/server/foods/country.ts';
import { foodUnit } from '#lib/server/food-unit/unit.ts';
import type { PageData } from './$types';
import { actions, load } from './+page.server.ts';
import Page from './+page.svelte';
import FoodDataPage from './food-data/+page.svelte';

let db: Db;
let ann: number;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	vi.useFakeTimers({ now: new Date('2026-12-26T11:00:00Z') });
});

afterEach(() => {
	vi.useRealTimers();
	db.$client.close();
});

interface As {
	userId?: number;
	zone?: string;
	role?: 'admin' | 'member';
}

function event(
	form?: Record<string, string>,
	{ userId = ann, zone = 'Europe/London', role = 'member' }: As = {}
) {
	const device = new Device();
	device.jar.set('time-zone', zone);
	const made = device.event('/settings', form);
	made.locals.user = { id: userId, username: 'Ann', role };
	return made as unknown as Parameters<typeof load>[0] & Parameters<typeof actions.targets>[0];
}

const open = async (options?: As) => (await load(event(undefined, options))) as PageData;

const page = (data: PageData) => render(Page, { props: { data, form: null } }).body;

/** The rows that open other pages, as [title, second line, address]. */
const rows = (data: PageData) =>
	[...page(data).matchAll(/<li[^>]*>(.*?)<\/li>/gs)].map(([, row]) => [
		...row
			.split(/<[^>]*>/)
			.map((words) => words.trim())
			.filter(Boolean),
		row.match(/href="([^"]*)"/)?.[1]
	]);

test('Settings has its groups in order, then the rows, then the account', async () => {
	const body = page(await open());
	const at = [
		'>Settings</h1>',
		'>Daily targets</h2>',
		'>Weight unit</h2>',
		'>Country</h2>',
		'>Appearance</h2>',
		'>Main number on Today</h2>',
		'>Password<',
		'>Two-factor sign-in<',
		'>Connections<',
		'>Export your data<',
		'>Food data and licences<',
		'>Help<',
		'>Ann<',
		'action="?/signOut"',
		'action="?/signOutEverywhere"'
	].map((words) => body.indexOf(words));

	expect(at).not.toContain(-1);
	expect(at).toEqual(at.toSorted((a, b) => a - b));
	// It's in the navigation on every layout, so there's nothing to close.
	expect(body).not.toContain('Close settings');
});

const HELP = 'https://github.com/olimorris/macronaut/blob/main/docs/guide/README.md';

test.each(['admin', 'member'] as const)(
	'the last row for the %s opens the guides in a new tab',
	async (role) => {
		const data = await open({ role });
		expect(rows(data).at(-1)).toEqual(['Help', HELP]);
		const link = page(data).match(new RegExp(`<a[^>]*href="${HELP}"[^>]*>`))?.[0];
		expect(link).toContain('target="_blank"');
		expect(link).toContain('rel="noreferrer"');
	}
);

test('each row opens its page, and a member has none for People', async () => {
	expect(rows(await open())).toEqual([
		['Password', '/settings/password'],
		['Two-factor sign-in', 'Off', '/settings/two-factor'],
		['Connections', 'Nothing is connected', '/settings/connections'],
		['Export your data', '/settings/export'],
		[
			'Food data and licences',
			'CoFID, FoodData Central and Open Food Facts',
			'/settings/food-data'
		],
		['Help', HELP]
	]);
});

test('the admin has the export row too, between Connections and the food data', async () => {
	const all = rows(await open({ role: 'admin' }));
	const at = all.findIndex(([title]) => title === 'Export your data');

	expect(all[at]).toEqual(['Export your data', '/settings/export']);
	expect([all[at - 1][0], all[at + 1][0]]).toEqual(['Connections', 'Food data and licences']);
});

test('the account row links to the username page, with only the name on it', async () => {
	const link = page(await open()).match(/<a[^>]*href="\/settings\/username"[^>]*>(.*?)<\/a>/s);
	expect(link?.[1].replace(/<[^>]*>/g, '').trim()).toBe('Ann');
});

test('the two-factor row says On only once setup is finished', async () => {
	db.insert(authenticators).values({ userId: ann, key: 'KEY' }).run();
	expect(rows(await open())[1]).toContain('Off');

	db.update(authenticators).set({ enabledAt: new Date() }).run();
	expect(rows(await open())[1]).toContain('On');
});

test('only the admin sees how many people and unused invites there are', async () => {
	const people = async () => (await open({ role: 'admin' })).people;
	expect(await people()).toBe('1 person, no unused invites');

	addUser(db);
	const { id } = createInvite(db);
	createInvite(db);
	expect(await people()).toBe('2 people, 2 unused invites');
	cancelInvite(db, id);
	expect(rows(await open({ role: 'admin' }))[2]).toEqual([
		'People',
		'2 people, 1 unused invite',
		'/settings/people'
	]);

	expect((await open()).people).toBeNull();
});

test("the Connections row names the person's own apps, and counts their keys and scales", async () => {
	const ben = addUser(db);
	const connected = async () => (await open()).connected;
	const connect = (userId: number, appName: string) =>
		startConnection(db, { userId, appId: appName, appName, scope: 'log:read' });
	const addKey = (userId: number) => createKey(db, { userId, name: 'Laptop', scope: 'log:read' });
	connect(ben, 'Other app');
	addKey(ben);
	createWeightCode(db, ben, 'Scale');
	expect(await connected()).toBe('Nothing is connected');

	addKey(ann);
	expect(await connected()).toBe('A key');
	connect(ann, 'Claude');
	// Connecting again to change what it can do leaves two until one is ended.
	connect(ann, 'Claude');
	addKey(ann);
	expect(await connected()).toBe('Claude and 2 keys');
	createWeightCode(db, ann, 'Scale');
	expect(await connected()).toBe('Claude, 2 keys and a scale');
});

test('the food data page needs sign-in, and has the links its licences ask for', async () => {
	const visitor = new Device().event('/settings/food-data');
	const to = await redirectOf(() =>
		handle({ event: visitor, resolve: async () => new Response() })
	);
	expect(to).toBe('/sign-in');

	const { body } = render(FoodDataPage);
	expect(body).toContain('Contains public sector information licensed under the');
	expect(body).toMatch(/U\.S\. Department of Agriculture's/);
	for (const link of [
		'www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid',
		'www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
		'fdc.nal.usda.gov/',
		'creativecommons.org/publicdomain/zero/1.0/',
		'world.openfoodfacts.org',
		'opendatacommons.org/licenses/odbl/1-0/',
		'opendatacommons.org/licenses/dbcl/1-0/'
	]) {
		expect(body).toContain(`href="https://${link}"`);
	}
});

test('shows what the macros add up to, leaving a different calorie goal as typed', async () => {
	await actions.targets(event({ calories: '2,000', protein: '150', carbs: '270', fat: '80' }));

	const body = page(await open());

	expect(goalForDay(db, ann, '2026-12-26')?.calories).toBe(2000);
	expect(body).toContain('value="2,000"');
	expect(body.replace(/<!--.*?-->/g, '')).toContain('Your macros add up to 2,400 kcal.');
});

test('credits the author under the version, with links that open in a new tab', async () => {
	const body = page(await open());
	const foot = body.slice(body.indexOf('class="version'));
	const credit = foot.match(/<p\s[^>]*>(.*?)<\/p>/s)?.[1] ?? '';
	const words = credit.replace(/<!--.*?-->|<[^>]*>/gs, '').replace(/\s+/g, ' ');

	expect(words.trim()).toBe('Built by Oli Morris · Buy me a coffee');
	expect(
		[...credit.matchAll(/<a ([^>]*)>(.*?)<\/a>/gs)].map(([, attributes, name]) => [
			name.trim(),
			attributes.match(/href="([^"]*)"/)?.[1],
			attributes.includes('target="_blank"') && attributes.includes('rel="noreferrer"')
		])
	).toEqual([
		['Oli Morris', 'https://go.olimorris.dev/me', true],
		['Buy me a coffee', 'https://buymeacoffee.com/olimorris', true]
	]);
});

test('a blank target is no goal, and the others still save', async () => {
	await actions.targets(event({ calories: '', protein: '150', carbs: '', fat: '80' }));

	expect((await open()).targets).toEqual({
		calories: null,
		protein: 150,
		carbs: null,
		fat: 80
	});
});

test('a target that is not a number saves nothing', async () => {
	const result = await actions.targets(
		event({ calories: 'lots', protein: '150', carbs: '', fat: '' })
	);

	expect(result).toMatchObject({
		status: 400,
		data: { problems: { calories: expect.any(String) } }
	});
	expect(goalForDay(db, ann, '2026-12-26')).toBeUndefined();
});

test.each([
	['ahead of', 'Pacific/Kiritimati', '2026-12-27'],
	['behind', 'Etc/GMT+12', '2026-12-25']
])('for someone %s the server, a goal starts on their date', async (_, zone, today) => {
	await actions.targets(event({ calories: '2000' }, { zone }));

	expect(goalForDay(db, ann, today)?.startsOn).toBe(today);
});

test('the main number is Calories left until someone picks the other', async () => {
	const chosen = async () =>
		page(await open())
			.match(/<input[^>]*>/g)
			?.find((input) => input.includes('name="mainNumber"') && input.includes('checked'));

	expect(await chosen()).toContain('value="left"');
	await actions.mainNumber(event({ mainNumber: 'eaten' }));
	expect(await chosen()).toContain('value="eaten"');
});

test('the main number is saved to the account', async () => {
	await actions.mainNumber(event({ mainNumber: 'eaten' }));

	expect(mainNumber(db, ann)).toBe('eaten');
	expect((await open()).mainNumber).toBe('eaten');
});

test('the weight unit starts at kg, and only a known one is saved to the account', async () => {
	const ben = addUser(db);
	expect((await open()).weightUnit).toBe('kg');

	await actions.weightUnit(event({ weightUnit: 'st' }));
	expect(await actions.weightUnit(event({ weightUnit: 'grams' }))).toMatchObject({ status: 400 });

	expect((await open()).weightUnit).toBe('st');
	expect(weightUnit(db, ben)).toBe('kg');
});

test('the country is the guess until one is picked, and only a known one is saved to the account', async () => {
	const ben = addUser(db);
	const chosen = async () =>
		page(await open())
			.match(/<input[^>]*>/g)
			?.find((input) => input.includes('name="country"') && input.includes('checked'));
	expect(await chosen()).toContain('value="uk"');

	await actions.country(event({ country: 'us' }));
	expect(await actions.country(event({ country: 'france' }))).toMatchObject({ status: 400 });
	expect(await actions.country(event({}))).toMatchObject({ status: 400 });

	expect(await chosen()).toContain('value="us"');
	expect(countryFor(db, ben)).toBe('other');
});

test('food amounts follow the country until a unit is picked, and then stay', async () => {
	const ben = addUser(db);
	const chosen = async () =>
		page(await open())
			.match(/<input[^>]*>/g)
			?.find((input) => input.includes('name="foodUnit"') && input.includes('checked'));
	// Nothing saved, and no time zone to guess a country from.
	expect(foodUnit(db, ben)).toBe('g');
	expect(await chosen()).toContain('value="g"');

	await actions.country(event({ country: 'us' }));
	expect(await chosen()).toContain('value="oz"');
	await actions.country(event({ country: 'other' }));
	expect(await chosen()).toContain('value="g"');

	await actions.foodUnit(event({ foodUnit: 'oz' }));
	expect(await actions.foodUnit(event({ foodUnit: 'lb' }))).toMatchObject({ status: 400 });
	await actions.country(event({ country: 'uk' }));
	expect(await chosen()).toContain('value="oz"');
	expect(foodUnit(db, ben)).toBe('g');
});

test('another person sees and changes only their own targets and main number', async () => {
	await actions.targets(event({ calories: '2000' }));
	const ben = { userId: addUser(db) };

	expect((await open(ben)).targets.calories).toBeNull();
	await actions.targets(event({ calories: '3000' }, ben));
	await actions.mainNumber(event({ mainNumber: 'eaten' }, ben));

	expect(goalForDay(db, ann, '2026-12-26')?.calories).toBe(2000);
	expect(mainNumber(db, ann)).toBe('left');
});
