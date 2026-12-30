/** Reads what `FoodForm.svelte` sends. */
import type { Nutrient, Nutrition } from '../log/nutrition.ts';
import { editable, parseNumber } from '../../ui/format.ts';
import { forAmount } from '../../ui/portion.ts';
import type { CreatedValues } from './manage.ts';
import type { Portion } from './sources.ts';

/**
 * What's wrong, by field, in the form's order. A portion's fields end in its row, such as
 * `portion-name-0`. Each one is also listed away from its field, so it says what it's about.
 */
export type Problems = Record<string, string>;

/** Each value's name and a likely number, in the form's order. */
const VALUES: Record<Nutrient, [label: string, example: string]> = {
	calories: ['Calories', '512'],
	protein: ['Protein', '8.5'],
	carbs: ['Carbs', '61'],
	sugar: ['Sugar', '4.2'],
	fat: ['Fat', '24'],
	saturatedFat: ['Saturated fat', '3.1'],
	fibre: ['Fibre', '6'],
	salt: ['Salt', '0.8'],
	alcohol: ['Alcohol', '4'],
	caffeine: ['Caffeine', '32']
};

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
	if (!name) problems.name = 'Give it a name';
	else if (name === current?.name.trim()) name = current.name;

	const barcode = field('barcode').replaceAll(' ', '');
	if (barcode && !/^\d+$/.test(barcode)) {
		problems.barcode = 'The barcode must be digits only, such as 5012345678900';
	}

	const per = field('per');
	if (per !== 'g' && per !== 'ml') problems.per = 'Choose grams or millilitres';

	/** How much the typed values are for. */
	let valuesAreFor = 100;
	if (field('basis') === 'serving') {
		const typed = parseNumber(field('serving'));
		if (typed !== null && typed > 0) valuesAreFor = typed;
		else problems.serving = 'Give the serving a size above 0, such as 30';
	}

	const nutrition = {} as Nutrition;
	for (const [key, [label, example]] of Object.entries(VALUES)) {
		const nutrient = key as Nutrient;
		const text = field(nutrient);
		const known = current?.[nutrient] ?? null;
		if (current && text === editable(forAmount(known, valuesAreFor))) {
			nutrition[nutrient] = known;
			continue;
		}
		const typed = parseNumber(text);
		const value = typed === null ? null : (typed * 100) / valuesAreFor;
		if (value !== null && !Number.isFinite(value)) {
			problems[nutrient] = `${label} must be a number, such as ${example}`;
		}
		nutrition[nutrient] = value;
	}

	const amounts = form.getAll('portion-amount').map(String);
	const portions: Portion[] = [];
	form.getAll('portion-name').forEach((value, row) => {
		const portion = String(value).trim();
		const amount = (amounts[row] ?? '').trim();
		// A row left empty is one they didn't fill in.
		if (!portion && !amount) return;
		const size = parseNumber(amount);
		if (!portion) problems[`portion-name-${row}`] = `Give the ${amount} ${per} portion a name`;
		else if (size === null || !(size > 0)) {
			problems[`portion-amount-${row}`] = `Give "${portion}" a size above 0, such as 40`;
		} else if (portions.some((other) => other.name === portion)) {
			problems[`portion-name-${row}`] = `Two portions are called "${portion}". Change one`;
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
