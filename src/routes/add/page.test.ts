import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Device } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import {
	cofidFoods,
	cofidServings,
	createdFoods,
	offFoods,
	usdaFoods,
	usdaServings
} from '#lib/server/db/schema.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { addLogEntry, entriesBetween, entriesForDay } from '#lib/server/log/entries.ts';
import { mealAt, type Meal } from '#lib/ui/meals.ts';
import type { PageData } from './$types';
import { actions, load } from './+page.server.ts';
import Page from './+page.svelte';

let db: Db;
let ann: number;
let rice: number;
let milk: number;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

const TODAY = '2026-12-26';
const YESTERDAY = '2026-12-25';

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	vi.useFakeTimers({ now: new Date('2026-12-26T18:00:00Z') });
	rice = db
		.insert(cofidFoods)
		.values({ code: '1', name: 'Rice, boiled', per: 'g', calories: 130, protein: 3, carbs: 30 })
		.returning()
		.get().id;
	db.insert(cofidServings).values({ foodId: rice, name: '1 bowl', multiplier: 1.8 }).run();
	milk = db
		.insert(createdFoods)
		.values({ name: 'Oat milk', per: 'ml', calories: 46, protein: 1, carbs: 7, fat: 2 })
		.returning()
		.get().id;
});

afterEach(() => {
	vi.useRealTimers();
	db.$client.close();
});

type Form = [string, string][];

function event(userId: number, path: string, form?: Form) {
	const made = new Device().event(path);
	made.locals.user = { id: userId, username: 'Ann', role: 'member' };
	if (form) {
		const body = new URLSearchParams(form);
		Object.assign(made, { request: new Request(made.url, { method: 'POST', body }) });
	}
	return made as unknown as Parameters<typeof load>[0] & Parameters<typeof actions.add>[0];
}

const send = (action: keyof typeof actions, form: Form, userId = ann) =>
	actions[action](event(userId, '/add', form));

const open = async (path = '/add', userId = ann) => (await load(event(userId, path))) as PageData;

const uuid = () => crypto.randomUUID();

type Target = { day: string; meal: Meal; source: 'cofid' | 'usda' | 'created' | 'off' };

const food = (id: string, foodId: number, amount: number, extra: Partial<Target> = {}): Form => {
	const { day = TODAY, meal = 'dinner', source = 'cofid' } = extra;
	return Object.entries({ id, day, meal, source, foodId: `${foodId}`, amount: `${amount}` });
};

const entries = (day = TODAY, userId = ann) => entriesForDay(db, userId, day);

/** The often-logged list: each food's name and usual amount. */
const often = async (meal: Meal, userId = ann) =>
	(await open('/add', userId)).often[meal].map(({ food, amount }) => [food.name, amount]);

/** Logs a food, a moment after whatever came before. */
async function log(foodId: number, amount: number, extra: Partial<Target> = {}, userId = ann) {
	vi.advanceTimersByTime(1000);
	await send('add', food(uuid(), foodId, amount, extra), userId);
}

test.each([
	['00:00', 'breakfast'],
	['10:59', 'breakfast'],
	['11:00', 'lunch'],
	['14:59', 'lunch'],
	['15:00', 'snacks'],
	['16:59', 'snacks'],
	['17:00', 'dinner'],
	['23:59', 'dinner']
])('at %s the meal is %s', (time, meal) => {
	// No Z, so this is that time by the clock of whoever runs it.
	expect(mealAt(new Date(`2026-12-26T${time}:00`))).toBe(meal);
});

describe('the often-logged list', () => {
	const ofMilk = { source: 'created' } as const;

	test('ranks by times logged at that meal, then by the newest', async () => {
		await log(milk, 200, ofMilk);
		await log(milk, 200, ofMilk);
		await log(rice, 180);
		expect(await often('dinner')).toEqual([
			['Oat milk', 200],
			['Rice, boiled', 180]
		]);

		await log(rice, 180);
		expect((await often('dinner'))[0]).toEqual(['Rice, boiled', 180]);
	});

	test('the usual amount is the most frequent one there, or the latest on a tie', async () => {
		await log(rice, 100);
		await log(rice, 150);
		expect(await often('dinner')).toEqual([['Rice, boiled', 150]]);

		await log(rice, 100);
		await log(rice, 300);
		for (let i = 0; i < 3; i++) await log(rice, 500, { meal: 'lunch' });
		expect(await often('dinner')).toEqual([['Rice, boiled', 100]]);
	});

	test("leaves out other meals, other people's foods and typed-in values", async () => {
		const ben = addUser(db);
		await log(milk, 200, { ...ofMilk, meal: 'breakfast' });
		await log(rice, 100, {}, ben);
		await send('add', Object.entries({ id: uuid(), day: TODAY, meal: 'dinner', calories: '500' }));

		expect(await often('dinner')).toEqual([]);
		expect(await often('breakfast')).toEqual([['Oat milk', 200]]);
		expect(await often('dinner', ben)).toEqual([['Rice, boiled', 100]]);
	});

	test('the screen shows each usual amount and its calories, with a button to add it', async () => {
		await log(rice, 180);

		const data = await open('/add?meal=dinner');
		const { body } = render(Page, { props: { data } });
		const text = body.replace(/<!--.*?-->|<[^>]*>/g, ' ').replace(/\s+/g, ' ');

		expect(text).toContain('Add to dinner');
		expect(text).toContain('Often at dinner');
		expect(text).toContain('180 g, 234 kcal');
		expect(body).toContain('aria-label="Add Rice, boiled"');
		expect(text).toContain('Create a food');
		expect(text).toContain('Recipes');
		expect(text).toContain('Scan');
		expect(body).toContain('href="/scan?day=2026-12-26&amp;meal=dinner"');
		expect(text).toContain('Saved meals');
	});
});

