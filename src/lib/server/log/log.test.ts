import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { removePerson } from '../auth/people.ts';
import { openDatabase, type Db } from '../db/index.ts';
import { completeDays, createdFoods, recipes } from '../db/schema.ts';
import { addUser } from '../db/testing.ts';
import { undoToken } from '../weight/undo.ts';
import { isMarkedComplete, setMarkedComplete } from './complete.ts';
import {
	addLogEntry,
	copyEntries,
	entriesBetween,
	entriesForDay,
	findEntry,
	latestAmount,
	removeEntry,
	updateEntry
} from './entries.ts';
import { totals } from './nutrition.ts';
import { deleteEntry, undoDelete } from './undo.ts';

let db: Db;
let ann: number;

beforeEach(() => {
	db = openDatabase(':memory:');
	ann = addUser(db);
});

afterEach(() => {
	db.$client.close();
});

const DAY = '2026-12-26';

/** Adds an entry of 100 g with fibre and salt unknown, and returns its ID. */
function add(userId: number, values: Partial<Parameters<typeof addLogEntry>[1]> = {}) {
	const id = crypto.randomUUID();
	addLogEntry(db, {
		id,
		userId,
		day: DAY,
		meal: 'lunch',
		addedBy: 'person',
		isEstimate: false,
		name: 'Oat bar',
		amount: 100,
		amountUnit: 'g',
		calories: 400,
		protein: 10,
		carbs: 60,
		fat: 12,
		saturatedFat: 4,
		sugar: 0,
		...values
	});
	return id;
}

const entry = (id: string) => findEntry(db, ann, id)!;

test('each total adds the known values, and says when one of them is unknown', () => {
	add(ann);
	add(ann, {
		calories: null,
		protein: null,
		carbs: null,
		fat: null,
		saturatedFat: null,
		sugar: null,
		fibre: 3,
		salt: 1
	});

	expect(totals(entriesForDay(db, ann, DAY))).toEqual({
		calories: { value: 400, incomplete: true },
		protein: { value: 10, incomplete: true },
		carbs: { value: 60, incomplete: true },
		fat: { value: 12, incomplete: true },
		saturatedFat: { value: 4, incomplete: true },
		sugar: { value: 0, incomplete: true },
		fibre: { value: 3, incomplete: true },
		salt: { value: 1, incomplete: true },
		alcohol: { value: 0, incomplete: true },
		caffeine: { value: 0, incomplete: true }
	});
});

test('a total with every value known is complete, even when it is zero', () => {
	add(ann, { fibre: 0, salt: 0 });

	const { sugar, fibre } = totals(entriesForDay(db, ann, DAY));

	expect(sugar).toEqual({ value: 0, incomplete: false });
	expect(fibre).toEqual({ value: 0, incomplete: false });
});

describe('changing an entry', () => {
	test('a new amount scales the known values and leaves unknown ones unknown', () => {
		const id = add(ann);

		updateEntry(db, ann, id, { amount: 150 });

		expect(entry(id)).toMatchObject({
			amount: 150,
			calories: 600,
			protein: 15,
			carbs: 90,
			fat: 18,
			saturatedFat: 6,
			sugar: 0,
			fibre: null,
			salt: null
		});
	});

	test('values typed with a new amount are saved as typed, and the rest scale', () => {
		const id = add(ann);

		updateEntry(db, ann, id, { amount: 50, nutrition: { calories: 333, fibre: 2, fat: null } });

		expect(entry(id)).toMatchObject({ calories: 333, fibre: 2, fat: null, protein: 5 });
	});

	test('neither other entries nor the source food change', () => {
		const food = db
			.insert(createdFoods)
			.values({ name: 'Oat bar', per: 'g', calories: 400, createdBy: ann })
			.returning()
			.get();
		const changed = add(ann, { createdFoodId: food.id });
		const other = add(ann, { createdFoodId: food.id });
		const before = entry(other);

		updateEntry(db, ann, changed, { amount: 250, meal: 'dinner', nutrition: { protein: 99 } });

		expect(entry(other)).toEqual(before);
		expect(db.select().from(createdFoods).all()).toEqual([food]);
		expect(entry(changed)).toMatchObject({ meal: 'dinner', createdFoodId: food.id });
	});

	test('removing one leaves the others', () => {
		const [gone, kept] = [add(ann), add(ann)];

		expect(removeEntry(db, ann, gone)).toBe(true);

		expect(entriesForDay(db, ann, DAY).map((e) => e.id)).toEqual([kept]);
	});
});

