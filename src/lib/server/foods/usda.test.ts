import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { openDatabase, type Db } from '../db';
import { createdFoods, usdaFoods, usdaServings } from '../db/schema';
import { addUser } from '../db/testing';
import { loadCofidFoods } from './cofid';
import { searchFoods } from './search';
import { foodSources, type FoodSource } from './sources';
import { loadUsdaFoods, usdaData, type UsdaFood } from './usda';

const food: UsdaFood = {
	code: 'fndds-1',
	name: 'Toast',
	calories: 250,
	protein: 8,
	carbs: null,
	fat: 2,
	saturatedFat: 0,
	sugar: null,
	fibre: null,
	salt: 1,
	alcohol: null,
	caffeine: 0,
	portions: [{ name: '1 slice', grams: 30 }]
};

describe('the data file', () => {
	const of = (dataset: string) => usdaData.filter((f) => f.code.startsWith(`${dataset}-`));

	test('has every FNDDS food, and every Foundation food with a name of its own', () => {
		expect(of('fndds')).toHaveLength(5432);
		expect(of('foundation')).toHaveLength(424 - 23);
		expect(new Set(usdaData.map((f) => f.code)).size).toBe(usdaData.length);
		const names = new Set(of('fndds').map((f) => f.name.toLowerCase()));
		expect(of('foundation').filter((f) => names.has(f.name.toLowerCase()))).toEqual([]);
	});

	test('has alcohol and caffeine for FNDDS foods, and neither for Foundation ones', () => {
		const unknown = of('fndds').filter((f) => f.alcohol === null || f.caffeine === null);
		// The download gives it no nutrients at all.
		expect(unknown.map((f) => f.name)).toEqual(['Milk, human']);
		expect(of('foundation').filter((f) => f.alcohol !== null || f.caffeine !== null)).toEqual([]);
	});

	test('has no portion that is unspecified or weighs nothing', () => {
		const portions = usdaData.flatMap((f) => f.portions);

		expect(portions.filter((p) => p.name === 'Quantity not specified' || !(p.grams > 0))).toEqual(
			[]
		);
		expect(of('foundation').filter((f) => f.portions.length > 0)).toEqual([]);
	});
});

describe('loading', () => {
	let db: Db;

	beforeEach(() => {
		db = openDatabase(':memory:');
	});

	afterEach(() => {
		db.$client.close();
	});

	const everything = () => ({
		foods: db.select().from(usdaFoods).orderBy(usdaFoods.id).all(),
		servings: db.select().from(usdaServings).orderBy(usdaServings.id).all()
	});

	test('keeps unknown values as null, with portions as multipliers', () => {
		loadUsdaFoods(db, [food]);

		expect(everything().foods).toEqual([
			{
				id: 1,
				code: 'fndds-1',
				name: 'Toast',
				per: 'g',
				calories: 250,
				protein: 8,
				carbs: null,
				fat: 2,
				saturatedFat: 0,
				sugar: null,
				fibre: null,
				salt: 1,
				alcohol: null,
				caffeine: 0
			}
		]);
		expect(everything().servings).toMatchObject([{ name: '1 slice', multiplier: 0.3 }]);
	});

	test('loading all of it again changes no food, portion or ID', () => {
		loadUsdaFoods(db);
		const before = everything();

		loadUsdaFoods(db);

		expect(before.foods).toHaveLength(usdaData.length);
		expect(everything()).toEqual(before);
	});

	test('changed data updates a food where it is, and a missing one stays', () => {
		const gone = { ...food, code: 'fndds-2', name: 'Crumpet' };
		loadUsdaFoods(db, [food, gone]);
		const [first, second] = everything().foods;

		loadUsdaFoods(db, [
			{ ...food, name: 'Toast, white', carbs: 45, portions: [{ name: '1 loaf', grams: 800 }] }
		]);

		expect(everything().foods).toEqual([{ ...first, name: 'Toast, white', carbs: 45 }, second]);
		expect(everything().servings.map((s) => [s.foodId, s.name])).toEqual([
			[second.id, '1 slice'],
			[first.id, '1 loaf']
		]);
	});

	test('starting the app loads the foods without the network', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'macronaut-'));
		vi.stubEnv('DATABASE_PATH', join(dir, 'app.db'));
		vi.stubGlobal('fetch', () => Promise.reject(new Error('No network')));
		try {
			const { init } = await import('../../../hooks.server');

			await init();

			const { getDb } = await import('../db');
			expect(await getDb().$count(usdaFoods)).toBe(usdaData.length);
			getDb().$client.close();
		} finally {
			vi.unstubAllEnvs();
			vi.unstubAllGlobals();
			rmSync(dir, { recursive: true });
		}
	});
});

describe('search', () => {
	let db: Db;
	let userId: number;

	beforeAll(() => {
		db = openDatabase(':memory:');
		userId = addUser(db);
		loadCofidFoods(db);
		loadUsdaFoods(db);
		loadUsdaFoods(db, [
			{ ...food, code: 'fndds-99999991', name: 'Crème brûlée, women’s own' },
			{ ...food, code: 'fndds-99999992', name: "Farmers' berry pies" }
		]);
	});

	afterAll(() => {
		db.$client.close();
	});

	test('finds a USDA food with its household portions', () => {
		const [cheese] = searchFoods(db, userId, 'cheese swiss');

		expect(cheese).toMatchObject({ source: 'usda', name: 'Cheese, Swiss' });
		expect(cheese.portions).toContainEqual({ name: '1 cup, shredded', multiplier: 1.08 });
	});

	/** The same sources, made to read every food rather than narrow them by name. */
	const whole = foodSources.map((source): FoodSource => ({
		...source,
		foods: (db, userId) => source.foods(db, userId)
	}));

	test.each([
		'chicken',
		'chick',
		'c',
		'chicken breast',
		'berry',
		'berries',
		'pie',
		'pies',
		'cheeses',
		'tomatoes',
		'hummus',
		'creme brulee',
		'Crème',
		'womens',
		'farmers',
		'7up',
		'xylophone'
	])('narrowing in the database changes neither results nor order: %s', (query) => {
		const options = { loggedFirst: true, limit: 10_000 };

		expect(searchFoods(db, userId, query, options)).toEqual(
			searchFoods(db, userId, query, { ...options, sources: whole })
		);
	});

	test('a plural, an accent and an apostrophe are still matched', () => {
		const names = (query: string) => searchFoods(db, userId, query).map((f) => f.name);

		expect(names('creme brulee womens')).toEqual(['Crème brûlée, women’s own']);
		expect(names('farmers berries pie')).toEqual(["Farmers' berry pies"]);
	});

	test('a very long pasted text is searched like any other', () => {
		const names = (query: string) => searchFoods(db, userId, query).map((f) => f.name);

		expect(names('swiss cheese '.repeat(2000))).toContain('Cheese, Swiss');
		expect(names(`${'swiss cheese '.repeat(2000)} xylophone`)).toEqual([]);
		expect(names('a'.repeat(60_000))).toEqual([]);
	});

	test('looks up one food by its ID', () => {
		const id = db.insert(createdFoods).values({ name: 'Mine', per: 'g' }).returning().get().id;
		const usda = foodSources.find((source) => source.name === 'usda')!;
		const stored = db.select().from(usdaFoods).where(eq(usdaFoods.id, id)).get()!;

		expect(usda.food!(db, id)).toMatchObject({ id, name: stored.name });
		expect(usda.food!(db, 1_000_000)).toBeUndefined();
	});
});
