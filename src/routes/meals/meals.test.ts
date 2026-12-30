import { isHttpError, isRedirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { render } from 'svelte/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Device } from '#lib/server/auth/testing.ts';
import { openDatabase, type Db } from '#lib/server/db/index.ts';
import {
	cofidFoods,
	createdFoods,
	offFixes,
	usdaFoods,
	offFoods,
	savedMealItems,
	savedMeals,
	users
} from '#lib/server/db/schema.ts';
import { addUser } from '#lib/server/db/testing.ts';
import { deleteFood, saveFix } from '#lib/server/foods/manage.ts';
import { foodSources } from '#lib/server/foods/sources.ts';
import { addLogEntry, entriesForDay, updateEntry } from '#lib/server/log/entries.ts';
import { deleteEntry } from '#lib/server/log/undo.ts';
import { listMeals, saveMeal, type SavedMeal } from '#lib/server/meals/index.ts';
import { undoToken } from '#lib/server/weight/undo.ts';
import type { Weight } from '#lib/server/weight/weights.ts';
import { actions as addActions } from '../add/+page.server.ts';
import { load as loadList } from '../foods/+page.server.ts';
import { actions as editActions, load as loadEdit } from './[id]/+page.server.ts';
import { actions as newActions, load as loadNew } from './new/+page.server.ts';
import NewPage from './new/+page.svelte';
import { typedFrom } from './typed.ts';

let db: Db;
let ann: number;
let ben: number;
let rice: number;
let bar: number;
let milk: number;

vi.mock(import('#lib/server/db/index.ts'), async (original) => ({
	...(await original()),
	getDb: () => db
}));

const TODAY = '2026-12-26';

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
	ben = addUser(db);
	vi.useFakeTimers({ now: new Date('2026-12-26T08:00:00Z') });
	rice = db
		.insert(cofidFoods)
		.values({ code: '1', name: 'Rice, boiled', per: 'g', calories: 130, protein: 3 })
		.returning()
		.get().id;
	bar = db
		.insert(offFoods)
		.values({ barcode: '1', name: 'Oat bar', per: 'g', calories: 400 })
		.returning()
		.get().id;
	milk = db
		.insert(createdFoods)
		.values({ name: 'Oat milk', per: 'ml', calories: 46, fat: 2 })
		.returning()
		.get().id;
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.useRealTimers();
	db.$client.close();
});

function event(userId: number, path: string, params = {}, form?: [string, string][]) {
	const made = new Device().event(path);
	made.locals.user = { id: userId, username: 'Ann', role: 'member' };
	Object.assign(made, { params });
	if (form) {
		const body = new URLSearchParams(form);
		Object.assign(made, { request: new Request(made.url, { method: 'POST', body }) });
	}
	return made as never;
}

/** What an action or load threw: a redirect's location, or an error's status. */
async function thrown(run: () => unknown) {
	try {
		return await run();
	} catch (error) {
		if (isRedirect(error)) return error.location;
		if (isHttpError(error)) return error.status;
		throw error;
	}
}

const food = (source: 'cofid' | 'usda' | 'off' | 'created', foodId: number, amount: number) => ({
	kind: 'food' as const,
	source,
	foodId,
	amount
});

const typed = (values: Record<string, unknown> = {}) => ({
	kind: 'typed' as const,
	name: 'Coffee',
	amount: null,
	amountUnit: null,
	calories: 30,
	protein: null,
	carbs: null,
	fat: null,
	saturatedFat: null,
	sugar: null,
	fibre: null,
	salt: null,
	alcohol: null,
	caffeine: null,
	isEstimate: false,
	entered: true,
	...values
});

const form = (name: string, items: unknown[]): [string, string][] => [
	['name', name],
	['items', JSON.stringify(items)]
];

const create = (items: unknown[], name = 'Usual breakfast', userId = ann) =>
	thrown(() =>
		newActions.default(event(userId, '/meals/new?meal=breakfast', {}, form(name, items)))
	);

const change = (id: number, items: unknown[], name = 'Usual', userId = ann) =>
	thrown(() => editActions.save(event(userId, `/meals/${id}`, { id: `${id}` }, form(name, items))));

const remove = (id: number, userId = ann) =>
	thrown(() => editActions.delete(event(userId, `/meals/${id}`, { id: `${id}` }, [])));

async function made(items: unknown[], userId = ann) {
	await create(items, 'Usual breakfast', userId);
	return listMeals(db, userId).at(-1)!;
}