describe('crediting Open Food Facts under "Often at"', () => {
	const screen = async (meal: Meal) =>
		render(Page, { props: { data: await open(`/add?meal=${meal}`) } }).body;
	const credits = (body: string) => body.split('Contains information from').length - 1;
	const scanned = (barcode: string, name: string) =>
		db.insert(offFoods).values({ barcode, name, per: 'g', calories: 450 }).returning().get().id;

	test('shows once, under the list, when a food listed for the meal is from it', async () => {
		await log(rice, 180);
		for (const [barcode, name] of [
			['1', 'Oat bar'],
			['2', 'Nut bar']
		]) {
			await log(scanned(barcode, name), 40, { source: 'off' });
		}

		const body = await screen('dinner');

		expect(credits(body)).toBe(1);
		expect(body.indexOf('Contains information from')).toBeGreaterThan(
			body.indexOf('aria-label="Add Rice, boiled"')
		);
		expect(body).toContain('href="https://world.openfoodfacts.org"');
	});

	test('does not show when no food listed for that meal is from it', async () => {
		await log(rice, 180);
		await log(scanned('1', 'Oat bar'), 40, { source: 'off', meal: 'lunch' });

		expect(credits(await screen('dinner'))).toBe(0);
		expect(credits(await screen('breakfast'))).toBe(0);
		expect(credits(await screen('lunch'))).toBe(1);
	});
});

describe('adding a food', () => {
	test('saves the amount with its values, and leaves unknown ones unknown', async () => {
		await send('add', food(uuid(), rice, 180, { day: YESTERDAY, meal: 'lunch' }));

		expect(entries(YESTERDAY)).toMatchObject([
			{
				meal: 'lunch',
				name: 'Rice, boiled',
				amount: 180,
				amountUnit: 'g',
				calories: 234,
				protein: 5.4,
				carbs: 54,
				fat: null,
				salt: null,
				cofidFoodId: rice
			}
		]);
	});

	test('the same add sent twice is stored once, and succeeds both times', async () => {
		const form = food(uuid(), rice, 100);

		expect(await send('add', form)).toBeUndefined();
		expect(await send('add', form)).toBeUndefined();

		expect(entries()).toHaveLength(1);
	});

	test.each([
		['an amount of zero', () => food(uuid(), rice, 0)],
		['a food that is gone', () => food(uuid(), 999, 100)],
		['an ID that is not a UUID', () => food('one', rice, 100)],
		['a day that is not a date', () => food(uuid(), rice, 100, { day: '2026-02-30' })]
	])('%s is refused', async (_, form) => {
		expect(await send('add', form())).toMatchObject({ status: 400 });
		expect(entries()).toEqual([]);
	});
});

describe('typing values in', () => {
	const typed = (values: Record<string, string>): Form =>
		Object.entries({ id: uuid(), day: TODAY, meal: 'snacks', ...values });

	test('blank macros are saved as unknown, and a typed zero as zero', async () => {
		await send('add', typed({ calories: '1,250', protein: '0', carbs: '', fat: '', name: '' }));

		expect(entries()).toMatchObject([
			{
				meal: 'snacks',
				name: null,
				amount: null,
				calories: 1250,
				protein: 0,
				carbs: null,
				fat: null
			}
		]);
	});

	test('alcohol and caffeine can be typed, and are unknown when left empty', async () => {
		await send('add', typed({ calories: '180', alcohol: '17.7', caffeine: '' }));
		await send('add', typed({ calories: '110', caffeine: '80' }));

		expect(entries()).toMatchObject([
			{ alcohol: 17.7, caffeine: null },
			{ alcohol: null, caffeine: 80 }
		]);
	});

	test('keeps a name that was typed', async () => {
		await send('add', typed({ calories: '300', name: ' Cake ' }));

		expect(entries()).toMatchObject([{ name: 'Cake', calories: 300 }]);
	});

	test.each([
		['no calories', { calories: '', protein: '5' }],
		['a macro that is not a number', { calories: '100', fat: 'lots' }]
	])('%s is refused', async (_, values) => {
		expect(await send('add', typed(values))).toMatchObject({ status: 400 });
		expect(entries()).toEqual([]);
	});
});