describe('moving an entry to another meal', () => {
	const names = (meal: string) =>
		entriesForDay(db, ann, DAY)
			.filter((entry) => entry.meal === meal)
			.map(({ name }) => name);
	const ids = (meal: string) =>
		entriesForDay(db, ann, DAY)
			.filter((entry) => entry.meal === meal)
			.map(({ id }) => id);
	const at = (minute: number) => new Date(Date.UTC(2026, 11, 26, 8, minute));

	test('puts it at the end, before what is added later, whenever it was added', () => {
		const early = add(ann, { name: 'Early', createdAt: at(0) });
		add(ann, { name: 'Soup', meal: 'dinner', createdAt: at(1) });
		// Added while the server's clock was fast.
		add(ann, { name: 'Ahead', meal: 'dinner', createdAt: new Date(Date.now() + 60_000) });

		updateEntry(db, ann, early, { meal: 'dinner' });

		expect(names('dinner')).toEqual(['Soup', 'Ahead', 'Early']);
		add(ann, { name: 'Later', meal: 'dinner', createdAt: new Date(Date.now() + 120_000) });
		expect(names('dinner')).toEqual(['Soup', 'Ahead', 'Early', 'Later']);
	});

	test.each([0, 1, 2, 3])('undone, number %i of four goes back to its place', (index) => {
		// The middle two were added in one go, such as from a saved meal, so they share a moment.
		for (const [name, minute] of [
			['A', 0],
			['B', 1],
			['C', 1],
			['D', 2]
		] as const) {
			add(ann, { name, createdAt: at(minute) });
		}
		const order = ids('lunch');

		updateEntry(db, ann, order[index], { meal: 'dinner' });
		updateEntry(db, ann, order[index], { meal: 'lunch', order });

		expect(names('lunch')).toEqual(['A', 'B', 'C', 'D']);
		// And again, now that some have places.
		updateEntry(db, ann, order[1], { meal: 'dinner' });
		updateEntry(db, ann, order[1], { meal: 'lunch', order });
		expect(names('lunch')).toEqual(['A', 'B', 'C', 'D']);
	});

	test('undone, it finds its place among whatever has changed since', () => {
		for (const [name, minute] of [
			['A', 0],
			['B', 1],
			['C', 2]
		] as const) {
			add(ann, { name, createdAt: at(minute) });
		}
		const order = ids('lunch');
		updateEntry(db, ann, order[1], { meal: 'dinner' });
		removeEntry(db, ann, order[0]);
		add(ann, { name: 'D', createdAt: at(3) });

		updateEntry(db, ann, order[1], { meal: 'lunch', order });

		expect(names('lunch')).toEqual(['B', 'C', 'D']);
	});

	test('changes neither the amount last logged nor the place of a copy', () => {
		const soup = db.insert(createdFoods).values({ name: 'Soup', per: 'g' }).returning().get().id;
		const first = add(ann, { name: 'First', createdFoodId: soup, amount: 100, createdAt: at(0) });
		add(ann, { name: 'Second', createdFoodId: soup, amount: 200, createdAt: at(1) });

		updateEntry(db, ann, first, { meal: 'dinner' });

		const asked = { column: 'createdFoodId', foodId: soup, unit: 'g' } as const;
		expect(latestAmount(db, ann, asked)).toBe(200);
		const id = crypto.randomUUID();
		copyEntries(db, ann, { day: '2026-12-27', meal: 'dinner', copies: [{ id, from: first }] });
		expect(entry(id).place).toBeNull();
	});
});

describe('undoing a delete', () => {
	const ids = () => entriesForDay(db, ann, DAY).map(({ id }) => id);

	test('restores everything about it, among others added at the same moment', () => {
		const createdAt = new Date('2026-12-26T08:00:00.123Z');
		const food = db
			.insert(createdFoods)
			.values({ name: 'Oat bar', per: 'g', createdBy: ann })
			.returning()
			.get();
		const values = { createdAt, createdFoodId: food.id, addedBy: 'ai', isEstimate: true } as const;
		const all = [add(ann, { createdAt }), add(ann, { ...values, caffeine: 3 }), add(ann, values)];

		for (const id of all) {
			const before = entry(id);
			const token = deleteEntry(db, ann, id)!;
			expect(ids()).not.toContain(id);

			expect(undoDelete(db, ann, token)).toBe(true);
			// Pressed twice.
			expect(undoDelete(db, ann, token)).toBe(true);

			expect({ ...entry(id), place: null }).toEqual({ ...before, place: null });
			expect(ids()).toEqual(all);
		}
		const next = add(ann);
		expect(ids()).toEqual([...all, next]);
	});

	test('leaves one that is there again as it is now', () => {
		const id = add(ann);
		const token = deleteEntry(db, ann, id)!;
		undoDelete(db, ann, token);
		updateEntry(db, ann, id, { meal: 'dinner', amount: 50 });
		const changed = entry(id);

		expect(undoDelete(db, ann, token)).toBe(true);

		expect(entry(id)).toEqual(changed);
	});

	test('drops the link to a food that has gone since, and still restores it', () => {
		const recipe = db
			.insert(recipes)
			.values({ name: 'Stew', portions: 2, createdBy: ann })
			.returning()
			.get();
		const id = add(ann, { recipeId: recipe.id });
		const token = deleteEntry(db, ann, id)!;
		db.delete(recipes).run();

		expect(undoDelete(db, ann, token)).toBe(true);

		expect(entry(id)).toMatchObject({ recipeId: null, calories: 400 });
	});

	test('refuses anyone else, and anything changed, made up or for another kind of thing', () => {
		const token = deleteEntry(db, ann, add(ann))!;
		const [body, signature] = token.split('.');
		const read = JSON.parse(Buffer.from(body, 'base64url').toString());
		const changed = Buffer.from(JSON.stringify({ ...read, calories: 1 })).toString('base64url');
		const weight = undoToken({ ...read, kg: 80 });
		const ben = addUser(db);

		expect(undoDelete(db, ben, token)).toBe(false);
		for (const bad of [`${changed}.${signature}`, body, `${body}.`, '', 'null', weight]) {
			expect(undoDelete(db, ann, bad), bad).toBe(false);
		}

		expect(ids()).toEqual([]);
		expect(entriesForDay(db, ben, DAY)).toEqual([]);
	});

	test("nobody can delete someone else's", () => {
		const id = add(ann);

		expect(deleteEntry(db, addUser(db), id)).toBeUndefined();

		expect(ids()).toEqual([id]);
	});
});

