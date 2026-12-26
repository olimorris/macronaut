/** A recipe's nutrition, worked out from what went into it. See ADR 0019. */
import { NUTRIENTS, total, type Nutrient, type Nutrition } from '../log/nutrition.ts';

export interface Ingredient {
	/** 1 ml counts as 1 g. */
	amount: number;
	/** Per 100 of the food's unit. Null when the food is gone, so nothing is known about it. */
	food: Nutrition | null;
}

export interface RecipeTotal {
	/** The known values of the whole recipe added up, or null if no ingredient's value is known. */
	value: number | null;
	/** True when an ingredient's value is unknown, so the real total may be higher. */
	incomplete: boolean;
}

export function recipeNutrition(
	ingredients: Ingredient[],
	portions: number,
	cookedWeight: number | null
) {
	const weight =
		cookedWeight ?? ingredients.reduce((sum, ingredient) => sum + ingredient.amount, 0);

	const eaten = ingredients.map(
		({ amount, food }) =>
			Object.fromEntries(
				NUTRIENTS.map((nutrient) => {
					const per100 = food?.[nutrient] ?? null;
					return [nutrient, per100 === null ? null : (per100 * amount) / 100];
				})
			) as Nutrition
	);

	const totals = Object.fromEntries(
		NUTRIENTS.map((nutrient) => {
			const { value, incomplete } = total(eaten, nutrient);
			const known = eaten.some((values) => values[nutrient] !== null);
			return [nutrient, { value: known ? value : null, incomplete }];
		})
	) as Record<Nutrient, RecipeTotal>;

	/** For search and the log, where a total with an unknown in it is unknown, not a partial sum. */
	const per100 = Object.fromEntries(
		NUTRIENTS.map((nutrient) => {
			const { value, incomplete } = totals[nutrient];
			return [nutrient, incomplete || value === null ? null : (value * 100) / weight];
		})
	) as Nutrition;

	return {
		/** What the whole recipe weighs, in grams. */
		weight,
		portionWeight: weight / portions,
		totals,
		per100
	};
}