describe('copying a meal', () => {
	function original(values: Partial<Parameters<typeof addLogEntry>[1]> = {}) {
		const id = uuid();
		addLogEntry(db, {
			id,
			userId: ann,
			day: YESTERDAY,
			meal: 'dinner',
			addedBy: 'person',
			isEstimate: true,
			name: 'Stew',
			amount: 300,
			amountUnit: 'g',
			calories: 400,
			protein: null,
			alcohol: 6,
			cofidFoodId: rice,
			...values
		});
		return id;
	}

	const copy = (from: string[], ids = from.map(uuid)): Form => [
		['day', TODAY],
		['meal', 'dinner'],
		...from.map((id): [string, string] => ['from', id]),
		...ids.map((id): [string, string] => ['id', id])
	];

	test('adds each entry with the same values, and leaves the originals', async () => {
		const from = [original(), original({ name: 'Bread', amount: 40, calories: 90 })];
		const before = entries(YESTERDAY);

		await send('copy', copy(from));

		const values = (list: typeof before) =>
			list.map((entry) => ({ ...entry, id: null, day: null, createdAt: null }));
		expect(values(entries())).toEqual(values(before));
		expect(entries().map((entry) => entry.id)).not.toEqual(from);
		expect(entries(YESTERDAY)).toEqual(before);
	});

	test('the same copy sent twice is stored once, even if an original has since gone', async () => {
		const from = [original(), original()];
		const form = copy(from);

		expect(await send('copy', form)).toBeUndefined();
		await send('undo', [['id', from[0]]]);
		expect(await send('copy', form)).toBeUndefined();

		expect(entries()).toHaveLength(2);
	});

	test("another person's entries can't be copied, and nothing is half copied", async () => {
		const ben = addUser(db);
		const from = [original(), original({ userId: ben })];

		expect(await send('copy', copy(from))).toMatchObject({ status: 400 });

		expect(entries()).toEqual([]);
		expect(entries(TODAY, ben)).toEqual([]);
	});

	test('undo removes every copied entry and nothing else, even when sent twice', async () => {
		const from = [original(), original()];
		await log(rice, 100);
		const everything = () => entriesBetween(db, ann, YESTERDAY, TODAY);
		const before = everything();
		const ids = [uuid(), uuid()];
		await send('copy', copy(from, ids));

		const undo: Form = ids.map((id) => ['id', id]);
		await send('undo', undo);
		await send('undo', undo);

		expect(everything()).toEqual(before);
	});
});

test("undo can't remove another person's entry", async () => {
	const id = uuid();
	await send('add', food(id, rice, 100));

	await send('undo', [['id', id]], addUser(db));

	expect(entries()).toHaveLength(1);
});

test('search finds foods with their portions', async () => {
	const result = await send('search', [['q', 'ric']]);

	expect(result).toMatchObject({
		foods: [{ source: 'cofid', name: 'Rice, boiled', portions: [{ name: '1 bowl' }] }]
	});
});

test('a USDA food is logged with its link, then comes first in search and is often logged', async () => {
	const cheese = db
		.insert(usdaFoods)
		.values({ code: 'fndds-1', name: 'Rice cheese', per: 'g', calories: 390, carbs: null })
		.returning()
		.get().id;
	db.insert(usdaServings).values({ foodId: cheese, name: '1 cup', multiplier: 1.32 }).run();
	const found = async () => {
		const result = (await send('search', [['q', 'rice']])) as { foods: { name: string }[] };
		return result.foods.map((food) => food.name);
	};

	await log(cheese, 132, { source: 'usda' });

	expect(entries()).toMatchObject([
		{ name: 'Rice cheese', usdaFoodId: cheese, cofidFoodId: null, calories: 514.8, carbs: null }
	]);
	expect(await found()).toEqual(['Rice cheese', 'Rice, boiled']);
	expect(await often('dinner')).toEqual([['Rice cheese', 132]]);

	const data = await open(`/add?meal=dinner&food=usda-${cheese}`);
	const { body } = render(Page, { props: { data } });
	expect(body.replace(/<!--.*?-->/g, '')).toContain(', from FoodData Central');
});

