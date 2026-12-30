import { foodName, words } from '../../ui/food-name';
import type { Db } from '../db';
import { loggedFoods } from '../log/foods.ts';
import { countryFor } from './country.ts';
import { finder, type FoodResult } from './finder';
import { compareRanks, matcher } from './match';
import { foodSources, type FoodSource } from './sources';

export type { FoodResult };

/**
 * The start of a typed word that any name it matches has in it. `matcher` also matches a plural
 * with its singular, so the ending that differs between them is left off: "berries" and "berry"
 * both have "berr".
 */
function stemOf(word: string) {
	const ending =
		word.length > 4 && word.endsWith('ies')
			? 3
			: word.length > 4 && word.endsWith('es')
				? 2
				: word.length > 3 && word.endsWith('s')
					? 1
					: 0;
	return word.slice(0, word.length - ending).replace(/y$/, '');
}

/**
 * How many parts of a rank come before the country when `countryAfter` is `head`: `partWords` and
 * `otherHeadWords`, which say how well the typed words match the start of the name.
 */
const HEAD_PARTS = 2;

/**
 * Finds foods by brand and name in every source, best first, as the given person should see them.
 * Words can be part-typed and in any order. With `loggedFirst`, the matches the person has logged
 * come before the rest, the most recently logged first.
 *
 * Foods from a source of the other country's foods go below others that match as well (ADR 0062).
 * With `countryAfter` as `rank`, that's only when their whole ranks are equal. With `head`, it's
 * when the start of their names matches as well, whatever the rest of the rank says.
 */
export function searchFoods(
	db: Db,
	userId: number,
	query: string,
	{
		limit = 20,
		sources = foodSources,
		loggedFirst = false,
		countryAfter = 'rank'
	}: {
		limit?: number;
		sources?: FoodSource[];
		loggedFirst?: boolean;
		countryAfter?: 'head' | 'rank';
	} = {}
): FoodResult[] {
	const rank = matcher(query);
	const stems = words(query).map(stemOf);
	if (stems.length === 0) return [];
	const country = countryFor(db, userId);

	const matches = sources.flatMap((source) => {
		const found = source.foods(db, userId, stems).filter((food) => rank(foodName(food), false));
		if (found.length === 0) return [];
		const pushedDown = source.country && country !== 'other' && source.country !== country ? 1 : 0;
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
			const parts = rank(foodName(food), own.length > 0)!;
			const at = countryAfter === 'head' ? HEAD_PARTS : parts.length;
			return {
				order: parts.toSpliced(at, 0, pushedDown),
				result: { source: source.name, ...food, portions: own }
			};
		});
	});

	// How long ago each food was last logged: 0 for the latest. An ID is only unique within its source.
	const logged = new Map(
		loggedFirst
			? loggedFoods(db, userId).map(({ source, foodId }, at) => [`${source}-${foodId}`, at])
			: []
	);
	const loggedAt = ({ source, id }: FoodResult) => logged.get(`${source}-${id}`) ?? logged.size;

	return matches
		.sort(
			(a, b) =>
				loggedAt(a.result) - loggedAt(b.result) ||
				compareRanks(a.order, b.order) ||
				foodName(a.result).localeCompare(foodName(b.result), 'en')
		)
		.slice(0, limit)
		.map((match) => match.result);
}

/** The food with this ID in a source, as the person should see it. */
export const foodFinder = (db: Db, userId: number, sources = foodSources) =>
	finder(db, userId, sources);

/** As `foodFinder`, and deleted foods too, for what was saved with them. */
export const finderWithDeleted = (db: Db, userId: number) =>
	finder(db, userId, foodSources, { includeDeleted: true });
