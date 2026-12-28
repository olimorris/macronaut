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

	test('only the first 200 characters of a serving size are read', () => {
		// The "ml" starts after them. Read, it would rule out grams and add "soup" to the name.
		const size = `1 cup${' '.repeat(195)}(240 ml) soup`;
		expect(read({ serving_size: size, serving_quantity: 240 }).portions).toEqual([
			{ name: '1 cup', multiplier: 2.4 }
		]);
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

describe('kilojoules typed in as calories', () => {
	// A yoghurt whose 229 "kcal" is really kilojoules.
	const yoghurt = {
		'energy-kcal_100g': 229,
		proteins_100g: 9.4,
		carbohydrates_100g: 3.75,
		fat_100g: 0
	};
	/** Macros that come to 100 kcal. */
	const hundred = { proteins_100g: 10, carbohydrates_100g: 15, fat_100g: 0 };
	const calories = (nutriments: object, per = '100g') =>
		read({ nutriments, nutrition_data_per: per }).calories;

	test('are converted, and the other values are kept', () => {
		const food = values(yoghurt);
		expect(food).toMatchObject({ protein: 9.4, carbs: 3.75, fat: 0, fibre: null });
		expect(food.calories).toBeCloseTo(54.7, 1);
	});

	test('are recognised with fibre counted in the macros', () => {
		// Without the 20 kcal of fibre, 251 would be over 6 times the sum.
		const food = {
			'energy-kcal_100g': 251,
			proteins_100g: 5,
			carbohydrates_100g: 5,
			fat_100g: 0,
			fiber_100g: 10
		};
		expect(calories(food)).toBeCloseTo(60, 0);
	});

	test.each([377, 460])('%s for macros of 100 is within the tolerance', (given) => {
		expect(calories({ ...hundred, 'energy-kcal_100g': given })).toBeCloseTo(given / 4.184);
	});

	test.each([100, 200, 300, 376, 461])('%s for macros of 100 is left as given', (given) => {
		expect(calories({ ...hundred, 'energy-kcal_100g': given })).toBe(given);
	});

	test.each(['proteins_100g', 'carbohydrates_100g', 'fat_100g'])(
		'nothing is converted without %s',
		(missing) => {
			expect(calories({ ...yoghurt, [missing]: undefined })).toBe(229);
		}
	);

	test('nothing is converted when the macros come to less than 10 kcal', () => {
		const small = { carbohydrates_100g: 0, fat_100g: 0 };
		expect(calories({ ...small, proteins_100g: 2.4, 'energy-kcal_100g': 40 })).toBe(40);
		expect(calories({ ...small, proteins_100g: 2.5, 'energy-kcal_100g': 42 })).toBeCloseTo(10, 0);
	});

	test.each([
		['alcohol in ml', 4.5, '100ml'],
		['alcohol in grams', 4.5, '100g'],
		['alcohol not given in ml', undefined, '100ml'],
		['a negative alcohol value in ml', -1, '100ml']
	])('nothing is converted with %s', (_, alcohol_100g, per) => {
		expect(calories({ ...yoghurt, alcohol_100g }, per)).toBe(229);
	});

	test('a drink with no alcohol is converted', () => {
		expect(calories({ ...yoghurt, alcohol_100g: 0 }, '100ml')).toBeCloseTo(54.7, 1);
	});

	test('a figure over 900 is converted if it fits, and unknown if it does not', () => {
		const biscuit = { proteins_100g: 7, carbohydrates_100g: 60, fat_100g: 23 };
		expect(calories({ ...biscuit, 'energy-kcal_100g': 2000 })).toBeCloseTo(478, 0);
		expect(calories({ ...biscuit, 'energy-kcal_100g': 3000 })).toBeNull();
	});
});