describe('searching for foods logged before', () => {
	const addYoghurt = (name: string) =>
		db.insert(createdFoods).values({ name, per: 'g', calories: 60 }).returning().get().id;
	const ofCreated = { source: 'created' } as const;

	const found = async (q = 'yog', userId = ann) => {
		const result = (await send('search', [['q', q]], userId)) as { foods: { name: string }[] };
		return result.foods.map(({ name }) => name);
	};

	test('puts them first, the most recently logged at the top, and the rest as before', async () => {
		const [, banana, , plain] = ['Apple', 'Banana', 'Cherry', 'Plain'].map((flavour) =>
			addYoghurt(`Yoghurt, ${flavour.toLowerCase()}`)
		);
		await log(plain, 100, ofCreated);
		// Added later, though for an earlier day.
		await log(banana, 100, { ...ofCreated, day: YESTERDAY, meal: 'breakfast' });

		expect(await found()).toEqual([
			'Yoghurt, banana',
			'Yoghurt, plain',
			'Yoghurt, apple',
			'Yoghurt, cherry'
		]);

		await log(plain, 100, ofCreated);
		expect((await found())[0]).toBe('Yoghurt, plain');
	});

	test('returns one that would be cut off by name, and still no more than 20', async () => {
		const ids = Array.from({ length: 25 }, (_, i) => addYoghurt(`Yoghurt ${i + 10}`));
		expect(await found()).not.toContain('Yoghurt 34');

		await log(ids[24], 100, ofCreated);

		const names = await found();
		expect(names).toHaveLength(20);
		expect(names.slice(0, 2)).toEqual(['Yoghurt 34', 'Yoghurt 10']);
	});

	test("another person's log doesn't change the order", async () => {
		const ben = addUser(db);
		addYoghurt('Yoghurt, apple');
		await log(addYoghurt('Yoghurt, plain'), 100, ofCreated, ben);

		expect(await found()).toEqual(['Yoghurt, apple', 'Yoghurt, plain']);
		expect(await found('yog', ben)).toEqual(['Yoghurt, plain', 'Yoghurt, apple']);
	});

	test("leaves out a logged food that doesn't match the words", async () => {
		addYoghurt('Yoghurt, apple');
		await log(milk, 200, ofCreated);

		expect(await found()).toEqual(['Yoghurt, apple']);
	});

	test('tells apart foods with the same ID from different sources', async () => {
		// Each is the first of its source's table.
		const id = db
			.insert(offFoods)
			.values({ barcode: '1', name: 'Rice pudding', per: 'g' })
			.returning()
			.get().id;
		expect(id).toBe(rice);
		await log(id, 100, { source: 'off' });

		expect(await found('rice')).toEqual(['Rice pudding', 'Rice, boiled']);

		await log(rice, 100);
		expect(await found('rice')).toEqual(['Rice, boiled', 'Rice pudding']);
	});
});

describe('creating a food', () => {
	const label: Form = Object.entries({
		name: 'Sourdough',
		per: 'g',
		basis: 'serving',
		serving: '40',
		calories: '120',
		protein: '0',
		fat: '',
		'portion-name': '1 slice',
		'portion-amount': '40'
	});

	test('answers with the food, ready for an amount of it to be logged', async () => {
		const result = (await send('create', label)) as { food: { id: number } };

		expect(result.food).toMatchObject({
			source: 'created',
			name: 'Sourdough',
			calories: 300,
			protein: 0,
			fat: null,
			mine: true,
			portions: [{ name: '1 slice', multiplier: 0.4 }]
		});

		await send(
			'add',
			food(uuid(), result.food.id, 80, { day: YESTERDAY, meal: 'lunch', source: 'created' })
		);
		expect(entries(YESTERDAY)).toMatchObject([
			{ meal: 'lunch', name: 'Sourdough', calories: 240, createdFoodId: result.food.id }
		]);
	});

	test('is refused, with what is wrong, without a name', async () => {
		expect(await send('create', [['per', 'g']])).toMatchObject({
			status: 400,
			data: { problems: { name: expect.any(String) } }
		});
	});
});

test('the address can name a food to choose an amount of', async () => {
	expect((await open(`/add?food=cofid-${rice}`)).picked).toMatchObject({ name: 'Rice, boiled' });
	expect((await open('/add?food=cofid-999')).picked).toBeNull();
});

test('comes with the totals of the day being added to, to show beside it', async () => {
	await send('add', [
		['id', uuid()],
		['day', YESTERDAY],
		['meal', 'snacks'],
		['calories', '500']
	]);

	const { summary, day } = await open(`/add?day=${YESTERDAY}&meal=lunch`);

	expect(day).toBe(YESTERDAY);
	expect(summary.day).toBe(YESTERDAY);
	expect(summary.totals.calories.value).toBe(500);
	expect(summary.week.map((one) => one.calories)).toEqual([0, 0, 0, 0, 0, 500, 0]);
	expect((await open('/add')).summary.totals.calories.value).toBe(0);
});