/** The fields the list sends for one tap. */
const tap = (saved: SavedMeal): [string, string][] => [
	['day', TODAY],
	['meal', 'breakfast'],
	['saved', `${saved.id}`],
	...saved.items.map((item): [string, string] => ['from', `${item.id}`]),
	...saved.items.map((): [string, string] => ['id', crypto.randomUUID()])
];

const log = (fields: [string, string][], userId = ann) =>
	addActions.saved(event(userId, '/add', {}, fields));

const entries = (userId = ann) => entriesForDay(db, userId, TODAY);

describe('logging a saved meal', () => {
	test('adds an entry for each item, in order, and undo removes them all', async () => {
		const saved = await made([
			food('created', milk, 200),
			typed({ protein: 1 }),
			food('cofid', rice, 100)
		]);
		const fields = tap(saved);

		expect(await log(fields)).toBeUndefined();

		expect(entries()).toMatchObject([
			{ name: 'Oat milk', amount: 200, amountUnit: 'ml', calories: 92, protein: null, fat: 4 },
			{ name: 'Coffee', amount: null, calories: 30, protein: 1, carbs: null },
			{ name: 'Rice, boiled', calories: 130, cofidFoodId: rice, addedBy: 'person' }
		]);
		expect(entries()[1]).toMatchObject({
			cofidFoodId: null,
			offFoodId: null,
			createdFoodId: null
		});

		const ids = fields.filter(([name]) => name === 'id');
		await addActions.undo(event(ann, '/add', {}, ids));
		expect(entries()).toEqual([]);
	});

	test("uses the food as it is now, with the person's own fix and nobody else's", async () => {
		const hers = await made([food('off', bar, 50)]);
		const his = await made([food('off', bar, 50)], ben);
		db.insert(offFixes).values({ userId: ann, foodId: bar, name: 'My bar', calories: 300 }).run();

		await log(tap(hers));
		await log(tap(his), ben);

		expect(entries()).toMatchObject([{ name: 'My bar', calories: 150, offFoodId: bar }]);
		expect(entries(ben)).toMatchObject([{ name: 'Oat bar', calories: 200 }]);
	});

	test('changing the food or the meal leaves what was logged', async () => {
		const saved = await made([food('created', milk, 100)]);
		await log(tap(saved));
		const before = entries();

		db.update(createdFoods).set({ name: 'New', calories: 1 }).run();
		await change(saved.id, [typed()]);
		await remove(saved.id);

		expect(entries()).toEqual(before);
	});

	test('the same request twice stores each entry once, even once the meal is gone', async () => {
		const saved = await made([food('cofid', rice, 100), typed()]);
		const fields = tap(saved);

		expect(await log(fields)).toBeUndefined();
		await change(saved.id, [typed()]);
		expect(await log(fields)).toBeUndefined();
		await remove(saved.id);
		expect(await log(fields)).toBeUndefined();

		expect(entries()).toHaveLength(2);
	});

	test('saves nothing if one item cannot be logged, and says why', async () => {
		const saved = await made([typed(), food('cofid', rice, 100)]);
		db.delete(cofidFoods).where(eq(cofidFoods.id, rice)).run();

		expect(await log(tap(saved))).toMatchObject({
			status: 400,
			data: { message: 'A food in this meal no longer exists. Edit the meal to remove it.' }
		});
		expect(entries()).toEqual([]);
	});

	test('is refused when the meal has changed since the list was read', async () => {
		const saved = await made([typed()]);
		const stale = tap(saved);
		await change(saved.id, [typed(), typed()]);

		expect(await log(stale)).toMatchObject({ status: 400 });
		expect(entries()).toEqual([]);
	});

	test('still logs a created food that search no longer returns', async () => {
		const saved = await made([food('created', milk, 200)]);
		const created = foodSources.find((source) => source.name === 'created')!;
		vi.spyOn(created, 'foods').mockReturnValue([]);

		await log(tap(saved));

		expect(entries()).toMatchObject([
			{ name: 'Oat milk', calories: 92, fat: 4, createdFoodId: milk }
		]);
	});

	test('still logs a food its creator has deleted, for everyone who saved it', async () => {
		db.update(createdFoods).set({ createdBy: ben }).run();
		const hers = await made([food('created', milk, 200)]);
		const his = await made([food('created', milk, 100)], ben);

		expect(deleteFood(db, ben, milk)).toBe(true);

		expect(await log(tap(hers))).toBeUndefined();
		expect(await log(tap(his), ben)).toBeUndefined();
		expect(entries()).toMatchObject([{ name: 'Oat milk', calories: 92, createdFoodId: milk }]);
		expect(entries(ben)).toMatchObject([{ calories: 46, createdFoodId: milk }]);
	});

	test('logs a value the person has made unknown as unknown, for them alone', async () => {
		const hers = await made([food('off', bar, 50)]);
		const his = await made([food('off', bar, 50)], ben);
		const original = db.select().from(offFoods).get()!;
		saveFix(db, ann, bar, { ...original, calories: null });

		await log(tap(hers));
		await log(tap(his), ben);

		expect(entries()).toMatchObject([{ calories: null, offFoodId: bar }]);
		expect(entries(ben)).toMatchObject([{ calories: 200, offFoodId: bar }]);
	});
});

