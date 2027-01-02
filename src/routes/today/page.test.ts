import { isHttpError } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Device, redirectOf } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import { setFoodUnit } from '#lib/server/food-unit/unit.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { addLogEntry, entriesForDay, findEntry } from '#lib/server/log/entries.ts';
import type { PageData } from './entry/[id]/$types';
import { actions, load } from './entry/[id]/+page.server.ts';
import Page from './entry/[id]/+page.svelte';

let db: Db;
let ann: number;
const id = 'entry-1';

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	addLogEntry(db, {
		id,
		userId: ann,
		day: '2026-12-01',
		meal: 'lunch',
		addedBy: 'person',
		isEstimate: false,
		name: 'Rice',
		amount: 90,
		amountUnit: 'g',
		calories: 100,
		protein: 10
	});
});

afterEach(() => {
	db.$client.close();
});

function event(userId: number, form?: Record<string, string>) {
	const made = new Device().event(`/today/entry/${id}`, form);
	made.locals.user = { id: userId, username: 'Ann', role: 'member' };
	return Object.assign(made, { params: { id } }) as unknown as Parameters<typeof load>[0] &
		Parameters<typeof actions.save>[0];
}

/** What the form sends when the given fields are typed over. */
async function formWith(typed: Record<string, string>) {
	const data = (await load(event(ann))) as PageData;
	const { body } = render(Page, { props: { data, form: null } });
	const shown: Record<string, string> = { meal: 'lunch' };
	for (const [input] of body.matchAll(/<input[^>]*>/g)) {
		const name = input.match(/ name="([^"]+)"/)![1];
		if (name === 'meal') continue;
		shown[name] = input.match(/ value="([^"]*)"/)?.[1] ?? '';
	}
	return { ...shown, ...typed };
}

test.each([
	[{ addedBy: 'ai', isEstimate: true }, '1 December. An estimate, added by AI.'],
	[{ addedBy: 'ai', isEstimate: false }, '1 December. Added by AI.']
] as const)('an entry with %o says "%s"', async (values, label) => {
	const other = 'entry-2';
	addLogEntry(db, { id: other, userId: ann, day: '2026-12-01', meal: 'lunch', ...values });
	const opened = Object.assign(event(ann), { params: { id: other } });
	const data = (await load(opened)) as PageData;

	expect(render(Page, { props: { data, form: null } }).body).toContain(label);
	const own = (await load(event(ann))) as PageData;
	expect(render(Page, { props: { data: own, form: null } }).body).not.toMatch(/added by/i);
});

test('saving a new amount alone scales the known values, then goes back to that day', async () => {
	const form = await formWith({ amount: '30' });

	const to = await redirectOf(() => actions.save(event(ann, form)));

	expect(to).toBe('/?day=2026-12-01');
	const saved = findEntry(db, ann, id)!;
	expect(saved).toMatchObject({ amount: 30, carbs: null, meal: 'lunch' });
	expect(saved.calories).toBeCloseTo(100 / 3);
	expect(saved.protein).toBeCloseTo(10 / 3);
});

test('with ounces on, saving without touching the amount leaves it exactly', async () => {
	setFoodUnit(db, ann, 'oz');
	const form = await formWith({});
	expect(form).toMatchObject({ amount: '3.17', unit: 'oz' });

	await redirectOf(() => actions.save(event(ann, form)));

	expect(findEntry(db, ann, id)).toMatchObject({ amount: 90, calories: 100 });
});

test('a form is read in the unit it was opened in, unrounded', async () => {
	setFoodUnit(db, ann, 'oz');
	const form = await formWith({ amount: '4' });
	setFoodUnit(db, ann, 'g');

	await redirectOf(() => actions.save(event(ann, form)));

	expect(findEntry(db, ann, id)!.amount).toBe(113.3980925);
});

