// Turns the USDA's FoodData Central downloads into the foods the app ships with. ADR 0061 says why
// each rule is as it is.

import { inflateRawSync } from 'node:zlib';
import type { UsdaFood } from '../src/lib/server/foods/usda.ts';

/** The parts of a food in a download that are read. */
export type DownloadFood = {
	description: string;
	/** An FNDDS food's number. */
	foodCode?: string;
	/** A Foundation food's number. */
	ndbNumber?: number;
	foodNutrients: { nutrient: { number: string }; amount?: number }[];
	foodPortions?: { portionDescription?: string; gramWeight?: number; sequenceNumber?: number }[];
};

export type Downloads = { survey: DownloadFood[]; foundation: DownloadFood[] };

/** Drops floating-point noise, such as 30.599999999999998. */
const tidy = (value: number) => Number(value.toFixed(8));

/** The first of these nutrients that the food has a figure for, by the USDA's number for it. */
function amountOf(food: DownloadFood, ...numbers: string[]): number | null {
	for (const number of numbers) {
		const found = food.foodNutrients.find((n) => n.nutrient.number === number);
		if (typeof found?.amount === 'number') return tidy(found.amount);
	}
	return null;
}

/**
 * The USDA's carbohydrate includes fibre, and CoFID's doesn't, so fibre is taken off. Without a
 * fibre figure there's no telling how much of it is fibre, unless there's none at all.
 */
function carbsOf(byDifference: number | null, fibre: number | null): number | null {
	if (byDifference === null) return null;
	// A difference can come out just below 0.
	if (byDifference <= 0) return 0;
	return fibre === null ? null : tidy(Math.max(0, byDifference - fibre));
}

function toFood(code: string, food: DownloadFood): UsdaFood {
	const fibre = amountOf(food, '291', '293');
	const sodium = amountOf(food, '307');
	return {
		code,
		name: food.description.trim(),
		// Energy, then Atwater specific factors, then general ones. All are the USDA's own.
		calories: amountOf(food, '208', '958', '957'),
		protein: amountOf(food, '203'),
		carbs: carbsOf(amountOf(food, '205'), fibre),
		fat: amountOf(food, '204'),
		saturatedFat: amountOf(food, '606'),
		sugar: amountOf(food, '269', '269.3'),
		fibre,
		salt: sodium === null ? null : tidy((sodium * 2.5) / 1000),
		alcohol: amountOf(food, '221'),
		caffeine: amountOf(food, '262'),
		portions: []
	};
}

/** FNDDS's household portions, in the USDA's order and with its names. */
function portionsOf(food: DownloadFood): UsdaFood['portions'] {
	return [...(food.foodPortions ?? [])]
		.sort((a, b) => (a.sequenceNumber ?? 0) - (b.sequenceNumber ?? 0))
		.flatMap(({ portionDescription: name, gramWeight }) => {
			if (!name || name === 'Quantity not specified' || !gramWeight) return [];
			return [{ name, grams: gramWeight }];
		});
}

const byCode = (a: UsdaFood, b: UsdaFood) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);

export function toFoods({ survey, foundation }: Downloads): UsdaFood[] {
	const nameKey = (food: DownloadFood) => food.description.trim().toLowerCase();
	const surveyNames = new Set(survey.map(nameKey));

	const foods = [
		...survey
			.map((food) => {
				if (!food.foodCode) throw new Error(`${food.description} has no food code`);
				return { ...toFood(`fndds-${food.foodCode}`, food), portions: portionsOf(food) };
			})
			.sort(byCode),
		// A Foundation food with an FNDDS food's name is dropped. The FNDDS one has portions.
		...foundation
			.filter((food) => !surveyNames.has(nameKey(food)))
			.map((food) => {
				if (!food.ndbNumber) throw new Error(`${food.description} has no NDB number`);
				return toFood(`foundation-${food.ndbNumber}`, food);
			})
			.sort(byCode)
	];

	const codes = new Set<string>();
	for (const { code } of foods) {
		if (codes.has(code)) throw new Error(`Two foods have the code ${code}`);
		codes.add(code);
	}
	return foods;
}

/** The text of the one file in a zip, as the USDA's downloads are. */
export function unzip(zip: Buffer): string {
	// The record at the end says where the list of files starts.
	const end = zip.lastIndexOf('PK\x05\x06', undefined, 'latin1');
	if (end === -1) throw new Error("This isn't a zip file");
	if (zip.readUInt16LE(end + 10) !== 1) throw new Error('The zip should hold one file');

	const entry = zip.readUInt32LE(end + 16);
	const method = zip.readUInt16LE(entry + 10);
	const size = zip.readUInt32LE(entry + 20);
	const local = zip.readUInt32LE(entry + 42);
	const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
	const data = zip.subarray(start, start + size);
	if (method !== 0 && method !== 8) throw new Error(`Unknown compression method ${method}`);
	return (method === 8 ? inflateRawSync(data) : data).toString('utf8');
}

/** Tells the two downloads apart by what's in them, so they can be given in either order. */
export function readDownloads(texts: string[]): Downloads {
	const files: Record<string, (DownloadFood | null)[]>[] = texts.map((text) => JSON.parse(text));
	const only = (key: string, dataset: string) => {
		const found = files.flatMap((file) => (file[key] ? [file[key]] : []));
		if (found.length !== 1) throw new Error(`Give one ${dataset} download`);
		// Some releases of Foundation Foods have empty places in their list.
		return found[0].filter((food) => food !== null);
	};
	return {
		survey: only('SurveyFoods', 'FNDDS'),
		foundation: only('FoundationFoods', 'Foundation Foods')
	};
}

/** One food to a line, so that a change to a food is a change to its line. */
export function toJson(foods: UsdaFood[]): string {
	return `[\n${foods.map((food) => JSON.stringify(food)).join(',\n')}\n]\n`;
}
