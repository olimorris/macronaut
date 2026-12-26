import { render } from 'svelte/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Device } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { goalForDay } from '#lib/server/goals/goals.ts';
import { mainNumber } from '#lib/server/goals/preferences.ts';
import { weightUnit } from '#lib/server/weight/unit.ts';
import type { PageData } from './$types';
import { actions, load } from './+page.server.ts';
import Page from './+page.svelte';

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

function event(form?: Record<string, string>, { userId = ann, zone = 'Europe/London' } = {}) {
	const device = new Device();
	device.jar.set('time-zone', zone);
	const made = device.event('/settings', form);
	made.locals.user = { id: userId, username: 'Ann', role: 'member' };
	return made as unknown as Parameters<typeof load>[0] & Parameters<typeof actions.targets>[0];
}

const open = async (options?: Parameters<typeof event>[1]) =>
	(await load(event(undefined, options))) as PageData;

const page = (data: PageData) => render(Page, { props: { data, form: null } }).body;

test('Settings has its sections, and a close button that goes home', async () => {
	const body = page(await open());
	const close = body.match(/<a [^>]*aria-label="Close settings"[^>]*>/)![0];

	expect(body).toMatch(/<h1[^>]*>Settings<\/h1>/);
	expect([...body.matchAll(/<h2[^>]*>([^<]+)</g)].map((match) => match[1])).toEqual([
		'Main number',
		'Weight',
		'Appearance',
		'Daily targets',
		'Connections',
		'Account',
		'Two-factor sign-in',
		'Food data'
	]);
	expect(body).toMatch(/role="radiogroup" aria-label="Appearance"/);
	expect(close).toContain('href="/"');
	expect(body).toContain('href="/settings/connections"');
});

test('credits the food data, with the links its licences ask for', async () => {
	const body = page(await open());

	expect(body).toContain('Contains public sector information licensed under the');
	for (const link of [
		'www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid',
		'www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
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

test('another person sees and changes only their own targets and main number', async () => {
	await actions.targets(event({ calories: '2000' }));
	const ben = { userId: addUser(db) };

	expect((await open(ben)).targets.calories).toBeNull();
	await actions.targets(event({ calories: '3000' }, ben));
	await actions.mainNumber(event({ mainNumber: 'eaten' }, ben));

	expect(goalForDay(db, ann, '2026-12-26')?.calories).toBe(2000);
	expect(mainNumber(db, ann)).toBe('left');
});

test.each([
	['shows', 'the admin', true],
	['hides', 'other people', false]
])('Settings %s the People page link for %s', async (_, __, isAdmin) => {
	const body = page({ ...(await open()), isAdmin });

	expect(body.includes('href="/settings/people"')).toBe(isAdmin);
});
