/** Calories are kcal and the rest are grams. */
export const NUTRIENTS = [
	'calories',
	'protein',
	'carbs',
	'fat',
	'saturatedFat',
	'sugar',
	'fibre',
	'salt'
] as const;

export type Nutrient = (typeof NUTRIENTS)[number];

/** Null means unknown, never zero. */
export type Nutrition = Record<Nutrient, number | null>;

export interface Total {
	/** The known values added up. */
	value: number;
	/** True when a value was unknown, so the real total may be higher. */
	incomplete: boolean;
}

export function total<N extends Nutrient>(entries: Pick<Nutrition, N>[], nutrient: N): Total {
	let value = 0;
	let incomplete = false;
	for (const entry of entries) {
		const known = entry[nutrient];
		if (known === null) incomplete = true;
		else value += known;
	}
	return { value, incomplete };
}

export const totals = (entries: Nutrition[]) =>
	Object.fromEntries(NUTRIENTS.map((nutrient) => [nutrient, total(entries, nutrient)])) as Record<
		Nutrient,
		Total
	>;
