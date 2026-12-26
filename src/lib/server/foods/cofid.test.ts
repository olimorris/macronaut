import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openDatabase, type Db } from '../db';
import { addLogEntry } from '../log/entries';
import { cofidFoods, cofidServings, logEntries } from '../db/schema';
import { addUser } from '../db/testing';
import { cofidData, cofidPortions, loadCofidFoods, type CofidFood } from './cofid';

let db: Db;

beforeEach(() => {
	db = openDatabase(':memory:');
});

afterEach(() => {
	db.$client.close();
});

const stored = (code: string) =>
	db.select().from(cofidFoods).where(eq(cofidFoods.code, code)).get()!;

const everything = () => ({
	foods: db.select().from(cofidFoods).orderBy(cofidFoods.id).all(),
	servings: db.select().from(cofidServings).orderBy(cofidServings.id).all()
});

const food: CofidFood = {
	code: '1-1',
	name: 'Toast',
	per: 'g',
	calories: 250,
	protein: 8,
	carbs: 45,
	fat: 2,
	saturatedFat: 'Tr',
	sugar: 3,
	fibre: null,
	salt: 1,
	alcohol: 'Tr'
};
const portion = {
	code: '1-1',
	food: 'Toast',
	name: '1 slice',
	grams: 30,
	source: 'https://example.com',
	quote: 'A slice weighs 30g'
};

test('the data has every CoFID food, with alcoholic drinks per 100ml', () => {
	expect(cofidData).toHaveLength(2887);
	expect(new Set(cofidData.map((f) => f.code)).size).toBe(2887);
	expect(cofidData.filter((f) => f.per === 'ml')).toHaveLength(31);
});

test('loads every food, including both that CoFID gave the code 13-669', () => {
	loadCofidFoods(db);

	expect(everything().foods).toHaveLength(2887);
	expect(stored('13-669-aubergine')).toMatchObject({
		name: 'Aubergine, flesh and skin, roasted in rapeseed oil',
		calories: 62,
		salt: 0.005
	});
	expect(stored('13-669-watercress')).toMatchObject({
		name: 'Watercress, raw',
		calories: 10,
		salt: 0.0925
	});
});

test('stores a trace as 0 and leaves an unknown as null', () => {
	loadCofidFoods(db, [food], []);

	expect(stored('1-1')).toMatchObject({
		saturatedFat: 0,
		fibre: null,
		alcohol: 0,
		caffeine: null
	});
});

test('loading again changes no food, portion or ID, and leaves log entries alone', () => {
	loadCofidFoods(db);
	const before = everything();
	const banana = stored('14-318');
	const userId = addUser(db);
	addLogEntry(db, {
		userId,
		day: '2026-12-26',
		meal: 'breakfast',
		addedBy: 'person',
		isEstimate: false,
		name: banana.name,
		amount: 118,
		amountUnit: 'g',
		calories: 95.6,
		cofidFoodId: banana.id
	});
	const entry = db.select().from(logEntries).get();

	loadCofidFoods(db);

	expect(everything()).toEqual(before);
	expect(db.select().from(logEntries).get()).toEqual(entry);
});

test('changed data updates foods and portions where they are, not log entries', () => {
	loadCofidFoods(db, [food], [portion]);
	const { id } = stored('1-1');
	const userId = addUser(db);
	addLogEntry(db, {
		userId,
		day: '2026-12-26',
		meal: 'breakfast',
		addedBy: 'person',
		isEstimate: false,
		name: 'Toast',
		amount: 30,
		amountUnit: 'g',
		calories: 75,
		cofidFoodId: id
	});
	const entry = db.select().from(logEntries).get();

	loadCofidFoods(
		db,
		[{ ...food, name: 'Toast, white', calories: 260, fibre: 2 }],
		[{ ...portion, grams: 35 }]
	);

	expect(everything().foods).toEqual([
		expect.objectContaining({ id, name: 'Toast, white', calories: 260, fibre: 2 })
	]);
	expect(everything().servings).toEqual([
		expect.objectContaining({ foodId: id, multiplier: 0.35 })
	]);
	expect(db.select().from(logEntries).get()).toEqual(entry);

	loadCofidFoods(db, [food], []);

	expect(everything().servings).toEqual([]);
});

test('every portion has a source, a weight and a food in the data', () => {
	const names = new Map(cofidData.map((f) => [f.code, f.name]));

	for (const p of cofidPortions) {
		expect(p.source, p.food).toMatch(/^https:\/\//);
		expect(p.quote.trim(), p.food).not.toBe('');
		expect(p.grams, p.food).toBeGreaterThan(0);
		expect(names.get(p.code), p.name).toBe(p.food);
	}
});

test('a medium banana without its skin weighs 118g', () => {
	expect(cofidPortions).toContainEqual(
		expect.objectContaining({ food: 'Bananas, flesh only', name: '1 medium banana', grams: 118 })
	);
});

test('starting the app on an empty database loads the foods without the network', async () => {
	const dir = mkdtempSync(join(tmpdir(), 'macronaut-'));
	vi.stubEnv('DATABASE_PATH', join(dir, 'app.db'));
	vi.stubGlobal('fetch', () => Promise.reject(new Error('No network')));
	try {
		const { init } = await import('../../../hooks.server');

		await init();

		const { getDb } = await import('../db');
		expect(await getDb().$count(cofidFoods)).toBe(2887);
		getDb().$client.close();
	} finally {
		vi.unstubAllEnvs();
		vi.unstubAllGlobals();
		rmSync(dir, { recursive: true });
	}
});
