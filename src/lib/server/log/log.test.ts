import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { openDatabase, type Db } from '../db/index.ts';
import { createdFoods } from '../db/schema.ts';
import { addUser } from '../db/testing.ts';
import {
	addLogEntry,
	entriesBetween,
	entriesForDay,
	findEntry,
	removeEntry,
	updateEntry
} from './entries.ts';
import { totals } from './nutrition.ts';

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
		salt: { value: 1, incomplete: true }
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

test('nothing outside this module and the database uses the log table', () => {
	const inside = [join('lib', 'server', 'log'), join('lib', 'server', 'db')];
	const offenders = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(
		(path) =>
			/\.(ts|svelte)$/.test(path) &&
			!/\.test\.ts$/.test(path) &&
			!inside.some((folder) => path.startsWith(folder + sep)) &&
			/\blogEntries\b|\blog_entries\b/.test(readFileSync(join('src', path), 'utf8'))
	);

	expect(offenders).toEqual([]);
});
