import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { foodFinder } from '../foods/search.ts';
import type { FoodRef } from '../log/foods.ts';
import { findMeal, mealFromCall, saveMeal } from '../meals/index.ts';
import { describeMeal, mealOutput, readId } from './search-foods.ts';
import { amount, createCallId, name, Refused, UNITS } from './values.ts';

export const createMealInput = z.strictObject({
	callId: createCallId,
	name: name.describe('What the person calls it, such as "usual lunch"'),
	items: z
		.array(
			z.strictObject({
				id: z.string().describe('The ID of a food or recipe, from search_foods'),
				amount: amount.describe('How much of it, in its unit')
			})
		)
		.min(1)
		.max(100)
});

export const createMealOutput = z.object({
	result: z.enum(['created', 'already existed']),
	units: z.string(),
	savedMeal: mealOutput,
	notes: z.array(z.string())
});

/** Creates a saved meal for this person alone. A repeated call gives the one it made. */
export function createMeal(
	db: Db,
	userId: number,
	{ callId, name, items }: z.infer<typeof createMealInput>
): z.infer<typeof createMealOutput> {
	const earlier = mealFromCall(db, userId, callId);
	if (earlier) {
		return {
			result: 'already existed',
			units: UNITS,
			savedMeal: describeMeal(earlier),
			notes: [
				'A call with this callId already created this saved meal, so nothing was added. If you meant ' +
					'another one, send it with a new callId.'
			]
		};
	}

	const saved = saveMeal(db, userId, {
		name,
		callId,
		items: readFoods(db, userId, items).map((item) => ({ kind: 'food', ...item }))
	});
	if (!saved || 'problem' in saved) {
		throw new Refused(`Nothing was created. ${saved?.problem ?? ''}`.trim());
	}
	return {
		result: 'created',
		units: UNITS,
		savedMeal: describeMeal(findMeal(db, userId, saved.id)!),
		notes: ['The meal was saved but not logged. To log it, send its ID to log_food.']
	};
}

/** The foods that some IDs are for. It's refused unless search would find every one. */
export function readFoods(
	db: Db,
	userId: number,
	items: { id: string; amount: number }[]
): (FoodRef & { amount: number })[] {
	const find = foodFinder(db, userId);
	return items.map(({ id, amount }, index) => {
		const what = readId(id);
		if (!what || what.source === 'meal' || !find(what.source, what.id)) {
			throw new Refused(
				`Nothing was created. Number ${index + 1} in the list has an ID that is no food or recipe. ` +
					'Use search_foods to find it.'
			);
		}
		return { source: what.source, foodId: what.id, amount };
	});
}