test('another meal puts it at the end of that one, and saving in the same meal leaves its place', async () => {
	const names = (meal: string) =>
		entriesForDay(db, ann, '2026-12-01')
			.filter((entry) => entry.meal === meal)
			.map(({ name }) => name);
	const add = (name: string, meal: 'lunch' | 'dinner') =>
		addLogEntry(db, {
			userId: ann,
			day: '2026-12-01',
			meal,
			name,
			addedBy: 'person',
			isEstimate: false
		});
	add('Pie', 'lunch');
	add('Stew', 'dinner');

	await redirectOf(async () => actions.save(event(ann, await formWith({ amount: '30' }))));
	expect(names('lunch')).toEqual(['Rice', 'Pie']);

	await redirectOf(async () => actions.save(event(ann, await formWith({ meal: 'dinner' }))));
	expect(names('dinner')).toEqual(['Stew', 'Rice']);
	await redirectOf(async () => actions.save(event(ann, await formWith({ meal: 'lunch' }))));
	expect(names('lunch')).toEqual(['Pie', 'Rice']);
});

/** The text of each button on the entry's screen, from top to bottom, as of `now`. */
async function buttonsAt(now: string) {
	vi.useFakeTimers({ now: new Date(now) });
	try {
		const data = (await load(event(ann))) as PageData;
		const { body } = render(Page, { props: { data, form: null } });
		return [...body.matchAll(/<button[^>]*>(.*?)<\/button>/gs)].map(([, inside]) =>
			inside.replace(/<svg.*?<\/svg>|<[^>]*>/gs, '').trim()
		);
	} finally {
		vi.useRealTimers();
	}
}

test('an entry from today can be removed from today, and not copied to it', async () => {
	const buttons = await buttonsAt('2026-12-01T12:00:00Z');

	expect(buttons).toContain('Remove from today');
	expect(buttons).not.toContain('Copy to today');
});

test('an entry from a past day has "Copy to today" directly above "Remove from…"', async () => {
	const buttons = await buttonsAt('2026-12-02T12:00:00Z');

	const remove = buttons.indexOf('Remove from Tue 1 December');
	expect(remove).toBeGreaterThan(0);
	expect(buttons[remove - 1]).toBe('Copy to today');
});

test('saving without typing anything leaves the exact values', async () => {
	await redirectOf(async () => actions.save(event(ann, await formWith({ amount: '30' }))));
	const before = findEntry(db, ann, id);

	const form = await formWith({});
	await redirectOf(() => actions.save(event(ann, form)));

	expect(findEntry(db, ann, id)).toEqual(before);
});

test('typed values are saved as typed, a cleared one is unknown, and the meal moves', async () => {
	const form = await formWith({ amount: '180', calories: '1,250', protein: '', meal: 'dinner' });

	await redirectOf(() => actions.save(event(ann, form)));

	expect(findEntry(db, ann, id)).toMatchObject({
		amount: 180,
		calories: 1250,
		protein: null,
		meal: 'dinner'
	});
});

test.each([
	['amount', '0'],
	['calories', '2,5'],
	['protein', '-1']
])('%s of %s is refused and nothing changes', async (field, value) => {
	const before = findEntry(db, ann, id);

	const result = await actions.save(event(ann, await formWith({ [field]: value })));

	expect(result).toMatchObject({
		status: 400,
		data: { problems: { [field]: expect.any(String) } }
	});
	expect(findEntry(db, ann, id)).toEqual(before);
});

test.each([
	['opened', (ben: number) => load(event(ben))],
	['changed', (ben: number) => actions.save(event(ben, { meal: 'dinner' }))],
	['removed', (ben: number) => actions.remove(event(ben, {}))]
])("another person's entry can't be %s", async (_, attempt) => {
	const before = findEntry(db, ann, id);

	const error = await Promise.resolve()
		.then(() => attempt(addUser(db)))
		.catch((error: unknown) => error);

	expect(isHttpError(error, 404)).toBe(true);
	expect(findEntry(db, ann, id)).toEqual(before);
});

test('an entry can be removed', async () => {
	await redirectOf(() => actions.remove(event(ann, {})));

	expect(findEntry(db, ann, id)).toBeUndefined();
});

test('a new amount scales alcohol and caffeine too, and either can be typed or cleared', async () => {
	await redirectOf(async () =>
		actions.save(event(ann, await formWith({ alcohol: '9', caffeine: '30' })))
	);
	await redirectOf(async () => actions.save(event(ann, await formWith({ amount: '30' }))));
	expect(findEntry(db, ann, id)).toMatchObject({ alcohol: 3, caffeine: 10 });

	await redirectOf(async () => actions.save(event(ann, await formWith({ alcohol: '' }))));
	expect(findEntry(db, ann, id)).toMatchObject({ alcohol: null, caffeine: 10 });
});
