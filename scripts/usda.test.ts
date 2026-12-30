import { deflateRawSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { readDownloads, toFoods, toJson, unzip, type DownloadFood } from './usda.ts';

const nutrients = (values: Record<string, number>) =>
	Object.entries(values).map(([number, amount]) => ({ nutrient: { number }, amount }));

const survey = (description: string, values: Record<string, number> = {}, code = '1') => ({
	description,
	foodCode: code,
	foodNutrients: nutrients(values)
});
const foundation = (description: string, values: Record<string, number> = {}, ndb = 1) => ({
	description,
	ndbNumber: ndb,
	foodNutrients: nutrients(values)
});

const one = (values: Record<string, number>) =>
	toFoods({ survey: [], foundation: [foundation('Food', values)] })[0];

test.each([
	['is the figure less fibre', { '205': 31.1, '291': 0.5 }, 30.6],
	['reads the other fibre figure', { '205': 10, '293': 4 }, 6],
	['is never below 0', { '205': 2, '291': 2.5 }, 0],
	['is 0 for a figure below 0', { '205': -0.4 }, 0],
	['stays 0 without a fibre figure', { '205': 0 }, 0],
	['is unknown without a fibre figure', { '205': 3.4 }, null],
	['is unknown without the figure', { '291': 2 }, null]
])('carbs: %s', (_, values: Record<string, number>, carbs) => {
	expect(one(values).carbs).toBe(carbs);
});

test('a value missing from the download is null, never 0', () => {
	expect(one({})).toEqual({
		code: 'foundation-1',
		name: 'Food',
		calories: null,
		protein: null,
		carbs: null,
		fat: null,
		saturatedFat: null,
		sugar: null,
		fibre: null,
		salt: null,
		alcohol: null,
		caffeine: null,
		portions: []
	});
});

test('takes each figure from its number, with sodium turned into salt', () => {
	const values = { '203': 1, '204': 2, '606': 3, '269': 4, '291': 5, '307': 240, '221': 6 };

	expect(one({ ...values, '262': 7 })).toMatchObject({
		protein: 1,
		fat: 2,
		saturatedFat: 3,
		sugar: 4,
		fibre: 5,
		salt: 0.6,
		alcohol: 6,
		caffeine: 7
	});
	expect(one({ '269.3': 8 }).sugar).toBe(8);
});

test.each([
	[{ '208': 1, '958': 2, '957': 3 }, 1],
	[{ '958': 2, '957': 3 }, 2],
	[{ '957': 3 }, 3]
])('calories are Energy, then specific factors, then general ones: %j', (values, calories) => {
	expect(one(values as unknown as Record<string, number>).calories).toBe(calories);
});

test("keeps FNDDS's portions in its order, without the unspecified and the weightless", () => {
	const portion = (portionDescription: string, gramWeight: number, sequenceNumber: number) => ({
		portionDescription,
		gramWeight,
		sequenceNumber
	});
	const food: DownloadFood = {
		...survey('Milk'),
		foodPortions: [
			portion('1 fl oz', 30.5, 2),
			portion('Quantity not specified', 244, 3),
			portion('Guideline amount', 0, 4),
			portion('1 cup', 244, 1)
		]
	};

	expect(toFoods({ survey: [food], foundation: [] })[0].portions).toEqual([
		{ name: '1 cup', grams: 244 },
		{ name: '1 fl oz', grams: 30.5 }
	]);
});

test('drops a Foundation food with the name of an FNDDS food, ignoring case', () => {
	const foods = toFoods({
		survey: [survey('Cheese, Swiss', {}, '14109010')],
		foundation: [
			foundation('Cheese, swiss', {}, 1040),
			foundation('Cheese, swiss, low fat', {}, 1041)
		]
	});

	expect(foods.map((food) => [food.code, food.name])).toEqual([
		['fndds-14109010', 'Cheese, Swiss'],
		['foundation-1041', 'Cheese, swiss, low fat']
	]);
});

test('refuses two foods with one code', () => {
	const twice = [foundation('One'), foundation('Two')];

	expect(() => toFoods({ survey: [], foundation: twice })).toThrow('foundation-1');
});

test('writes the same file whatever order the download lists its foods in', () => {
	const foods = [survey('B', {}, '2'), survey('A', {}, '1')];
	const written = (list: DownloadFood[]) => toJson(toFoods({ survey: list, foundation: [] }));

	expect(written(foods)).toBe(written(foods.toReversed()));
	expect(JSON.parse(written(foods))).toHaveLength(2);
});

/** A zip of one file, with only the parts that `unzip` reads. */
function zip(text: string) {
	const data = deflateRawSync(text);
	const local = Buffer.alloc(30);
	const entry = Buffer.alloc(46);
	entry.writeUInt16LE(8, 10);
	entry.writeUInt32LE(data.length, 20);
	const end = Buffer.alloc(22);
	end.write('PK\x05\x06', 'latin1');
	end.writeUInt16LE(1, 10);
	end.writeUInt32LE(local.length + data.length, 16);
	return Buffer.concat([local, data, entry, end]);
}

test('reads the two zipped downloads in either order', () => {
	const texts = [
		JSON.stringify({ FoundationFoods: [null, foundation('Kale')] }),
		JSON.stringify({ SurveyFoods: [survey('Milk')] })
	].map((text) => unzip(zip(text)));

	for (const order of [texts, texts.toReversed()]) {
		const { survey, foundation } = readDownloads(order);
		expect([survey[0].description, foundation[0].description]).toEqual(['Milk', 'Kale']);
		expect(foundation).toHaveLength(1);
	}
	expect(() => readDownloads([texts[0], texts[0]])).toThrow('FNDDS');
});