test('a USDA food is an item in a saved meal, and is logged with its link', async () => {
	const cheese = db
		.insert(usdaFoods)
		.values({ code: 'fndds-1', name: 'Cheese, Swiss', per: 'g', calories: 390 })
		.returning()
		.get().id;

	await log(tap(await made([food('usda', cheese, 50)])));

	expect(entries()).toMatchObject([
		{ name: 'Cheese, Swiss', calories: 195, usdaFoodId: cheese, cofidFoodId: null }
	]);
});

describe('making and changing a meal', () => {
	test.each([
		['no name', ' ', [typed()]],
		['no items', 'Usual', []],
		['typed values without calories', 'Usual', [typed({ calories: null })]],
		['a food that does not exist', 'Usual', [food('cofid', 999, 1)]],
		['an amount of zero', 'Usual', [food('created', 1, 0)]]
	])('%s is refused', async (_, name, items) => {
		expect(await create(items, name)).toMatchObject({ status: 400 });
		expect(listMeals(db, ann)).toEqual([]);
	});

	test('can be renamed, have its items changed, and be deleted', async () => {
		const saved = await made([food('cofid', rice, 100), typed()]);

		expect(await change(saved.id, [food('cofid', rice, 250)], 'Rice')).toBe('/foods?show=meals');
		expect(listMeals(db, ann)).toMatchObject([
			{ name: 'Rice', items: [{ kind: 'food', amount: 250 }] }
		]);

		await remove(saved.id);
		expect(listMeals(db, ann)).toEqual([]);
		expect(db.select().from(savedMealItems).all()).toEqual([]);
	});

	test.each([
		['Foods', '', '/foods?show=meals'],
		['Add food', 'day=2026-12-20&meal=lunch', '/add?day=2026-12-20&meal=lunch'],
		['Add food, before it has picked a meal', `day=${TODAY}`, `/add?day=${TODAY}`],
		['"Save as a meal" on Today', `day=${TODAY}&meal=lunch&from=today`, '/'],
		['"Save as a meal" on another day', 'day=2026-12-20&meal=lunch&from=today', '/?day=2026-12-20']
	])('opened from %s, closing, saving and deleting go back there', async (_, query, back) => {
		const at = (path: string, params = {}, fields?: [string, string][]) =>
			event(ann, `${path}${path.includes('?') ? '&' : '?'}${query}`, params, fields);
		const data = (await loadNew(at('/meals/new'))) as { back: string; keep: string };
		expect(data.back).toBe(back);
		const { body } = render(NewPage, { props: { data: data as never, form: null } });
		expect(body).toContain(`href="${back.replaceAll('&', '&amp;')}" class="button round`);
		// The form keeps where to go in its own address.
		expect(new URLSearchParams(data.keep).toString()).toBe(query);

		const fields = form('Usual', [typed()]);
		expect(await thrown(() => newActions.default(at('/meals/new', {}, fields)))).toBe(back);
		const params = { id: `${listMeals(db, ann)[0].id}` };
		const path = `/meals/${params.id}`;
		expect(await thrown(() => editActions.save(at(`${path}?/save`, params, fields)))).toBe(back);
		expect(await thrown(() => editActions.delete(at(`${path}?/delete`, params, [])))).toBe(back);
	});

	test('from Today it is filled with the entries, which do not change', async () => {
		const lunch = {
			userId: ann,
			day: TODAY,
			meal: 'lunch',
			addedBy: 'ai',
			isEstimate: true,
			amount: 80,
			amountUnit: 'g',
			calories: 200
		} as const;
		addLogEntry(db, { ...lunch, id: 'a', name: 'Rice, edited', cofidFoodId: rice });
		addLogEntry(db, {
			...lunch,
			id: 'b',
			name: 'Stew',
			calories: null,
			sugar: 3,
			salt: 1,
			caffeine: 9
		});
		updateEntry(db, ann, 'a', { nutrition: { calories: 999 } });
		const before = entries();

		const data = await loadNew(event(ann, `/meals/new?day=${TODAY}&meal=lunch&from=today`));
		const items = (data as { items: unknown[] }).items;
		const { body } = render(NewPage, { props: { data: data as never, form: null } });
		expect(body).toContain('Stew');

		expect(items).toMatchObject([
			{ kind: 'food', amount: 80, food: { name: 'Rice, boiled' } },
			{
				kind: 'typed',
				name: 'Stew',
				amount: 80,
				amountUnit: 'g',
				calories: null,
				sugar: 3,
				salt: 1,
				caffeine: 9,
				alcohol: null,
				isEstimate: true
			}
		]);
		const [first, second] = items as { food?: { id: number } }[];
		await create([food('cofid', first.food!.id, 80), second], 'Lunch');
		expect(entries()).toEqual(before);

		await log(tap(listMeals(db, ann)[0]));
		expect(entries().at(-1)).toMatchObject({
			name: 'Stew',
			calories: null,
			salt: 1,
			caffeine: 9,
			alcohol: null,
			isEstimate: true
		});
	});

	test('a new amount for a typed item scales only the values that were not typed', () => {
		const old = typed({
			amount: 100,
			amountUnit: 'g',
			calories: 200,
			protein: 10,
			salt: 1.234,
			alcohol: 3,
			caffeine: 40,
			entered: undefined
		});
		const fields = {
			...{ name: 'Coffee', amount: '200', calories: '250', protein: '10' },
			...{ alcohol: '3', caffeine: '95' }
		};

		expect(typedFrom({ ...fields, carbs: '', fat: '' }, old)).toMatchObject({
			amount: 200,
			calories: 250,
			protein: 20,
			carbs: null,
			salt: 2.468,
			alcohol: 6,
			caffeine: 95
		});
	});
});

