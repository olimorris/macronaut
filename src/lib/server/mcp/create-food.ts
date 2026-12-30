import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { createFood } from '../foods/manage.ts';
import { foodFinder } from '../foods/search.ts';
import { describeFood, foodOutput } from './search-foods.ts';
import { amount, CARBS, each, eachNutrient, givenNutrition, name, UNITS } from './values.ts';

/** Everyone gets the food, so leaving one of these out has to be on purpose. */
const REQUIRED = ['calories', 'protein', 'carbs', 'fat'] as const;

export const createFoodInput = z.strictObject({
	name: name.describe('What it is, with its brand if it has one'),
	unit: z.enum(['g', 'ml']).describe('ml for a drink or other liquid, and otherwise g'),
	valuesAreFor: amount
		.default(100)
		.describe('How much the values are for, in the unit. A packet often gives them for 100.'),
	...givenNutrition,
	...each(REQUIRED, (nutrient) =>
		z
			.union([givenNutrition[nutrient].unwrap(), z.literal('unknown')], {
				error: 'Give a number, or "unknown" if the label does not show it'
			})
			.describe(
				`${nutrient === 'carbs' ? `${CARBS} ` : ''}"unknown" if the label does not show it. Never 0 for that.`
			)
	),
	portions: z
		.array(z.strictObject({ name, amount }))
		.max(20)
		.refine(
			(portions) => new Set(portions.map(({ name }) => name)).size === portions.length,
			'Two portions have the same name'
		)
		.optional()
		.describe('Named portions, such as "1 slice", and how much each is in the unit'),
	barcode: z
		.string()
		.regex(/^\d{1,30}$/, 'A barcode is digits only')
		.optional()
});

export const createFoodOutput = z.object({
	units: z.string(),
	food: foodOutput,
	notes: z.array(z.string())
});

/** Creates a food that everyone on this Macronaut can find. It isn't logged. */
export function createFoodFor(
	db: Db,
	userId: number,
	{ name, unit, valuesAreFor, portions = [], barcode, ...given }: z.infer<typeof createFoodInput>
): z.infer<typeof createFoodOutput> {
	const id = createFood(db, userId, {
		name,
		per: unit,
		...eachNutrient((nutrient) => {
			const value = given[nutrient];
			return value === undefined || value === 'unknown' ? null : (value * 100) / valuesAreFor;
		}),
		barcode: barcode ?? null,
		portions: portions.map(({ name, amount }) => ({ name, multiplier: amount / 100 }))
	});
	return {
		units: UNITS,
		food: describeFood(foodFinder(db, userId)('created', id)!),
		notes: ['The food was created but not logged. To log it, send its ID to log_food.']
	};
}
