import type { Db } from '../db';
import { compareRanks, matcher } from './match';
import { foodSources, type FoodSource, type Portion, type SourceFood } from './sources';

export type FoodResult = SourceFood & { source: string; portions: Portion[] };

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
export function foodFinder(db: Db, userId: number, sources = foodSources) {
	// Each source is only read once, however many of its foods are asked for.
	const read = new Map<string, SourceFood[]>();

	return (sourceName: string, id: number): FoodResult | undefined => {
		const source = sources.find((source) => source.name === sourceName);
		if (!source) return;
		let foods = read.get(sourceName);
		if (!foods) read.set(sourceName, (foods = source.foods(db, userId)));
		const food = foods.find((food) => food.id === id);
		if (!food) return;
		const portions = source
			.portions(db, [id])
			.map(({ name, multiplier }) => ({ name, multiplier }));
		return { source: sourceName, ...food, portions };
	};
}
