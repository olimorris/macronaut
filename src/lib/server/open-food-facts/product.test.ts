import { describe, expect, test } from 'vitest';
import { readProduct } from './product.ts';
import beans from './responses/beans.json';
import cola from './responses/cola.json';
import upcE from './responses/upc-e.json';

const read = (fields: object) => readProduct({ product_name: 'Beans', ...fields })!;
const values = (nutriments: object) => read({ nutriments });

test('a real product becomes a food', () => {
	expect(readProduct(beans.product)).toEqual({
		name: 'In a rich tomato sauce',
		brand: 'HEINZ BEANZ',
		per: 'g',
		calories: 81.5,
		protein: 4.8,
		carbs: 15.5,
		fat: 0.4,
		saturatedFat: 0.05,
		sugar: 4.3,
		fibre: 3.9,
		salt: 0.6,
		alcohol: null,
		caffeine: null,
		portions: [
			{ name: '1 portion', multiplier: 2 },
			{ name: 'Half pack', multiplier: 1 }
		]
	});
});

test.each([
	[' Pringles , Kellogg’s', 'Pringles'],
	[undefined, ''],
	[['Pringles'], '']
])('of the brands %j, the brand is %j', (brands, brand) => {
	expect(read({ brands }).brand).toBe(brand);
});

test('a value the data leaves out is unknown, and a zero stays zero', () => {
	const { fibre, sugar } = readProduct(cola.product)!;
	expect({ fibre, sugar }).toEqual({ fibre: null, sugar: 0 });
	expect(values({ proteins_100g: '', fat_100g: null, salt_100g: 'lots' })).toMatchObject({
		calories: null,
		protein: null,
		fat: null,
		salt: null
	});
	expect(read({ nutriments: undefined }).calories).toBeNull();
});

test.each([
	['a negative number', { fat_100g: -1 }, 'fat'],
	['more than 100 g in 100', { sugars_100g: 100.1 }, 'sugar'],
	['more than 900 kcal in 100', { 'energy-kcal_100g': 901 }, 'calories']
])('%s is unknown, and the other values are kept', (_, wrong, nutrient) => {
	expect(values({ proteins_100g: 5, ...wrong })).toMatchObject({ protein: 5, [nutrient]: null });
});

test('values at the limits are kept', () => {
	expect(values({ 'energy-kcal_100g': 900, fat_100g: 100 })).toMatchObject({
		calories: 900,
		fat: 100
	});
});

test.each([
	['no name', {}],
	['a blank name', { product_name: ' ', product_name_en: '' }]
])('a product with %s is no use', (_, fields) => {
	expect(readProduct(fields)).toBeNull();
});

test.each([
	['said to be per 100 ml', { nutrition_data_per: '100ml' }, 'ml'],
	// Open Food Facts says "100g" for a drink when nobody has said otherwise.
	[
		'sold in millilitres',
		{ nutrition_data_per: '100g', product_quantity: 500, product_quantity_unit: 'ml' },
		'ml'
	],
	['with nothing to go on', {}, 'g']
])('a product %s', (_, fields, per) => {
	expect(read(fields).per).toBe(per);
});

describe('portions', () => {
	const serving = (serving_size: string, serving_quantity: unknown, unit = 'g') =>
		read({ serving_size, serving_quantity, serving_quantity_unit: unit }).portions;

	test.each([
		['1 can (330 ml)', 330, 'ml', '1 can'],
		['2 biscuits, 25g', 25, 'g', '2 biscuits'],
		['1/2 can (207.5 g)', '207.5', 'g', '1/2 can'],
		['12 fl oz (355 ml)', 355, 'ml', '12 fl oz'],
		['330ml', 330, 'ml', '1 serving'],
		['250 ml   (5x250ml)', 250, 'ml', '1 serving'],
		['1 portion of 30 g', 30, 'g', '1 serving'],
		['', 30, 'g', '1 serving']
	])('a serving of "%s"', (size, quantity, unit, name) => {
		expect(serving(size, quantity, unit)).toEqual([{ name, multiplier: Number(quantity) / 100 }]);
	});

	test('a pack can be eaten whole or by half', () => {
		expect(read({ product_quantity: 415, product_quantity_unit: 'g' }).portions).toEqual([
			{ name: 'Half pack', multiplier: 2.075 },
			{ name: 'Whole pack', multiplier: 4.15 }
		]);
	});

	test("an amount in the other unit isn't used, because it can't be converted", () => {
		// The pack of this can of Coke is wrongly given as 100 g.
		expect(readProduct(upcE.product)).toMatchObject({
			per: 'ml',
			portions: [{ name: '12 fl oz', multiplier: 3.55 }]
		});
	});

	test.each(['kg', 'l', 'cl', 'oz'])("an amount in %s isn't taken for grams", (unit) => {
		const fields = {
			serving_size: '1 bowl (30 g)',
			serving_quantity: 1,
			serving_quantity_unit: unit,
			product_quantity: 2,
			product_quantity_unit: unit
		};
		expect(read(fields).portions).toEqual([]);
	});

	test('an amount with no unit is in the one the food is measured in', () => {
		expect(read({ nutrition_data_per: '100ml', product_quantity: 500 }).portions).toEqual([
			{ name: 'Half pack', multiplier: 2.5 },
			{ name: 'Whole pack', multiplier: 5 }
		]);
	});

	test.each([
		['nothing', {}],
		['only words', { serving_size: '1 bowl' }],
		['zero', { serving_quantity: 0, product_quantity: 0 }],
		['the 100 g every food has', { serving_size: '100 g', serving_quantity: 100 }]
	])('%s gives none', (_, fields) => {
		expect(read(fields).portions).toEqual([]);
	});
});

describe('alcohol and caffeine', () => {
	const drink = (nutriments: object, per = '100ml') => {
		const { alcohol, caffeine } = read({ nutriments, nutrition_data_per: per });
		return { alcohol, caffeine };
	};

	test('for a drink in ml, percent by volume becomes grams, and grams of caffeine become mg', () => {
		expect(drink({ alcohol_100g: 5 })).toEqual({ alcohol: 3.945, caffeine: null });
		expect(drink({ caffeine_100g: 0.032 })).toEqual({ alcohol: null, caffeine: 32 });
		expect(drink({ alcohol_100g: 0, caffeine_100g: '0' })).toEqual({ alcohol: 0, caffeine: 0 });
	});

	test('for one in grams, only no alcohol is known, and caffeine is converted all the same', () => {
		expect(drink({ alcohol_100g: 5, caffeine_100g: 0.032 }, '100g')).toEqual({
			alcohol: null,
			caffeine: 32
		});
		expect(drink({ alcohol_100g: 0 }, '100g').alcohol).toBe(0);
	});

	test.each([-1, 100.1, 'strong', null])('%j is unknown', (wrong) => {
		expect(drink({ alcohol_100g: wrong, caffeine_100g: wrong })).toEqual({
			alcohol: null,
			caffeine: null
		});
	});
});
