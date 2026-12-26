// Turns the rows of CoFID's two sheets into the foods the app ships with.

import type { Amount, CofidFood } from '../src/lib/server/foods/cofid.ts';

export type Cell = string | number | boolean | Date | null | undefined;

const HEADER_ROWS = 3;

/**
 * Codes that CoFID puts on two different foods. Each food gets its own, chosen by name, so that it
 * doesn't depend on the order of the rows.
 */
const SHARED_CODES: Record<string, Record<string, string>> = {
	'13-669': {
		'Aubergine, flesh and skin, roasted in rapeseed oil': '13-669-aubergine',
		'Watercress, raw': '13-669-watercress'
	}
};

/** `12 significant figures` drops floating-point noise, such as 4.5999999999999996. */
const tidy = (value: number) => Number(value.toPrecision(12));

export function parseAmount(cell: Cell): Amount {
	const text = String(cell ?? '').trim();
	if (text === '' || text === 'N') return null;
	if (text === 'Tr') return 'Tr';
	const value = Number(text);
	if (!Number.isFinite(value)) throw new Error(`Unexpected value: ${text}`);
	return tidy(value);
}

/** Salt in grams from sodium in milligrams. */
function salt(sodium: Amount): Amount {
	return typeof sodium === 'number' ? tidy((sodium * 2.5) / 1000) : sodium;
}

/** Finds a column by its title in the first header row, so a changed layout fails loudly. */
function column(sheet: Cell[][], title: string) {
	const index = sheet[0].indexOf(title);
	if (index === -1) throw new Error(`The sheet has no "${title}" column`);
	return index;
}

export function toFoods(proximates: Cell[][], inorganics: Cell[][]): CofidFood[] {
	const name = column(proximates, 'Food Name');
	const group = column(proximates, 'Group');
	const calories = column(proximates, 'Energy (kcal) (kcal)');
	const protein = column(proximates, 'Protein (g)');
	const carbs = column(proximates, 'Carbohydrate (g)');
	const fat = column(proximates, 'Fat (g)');
	const saturatedFat = column(proximates, 'Satd FA /100g fd (g)');
	const sugar = column(proximates, 'Total sugars (g)');
	const fibre = column(proximates, 'AOAC fibre (g)');
	const alcohol = column(proximates, 'Alcohol (g)');
	const sodium = column(inorganics, 'Sodium (mg)');
	const otherName = column(inorganics, 'Food Name');

	const rows = proximates.slice(HEADER_ROWS);
	const otherRows = inorganics.slice(HEADER_ROWS);
	if (rows.length !== otherRows.length)
		throw new Error('The sheets have different numbers of foods');

	const codes = new Set<string>();
	return rows.map((row, i) => {
		const other = otherRows[i];
		const foodName = String(row[name]).trim();
		// The code is the first column of both sheets, though only one gives it a title.
		if (row[0] !== other[0] || row[name] !== other[otherName]) {
			throw new Error(`The sheets list different foods at ${foodName}`);
		}

		const code = SHARED_CODES[String(row[0])]?.[foodName] ?? String(row[0]);
		if (codes.has(code)) throw new Error(`Two foods have the code ${code}`);
		codes.add(code);

		return {
			code,
			name: foodName,
			// Group codes starting Q are alcoholic drinks.
			per: String(row[group]).startsWith('Q') ? 'ml' : 'g',
			calories: parseAmount(row[calories]),
			protein: parseAmount(row[protein]),
			carbs: parseAmount(row[carbs]),
			fat: parseAmount(row[fat]),
			saturatedFat: parseAmount(row[saturatedFat]),
			sugar: parseAmount(row[sugar]),
			fibre: parseAmount(row[fibre]),
			salt: salt(parseAmount(other[sodium])),
			alcohol: parseAmount(row[alcohol])
		};
	});
}

/** One food to a line, so that a change to a food is a change to its line. */
export function toJson(foods: CofidFood[]): string {
	return `[\n${foods.map((food) => JSON.stringify(food)).join(',\n')}\n]\n`;
}
