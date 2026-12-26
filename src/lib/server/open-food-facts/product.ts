/** Turns what Open Food Facts says about a product into a food. */
import type { Nutrition } from '../log/nutrition.ts';
import type { Portion } from '../foods/sources.ts';

/** The fields asked for, and so all that's ever read. */
export const PRODUCT_FIELDS = [
	'code',
	'product_name',
	'product_name_en',
	'brands',
	'nutrition_data_per',
	'nutriments',
	'serving_size',
	'serving_quantity',
	'serving_quantity_unit',
	// Without this one, Open Food Facts leaves out the next two.
	'quantity',
	'product_quantity',
	'product_quantity_unit'
];

/** Anyone can edit the data, so nothing is assumed about its types. */
export type RawProduct = Record<string, unknown>;

export type Product = Nutrition & {
	name: string;
	/** Empty if Open Food Facts gives none. */
	brand: string;
	per: 'g' | 'ml';
	portions: Portion[];
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Numbers sometimes come as text. */
function number(value: unknown): number | null {
	const parsed = typeof value === 'string' && value.trim() ? Number(value) : value;
	return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
}

function unit(value: unknown): 'g' | 'ml' | null {
	const name = text(value).toLowerCase();
	return name === 'g' || name === 'ml' ? name : null;
}

/** The unit given, or `otherwise` if none is. Null for any other unit, such as "kg" or "oz". */
const unitOr = (value: unknown, otherwise: 'g' | 'ml') =>
	value === undefined || value === null || value === '' ? otherwise : unit(value);

/** An amount in a serving's description, such as "330 ml" or "(25g)". */
const AMOUNT = /[([]?\s*\d+(?:[.,]\d+)?\s*(g|gr|grams?|ml)(?!\p{L})\.?\s*[)\]]?/giu;

/** Such as "1 can" from "1 can (330 ml)", or "1 serving" if the words don't name one. */
function servingName(size: string) {
	const words = size
		.replace(AMOUNT, ' ')
		.replace(/\s+/g, ' ')
		.replace(/[\s,:;=~≈-]+$/, '')
		.trim();
	const isName =
		/^(\d+([.,/]\d+)?|[¼½¾⅓⅔]|an?|one|half)\s?\p{L}/iu.test(words) &&
		!/\s(of|about|approx\.?|with)$/i.test(words) &&
		!/[()[\]]/.test(words) &&
		words.length <= 40;
	return isName ? words : '1 serving';
}

/** The serving, then half the pack and all of it. An amount already listed isn't listed again. */
function readPortions(product: RawProduct, per: 'g' | 'ml'): Portion[] {
	const found: { name: string; amount: number }[] = [];
	const add = (name: string, amount: number | null, amountUnit: 'g' | 'ml' | null) => {
		// Grams can't be turned into millilitres without knowing how dense the food is, and an amount
		// in any other unit would give the wrong multiplier.
		if (amount === null || !(amount > 0) || amountUnit !== per) return;
		if (found.some((other) => other.name === name || Math.abs(other.amount - amount) < 0.01)) {
			return;
		}
		found.push({ name, amount });
	};

	const size = text(product.serving_size);
	const described = [...size.matchAll(AMOUNT)][0]?.[1].toLowerCase();
	const servingUnit = unitOr(
		product.serving_quantity_unit,
		described ? (described === 'ml' ? 'ml' : 'g') : per
	);
	const serving = number(product.serving_quantity);
	const name = servingName(size);
	// Every food offers 100 already.
	if (!(serving === 100 && name === '1 serving')) add(name, serving, servingUnit);

	const pack = number(product.product_quantity);
	const packUnit = unitOr(product.product_quantity_unit, per);
	add('Half pack', pack === null ? null : pack / 2, packUnit);
	add('Whole pack', pack, packUnit);

	return found.map(({ name, amount }) => ({ name, multiplier: amount / 100 }));
}

/**
 * What the values are per 100 of. "100g" is what Open Food Facts assumes when nobody has said, even
 * for drinks, so a size in millilitres counts for more.
 */
function readPer(product: RawProduct): 'g' | 'ml' {
	if (text(product.nutrition_data_per).toLowerCase() === '100ml') return 'ml';
	return (
		(number(product.product_quantity) !== null && unit(product.product_quantity_unit)) ||
		(number(product.serving_quantity) !== null && unit(product.serving_quantity_unit)) ||
		'g'
	);
}

/** Null if the product has no name, because there'd be nothing to show or search for. */
export function readProduct(product: RawProduct): Product | null {
	const name = text(product.product_name_en) || text(product.product_name);
	if (!name) return null;

	const nutriments = (product.nutriments ?? {}) as Record<string, unknown>;
	/** A value that can't be true is as good as missing. Neither is ever zero. */
	const value = (key: string, most = 100) => {
		const given = number(nutriments[`${key}_100g`]);
		return given === null || given < 0 || given > most ? null : given;
	};

	const per = readPer(product);
	return {
		name,
		// Such as "Heinz, Kraft". The first is the one people know it by.
		brand: text(product.brands).split(',')[0].trim(),
		per,
		calories: value('energy-kcal', 900),
		protein: value('proteins'),
		carbs: value('carbohydrates'),
		fat: value('fat'),
		saturatedFat: value('saturated-fat'),
		sugar: value('sugars'),
		fibre: value('fiber'),
		salt: value('salt'),
		portions: readPortions(product, per)
	};
}
