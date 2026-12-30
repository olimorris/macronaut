/** Which food an entry came from, and the foods a person has logged. */
import type { Meal } from '../../ui/meals.ts';
import { portionOf } from '../../ui/portion.ts';
import type { Db } from '../db/index.ts';
import type { FoodResult } from '../foods/search.ts';
import { entriesForMeal, foodLinks, latestAmount, type LogEntry } from './entries.ts';

/** A food's ID is only unique within its source. */
export interface FoodRef {
	source: 'cofid' | 'usda' | 'off' | 'created' | 'recipe';
	foodId: number;
}

const LINKS = {
	cofid: 'cofidFoodId',
	usda: 'usdaFoodId',
	off: 'offFoodId',
	created: 'createdFoodId',
	recipe: 'recipeId'
} as const;

export const isFoodSource = (value: string): value is FoodRef['source'] =>
	Object.hasOwn(LINKS, value);

/** The columns that link a new entry to its food. */
export const linkTo = ({ source, foodId }: FoodRef) => ({ [LINKS[source]]: foodId });

/** Undefined for typed-in values, and once the food has been deleted. */
export function foodOf(
	entry: Pick<LogEntry, (typeof LINKS)[FoodRef['source']]>
): FoodRef | undefined {
	for (const source of Object.keys(LINKS) as FoodRef['source'][]) {
		const foodId = entry[LINKS[source]];
		if (foodId !== null) return { source, foodId };
	}
}

/** A new entry's name, amount, values and link, for an amount of a food as it is now. */
export function eaten(food: FoodResult, amount: number) {
	return {
		...linkTo({ source: food.source as FoodRef['source'], foodId: food.id }),
		...portionOf(food, amount)
	};
}

/** What a person last logged of a food, if that was in the unit the food has now. */
export const lastAmount = (db: Db, userId: number, food: FoodResult) =>
	latestAmount(db, userId, {
		column: LINKS[food.source as FoodRef['source']],
		foodId: food.id,
		unit: food.per
	});

/** Every food a person has logged, most recently added first. */
export const loggedFoods = (db: Db, userId: number): FoodRef[] =>
	foodLinks(db, userId).flatMap((links) => foodOf(links) ?? []);

export interface OftenLogged extends FoodRef {
	/** The amount logged most often at this meal, or the latest of those tied. */
	amount: number;
	amountUnit: 'g' | 'ml';
}

/**
 * The foods a person has logged at a meal, most often first, and newest first on a tie. Entries
 * with no food aren't counted.
 */
export function oftenLogged(db: Db, userId: number, meal: Meal): OftenLogged[] {
	const foods = new Map<string, { ref: FoodRef; entries: LogEntry[]; latest: number }>();

	entriesForMeal(db, userId, meal).forEach((entry, order) => {
		const ref = foodOf(entry);
		if (!ref || entry.amount === null) return;
		const key = `${ref.source}-${ref.foodId}`;
		const food = foods.get(key) ?? { ref, entries: [], latest: order };
		food.entries.push(entry);
		food.latest = order;
		foods.set(key, food);
	});

	return [...foods.values()]
		.sort((a, b) => b.entries.length - a.entries.length || b.latest - a.latest)
		.map(({ ref, entries }) => ({ ...ref, ...usual(entries) }));
}

/**
 * The foods in some entries, by how many have each, and latest first on a tie. The name is the
 * latest entry's. Entries with no food aren't counted.
 */
export function mostLogged(
	entries: LogEntry[]
): (FoodRef & { name: string | null; times: number })[] {
	const foods = new Map<string, FoodRef & { name: string | null; times: number; latest: number }>();
	entries.forEach((entry, order) => {
		const ref = foodOf(entry);
		if (!ref) return;
		const key = `${ref.source}-${ref.foodId}`;
		const times = (foods.get(key)?.times ?? 0) + 1;
		foods.set(key, { ...ref, name: entry.name, times, latest: order });
	});
	return [...foods.values()]
		.sort((a, b) => b.times - a.times || b.latest - a.latest)
		.map(({ source, foodId, name, times }) => ({ source, foodId, name, times }));
}

/** The entries are in the order they were added. */
function usual(entries: LogEntry[]) {
	const counts = new Map<string, number>();
	const key = (entry: LogEntry) => `${entry.amount} ${entry.amountUnit}`;
	for (const entry of entries) counts.set(key(entry), (counts.get(key(entry)) ?? 0) + 1);

	const most = Math.max(...counts.values());
	const entry = entries.findLast((entry) => counts.get(key(entry)) === most)!;
	return { amount: entry.amount!, amountUnit: entry.amountUnit! };
}
