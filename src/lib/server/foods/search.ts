import type { Db } from '../db';
import { finder, type FoodResult } from './finder';
import { compareRanks, matcher } from './match';
import { foodSources, type FoodSource } from './sources';

export type { FoodResult };

/**
 * Finds foods by name in every source, best first, as the given person should see them. Words can
 * be part-typed and in any order.
 */
export function searchFoods(
	db: Db,
	userId: number,
	query: string,
	{ limit = 20, sources = foodSources }: { limit?: number; sources?: FoodSource[] } = {}
): FoodResult[] {
	const rank = matcher(query);

	const matches = sources.flatMap((source) => {
		const found = source.foods(db, userId).filter((food) => rank(food.name, false));
		if (found.length === 0) return [];
		const portions = Map.groupBy(
			source.portions(
				db,
				found.map((food) => food.id)
			),
			(portion) => portion.foodId
		);
		return found.map((food) => {
			const own = (portions.get(food.id) ?? []).map(({ name, multiplier }) => ({
				name,
				multiplier
			}));
			return {
				rank: rank(food.name, own.length > 0)!,
				result: { source: source.name, ...food, portions: own }
			};
		});
	});

	return matches
		.sort(
			(a, b) => compareRanks(a.rank, b.rank) || a.result.name.localeCompare(b.result.name, 'en')
		)
		.slice(0, limit)
		.map((match) => match.result);
}

/** The food with this ID in a source, as the person should see it. */
export const foodFinder = (db: Db, userId: number, sources = foodSources) =>
	finder(db, userId, sources);

/** As `foodFinder`, and deleted foods too, for what was saved with them. */
export const keptFinder = (db: Db, userId: number) =>
	finder(db, userId, foodSources, { kept: true });
