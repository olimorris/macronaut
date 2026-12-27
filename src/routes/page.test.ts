import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Device } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { setGoal } from '#lib/server/goals/goals.ts';
import { setMainNumber } from '#lib/server/goals/preferences.ts';
import { isMarkedComplete } from '#lib/server/log/complete.ts';
import { addLogEntry, entriesForDay, removeEntry, updateEntry } from '#lib/server/log/entries.ts';
import { setWeightUnit } from '#lib/server/weight/unit.ts';
import { addWeight } from '#lib/server/weight/weights.ts';
import Day from '#lib/ui/Day.svelte';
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

async function open(path = '/', { userId = ann, zone = 'Europe/London' } = {}) {
	const device = new Device();
	device.jar.set('time-zone', zone);
	const event = device.event(path);
	event.locals.user = { id: userId, username: 'Ann', role: 'member' };
	return (await load(event as unknown as Parameters<typeof load>[0])) as PageData;
}

function add(day: string, values: Partial<Parameters<typeof addLogEntry>[1]> = {}) {
	addLogEntry(db, {
		userId: ann,
		day,
		meal: 'breakfast',
		addedBy: 'person',
		isEstimate: false,
		name: 'Toast',
		calories: 500,
		protein: 10,
		carbs: 20,
		fat: 5,
		...values
	});
}

const show = (data: PageData) => render(Page, { props: { data } });
/** The text on the page, without tags or Svelte's markers. */
const text = (html: string) =>
	html
		.replace(/<!--.*?-->/g, '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ');

test('the home page is titled Macronaut', async () => {
	expect(show(await open()).head).toContain('<title>Macronaut</title>');
});

test('shows the day with its meals in order, and a way to the days either side', async () => {
	add('2026-12-26', { meal: 'snacks', name: 'Yoghurt', calories: 160 });
	add('2026-12-26', { name: 'Toast', calories: 230 });
	add('2026-12-26', { name: 'Eggs', calories: 181 });

	const data = await open();
	const { body } = show(data);

	expect(data.meals.map((meal) => [meal.label, meal.entries.map((e) => e.name)])).toEqual([
		['Breakfast', ['Toast', 'Eggs']],
		['Lunch', []],
		['Dinner', []],
		['Snacks', ['Yoghurt']]
	]);
	expect(text(body)).toContain('Today, 26 Dec Saturday 26 December');
	expect(text(body)).toMatch(/Breakfast 411 kcal .*Toast .*Eggs/);
	expect(body).toMatch(/<a [^>]*href="\/add\?day=2026-12-26&(amp;)?meal=lunch"/);
	expect(body).toContain('href="/?day=2026-12-25"');
	expect(body).toContain('href="/?day=2026-12-27"');
});

test('what AI added says so in words, on a phone and on a wide screen', async () => {
	add('2026-12-26', { name: 'Eggs', addedBy: 'ai' });
	add('2026-12-26', { name: 'Stew', addedBy: 'ai', isEstimate: true });
	add('2026-12-26', { name: 'Toast' });

	const page = text(show(await open()).body);
	const [phone, wide] = page.split(' Food Amount kcal ');

	for (const layout of [phone, wide]) {
		expect(layout).toMatch(/Eggs Added by AI (?!Estimate)/);
		expect(layout).toMatch(/Stew Added by AI Estimate/);
		expect(layout).not.toMatch(/Toast (Added|Estimate)/);
	}
});

const PLUS = '+ means at least. Some foods have missing values.';

test('every total with unknown values has a +, which is explained once', async () => {
	add('2026-12-25', { calories: null });
	add('2026-12-26');
	add('2026-12-26', { calories: null, protein: null, carbs: null, fat: null });

	const data = await open();
	const page = text(show(data).body);

	expect(data.week.at(-2)).toMatchObject({ calories: 0, incomplete: true });
	expect(data.average).toEqual({ calories: 0, incomplete: true });
	expect(page).toMatch(/Breakfast 500 ?\+ kcal, incomplete/);
	expect(page).toContain('500 kcal eaten at least');
	expect(page).toContain('Protein 10 + or more g');
	expect(page).toMatch(/Saturated fat 0 ?\+ or more g/);
	expect(page).toMatch(/Caffeine 0 ?\+ or more mg/);
	expect(page).toContain('Average 0 + or more kcal');
	expect(page.split(PLUS)).toHaveLength(2);
	// Only the meals still say it.
	const [summary] = page.split('Breakfast');
	expect(summary).not.toMatch(/incomplete/i);
});

