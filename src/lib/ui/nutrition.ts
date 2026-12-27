/** Calories are kcal, caffeine is milligrams and the rest are grams. */
export const NUTRIENTS = [
	'calories',
	'protein',
	'carbs',
	'fat',
	'saturatedFat',
	'sugar',
	'fibre',
	'salt',
	'alcohol',
	'caffeine'
] as const;

/**
 * Most foods give neither. In the day summary a gap in one shows a +, as for any nutrient (ADR 0038).
 * Recipes and the MCP tools show it quietly and don't call it "incomplete" (ADR 0032).
 */
export const RARELY_GIVEN = ['alcohol', 'caffeine'] as const satisfies readonly Nutrient[];

/** What can be typed in without picking a food. */
export const TYPED_IN = [
	'calories',
	'protein',
	'carbs',
	'fat',
	...RARELY_GIVEN
] as const satisfies readonly Nutrient[];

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
		// Entries kept on a phone by an older version don't have the newer nutrients at all.
		const known = entry[nutrient] ?? null;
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
