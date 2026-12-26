import { describe, expect, test } from 'vitest';
import { toFoods, toJson, type Cell } from './cofid.ts';

const proximateTitles = [
	'Food Code',
	'Food Name',
	'Group',
	'Energy (kcal) (kcal)',
	'Protein (g)',
	'Carbohydrate (g)',
	'Fat (g)',
	'Satd FA /100g FA (g)',
	'Satd FA /100g fd (g)',
	'Total sugars (g)',
	'NSP (g)',
	'AOAC fibre (g)',
	'Alcohol (g)'
];
// The second sheet has no title over its codes.
const inorganicTitles = [null, 'Food Name', 'Sodium (mg)'];

/** A sheet with CoFID's three header rows. */
const sheet = (titles: Cell[], ...rows: Cell[][]) => [titles, [], [], ...rows];

type Row = { code?: string; name?: string; group?: string; values?: Cell[]; sodium?: Cell };

function convert(...rows: Row[]) {
	const filled = rows.map((row, i) => ({
		code: `1-${i}`,
		name: `Food ${i}`,
		group: 'A',
		values: ['1', '2', '3', '4', '50', '5', '6', '7', '8', '9'] as Cell[],
		sodium: '0' as Cell,
		...row
	}));
	return toFoods(
		sheet(proximateTitles, ...filled.map((r) => [r.code, r.name, r.group, ...r.values])),
		sheet(inorganicTitles, ...filled.map((r) => [r.code, r.name, r.sodium]))
	);
}

test('takes each figure from its column', () => {
	const [food] = convert({ sodium: '240' });

	expect(food).toEqual({
		code: '1-0',
		name: 'Food 0',
		per: 'g',
		calories: 1,
		protein: 2,
		carbs: 3,
		fat: 4,
		saturatedFat: 5,
		sugar: 6,
		fibre: 8,
		salt: 0.6,
		alcohol: 9
	});
});

test('keeps a trace apart from N and a blank, and drops floating-point noise', () => {
	const values = ['4.5999999999999996', 'Tr', 'N', '', '50', null, '0', '7', 'N', 'Tr'];

	const [food] = convert({ values, sodium: 'Tr' });

	expect(food).toMatchObject({
		calories: 4.6,
		protein: 'Tr',
		carbs: null,
		fat: null,
		saturatedFat: null,
		sugar: 0,
		fibre: null,
		salt: 'Tr',
		alcohol: 'Tr'
	});
});

test.each(['N', '', null])('salt is unknown when sodium is %j', (sodium) => {
	expect(convert({ sodium })[0].salt).toBeNull();
});

test('stores alcoholic drinks per 100ml, and other drinks per 100g', () => {
	const foods = convert({ group: 'QA' }, { group: 'BA' });

	expect(foods.map((food) => food.per)).toEqual(['ml', 'g']);
});

describe('the code CoFID uses twice', () => {
	const aubergine = {
		code: '13-669',
		name: 'Aubergine, flesh and skin, roasted in rapeseed oil',
		sodium: '2'
	};
	const watercress = { code: '13-669', name: 'Watercress, raw', sodium: '37' };

	test.each([
		[aubergine, watercress],
		[watercress, aubergine]
	])('gives each food the same code of its own in any order', (first, second) => {
		const foods = convert(first, second);

		expect(Object.fromEntries(foods.map((food) => [food.code, food.salt]))).toEqual({
			'13-669-aubergine': 0.005,
			'13-669-watercress': 0.0925
		});
	});

	test('fails on any other shared code', () => {
		expect(() => convert({ code: '1-1' }, { code: '1-1' })).toThrow('1-1');
	});
});

test('writes JSON that reads back as the same foods', () => {
	const foods = convert({}, {});

	expect(JSON.parse(toJson(foods))).toEqual(foods);
});

test('alcohol is unknown when its cell is blank', () => {
	const values = ['1', '2', '3', '4', '50', '5', '6', '7', '8', null];

	expect(convert({ values })[0].alcohol).toBeNull();
});