test('the + is explained while only the chart has one, and not when nothing does', async () => {
	const known = { saturatedFat: 1, sugar: 1, fibre: 1, salt: 1, alcohol: 0, caffeine: 0 };
	add('2026-12-26', known);
	expect(text(show(await open()).body)).not.toContain('means at least');

	add('2026-12-25', { ...known, calories: null });
	expect(text(show(await open()).body)).toContain(PLUS);
});

test('the chart ends today whichever day is open, and averages earlier logged days', async () => {
	add('2026-12-19', { calories: 9000 });
	add('2026-12-20', { calories: 2000 });
	add('2026-12-24', { calories: 3000 });
	add('2026-12-26', { calories: 100 });

	const data = await open('/?day=2026-12-01');

	expect(data.week.map((day) => day.calories)).toEqual([2000, 0, 0, 0, 3000, 0, 100]);
	expect(data.week.at(-1)?.day).toBe('2026-12-26');
	expect(data.average).toEqual({ calories: 2500, incomplete: false });
});

test('shows the latest weight of all in their unit, or a link to add one', async () => {
	const link = async (path?: string) => {
		const [, after] = show(await open(path)).body.split('href="/weight"');
		return text(`<a ${after.split('</a>')[0]}`).trim();
	};
	expect(await link()).toBe('Weight Add your weight');

	const weight = { userId: ann, time: '07:05', source: 'typed' } as const;
	addWeight(db, { ...weight, day: '2025-12-31', kg: 80 });
	addWeight(db, { ...weight, day: '2025-12-30', kg: 90 });
	addWeight(db, { ...weight, userId: addUser(db), day: '2026-12-26', kg: 60 });
	setWeightUnit(db, ann, 'st');

	expect(await link('/?day=2025-12-01')).toBe('Weight Wed, 31 Dec 2025, 07:05 12 st 8.4 lb');
	addWeight(db, { ...weight, day: '2026-12-26', kg: 79 });
	expect(await link()).toBe('Weight Today, 07:05 12 st 6.2 lb');
});