test('with ounces on, a typed-in item keeps its amount unless it is typed over', () => {
	const old = typed({ amount: 100, amountUnit: 'ml', calories: 200 });
	const fields = {
		...{ name: 'Coffee', amount: '3.38', calories: '200', protein: '', carbs: '', fat: '' },
		...{ alcohol: '', caffeine: '' }
	};

	expect(typedFrom(fields, old, 'oz')).toMatchObject({ amount: 100, calories: 200 });
	expect(typedFrom({ ...fields, amount: '8' }, old, 'oz').amount).toBe(236.588);
});

test('a food with a brand has it in the editor, and in what the meal logs', async () => {
	db.update(offFoods).set({ brand: 'Oaties' }).run();
	const saved = await made([food('off', bar, 50)]);

	await log(tap(saved));
	expect(entries()).toMatchObject([{ name: 'Oaties Oat bar' }]);

	const data = await loadNew(event(ann, `/meals/new?day=${TODAY}&meal=breakfast&from=today`));
	const { body } = render(NewPage, { props: { data: data as never, form: null } });
	expect(body).toContain('>Oaties Oat bar<');
	expect(body).toContain('aria-label="Remove Oaties Oat bar"');
});

describe("another person's meal", () => {
	test('is not listed, opened, logged, changed or deleted', async () => {
		const saved = await made([typed()]);
		const before = listMeals(db, ann);

		expect(await loadList(event(ben, '/foods'))).toMatchObject({ meals: [] });
		expect(await thrown(() => loadEdit(event(ben, '/meals/1', { id: `${saved.id}` })))).toBe(404);
		expect(await log(tap(saved), ben)).toMatchObject({ status: 400 });
		expect(await change(saved.id, [typed()], 'Mine', ben)).toBe(404);
		expect(await remove(saved.id, ben)).toBe(404);

		expect(entries(ben)).toEqual([]);
		expect(listMeals(db, ann)).toEqual(before);
	});
});

