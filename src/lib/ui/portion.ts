/**
 * The sums for an amount of a food. The amount panel shows them and the server saves them, so both
 * use this and can't disagree.
 */
import type { FoodResult } from '#lib/server/foods/search.ts';
import { foodName } from './food-name.ts';
import { fine, whole } from './format.ts';
import { NUTRIENTS, type Nutrition } from './nutrition.ts';

/** A food's per-100 value for the amount eaten. Unknown stays unknown, never zero. */
export const forAmount = (per100: number | null, amount: number) =>
	per100 === null ? null : (per100 * amount) / 100;

/** The name, amount and values an entry gets for an amount of a food. */
export const portionOf = (food: FoodResult, amount: number) => ({
	name: foodName(food),
	amount,
	amountUnit: food.per,
	...(Object.fromEntries(
		NUTRIENTS.map((nutrient) => [nutrient, forAmount(food[nutrient], amount)])
	) as Nutrition)
});

/** Such as "148 kcal", or "Calories unknown". */
export const kcal = (value: number | null) =>
	value === null ? 'Calories unknown' : `${whole(value)} kcal`;

/** Such as "200 g". */
export const quantity = (amount: number, unit: 'g' | 'ml') => `${fine(amount)} ${unit}`;

/** Drops what computers get wrong in the last places: 78.4 / 0.1 isn't quite 784. */
const exact = (value: number) => Number(value.toFixed(6));

/** The next amount down in steps, tens unless told otherwise. It never reaches zero. */
export function less(amount: number, step = 10) {
	const down = exact((Math.ceil(exact(amount / step)) - 1) * step);
	return down > 0 ? down : amount;
}

export const more = (amount: number, step = 10) =>
	exact((Math.floor(exact(amount / step)) + 1) * step);