describe('targets', () => {
	test('with none, shows what was eaten and links to where they are set', async () => {
		add('2026-12-26');

		const { body } = show(await open());

		expect(text(body)).toContain('500 kcal eaten');
		expect(text(body)).toContain('Protein 10 g');
		expect(body).toMatch(/href="\/settings"[^>]*>Set your daily targets/);
		expect(body).not.toMatch(/data-filled|class="track|kcal left/);
	});

	test('shows the calories left, or eaten if that is the main number', async () => {
		setGoal(db, ann, '2026-12-01', { calories: 2400, protein: 150, carbs: null, fat: 80 });
		add('2026-12-26');

		const left = text(show(await open()).body);
		setMainNumber(db, ann, 'eaten');
		const eaten = text(show(await open()).body);

		expect(left).toContain('1,900 kcal left');
		expect(left).toContain('Protein 10 / of 150 g');
		expect(left).toContain('Carbs 20 g');
		expect(left).not.toContain('Set your daily targets');
		expect(eaten).toContain('500 kcal eaten');
	});
});

test.each([
	['ahead of', 'Pacific/Kiritimati', '2026-12-27'],
	['behind', 'Etc/GMT+12', '2026-12-25']
])('for someone %s the server, the screen and chart use their date', async (_, zone, today) => {
	add(today);

	const data = await open('/', { zone });

	expect(data.day).toBe(today);
	expect(data.week.at(-1)).toMatchObject({ day: today, calories: 500 });
});

test('a day that is not a date shows today', async () => {
	expect((await open('/?day=2026-02-30')).day).toBe('2026-12-26');
});

test("shows none of another person's entries or targets", async () => {
	add('2026-12-26');
	setGoal(db, ann, '2026-12-01', { calories: 2400, protein: 150, carbs: 270, fat: 80 });

	const data = await open('/', { userId: addUser(db) });

	expect(data.meals.flatMap((meal) => meal.entries)).toEqual([]);
	expect(data.hasGoal).toBe(false);
	expect(data.average).toBeNull();
});

test('an empty meal offers to copy it when the day before the one shown has it', async () => {
	add('2026-12-20', { meal: 'dinner' });
	add('2026-12-20', { meal: 'dinner' });
	add('2026-12-20', { meal: 'breakfast' });
	add('2026-12-21', { meal: 'breakfast' });

	const data = await open('/?day=2026-12-21');
	const { body } = show(data);

	expect(data.meals.map((meal) => meal.copy.length)).toEqual([0, 0, 2, 0]);
	expect(body).toContain('aria-label="Copy yesterday\'s dinner"');
	expect(body.split("Copy yesterday's")).toHaveLength(2);
});

describe('marking a day complete', () => {
	const TODAY = '2026-12-26';
	const PAST = '2026-12-22';
	const MARKED = 'Day complete';
	const BUTTON = 'Mark day complete';

	type Who = { userId?: number; account?: number };
	function mark(day: string, complete = true, { userId = ann, account = userId }: Who = {}) {
		const event = new Device().event('/');
		event.locals.user = { id: userId, username: 'Ann', role: 'member' };
		const body = new URLSearchParams({ day, complete: `${complete}`, account: `${account}` });
		Object.assign(event, { request: new Request(event.url, { method: 'POST', body }) });
		return actions.mark(event as unknown as Parameters<typeof actions.mark>[0]);
	}

	const average = async (path?: string) => (await open(path)).average?.calories;

	test.each([
		['today', TODAY, '/'],
		['a past day', PAST, `/?day=${PAST}`]
	])('%s says so once marked, and can be undone', async (_, day, path) => {
		const page = async () => text(show(await open(path)).body);
		const before = await page();
		expect(before).toContain(BUTTON);
		expect(before).not.toContain(MARKED);

		await mark(day);
		expect(await page()).toMatch(/Day complete You can still change it\s+Undo/);
		expect(await page()).not.toContain(BUTTON);
		expect(await page()).toMatch(/December\s+Complete/);
		const other = day === TODAY ? PAST : TODAY;
		expect(text(show(await open(`/?day=${other}`)).body)).not.toContain(MARKED);

		await mark(day, false);
		expect(await page()).toBe(before);
	});

	test('the day stays complete when its food is added to, changed or removed', async () => {
		await mark(TODAY);
		add(TODAY);
		const [{ id }] = entriesForDay(db, ann, TODAY);
		expect((await open()).markedComplete).toBe(true);
		updateEntry(db, ann, id, { nutrition: { calories: null } });
		// A total with an unknown value is still incomplete: that's a separate thing.
		expect(await open()).toMatchObject({
			markedComplete: true,
			totals: { calories: { incomplete: true } }
		});
		removeEntry(db, ann, id);
		expect((await open()).markedComplete).toBe(true);
	});

	test('today counts in the average only while it is marked, whichever day is open', async () => {
		add('2026-12-24', { calories: 3000 });
		add(TODAY, { calories: 1000 });

		for (const path of ['/', '/?day=2026-12-01']) {
			expect(await average(path)).toBe(3000);
			await mark(TODAY);
			expect(await average(path)).toBe(2000);
			await mark(TODAY, false);
			expect(await average(path)).toBe(3000);
		}
	});

	test('a mark on a past or empty day leaves the average alone', async () => {
		add('2026-12-23', { calories: 1000 });
		add('2026-12-24', { calories: 3000 });
		await mark('2026-12-24');
		await mark('2026-12-25');
		await mark(TODAY);

		expect(await average()).toBe(2000);
	});

	test('a later day has no button and is refused, but a mark left on one can be undone', async () => {
		const later = '2026-12-27';
		expect(text(show(await open(`/?day=${later}`)).body)).not.toContain(BUTTON);
		expect(await mark(later)).toMatchObject({ status: 400 });
		expect(isMarkedComplete(db, ann, later)).toBe(false);

		vi.setSystemTime(new Date('2026-12-27T11:00:00Z'));
		await mark(later);
		vi.setSystemTime(new Date('2026-12-26T11:00:00Z'));
		await mark(later, false);
		expect(isMarkedComplete(db, ann, later)).toBe(false);
	});

	test('a page left open by someone else changes nothing', async () => {
		const ben = addUser(db);

		expect(await mark(TODAY, true, { userId: ben, account: ann })).toMatchObject({ status: 400 });

		expect([ann, ben].map((id) => isMarkedComplete(db, id, TODAY))).toEqual([false, false]);
	});

	test('a day that was never saved on the device says nothing about it', async () => {
		const props = { data: await open(), account: String(ann), saved: true, partial: true };

		expect(text(render(Day, { props }).body)).not.toMatch(/mark(ed|ing)/i);
	});
});

describe('moving a food to another meal', () => {
	async function move(fields: Record<string, string>, userId = ann) {
		const event = new Device().event('/?/move', fields);
		event.locals.user = { id: userId, username: 'Ann', role: 'member' };
		return actions.move(event as unknown as Parameters<typeof actions.move>[0]);
	}
	const entry = () => entriesForDay(db, ann, '2026-12-20')[0];

	beforeEach(() => {
		add('2026-12-20', { amount: 80, amountUnit: 'g', addedBy: 'ai', isEstimate: true });
	});

	test('changes only its meal, and its place in it', async () => {
		const before = entry();

		expect(await move({ id: before.id, meal: 'lunch', account: String(ann) })).toBeUndefined();

		expect(entry()).toEqual({ ...before, meal: 'lunch', place: expect.any(Number) });
	});

	test('undoing one puts it back in its place', async () => {
		add('2026-12-20', { name: 'Eggs' });
		add('2026-12-20', { name: 'Jam' });
		const names = () =>
			entriesForDay(db, ann, '2026-12-20')
				.filter(({ meal }) => meal === 'breakfast')
				.map(({ name }) => name);
		const order = entriesForDay(db, ann, '2026-12-20').map(({ id }) => id);
		await move({ id: order[1], meal: 'lunch' });
		expect(names()).toEqual(['Toast', 'Jam']);

		const event = new Device().event('/?/move');
		event.locals.user = { id: ann, username: 'Ann', role: 'member' };
		const body = new URLSearchParams({ id: order[1], meal: 'breakfast' });
		for (const id of order) body.append('order', id);
		Object.assign(event, { request: new Request(event.url, { method: 'POST', body }) });
		await actions.move(event as unknown as Parameters<typeof actions.move>[0]);

		expect(names()).toEqual(['Toast', 'Eggs', 'Jam']);
	});

	test("can't move another person's entry", async () => {
		const before = entry();
		const bob = addUser(db);

		const reply = await move({ id: before.id, meal: 'lunch' }, bob);

		expect(reply).toMatchObject({
			status: 400,
			data: { message: "That food isn't in your log any more." }
		});
		expect(entry()).toEqual(before);
	});

	test('is refused from a page of someone else, or without a meal', async () => {
		const before = entry();
		const { id } = before;

		expect(await move({ id, meal: 'lunch', account: '999' })).toMatchObject({ status: 400 });
		expect(await move({ id, meal: 'brunch' })).toMatchObject({ status: 400 });

		expect(entry()).toEqual(before);
	});
});

describe('deleting an entry', () => {
	const act = async (action: 'remove' | 'restore', form: Record<string, string>, userId = ann) => {
		const event = new Device().event('/', { account: String(userId), ...form });
		event.locals.user = { id: userId, username: 'Ann', role: 'member' };
		return actions[action](event as unknown as Parameters<typeof actions.remove>[0]);
	};
	const entries = () => entriesForDay(db, ann, '2026-12-26');

	test('gives the page what puts it back, for that person only', async () => {
		add('2026-12-26');
		const [before] = entries();

		const { undo } = (await act('remove', { id: before.id })) as { undo: string };
		expect(entries()).toEqual([]);

		expect(await act('restore', { undo }, addUser(db))).toMatchObject({
			status: 400,
			data: { message: "That can't be undone any more." }
		});
		expect(entries()).toEqual([]);
		expect(await act('restore', { undo })).toBeUndefined();
		expect(entries()).toMatchObject([{ id: before.id, createdAt: before.createdAt }]);
	});

	test("one that's already gone, or someone else's, is left alone with nothing to undo", async () => {
		add('2026-12-26');
		const [{ id }] = entries();

		expect(await act('remove', { id }, addUser(db))).toEqual({ undo: null });

		expect(entries()).toHaveLength(1);
	});

	test('is refused from a page of someone else', async () => {
		add('2026-12-26');
		const [{ id }] = entries();

		for (const action of ['remove', 'restore'] as const) {
			expect(await act(action, { id, account: '999' })).toMatchObject({ status: 400 });
		}

		expect(entries()).toHaveLength(1);
	});
});

describe('more nutrients', () => {
	const nutrients = async () =>
		/More nutrients (.*?) Last 7 days/.exec(text(show(await open()).body))![1];

	test('shows all six, each in its own unit', async () => {
		add('2026-12-26', {
			...{ saturatedFat: 1.5, sugar: 2, fibre: 3, salt: 0.4 },
			...{ alcohol: 17.7, caffeine: 0 }
		});
		add('2026-12-26', {
			...{ saturatedFat: 1, sugar: 2, fibre: 3, salt: 0.4 },
			...{ alcohol: 0, caffeine: 80 }
		});

		expect(await nutrients()).toBe(
			'Saturated fat 2.5 g Sugar 4 g Fibre 6 g Salt 0.8 g Alcohol 17.7 g Caffeine 80 mg'
		);
	});

	test('alcohol and caffeine have a + for their gaps, like the rest', async () => {
		add('2026-12-26', { name: 'Bitter', alcohol: 17.7, caffeine: 0 });
		add('2026-12-26', { name: 'Crisps' });

		const shown = await nutrients();

		expect(shown).toMatch(/Alcohol 17.7 ?\+ or more g Caffeine 0 ?\+ or more mg/);
	});

	test('are a plain zero when nothing is logged', async () => {
		expect(await nutrients()).toContain('Alcohol 0 g Caffeine 0 mg');
	});
});