describe('the amount last logged of a food', () => {
	let soup: number;

	beforeEach(() => {
		soup = db.insert(createdFoods).values({ name: 'Soup', per: 'g' }).returning().get().id;
	});

	const last = (userId = ann, unit: 'g' | 'ml' = 'g') =>
		latestAmount(db, userId, { column: 'createdFoodId', foodId: soup, unit });

	const log = (amount: number, values: Parameters<typeof add>[1] = {}, userId = ann) =>
		add(userId, { createdFoodId: soup, amount, ...values });

	test('is from the entry added last, at any meal and on any day', () => {
		expect(last()).toBeUndefined();
		log(300, { createdAt: new Date('2026-12-20T12:00:00Z') });
		log(150, { meal: 'dinner', day: '2026-12-01', createdAt: new Date('2026-12-21T12:00:00Z') });
		log(500, { createdAt: new Date('2026-12-19T12:00:00Z') });
		add(ann, { amount: 999 });

		expect(last()).toBe(150);
	});

	test('two added in the same moment are told apart by their order', () => {
		const createdAt = new Date();
		log(100, { createdAt });
		log(200, { createdAt });

		expect(last()).toBe(200);
	});

	test("never comes from another person's entries", () => {
		const ben = addUser(db);
		log(250, {}, ben);
		expect(last()).toBeUndefined();

		log(100);
		log(400, {}, ben);
		expect(last()).toBe(100);
	});

	test('ignores amounts in another unit', () => {
		log(330, { amountUnit: 'ml' });
		expect(last()).toBeUndefined();
		expect(last(ann, 'ml')).toBe(330);
	});
});

test("someone else's entry can't be read, changed or removed, even with its ID", () => {
	const ben = addUser(db);
	const id = add(ann);
	const before = entry(id);

	expect(findEntry(db, ben, id)).toBeUndefined();
	expect(entriesBetween(db, ben, '2000-01-01', '2100-01-01')).toEqual([]);
	expect(updateEntry(db, ben, id, { amount: 1, meal: 'dinner' })).toBe(false);
	expect(removeEntry(db, ben, id)).toBe(false);
	expect(entry(id)).toEqual(before);
});

describe('marking a day complete', () => {
	test('sets the state asked for, however many times it is asked', () => {
		for (const complete of [true, true, false, false, true]) {
			setMarkedComplete(db, ann, DAY, complete);
			expect(isMarkedComplete(db, ann, DAY)).toBe(complete);
		}
		expect(isMarkedComplete(db, ann, '2026-12-25')).toBe(false);
	});

	test("never shows on or changes someone else's day", () => {
		const ben = addUser(db);
		setMarkedComplete(db, ann, DAY, true);
		expect(isMarkedComplete(db, ben, DAY)).toBe(false);

		setMarkedComplete(db, ben, DAY, false);
		expect(isMarkedComplete(db, ann, DAY)).toBe(true);
	});

	test("deleting an account deletes its marks and nobody else's", () => {
		const ben = addUser(db);
		setMarkedComplete(db, ann, DAY, true);
		setMarkedComplete(db, ben, DAY, true);

		expect(removePerson(db, ann, ben)).toBe('removed');

		expect(db.select().from(completeDays).all()).toEqual([{ userId: ann, day: DAY }]);
	});
});

test('nothing outside this module and the database uses its tables', () => {
	const inside = [join('lib', 'server', 'log'), join('lib', 'server', 'db')];
	const offenders = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(
		(path) =>
			/\.(ts|svelte)$/.test(path) &&
			!/\.test\.ts$/.test(path) &&
			!inside.some((folder) => path.startsWith(folder + sep)) &&
			/\b(logEntries|log_entries|completeDays|complete_days)\b/.test(
				readFileSync(join('src', path), 'utf8')
			)
	);

	expect(offenders).toEqual([]);
});
