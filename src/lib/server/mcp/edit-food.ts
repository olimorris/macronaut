import { z } from 'zod';
import type { Db } from '../db/index.ts';
import { ownFood, saveFix, updateFood, type FoodValues } from '../foods/manage.ts';
import { foodFinder, type FoodResult } from '../foods/search.ts';
import type { Portion } from '../foods/sources.ts';
import { createFoodInput } from './create-food.ts';
import { creditFor, describeFood, foodOutput, readId } from './search-foods.ts';
import { amount, eachNutrient, givenNutrition, name, Refused, round, UNITS } from './values.ts';

const { unit, portions, barcode } = createFoodInput.shape;

export const editFoodInput = z.strictObject({
	id: z.string().describe('The ID of the food, from search_foods'),
	name: name
		.optional()
		.describe('The new name, without the brand if search_foods gives one apart from it'),
	unit: unit.optional().describe('The new unit. The values and portions keep their numbers.'),
	valuesAreFor: amount
		.default(100)
		.describe('How much the new nutrition values are for, in the unit. A packet often gives 100.'),
	...eachNutrient((nutrient) =>
		z.union([givenNutrition[nutrient].unwrap(), z.literal('unknown')]).optional()
	),
	portions: portions.describe(
		'All of its named portions, and how much each is in the unit. These replace the ones it has, so ' +
			'include any to keep. Only for a food this person created.'
	),
	barcode: z
		.union([barcode.unwrap(), z.literal('none')])
		.optional()
		.describe('The new barcode, or "none" to remove it. Only for a food this person created.')
});

const editedFood = foodOutput.extend({ barcode: z.string() });

export const editFoodOutput = z.object({
	units: z.string(),
	changedFor: z.enum(['everyone on this Macronaut', 'only this person']),
	before: editedFood,
	after: editedFood,
	notes: z.array(z.string())
});

type Given = z.infer<typeof editFoodInput>;

/** Changes what it's given about a food, and keeps the rest exactly as it's stored. */
export function editFood(db: Db, userId: number, given: Given): z.infer<typeof editFoodOutput> {
	const changesNothing = Object.entries(given).every(
		([field, value]) => field === 'id' || field === 'valuesAreFor' || value === undefined
	);
	if (changesNothing) {
		throw new Refused('Nothing was changed. Give at least one new value.');
	}
	const what = readId(given.id);

	if (what?.source === 'created') {
		const read = () => ownFood(db, userId, what.id);
		const before = read();
		if (!before) {
			throw new Refused(
				'Nothing was changed. This person created no food with this ID, and only the person who ' +
					'created a food can change it.'
			);
		}
		updateFood(db, userId, what.id, {
			...newValues(before, given),
			barcode:
				given.barcode === undefined
					? before.barcode
					: given.barcode === 'none'
						? null
						: given.barcode,
			portions: given.portions ? newPortions(before.portions, given.portions) : before.portions
		});
		return edited('everyone on this Macronaut', before, read()!);
	}

	if (what?.source === 'off') {
		const read = () => foodFinder(db, userId)('off', what.id);
		const before = read();
		if (!before) {
			throw new Refused('Nothing was changed. There is no food with this ID. Use search_foods.');
		}
		if (given.portions || given.barcode !== undefined) {
			throw new Refused(
				'Nothing was changed. The portions and barcode of a food from Open Food Facts cannot be ' +
					'changed. Its name, unit and nutrition can.'
			);
		}
		saveFix(db, userId, what.id, newValues(before, given));
		return edited('only this person', before, read()!);
	}

	throw new Refused(
		'Nothing was changed. Only a food whose ID starts with "created-" or "off-" can be changed. The ' +
			'person can edit their own recipes and saved meals in Macronaut.'
	);
}

function newValues(before: FoodResult, given: Given): FoodValues {
	return {
		name: given.name ?? before.name,
		per: given.unit ?? before.per,
		...eachNutrient((nutrient) => {
			const value = given[nutrient];
			if (value === undefined) return before[nutrient];
			return value === 'unknown' ? null : (value * 100) / given.valuesAreFor;
		})
	};
}

/** One sent back as search showed it, which is rounded, keeps the exact size it has. */
const newPortions = (before: Portion[], given: { name: string; amount: number }[]): Portion[] =>
	given.map(({ name, amount }) => {
		const same = before.find(
			(portion) => portion.name === name && round(portion.multiplier * 100) === amount
		);
		return same ?? { name, multiplier: amount / 100 };
	});

function edited(
	changedFor: z.infer<typeof editFoodOutput>['changedFor'],
	before: FoodResult,
	after: FoodResult
): z.infer<typeof editFoodOutput> {
	const describe = (food: FoodResult) => ({
		...describeFood(food),
		barcode: food.barcode ?? 'none'
	});
	const [was, is] = [describe(before), describe(after)];
	return {
		units: UNITS,
		changedFor,
		before: was,
		after: is,
		notes: [
			'What is already logged stays as it was.',
			// A recipe uses its creator's view of a food, and a fix is only in its owner's (ADR 0019).
			changedFor === 'only this person'
				? 'Recipes this person created with this food use the new values, for everyone.'
				: 'Every recipe with this food in it uses the new values, whoever created it.',
			...creditFor({ foods: [is], savedMeals: [] })
		]
	};
}