test('removing a person deletes their saved meals', async () => {
	await made([food('created', milk, 100)]);

	db.delete(users).where(eq(users.id, ann)).run();

	expect(db.select().from(savedMeals).all()).toEqual([]);
	expect(db.select().from(savedMealItems).all()).toEqual([]);
});

describe('undoing a delete', () => {
	const at = (action: string, id: number, userId = ann, fields?: [string, string][]) =>
		event(userId, `/meals/${id}?/${action}`, { id: `${id}` }, fields ?? []);
	const gone = async (id: number, userId = ann) =>
		((await editActions.remove(at('remove', id, userId))) as { undo: string | null }).undo;
	const restore = (id: number, undo: string, userId = ann) =>
		editActions.restore(at('restore', id, userId, [['undo', undo]]));
	const refused = { status: 400, data: { message: "That can't be undone any more." } };

	const stored = () => ({
		meals: db.select().from(savedMeals).all(),
		items: db.select().from(savedMealItems).all()
	});

	const mixed = () =>
		made([
			food('cofid', rice, 100),
			typed({ protein: 1, amount: 5, amountUnit: 'g', isEstimate: true }),
			food('off', bar, 50),
			food('created', milk, 200),
			typed({ name: null })
		]);

	test('puts the same meal back, with its items, amounts and order, and twice is once', async () => {
		const saved = await mixed();
		db.update(savedMeals).set({ callId: 'call' }).run();
		const before = stored();

		const undo = (await gone(saved.id))!;
		expect(stored()).toEqual({ meals: [], items: [] });
		vi.advanceTimersByTime(60_000);

		expect(await restore(saved.id, undo)).toBeUndefined();
		expect(stored()).toEqual(before);
		expect(listMeals(db, ann)).toMatchObject([{ id: saved.id, name: 'Usual breakfast' }]);

		expect(await restore(saved.id, undo)).toBeUndefined();
		expect(stored()).toEqual(before);
	});

	test("leaves an item's link empty if its food has gone from the database", async () => {
		const saved = await mixed();
		const undo = (await gone(saved.id))!;
		db.delete(cofidFoods).where(eq(cofidFoods.id, rice)).run();

		expect(await restore(saved.id, undo)).toBeUndefined();

		const { items } = stored();
		expect(items).toHaveLength(5);
		expect(items[0]).toMatchObject({ kind: 'food', amount: 100, cofidFoodId: null });
		expect(items[2]).toMatchObject({ offFoodId: bar });
	});

	test('leaves out the call if another meal has been made with it since', async () => {
		const saved = await made([typed()]);
		db.update(savedMeals).set({ callId: 'call' }).run();
		const undo = (await gone(saved.id))!;
		saveMeal(db, ann, { name: 'Again', items: [typed()], callId: 'call' });

		expect(await restore(saved.id, undo)).toBeUndefined();

		expect(stored().meals).toMatchObject([
			{ id: saved.id, callId: null },
			{ name: 'Again', callId: 'call' }
		]);
	});

	test('restores nothing from a token that was changed, made up or given to someone else', async () => {
		const saved = await made([typed()]);
		const undo = (await gone(saved.id))!;
		const [body, signature] = undo.split('.');
		const other = { ...JSON.parse(Buffer.from(body, 'base64url').toString()), name: 'Mine' };
		const changed = `${Buffer.from(JSON.stringify(other)).toString('base64url')}.${signature}`;

		for (const token of [changed, body, 'made.up', '']) {
			expect(await restore(saved.id, token)).toMatchObject(refused);
		}
		expect(await restore(saved.id, undo, ben)).toMatchObject(refused);
		expect(stored()).toEqual({ meals: [], items: [] });
	});

	test('restores nothing from a token for a deleted food or weight', async () => {
		addLogEntry(db, {
			id: 'a',
			userId: ann,
			day: TODAY,
			meal: 'lunch',
			addedBy: 'person',
			isEstimate: false,
			calories: 1
		});
		const forFood = deleteEntry(db, ann, 'a')!;
		const forWeight = undoToken({ userId: ann, createdAt: new Date() } as Weight);

		for (const token of [forFood, forWeight]) {
			expect(await restore(1, token)).toMatchObject(refused);
		}
		expect(stored()).toEqual({ meals: [], items: [] });
	});

	test("deletes nothing of another person's, and offers no Undo", async () => {
		const saved = await made([typed()]);

		expect(await gone(saved.id, ben)).toBeNull();

		expect(listMeals(db, ann)).toHaveLength(1);
	});
});
