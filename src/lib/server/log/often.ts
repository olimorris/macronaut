import { MEALS, type Meal } from '../../ui/meals.ts';
import type { Db } from '../db/index.ts';
import { foodFinder, type FoodResult } from '../foods/search.ts';
import { lastAmount, oftenLogged } from './foods.ts';

/** How many often-logged foods Add food lists at each meal. */
const OFTEN = 5;

/**
 * `amount` is the usual one at that meal. `last` is the latest, at any meal, and lists that an older
 * version saved on a device don't have it.
 */
export type OftenFoods = Record<Meal, { food: FoodResult; amount: number; last?: number }[]>;

/** The foods a person logs most at each meal, as they are now, with their usual amounts. */
export function oftenFoods(db: Db, userId: number): OftenFoods {
	const find = foodFinder(db, userId);
	const often = (meal: Meal) =>
		oftenLogged(db, userId, meal)
			.flatMap(({ source, foodId, amount, amountUnit }) => {
				const food = find(source, foodId);
				// Someone's fix can change a food between grams and millilitres.
				return food && food.per === amountUnit ? [{ food, amount }] : [];
			})
			.slice(0, OFTEN)
			.map((row) => ({ ...row, last: lastAmount(db, userId, row.food) }));
	return Object.fromEntries(MEALS.map((meal) => [meal, often(meal)])) as OftenFoods;
}

/** A food to choose an amount of. `last` is what the person last logged of it, if they have. */
export type FoundFood = FoodResult & { last?: number };

export const withLast = (db: Db, userId: number, food: FoodResult): FoundFood => ({
	...food,
	last: lastAmount(db, userId, food)
});
