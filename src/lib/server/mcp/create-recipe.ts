import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { foodFinder } from '../foods/search.ts';
import { recipeFromCall, saveRecipe } from '../recipes/index.ts';
import { readFoods } from './create-meal.ts';
import { describeFood, foodOutput } from './search-foods.ts';
import { amount, createCallId, name, Refused, UNITS } from './values.ts';

export const createRecipeInput = z.strictObject({
	callId: createCallId,
	name: name.describe('What the dish is'),
	portions: amount.describe('How many portions it makes'),
	cookedWeight: amount
		.optional()
		.describe(
			'What the whole dish weighed once cooked, in grams. Leave it out if nobody weighed it, and ' +
				"the ingredients' amounts are added up instead."
		),
	ingredients: z
		.array(
			z.strictObject({
				id: z.string().describe('The ID of a food, from search_foods. Not a recipe.'),
				amount: amount.describe('How much went into the whole dish, in its unit')
			})
		)
		.min(1)
		.max(100)
});

export const createRecipeOutput = z.object({
	result: z.enum(['created', 'already existed']),
	units: z.string(),
	recipe: foodOutput,
	notes: z.array(z.string())
});

/** Creates a recipe that everyone on this Macronaut can find. A repeated call gives the one it made. */
export function createRecipe(
	db: Db,
	userId: number,
	{ callId, name, portions, cookedWeight, ingredients }: z.infer<typeof createRecipeInput>
): z.infer<typeof createRecipeOutput> {
	const describe = (id: number) => describeFood(foodFinder(db, userId)('recipe', id)!);

	const earlier = recipeFromCall(db, userId, callId);
	if (earlier !== undefined) {
		return {
			result: 'already existed',
			units: UNITS,
			recipe: describe(earlier),
			notes: [
				'A call with this callId already created this recipe, so nothing was added. If you meant ' +
					'another one, send it with a new callId.'
			]
		};
	}

	const saved = saveRecipe(db, userId, {
		name,
		portions,
		cookedWeight: cookedWeight ?? null,
		ingredients: readFoods(db, userId, ingredients),
		callId
	});
	if (!saved || 'problem' in saved) {
		throw new Refused(`Nothing was created. ${saved?.problem ?? ''}`.trim());
	}
	return {
		result: 'created',
		units: UNITS,
		recipe: describe(saved.id),
		notes: ['The recipe was created but not logged. To log it, send its ID to log_food.']
	};
}
