import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { openDatabase, type Db } from '../db';
import { createdFoods, createdServings, offFixes, offFoods, offServings } from '../db/schema';
import { addUser as addUserTo } from '../db/testing';
import { loadCofidFoods } from './cofid';
import { searchFoods } from './search';
import type { FoodSource } from './sources';

let db: Db;

const addUser = () => addUserTo(db);

const names = (query: string, userId = 1) => searchFoods(db, userId, query).map((f) => f.name);

describe('CoFID', () => {
	beforeAll(() => {
		db = openDatabase(':memory:');
		loadCofidFoods(db);
	});

	afterAll(() => {
		db.$client.close();
	});

	test.each(['banan', 'banana', 'BANANAS'])('%s puts a plain banana first', (query) => {
		const found = names(query);

		expect(found[0]).toBe('Bananas, flesh only');
		expect(found).toEqual(
			expect.arrayContaining(['Banana bread, homemade', 'Banana split, homemade'])
		);
	});

	test.each(['milk', 'mil'])('%s puts everyday cows’ milk first', (query) => {
		expect(names(query).slice(0, 3).sort()).toEqual([
			'Milk, semi-skimmed, pasteurised, average',
			'Milk, skimmed, pasteurised, average',
			'Milk, whole, pasteurised, average'
		]);
	});

	test.each([
		['semi skimmed milk', 'Milk, semi-skimmed, pasteurised, average'],
		['milk SEMI skim', 'Milk, semi-skimmed, pasteurised, average'],
		['boiled egg', 'Eggs, chicken, whole, boiled'],
		['eggs boil', 'Eggs, chicken, whole, boiled'],
		['tomatoes', 'Tomatoes, standard, raw'],
		['strawberry', 'Strawberries, raw']
	])('%s finds %s', (query, name) => {
		expect(names(query)).toContain(name);
	});

	test.each(['', '  , ', 'banana zzz'])('%j finds nothing', (query) => {
		expect(names(query)).toEqual([]);
	});

	test('a result has its source, ID, basis, nutrition with unknowns and portions', () => {
		const [banana] = searchFoods(db, 1, 'banana');

		expect(banana).toEqual({
			source: 'cofid',
			id: expect.any(Number),
			name: 'Bananas, flesh only',
			per: 'g',
			calories: 81,
			protein: 1.2,
			carbs: 20.3,
			fat: 0.1,
			saturatedFat: 0.04,
			sugar: 18.1,
			fibre: 1.4,
			salt: 0,
			alcohol: 0,
			caffeine: null,
			portions: expect.arrayContaining([{ name: '1 medium banana', multiplier: 1.18 }])
		});
		expect(searchFoods(db, 1, 'ackee canned')[0]).toMatchObject({ fibre: null, portions: [] });
	});
});

describe('other sources', () => {
	beforeEach(() => {
		db = openDatabase(':memory:');
	});

	const addOatBar = () =>
		db
			.insert(offFoods)
			.values({ barcode: '1', name: 'Oat bar', per: 'g', calories: 450, sugar: 20 })
			.returning()
			.get().id;

	test('finds Open Food Facts and created foods, with their portions', () => {
		const userId = addUser();
		const offId = addOatBar();
		const createdId = db
			.insert(createdFoods)
			.values({ name: 'Oat smoothie', per: 'ml', calories: 60, createdBy: userId })
			.returning()
			.get().id;
		db.insert(offServings).values({ foodId: offId, name: '1 bar', multiplier: 0.4 }).run();
		db.insert(createdServings).values({ foodId: createdId, name: '1 glass', multiplier: 2 }).run();

		const found = searchFoods(db, userId, 'oat');

		expect(found).toMatchObject([
			{ source: 'off', id: offId, per: 'g', fibre: null, portions: [{ name: '1 bar' }] },
			{ source: 'created', id: createdId, per: 'ml', portions: [{ name: '1 glass' }] }
		]);
	});

	test.each(['pringles', 'pringles onion', 'sour cream'])(
		'%s finds a food by its brand, its name or both',
		(query) => {
			db.insert(offFoods)
				.values({ barcode: '2', brand: 'Pringles', name: 'Sour Cream & Onion', per: 'g' })
				.run();
			addOatBar();

			expect(searchFoods(db, 1, query)).toMatchObject([
				{ brand: 'Pringles', name: 'Sour Cream & Onion' }
			]);
		}
	);

	test('a food named just as typed comes before an average one', () => {
		const userId = addUser();
		for (const name of ['Soup, average', 'Soup']) {
			db.insert(createdFoods).values({ name, per: 'g', createdBy: userId }).run();
		}
		db.insert(createdFoods).values({ name: 'Soup, leek', per: 'g', createdBy: userId }).run();

		expect(names('soup')).toEqual(['Soup', 'Soup, average', 'Soup, leek']);
	});

	test('a fix shows only to the person who made it', () => {
		const [ann, ben] = [addUser(), addUser()];
		const foodId = addOatBar();
		db.insert(offFixes).values({ userId: ann, foodId, name: 'Flapjack', calories: 400 }).run();

		// What Ann didn't correct stays as it was.
		expect(searchFoods(db, ann, 'flapjack')).toMatchObject([
			{ name: 'Flapjack', calories: 400, sugar: 20, per: 'g' }
		]);
		expect(names('oat', ann)).toEqual([]);
		expect(searchFoods(db, ben, 'oat')).toMatchObject([{ name: 'Oat bar', calories: 450 }]);
		expect(names('flapjack', ben)).toEqual([]);
	});

	test('a new source is matched and ranked with the rest', () => {
		addOatBar();
		const unknown = {
			calories: null,
			protein: null,
			carbs: null,
			fat: null,
			saturatedFat: null,
			sugar: null,
			fibre: null,
			salt: null,
			alcohol: null,
			caffeine: null
		};
		const recipes: FoodSource = {
			name: 'recipe',
			foods: () => [{ id: 1, name: 'Oats', per: 'g', ...unknown }],
			portions: () => []
		};
		const off: FoodSource = {
			name: 'off',
			foods: () => [{ id: 1, name: 'Oat bar', per: 'g', ...unknown }],
			portions: () => []
		};

		const found = searchFoods(db, 1, 'oat', { sources: [off, recipes] });

		expect(found.map((f) => f.source)).toEqual(['recipe', 'off']);
	});
});
