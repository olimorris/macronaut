/** The meals, in the order they always show in. */
export const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;

export type Meal = (typeof MEALS)[number];

export const MEAL_LABELS: Record<Meal, string> = {
	breakfast: 'Breakfast',
	lunch: 'Lunch',
	dinner: 'Dinner',
	snacks: 'Snacks'
};

export const isMeal = (value: unknown): value is Meal => MEALS.includes(value as Meal);

/** The meal that fits the time of day, by the clock of whoever runs this. */
export function mealAt(time: Date): Meal {
	const hour = time.getHours();
	if (hour < 11) return 'breakfast';
	if (hour < 15) return 'lunch';
	if (hour < 17) return 'snacks';
	return 'dinner';
}
