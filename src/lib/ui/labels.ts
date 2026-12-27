import type { Meal } from './meals.ts';

/** Says how an entry got into the log, or null for one the person added with known values. */
export function entrySource({
	addedByAi,
	isEstimate
}: {
	addedByAi: boolean;
	isEstimate: boolean;
}) {
	if (addedByAi) return isEstimate ? 'An estimate, added by AI.' : 'Added by AI.';
	return isEstimate ? 'An estimate.' : null;
}

/** The meals, to pick one with `Switch`. */
export const MEAL_OPTIONS: [MealOption, MealOption, MealOption, MealOption] = [
	{ value: 'breakfast', label: 'Breakfast' },
	{ value: 'lunch', label: 'Lunch' },
	{ value: 'dinner', label: 'Dinner' },
	{ value: 'snacks', label: 'Snacks' }
];

interface MealOption {
	value: Meal;
	label: string;
}
