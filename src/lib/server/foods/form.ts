/** Reads what `FoodForm.svelte` sends. */
import { NUTRIENTS, type Nutrition } from '../log/nutrition.ts';
import { editable, parseNumber } from '../../ui/format.ts';
import { forAmount } from '../../ui/portion.ts';
import type { CreatedValues } from './manage.ts';
import type { Portion } from './sources.ts';

/** What's wrong, by field. A portion's fields end in its row, such as `portion-name-0`. */
export type Problems = Record<string, string>;

/**
 * The food the form describes, or what's wrong with it. Values typed per serving are converted to
 * per 100. When changing a food, pass it as `current`: a field that still shows its value keeps it
 * exactly, so that rounding on screen isn't saved.
 */
export function readFood(
	form: FormData,
	current?: Nutrition & { name: string }
): { values: CreatedValues } | { problems: Problems } {
	const field = (name: string) => String(form.get(name) ?? '').trim();
	const problems: Problems = {};

	let name = field('name');
	if (!name) problems.name = 'Enter a name.';
	else if (name === current?.name.trim()) name = current.name;

	const per = field('per');
	if (per !== 'g' && per !== 'ml') problems.per = 'Choose grams or millilitres.';

	/** How much the typed values are for. */
	let weight = 100;
	if (field('basis') === 'serving') {
		const typed = parseNumber(field('serving'));
		if (typed !== null && typed > 0) weight = typed;
		else problems.serving = "Enter the serving's weight or volume, above 0.";
	}

	const nutrition = {} as Nutrition;
	for (const nutrient of NUTRIENTS) {
		const text = field(nutrient);
		const known = current?.[nutrient] ?? null;
		if (current && text === editable(forAmount(known, weight))) {
			nutrition[nutrient] = known;
			continue;
		}
		const typed = parseNumber(text);
		const value = typed === null ? null : (typed * 100) / weight;
		if (value !== null && !Number.isFinite(value)) {
			problems[nutrient] = 'Enter a number, or leave it empty.';
		}
		nutrition[nutrient] = value;
	}

	const barcode = field('barcode').replaceAll(' ', '');
	if (barcode && !/^\d+$/.test(barcode)) problems.barcode = 'A barcode is digits only.';

	const amounts = form.getAll('portion-amount').map(String);
	const portions: Portion[] = [];
	form.getAll('portion-name').forEach((value, row) => {
		const portion = String(value).trim();
		const amount = (amounts[row] ?? '').trim();
		// A row left empty is one they didn't fill in.
		if (!portion && !amount) return;
		const size = parseNumber(amount);
		if (!portion) problems[`portion-name-${row}`] = 'Name this portion.';
		else if (size === null || !(size > 0)) {
			problems[`portion-amount-${row}`] = 'Enter its weight or volume, above 0.';
		} else if (portions.some((other) => other.name === portion)) {
			problems[`portion-name-${row}`] = 'Two portions have this name.';
		} else portions.push({ name: portion, multiplier: size / 100 });
	});

	if (Object.keys(problems).length > 0) return { problems };
	return {
		values: {
			name,
			per: per as 'g' | 'ml',
			...nutrition,
			barcode: barcode || null,
			portions
		}
	};
}
